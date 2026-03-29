# LXD Manager — Go + React

Interface d'administration pour LXD/Incus.
![Architecture Diagram](./images/1.png)
![Architecture Diagram](./images/2.png)

## Architecture

```
lxd-manager/
├── backend/          # API REST Go
│   ├── main.go       # Serveur + handlers
│   ├── go.mod
│   └── Dockerfile
├── frontend/         # UI React
│   ├── src/App.js
│   ├── src/App.css
│   ├── public/index.html
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
└── docker-compose.yml
```

## Démarrage

```bash
# Docker Compose
docker-compose up -d
# Frontend → http://localhost:3000
# API      → http://localhost:8080/api/v1

# Développement
cd backend && go run main.go
cd frontend && npm install && npm start
```

## API Endpoints

| Méthode | Route                              | Description            |
|---------|------------------------------------|------------------------|
| GET     | /api/v1/health                     | Santé API              |
| GET     | /api/v1/server                     | Infos serveur LXD      |
| GET     | /api/v1/instances                  | Liste instances        |
| POST    | /api/v1/instances                  | Créer instance         |
| GET     | /api/v1/instances/:name            | Détails               |
| DELETE  | /api/v1/instances/:name            | Supprimer             |
| PUT     | /api/v1/instances/:name/action     | start/stop/restart    |
| GET     | /api/v1/images                     | Images locales         |
| GET     | /api/v1/networks                   | Réseaux               |
| GET     | /api/v1/storage-pools              | Stockage              |

## Socket LXD

```bash
export LXD_SOCKET=/var/snap/lxd/common/lxd/unix.socket  # snap
export LXD_SOCKET=/var/lib/lxd/unix.socket               # apt
export LXD_SOCKET=/var/lib/incus/unix.socket             # incus
```

## Client LXD réel

Pour brancher les vrais appels LXD, remplacez les données mock :

```go
import lxd "github.com/lxc/lxd/client"
c, _ := lxd.ConnectLXDUnix(socketPath, nil)
instances, _ := c.GetInstances(api.InstanceTypeAny)
```


