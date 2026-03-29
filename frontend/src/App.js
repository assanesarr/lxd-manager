import React, { useState, useEffect, useCallback } from 'react';
import './App.css';

const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:8080/api/v1';

// ── API helpers ──────────────────────────────────────────────────────────────
const api = {
  get: (path) => fetch(`${API_BASE}${path}`).then(r => r.json()),
  post: (path, body) => fetch(`${API_BASE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()),
  put: (path, body) => fetch(`${API_BASE}${path}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()),
  del: (path) => fetch(`${API_BASE}${path}`, { method: 'DELETE' }).then(r => r.json()),
};

// ── Utils ────────────────────────────────────────────────────────────────────
const fmtBytes = (bytes) => {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
};

const fmtDate = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
};

const fmtRelative = (d) => {
  if (!d) return '—';
  const diff = Date.now() - new Date(d).getTime();
  if (diff < 60000) return 'à l\'instant';
  if (diff < 3600000) return `il y a ${Math.floor(diff / 60000)}m`;
  if (diff < 86400000) return `il y a ${Math.floor(diff / 3600000)}h`;
  return `il y a ${Math.floor(diff / 86400000)}j`;
};

const statusConfig = {
  Running:  { color: '#00ff9f', bg: 'rgba(0,255,159,0.12)', dot: '#00ff9f', label: 'En cours' },
  Stopped:  { color: '#ff4b6e', bg: 'rgba(255,75,110,0.12)', dot: '#ff4b6e', label: 'Arrêté' },
  Frozen:   { color: '#7b8cde', bg: 'rgba(123,140,222,0.12)', dot: '#7b8cde', label: 'Gelé' },
  Starting: { color: '#ffd166', bg: 'rgba(255,209,102,0.12)', dot: '#ffd166', label: 'Démarrage' },
  Stopping: { color: '#ff9a4b', bg: 'rgba(255,154,75,0.12)', dot: '#ff9a4b', label: 'Arrêt...' },
};

const typeIcon = (type) => type === 'virtual-machine' ? '⬡' : '◈';

// ── StatusBadge ──────────────────────────────────────────────────────────────
const StatusBadge = ({ status }) => {
  const cfg = statusConfig[status] || { color: '#888', bg: 'rgba(136,136,136,0.12)', dot: '#888', label: status };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px', borderRadius: 20, background: cfg.bg, color: cfg.color, fontSize: 11, fontWeight: 600, letterSpacing: '0.05em', fontFamily: 'monospace' }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: cfg.dot, boxShadow: `0 0 6px ${cfg.dot}`, animation: status === 'Running' ? 'pulse 2s infinite' : 'none' }} />
      {cfg.label}
    </span>
  );
};

// ── MiniBar ──────────────────────────────────────────────────────────────────
const MiniBar = ({ value, color = '#00ff9f', label }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
    {label && <span style={{ fontSize: 10, color: '#666', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{label}</span>}
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, height: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 2, overflow: 'hidden' }}>
        <div style={{ width: `${value}%`, height: '100%', background: color, borderRadius: 2, transition: 'width 0.5s ease', boxShadow: `0 0 6px ${color}60` }} />
      </div>
      <span style={{ fontSize: 11, color: '#aaa', minWidth: 32, textAlign: 'right', fontFamily: 'monospace' }}>{value?.toFixed(0)}%</span>
    </div>
  </div>
);

// ── InstanceCard ─────────────────────────────────────────────────────────────
const InstanceCard = ({ inst, onAction, onSelect, selected }) => {
  const memPct = inst.memory?.percent || 0;
  const diskPct = inst.disk?.total_bytes ? (inst.disk.usage_bytes / inst.disk.total_bytes) * 100 : 0;

  return (
    <div
      className={`instance-card ${selected ? 'selected' : ''}`}
      onClick={() => onSelect(inst)}
      style={{
        background: selected ? 'rgba(0,255,159,0.04)' : 'rgba(255,255,255,0.02)',
        border: `1px solid ${selected ? 'rgba(0,255,159,0.3)' : 'rgba(255,255,255,0.06)'}`,
        borderRadius: 12, padding: '16px 20px', cursor: 'pointer',
        transition: 'all 0.2s ease', position: 'relative', overflow: 'hidden',
      }}
    >
      {selected && <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, background: '#00ff9f', borderRadius: '3px 0 0 3px', boxShadow: '0 0 12px #00ff9f' }} />}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 18, color: inst.type === 'virtual-machine' ? '#7b8cde' : '#00ff9f', fontFamily: 'monospace' }}>{typeIcon(inst.type)}</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14, color: '#f0f0f0', letterSpacing: '0.02em' }}>{inst.name}</div>
            <div style={{ fontSize: 11, color: '#555', marginTop: 2 }}>{inst.config?.['image.os']} {inst.config?.['image.release']} · {inst.location}</div>
          </div>
        </div>
        <StatusBadge status={inst.status} />
      </div>

      {inst.status === 'Running' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
          <MiniBar value={inst.cpu_usage || 0} color="#00ff9f" label="CPU" />
          <MiniBar value={memPct} color="#7b8cde" label="RAM" />
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {inst.ipv4?.map(ip => (
            <span key={ip} style={{ fontSize: 10, color: '#555', fontFamily: 'monospace', background: 'rgba(255,255,255,0.04)', padding: '2px 7px', borderRadius: 4 }}>{ip}</span>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6 }} onClick={e => e.stopPropagation()}>
          {inst.status === 'Running' && (
            <>
              <ActionBtn label="⏸" title="Geler" color="#7b8cde" onClick={() => onAction(inst.name, 'freeze')} />
              <ActionBtn label="⏹" title="Arrêter" color="#ff4b6e" onClick={() => onAction(inst.name, 'stop')} />
              <ActionBtn label="↺" title="Redémarrer" color="#ffd166" onClick={() => onAction(inst.name, 'restart')} />
            </>
          )}
          {inst.status === 'Stopped' && (
            <ActionBtn label="▶" title="Démarrer" color="#00ff9f" onClick={() => onAction(inst.name, 'start')} />
          )}
          {inst.status === 'Frozen' && (
            <ActionBtn label="▶" title="Dégeler" color="#00ff9f" onClick={() => onAction(inst.name, 'unfreeze')} />
          )}
        </div>
      </div>
    </div>
  );
};

const ActionBtn = ({ label, title, color, onClick }) => (
  <button title={title} onClick={onClick} style={{
    background: 'transparent', border: `1px solid ${color}40`, color, borderRadius: 6,
    width: 28, height: 28, cursor: 'pointer', fontSize: 13, display: 'flex',
    alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s',
  }}
    onMouseEnter={e => { e.target.style.background = `${color}20`; e.target.style.boxShadow = `0 0 8px ${color}60`; }}
    onMouseLeave={e => { e.target.style.background = 'transparent'; e.target.style.boxShadow = 'none'; }}
  >
    {label}
  </button>
);

// ── InstanceDetail ────────────────────────────────────────────────────────────
const InstanceDetail = ({ inst, onAction, onDelete }) => {
  if (!inst) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#333' }}>
      <div style={{ fontSize: 48, marginBottom: 16 }}>◈</div>
      <div style={{ fontFamily: 'monospace', letterSpacing: '0.1em' }}>Sélectionnez une instance</div>
    </div>
  );

  const memPct = inst.memory?.percent || 0;
  const diskPct = inst.disk?.total_bytes ? (inst.disk.usage_bytes / inst.disk.total_bytes) * 100 : 0;

  return (
    <div style={{ padding: '24px', overflowY: 'auto', height: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
            <span style={{ fontSize: 28, color: inst.type === 'virtual-machine' ? '#7b8cde' : '#00ff9f' }}>{typeIcon(inst.type)}</span>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em', color: '#f0f0f0' }}>{inst.name}</h2>
          </div>
          <div style={{ color: '#555', fontSize: 13 }}>{inst.description || 'Pas de description'}</div>
        </div>
        <StatusBadge status={inst.status} />
      </div>

      <Section title="Ressources">
        <StatRow label="Architecture" value={inst.architecture} />
        <StatRow label="Type" value={inst.type === 'virtual-machine' ? 'Machine Virtuelle' : 'Conteneur'} />
        <StatRow label="Nœud" value={inst.location} />
        <StatRow label="Profils" value={inst.profiles?.join(', ') || '—'} />
        <StatRow label="OS" value={`${inst.config?.['image.os'] || '?'} ${inst.config?.['image.release'] || ''}`} />
        <StatRow label="CPU alloué" value={inst.config?.['limits.cpu'] || '—'} />
        <StatRow label="RAM allouée" value={inst.config?.['limits.memory'] || '—'} />
        <StatRow label="Créé" value={fmtDate(inst.created_at)} />
        <StatRow label="Dernier usage" value={fmtRelative(inst.last_used_at)} />
      </Section>

      {inst.ipv4?.length > 0 && (
        <Section title="Réseau">
          {inst.ipv4.map(ip => <StatRow key={ip} label="IPv4" value={ip} mono />)}
        </Section>
      )}

      {inst.status === 'Running' && (
        <Section title="Métriques temps réel">
          <div style={{ marginBottom: 12 }}>
            <MiniBar value={inst.cpu_usage || 0} color="#00ff9f" label={`CPU — ${(inst.cpu_usage || 0).toFixed(1)}%`} />
          </div>
          <div style={{ marginBottom: 12 }}>
            <MiniBar value={memPct} color="#7b8cde" label={`RAM — ${fmtBytes(inst.memory?.usage_bytes)} / ${fmtBytes(inst.memory?.total_bytes)}`} />
          </div>
          {inst.disk?.total_bytes > 0 && (
            <div>
              <MiniBar value={diskPct} color="#ffd166" label={`Disque — ${fmtBytes(inst.disk?.usage_bytes)} / ${fmtBytes(inst.disk?.total_bytes)}`} />
            </div>
          )}
        </Section>
      )}

      <Section title="Actions">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {inst.status !== 'Running' && (
            <BigBtn label="▶ Démarrer" color="#00ff9f" onClick={() => onAction(inst.name, 'start')} />
          )}
          {inst.status === 'Running' && (
            <>
              <BigBtn label="⏹ Arrêter" color="#ff4b6e" onClick={() => onAction(inst.name, 'stop')} />
              <BigBtn label="↺ Redémarrer" color="#ffd166" onClick={() => onAction(inst.name, 'restart')} />
              <BigBtn label="⏸ Geler" color="#7b8cde" onClick={() => onAction(inst.name, 'freeze')} />
            </>
          )}
          {inst.status === 'Frozen' && (
            <BigBtn label="▶ Dégeler" color="#00ff9f" onClick={() => onAction(inst.name, 'unfreeze')} />
          )}
          <BigBtn label="⊗ Supprimer" color="#ff4b6e" onClick={() => onDelete(inst.name)} danger />
        </div>
      </Section>
    </div>
  );
};

const Section = ({ title, children }) => (
  <div style={{ marginBottom: 24 }}>
    <div style={{ fontSize: 10, color: '#444', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 12, paddingBottom: 6, borderBottom: '1px solid rgba(255,255,255,0.04)' }}>{title}</div>
    {children}
  </div>
);

const StatRow = ({ label, value, mono }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
    <span style={{ fontSize: 12, color: '#555' }}>{label}</span>
    <span style={{ fontSize: 12, color: '#aaa', fontFamily: mono ? 'monospace' : 'inherit' }}>{value || '—'}</span>
  </div>
);

const BigBtn = ({ label, color, onClick, danger }) => (
  <button onClick={onClick} style={{
    background: danger ? `${color}15` : `${color}12`,
    border: `1px solid ${color}30`,
    color, borderRadius: 8, padding: '8px 16px',
    cursor: 'pointer', fontSize: 12, fontWeight: 600,
    letterSpacing: '0.03em', transition: 'all 0.15s',
  }}
    onMouseEnter={e => { e.currentTarget.style.background = `${color}25`; e.currentTarget.style.boxShadow = `0 0 12px ${color}40`; }}
    onMouseLeave={e => { e.currentTarget.style.background = danger ? `${color}15` : `${color}12`; e.currentTarget.style.boxShadow = 'none'; }}
  >
    {label}
  </button>
);

// ── CreateModal ───────────────────────────────────────────────────────────────
const CreateModal = ({ images, onClose, onCreate }) => {
  const [form, setForm] = useState({ name: '', image: '', type: 'container', description: '', cpu: '2', memory: '2GB' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!form.name || !form.image) return;
    setLoading(true);
    await onCreate({
      name: form.name, image: form.image, type: form.type,
      description: form.description, profiles: ['default'],
      config: { 'limits.cpu': form.cpu, 'limits.memory': form.memory },
    });
    setLoading(false);
    onClose();
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, backdropFilter: 'blur(4px)' }}>
      <div style={{ background: '#0d0d0f', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 16, padding: 32, width: 480, maxWidth: '90vw' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#f0f0f0' }}>Nouvelle Instance</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#555', cursor: 'pointer', fontSize: 20 }}>×</button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Field label="Nom" value={form.name} onChange={v => setForm({ ...form, name: v })} placeholder="mon-instance" mono />
          <Field label="Description" value={form.description} onChange={v => setForm({ ...form, description: v })} placeholder="Description..." />

          <div>
            <label style={{ fontSize: 11, color: '#555', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Image</label>
            <select value={form.image} onChange={e => setForm({ ...form, image: e.target.value })} style={selectStyle}>
              <option value="">— Sélectionner —</option>
              {images.map(img => (
                <option key={img.fingerprint} value={img.aliases?.[0] || img.fingerprint}>{img.description} ({img.type})</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: 11, color: '#555', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Type</label>
            <div style={{ display: 'flex', gap: 8 }}>
              {['container', 'virtual-machine'].map(t => (
                <button key={t} onClick={() => setForm({ ...form, type: t })} style={{
                  flex: 1, padding: '8px 0', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 600,
                  background: form.type === t ? 'rgba(0,255,159,0.12)' : 'rgba(255,255,255,0.03)',
                  border: `1px solid ${form.type === t ? 'rgba(0,255,159,0.3)' : 'rgba(255,255,255,0.06)'}`,
                  color: form.type === t ? '#00ff9f' : '#666', transition: 'all 0.15s',
                }}>
                  {typeIcon(t)} {t === 'container' ? 'Conteneur' : 'VM'}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 12 }}>
            <Field label="CPU" value={form.cpu} onChange={v => setForm({ ...form, cpu: v })} placeholder="2" style={{ flex: 1 }} />
            <Field label="RAM" value={form.memory} onChange={v => setForm({ ...form, memory: v })} placeholder="2GB" style={{ flex: 1 }} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '10px 0', background: 'transparent', border: '1px solid rgba(255,255,255,0.08)', color: '#666', borderRadius: 8, cursor: 'pointer', fontSize: 13 }}>Annuler</button>
          <button onClick={handleSubmit} disabled={loading || !form.name || !form.image} style={{
            flex: 2, padding: '10px 0', background: loading ? 'rgba(0,255,159,0.1)' : 'rgba(0,255,159,0.15)',
            border: '1px solid rgba(0,255,159,0.3)', color: '#00ff9f', borderRadius: 8,
            cursor: loading ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 700,
          }}>
            {loading ? '⟳ Création...' : '+ Créer l\'instance'}
          </button>
        </div>
      </div>
    </div>
  );
};

const inputStyle = { width: '100%', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: '9px 12px', color: '#e0e0e0', fontSize: 13, outline: 'none', boxSizing: 'border-box' };
const selectStyle = { ...inputStyle, cursor: 'pointer' };
const Field = ({ label, value, onChange, placeholder, mono, style }) => (
  <div style={style}>
    <label style={{ fontSize: 11, color: '#555', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>{label}</label>
    <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} style={{ ...inputStyle, fontFamily: mono ? 'monospace' : 'inherit' }} />
  </div>
);

// ── StatCard ──────────────────────────────────────────────────────────────────
const StatCard = ({ icon, label, value, color = '#00ff9f', sub }) => (
  <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 12, padding: '16px 20px' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
      <span style={{ fontSize: 20, color }}>{icon}</span>
      <span style={{ fontSize: 11, color: '#444', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{label}</span>
    </div>
    <div style={{ fontSize: 28, fontWeight: 900, color, letterSpacing: '-0.02em', fontFamily: 'monospace' }}>{value}</div>
    {sub && <div style={{ fontSize: 11, color: '#444', marginTop: 4 }}>{sub}</div>}
  </div>
);

// ── Main App ──────────────────────────────────────────────────────────────────
function App() {
  const [instances, setInstances] = useState([]);
  const [images, setImages] = useState([]);
  const [networks, setNetworks] = useState([]);
  const [pools, setPools] = useState([]);
  const [serverInfo, setServerInfo] = useState(null);
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState('instances');
  const [showCreate, setShowCreate] = useState(false);
  const [toast, setToast] = useState(null);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [inst, imgs, nets, stor, info] = await Promise.all([
        api.get('/instances'), api.get('/images'),
        api.get('/networks'), api.get('/storage-pools'), api.get('/server'),
      ]);
      if (inst.success) setInstances(inst.data || []);
      if (imgs.success) setImages(imgs.data || []);
      if (nets.success) setNetworks(nets.data || []);
      if (stor.success) setPools(stor.data || []);
      if (info.success) setServerInfo(info.data);
    } catch (e) {
      showToast('Erreur de connexion à l\'API', 'error');
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); const t = setInterval(loadData, 15000); return () => clearInterval(t); }, [loadData]);

  const handleAction = async (name, action) => {
    const res = await api.put(`/instances/${name}/action`, { action });
    if (res.success) { showToast(res.message); loadData(); }
    else showToast(res.error || 'Erreur', 'error');
  };

  const handleDelete = async (name) => {
    if (!window.confirm(`Supprimer ${name} ?`)) return;
    const res = await api.del(`/instances/${name}`);
    if (res.success) { setSelected(null); showToast(`${name} supprimé`); loadData(); }
    else showToast(res.error || 'Erreur', 'error');
  };

  const handleCreate = async (data) => {
    const res = await api.post('/instances', data);
    if (res.success) { showToast(res.message); loadData(); }
    else showToast(res.error || 'Erreur', 'error');
  };

  const filtered = instances.filter(i =>
    i.name.toLowerCase().includes(filter.toLowerCase()) ||
    i.status.toLowerCase().includes(filter.toLowerCase()) ||
    i.type.toLowerCase().includes(filter.toLowerCase())
  );

  const stats = {
    running: instances.filter(i => i.status === 'Running').length,
    stopped: instances.filter(i => i.status === 'Stopped').length,
    frozen: instances.filter(i => i.status === 'Frozen').length,
    vms: instances.filter(i => i.type === 'virtual-machine').length,
  };

  return (
    <div style={{ background: '#080809', minHeight: '100vh', color: '#e0e0e0', fontFamily: "'JetBrains Mono', 'Fira Code', monospace", display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ padding: '14px 24px', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(10px)', position: 'sticky', top: 0, zIndex: 100 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 22, color: '#00ff9f' }}>◈</span>
            <span style={{ fontWeight: 900, fontSize: 16, letterSpacing: '-0.01em', color: '#f0f0f0' }}>LXD</span>
            <span style={{ fontWeight: 400, fontSize: 16, color: '#444' }}>Manager</span>
          </div>
          {serverInfo && (
            <div style={{ fontSize: 10, color: '#333', padding: '3px 10px', background: 'rgba(255,255,255,0.03)', borderRadius: 20, border: '1px solid rgba(255,255,255,0.05)' }}>
              {serverInfo.hostname} · LXD {serverInfo.server_version}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', gap: 2, background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: 3, border: '1px solid rgba(255,255,255,0.05)' }}>
            {['instances', 'images', 'networks', 'storage'].map(t => (
              <button key={t} onClick={() => setTab(t)} style={{
                padding: '5px 14px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 600,
                background: tab === t ? 'rgba(0,255,159,0.12)' : 'transparent',
                color: tab === t ? '#00ff9f' : '#555', transition: 'all 0.15s',
                textTransform: 'capitalize', letterSpacing: '0.05em',
              }}>{t}</button>
            ))}
          </div>
          <button onClick={() => setShowCreate(true)} style={{ background: 'rgba(0,255,159,0.12)', border: '1px solid rgba(0,255,159,0.25)', color: '#00ff9f', borderRadius: 8, padding: '7px 16px', cursor: 'pointer', fontSize: 12, fontWeight: 700, letterSpacing: '0.05em' }}>
            + Nouveau
          </button>
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {tab === 'instances' && (
          <>
            {/* Left panel */}
            <div style={{ width: 380, borderRight: '1px solid rgba(255,255,255,0.04)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <div style={{ padding: '16px 16px 12px' }}>
                <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="🔍  Filtrer..." style={{ ...inputStyle, fontSize: 12 }} />
              </div>
              <div style={{ overflowY: 'auto', flex: 1, padding: '0 12px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {loading ? (
                  <div style={{ color: '#333', textAlign: 'center', paddingTop: 40, fontSize: 12 }}>Chargement...</div>
                ) : filtered.length === 0 ? (
                  <div style={{ color: '#333', textAlign: 'center', paddingTop: 40, fontSize: 12 }}>Aucune instance</div>
                ) : filtered.map(inst => (
                  <InstanceCard key={inst.name} inst={inst} onAction={handleAction} onSelect={setSelected} selected={selected?.name === inst.name} />
                ))}
              </div>
            </div>

            {/* Right panel */}
            <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              {/* Stats bar */}
              <div style={{ padding: '16px 24px', borderBottom: '1px solid rgba(255,255,255,0.04)', display: 'flex', gap: 16 }}>
                <StatCard icon="◈" label="Total" value={instances.length} color="#f0f0f0" sub={`${stats.vms} VMs`} />
                <StatCard icon="▶" label="Running" value={stats.running} color="#00ff9f" />
                <StatCard icon="⏹" label="Stopped" value={stats.stopped} color="#ff4b6e" />
                <StatCard icon="⏸" label="Frozen" value={stats.frozen} color="#7b8cde" />
              </div>
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <InstanceDetail inst={selected} onAction={handleAction} onDelete={handleDelete} />
              </div>
            </div>
          </>
        )}

        {tab === 'images' && (
          <div style={{ flex: 1, padding: 24, overflowY: 'auto' }}>
            <h2 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 800, color: '#f0f0f0' }}>Images disponibles</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 12 }}>
              {images.map(img => (
                <div key={img.fingerprint} style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 12, padding: '16px 20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#f0f0f0' }}>{img.description}</div>
                    <span style={{ fontSize: 10, color: img.type === 'virtual-machine' ? '#7b8cde' : '#00ff9f', background: img.type === 'virtual-machine' ? 'rgba(123,140,222,0.12)' : 'rgba(0,255,159,0.12)', padding: '2px 8px', borderRadius: 12, fontWeight: 600 }}>
                      {img.type === 'virtual-machine' ? 'VM' : 'CT'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
                    {img.aliases?.map(a => <span key={a} style={{ fontSize: 10, color: '#555', fontFamily: 'monospace', background: 'rgba(255,255,255,0.04)', padding: '2px 7px', borderRadius: 4 }}>{a}</span>)}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#444' }}>
                    <span>{fmtBytes(img.size)}</span>
                    <span>{fmtDate(img.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'networks' && (
          <div style={{ flex: 1, padding: 24, overflowY: 'auto' }}>
            <h2 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 800, color: '#f0f0f0' }}>Réseaux</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {networks.map(net => (
                <div key={net.name} style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 12, padding: '16px 20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 16, color: '#00ff9f' }}>⟨⟩</span>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14, color: '#f0f0f0' }}>{net.name}</div>
                        <div style={{ fontSize: 11, color: '#555' }}>{net.description}</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <span style={{ fontSize: 10, color: '#7b8cde', background: 'rgba(123,140,222,0.12)', padding: '2px 8px', borderRadius: 12, fontWeight: 600 }}>{net.type}</span>
                      {net.managed && <span style={{ fontSize: 10, color: '#00ff9f', background: 'rgba(0,255,159,0.12)', padding: '2px 8px', borderRadius: 12, fontWeight: 600 }}>géré</span>}
                    </div>
                  </div>
                  {Object.entries(net.config).map(([k, v]) => (
                    <div key={k} style={{ display: 'flex', gap: 12, fontSize: 11, color: '#555', fontFamily: 'monospace', padding: '3px 0' }}>
                      <span style={{ color: '#444' }}>{k}</span>
                      <span style={{ color: '#666' }}>=</span>
                      <span style={{ color: '#aaa' }}>{v}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'storage' && (
          <div style={{ flex: 1, padding: 24, overflowY: 'auto' }}>
            <h2 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 800, color: '#f0f0f0' }}>Pools de stockage</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 12 }}>
              {pools.map(pool => {
                const pct = pool.space_total ? (pool.space_used / pool.space_total) * 100 : 0;
                return (
                  <div key={pool.name} style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 12, padding: '20px 24px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 16, color: '#f0f0f0', marginBottom: 4 }}>{pool.name}</div>
                        <div style={{ fontSize: 11, color: '#555' }}>{pool.description}</div>
                      </div>
                      <span style={{ fontSize: 10, color: '#ffd166', background: 'rgba(255,209,102,0.12)', padding: '3px 10px', borderRadius: 12, fontWeight: 600 }}>{pool.driver?.toUpperCase()}</span>
                    </div>
                    <MiniBar value={pct} color="#ffd166" label={`${fmtBytes(pool.space_used)} / ${fmtBytes(pool.space_total)}`} />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {showCreate && <CreateModal images={images} onClose={() => setShowCreate(false)} onCreate={handleCreate} />}

      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, padding: '12px 20px',
          background: toast.type === 'error' ? 'rgba(255,75,110,0.15)' : 'rgba(0,255,159,0.12)',
          border: `1px solid ${toast.type === 'error' ? 'rgba(255,75,110,0.3)' : 'rgba(0,255,159,0.3)'}`,
          color: toast.type === 'error' ? '#ff4b6e' : '#00ff9f',
          borderRadius: 10, fontSize: 13, fontWeight: 600, zIndex: 9999,
          boxShadow: `0 4px 24px ${toast.type === 'error' ? 'rgba(255,75,110,0.2)' : 'rgba(0,255,159,0.15)'}`,
          animation: 'fadeIn 0.2s ease',
        }}>
          {toast.type === 'error' ? '✗ ' : '✓ '}{toast.msg}
        </div>
      )}
    </div>
  );
}

export default App;
