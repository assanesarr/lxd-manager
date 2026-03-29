package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"time"

	"github.com/gorilla/mux"
	"github.com/rs/cors"
)

type Instance struct {
	Name         string            `json:"name"`
	Status       string            `json:"status"`
	StatusCode   int               `json:"status_code"`
	Type         string            `json:"type"`
	Architecture string            `json:"architecture"`
	CreatedAt    time.Time         `json:"created_at"`
	LastUsedAt   time.Time         `json:"last_used_at"`
	Config       map[string]string `json:"config"`
	Profiles     []string          `json:"profiles"`
	Description  string            `json:"description"`
	Location     string            `json:"location"`
	IPv4         []string          `json:"ipv4"`
	CPU          float64           `json:"cpu_usage"`
	Memory       MemoryUsage       `json:"memory"`
	Disk         DiskUsage         `json:"disk"`
}

type MemoryUsage struct {
	UsageBytes int64   `json:"usage_bytes"`
	TotalBytes int64   `json:"total_bytes"`
	Percent    float64 `json:"percent"`
}

type DiskUsage struct {
	UsageBytes int64 `json:"usage_bytes"`
	TotalBytes int64 `json:"total_bytes"`
}

type CreateInstanceRequest struct {
	Name        string            `json:"name"`
	Image       string            `json:"image"`
	Type        string            `json:"type"`
	Profiles    []string          `json:"profiles"`
	Config      map[string]string `json:"config"`
	Description string            `json:"description"`
}

type ActionRequest struct {
	Action   string `json:"action"`
	Force    bool   `json:"force"`
	Stateful bool   `json:"stateful"`
}

type ServerInfo struct {
	APIVersion    string `json:"api_version"`
	ServerVersion string `json:"server_version"`
	Hostname      string `json:"hostname"`
	Kernel        string `json:"kernel"`
	Architecture  string `json:"architecture"`
	Storage       string `json:"storage"`
}

type ImageInfo struct {
	Fingerprint  string    `json:"fingerprint"`
	Description  string    `json:"description"`
	Aliases      []string  `json:"aliases"`
	Architecture string    `json:"architecture"`
	Size         int64     `json:"size"`
	CreatedAt    time.Time `json:"created_at"`
	Type         string    `json:"type"`
}

type NetworkInfo struct {
	Name        string            `json:"name"`
	Type        string            `json:"type"`
	Description string            `json:"description"`
	Config      map[string]string `json:"config"`
	Status      string            `json:"status"`
	Managed     bool              `json:"managed"`
}

type StoragePool struct {
	Name        string            `json:"name"`
	Driver      string            `json:"driver"`
	Description string            `json:"description"`
	Config      map[string]string `json:"config"`
	Status      string            `json:"status"`
	SpaceUsed   int64             `json:"space_used"`
	SpaceTotal  int64             `json:"space_total"`
}

type APIResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
	Message string      `json:"message,omitempty"`
}

// LXDClient wraps HTTP communication with the LXD unix socket
type LXDClient struct {
	baseURL string
	client  *http.Client
}

func NewLXDClient(socketPath string) *LXDClient {
	transport := &http.Transport{
		DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			return net.Dial("unix", socketPath)
		},
	}
	return &LXDClient{
		baseURL: "http://unix/1.0",
		client:  &http.Client{Transport: transport, Timeout: 30 * time.Second},
	}
}

func respondJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}

func respondSuccess(w http.ResponseWriter, data interface{}) {
	respondJSON(w, http.StatusOK, APIResponse{Success: true, Data: data})
}

func respondError(w http.ResponseWriter, status int, err string) {
	respondJSON(w, status, APIResponse{Success: false, Error: err})
}

func getMockInstances() []Instance {
	return []Instance{
		{
			Name: "web-server-01", Status: "Running", StatusCode: 103,
			Type: "container", Architecture: "x86_64",
			CreatedAt: time.Now().Add(-720 * time.Hour), LastUsedAt: time.Now().Add(-2 * time.Minute),
			Config:   map[string]string{"limits.cpu": "2", "limits.memory": "2GB", "image.os": "Ubuntu", "image.release": "22.04"},
			Profiles: []string{"default"}, Description: "Production web server",
			Location: "node1", IPv4: []string{"10.0.0.101"}, CPU: 23.5,
			Memory: MemoryUsage{UsageBytes: 512 << 20, TotalBytes: 2048 << 20, Percent: 25.0},
			Disk:   DiskUsage{UsageBytes: 5 << 30, TotalBytes: 20 << 30},
		},
		{
			Name: "db-postgres-01", Status: "Running", StatusCode: 103,
			Type: "virtual-machine", Architecture: "x86_64",
			CreatedAt: time.Now().Add(-1440 * time.Hour), LastUsedAt: time.Now().Add(-5 * time.Minute),
			Config:   map[string]string{"limits.cpu": "4", "limits.memory": "8GB", "image.os": "Debian", "image.release": "12"},
			Profiles: []string{"default", "storage"}, Description: "PostgreSQL database",
			Location: "node1", IPv4: []string{"10.0.0.102"}, CPU: 45.2,
			Memory: MemoryUsage{UsageBytes: 4096 << 20, TotalBytes: 8192 << 20, Percent: 50.0},
			Disk:   DiskUsage{UsageBytes: 40 << 30, TotalBytes: 100 << 30},
		},
		{
			Name: "redis-cache-01", Status: "Stopped", StatusCode: 102,
			Type: "container", Architecture: "x86_64",
			CreatedAt: time.Now().Add(-168 * time.Hour), LastUsedAt: time.Now().Add(-24 * time.Hour),
			Config:   map[string]string{"limits.cpu": "1", "limits.memory": "512MB", "image.os": "Alpine", "image.release": "3.18"},
			Profiles: []string{"default"}, Description: "Redis cache server",
			Location: "node2", IPv4: []string{}, CPU: 0,
			Memory: MemoryUsage{}, Disk: DiskUsage{},
		},
		{
			Name: "dev-workspace", Status: "Frozen", StatusCode: 110,
			Type: "container", Architecture: "x86_64",
			CreatedAt: time.Now().Add(-48 * time.Hour), LastUsedAt: time.Now().Add(-12 * time.Hour),
			Config:   map[string]string{"limits.cpu": "4", "limits.memory": "4GB", "image.os": "Ubuntu", "image.release": "22.04"},
			Profiles: []string{"default"}, Description: "Development workspace",
			Location: "node1", IPv4: []string{"10.0.0.105"}, CPU: 0,
			Memory: MemoryUsage{UsageBytes: 1024 << 20, TotalBytes: 4096 << 20, Percent: 25.0},
			Disk:   DiskUsage{},
		},
		{
			Name: "nginx-lb-01", Status: "Running", StatusCode: 103,
			Type: "container", Architecture: "x86_64",
			CreatedAt: time.Now().Add(-360 * time.Hour), LastUsedAt: time.Now().Add(-30 * time.Second),
			Config:   map[string]string{"limits.cpu": "2", "limits.memory": "1GB", "image.os": "Ubuntu", "image.release": "22.04"},
			Profiles: []string{"default"}, Description: "Nginx load balancer",
			Location: "node2", IPv4: []string{"10.0.0.100"}, CPU: 8.1,
			Memory: MemoryUsage{UsageBytes: 256 << 20, TotalBytes: 1024 << 20, Percent: 25.0},
			Disk:   DiskUsage{UsageBytes: 2 << 30, TotalBytes: 10 << 30},
		},
	}
}

func handleGetInstances(w http.ResponseWriter, r *http.Request) {
	respondSuccess(w, getMockInstances())
}

func handleGetInstance(w http.ResponseWriter, r *http.Request) {
	name := mux.Vars(r)["name"]
	for _, inst := range getMockInstances() {
		if inst.Name == name {
			respondSuccess(w, inst)
			return
		}
	}
	respondError(w, http.StatusNotFound, fmt.Sprintf("Instance '%s' not found", name))
}

func handleCreateInstance(w http.ResponseWriter, r *http.Request) {
	var req CreateInstanceRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	if req.Name == "" || req.Image == "" {
		respondError(w, http.StatusBadRequest, "name and image are required")
		return
	}
	respondJSON(w, http.StatusAccepted, APIResponse{
		Success: true,
		Message: fmt.Sprintf("Instance '%s' creation started", req.Name),
		Data:    map[string]string{"name": req.Name, "operation": "/1.0/operations/abc123"},
	})
}

func handleDeleteInstance(w http.ResponseWriter, r *http.Request) {
	name := mux.Vars(r)["name"]
	respondJSON(w, http.StatusAccepted, APIResponse{
		Success: true,
		Message: fmt.Sprintf("Instance '%s' deleted", name),
	})
}

func handleInstanceAction(w http.ResponseWriter, r *http.Request) {
	name := mux.Vars(r)["name"]
	var req ActionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	valid := map[string]bool{"start": true, "stop": true, "restart": true, "freeze": true, "unfreeze": true}
	if !valid[req.Action] {
		respondError(w, http.StatusBadRequest, fmt.Sprintf("Invalid action: %s", req.Action))
		return
	}
	respondJSON(w, http.StatusAccepted, APIResponse{
		Success: true,
		Message: fmt.Sprintf("Action '%s' applied to '%s'", req.Action, name),
	})
}

func handleGetServerInfo(w http.ResponseWriter, r *http.Request) {
	respondSuccess(w, ServerInfo{
		APIVersion: "1.0", ServerVersion: "5.19",
		Hostname: "lxd-host-01", Kernel: "6.5.0-generic",
		Architecture: "x86_64", Storage: "zfs",
	})
}

func handleGetImages(w http.ResponseWriter, r *http.Request) {
	respondSuccess(w, []ImageInfo{
		{Fingerprint: "abc123", Description: "ubuntu/22.04 (amd64)", Aliases: []string{"ubuntu/22.04", "ubuntu/jammy"}, Architecture: "x86_64", Size: 350 << 20, CreatedAt: time.Now().Add(-720 * time.Hour), Type: "container"},
		{Fingerprint: "def456", Description: "ubuntu/22.04 VM (amd64)", Aliases: []string{"ubuntu/22.04/vm"}, Architecture: "x86_64", Size: 1200 << 20, CreatedAt: time.Now().Add(-720 * time.Hour), Type: "virtual-machine"},
		{Fingerprint: "ghi789", Description: "debian/12 (amd64)", Aliases: []string{"debian/12", "debian/bookworm"}, Architecture: "x86_64", Size: 280 << 20, CreatedAt: time.Now().Add(-360 * time.Hour), Type: "container"},
		{Fingerprint: "jkl012", Description: "alpine/3.18 (amd64)", Aliases: []string{"alpine/3.18"}, Architecture: "x86_64", Size: 45 << 20, CreatedAt: time.Now().Add(-168 * time.Hour), Type: "container"},
		{Fingerprint: "mno345", Description: "centos/9-stream (amd64)", Aliases: []string{"centos/9-stream"}, Architecture: "x86_64", Size: 680 << 20, CreatedAt: time.Now().Add(-240 * time.Hour), Type: "container"},
	})
}

func handleGetNetworks(w http.ResponseWriter, r *http.Request) {
	respondSuccess(w, []NetworkInfo{
		{Name: "lxdbr0", Type: "bridge", Description: "Default LXD bridge", Config: map[string]string{"ipv4.address": "10.0.0.1/24", "ipv4.nat": "true"}, Status: "Created", Managed: true},
		{Name: "lxdbr1", Type: "bridge", Description: "Internal bridge", Config: map[string]string{"ipv4.address": "192.168.100.1/24"}, Status: "Created", Managed: true},
		{Name: "eth0", Type: "physical", Description: "Physical interface", Config: map[string]string{}, Status: "Created", Managed: false},
	})
}

func handleGetStoragePools(w http.ResponseWriter, r *http.Request) {
	respondSuccess(w, []StoragePool{
		{Name: "default", Driver: "zfs", Description: "Default pool", Config: map[string]string{"zfs.pool_name": "default"}, Status: "Created", SpaceUsed: 120 << 30, SpaceTotal: 500 << 30},
		{Name: "fast-nvme", Driver: "btrfs", Description: "NVMe fast storage", Config: map[string]string{}, Status: "Created", SpaceUsed: 50 << 30, SpaceTotal: 200 << 30},
	})
}

func handleHealth(w http.ResponseWriter, r *http.Request) {
	respondSuccess(w, map[string]interface{}{"status": "healthy", "timestamp": time.Now(), "version": "1.0.0"})
}

func main() {
	socketPath := os.Getenv("LXD_SOCKET")
	if socketPath == "" {
		socketPath = "/var/snap/lxd/common/lxd/unix.socket"
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	_ = NewLXDClient(socketPath)

	r := mux.NewRouter()
	api := r.PathPrefix("/api/v1").Subrouter()

	api.HandleFunc("/health", handleHealth).Methods("GET")
	api.HandleFunc("/server", handleGetServerInfo).Methods("GET")
	api.HandleFunc("/instances", handleGetInstances).Methods("GET")
	api.HandleFunc("/instances", handleCreateInstance).Methods("POST")
	api.HandleFunc("/instances/{name}", handleGetInstance).Methods("GET")
	api.HandleFunc("/instances/{name}", handleDeleteInstance).Methods("DELETE")
	api.HandleFunc("/instances/{name}/action", handleInstanceAction).Methods("PUT")
	api.HandleFunc("/images", handleGetImages).Methods("GET")
	api.HandleFunc("/networks", handleGetNetworks).Methods("GET")
	api.HandleFunc("/storage-pools", handleGetStoragePools).Methods("GET")

	handler := cors.New(cors.Options{
		AllowedOrigins: []string{"*"},
		AllowedMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders: []string{"Content-Type", "Authorization"},
	}).Handler(r)

	log.Printf("🚀 LXD Manager API on :%s | Socket: %s", port, socketPath)
	log.Fatal(http.ListenAndServe(":"+port, handler))
}
