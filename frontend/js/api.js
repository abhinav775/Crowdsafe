const API = (() => {
  const BASE = '/api';

  function getToken() { return localStorage.getItem('cs_token'); }

  async function req(method, path, body, isForm = false) {
    const headers = {};
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (!isForm) headers['Content-Type'] = 'application/json';

    const res = await fetch(BASE + path, {
      method,
      headers,
      body: isForm ? body : (body ? JSON.stringify(body) : undefined)
    });

    if (res.status === 401) {
      localStorage.removeItem('cs_token');
      localStorage.removeItem('cs_user');
      if (!location.pathname.includes('index')) location.href = '/index.html';
      throw new Error('Unauthorized');
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  return {
    get: (path) => req('GET', path),
    post: (path, body) => req('POST', path, body),
    put: (path, body) => req('PUT', path, body),
    del: (path) => req('DELETE', path),
    postForm: (path, form) => req('POST', path, form, true),
    putForm: (path, form) => req('PUT', path, form, true),
  };
})();

// Auth helpers
const Auth = {
  isLoggedIn: () => !!localStorage.getItem('cs_token'),
  getUser: () => { try { return JSON.parse(localStorage.getItem('cs_user')); } catch { return null; } },
  logout: () => { localStorage.removeItem('cs_token'); localStorage.removeItem('cs_user'); location.href = '/index.html'; },
  requireAuth: () => { if (!Auth.isLoggedIn()) location.href = '/index.html'; }
};

// Toast notifications
const Toast = {
  container: null,
  init() {
    if (!this.container) {
      this.container = document.createElement('div');
      this.container.style.cssText = 'position:fixed;top:16px;right:16px;z-index:9999;display:flex;flex-direction:column;gap:8px;';
      document.body.appendChild(this.container);
    }
  },
  show(msg, type = 'info', duration = 3500) {
    this.init();
    const colors = { success: '#22c55e', danger: '#ef4444', warning: '#f59e0b', info: '#4f6ef7' };
    const el = document.createElement('div');
    el.style.cssText = `background:#1a1d27;border:1px solid ${colors[type]};color:#e2e8f0;padding:12px 16px;border-radius:8px;font-size:13px;max-width:320px;box-shadow:0 4px 20px rgba(0,0,0,0.5);animation:slideIn 0.2s ease;`;
    el.textContent = msg;
    this.container.appendChild(el);
    setTimeout(() => el.remove(), duration);
  }
};

// Format seconds to m:ss
function fmtTime(secs) {
  if (!secs && secs !== 0) return '—';
  const m = Math.floor(secs / 60), s = Math.round(secs % 60);
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

// Render a simple bar chart on canvas
function drawBarChart(canvas, labels, values, colors) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const pad = { top: 20, right: 20, bottom: 40, left: 50 };
  const chartW = W - pad.left - pad.right;
  const chartH = H - pad.top - pad.bottom;
  const max = Math.max(...values, 1);

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0f1117';
  ctx.fillRect(0, 0, W, H);

  const barW = (chartW / labels.length) * 0.6;
  const gap = chartW / labels.length;

  // Grid lines
  ctx.strokeStyle = '#2e3250';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + chartH - (i / 4) * chartH;
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + chartW, y); ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.font = '10px Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(Math.round((max * i) / 4), pad.left - 6, y + 4);
  }

  labels.forEach((label, i) => {
    const x = pad.left + i * gap + gap / 2 - barW / 2;
    const barH = (values[i] / max) * chartH;
    const y = pad.top + chartH - barH;

    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.roundRect(x, y, barW, barH, [4, 4, 0, 0]);
    ctx.fill();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + barW / 2, H - pad.bottom + 14);

    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(values[i], x + barW / 2, y - 4);
  });
}

// Draw line chart
function drawLineChart(canvas, data, label, color = '#4f6ef7') {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const pad = { top: 20, right: 20, bottom: 40, left: 50 };
  const chartW = W - pad.left - pad.right;
  const chartH = H - pad.top - pad.bottom;
  const maxY = Math.max(...data.map(d => d.y), 1);
  const maxX = Math.max(...data.map(d => d.x), 1);

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0f1117';
  ctx.fillRect(0, 0, W, H);

  // Grid
  ctx.strokeStyle = '#2e3250'; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + chartH - (i / 4) * chartH;
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + chartW, y); ctx.stroke();
    ctx.fillStyle = '#64748b'; ctx.font = '10px Inter, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(Math.round((maxY * i) / 4), pad.left - 6, y + 4);
  }

  if (data.length < 2) return;

  // Area fill
  ctx.beginPath();
  data.forEach((d, i) => {
    const x = pad.left + (d.x / maxX) * chartW;
    const y = pad.top + chartH - (d.y / maxY) * chartH;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.lineTo(pad.left + chartW, pad.top + chartH);
  ctx.lineTo(pad.left, pad.top + chartH);
  ctx.closePath();
  ctx.fillStyle = color + '22';
  ctx.fill();

  // Line
  ctx.beginPath();
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  data.forEach((d, i) => {
    const x = pad.left + (d.x / maxX) * chartW;
    const y = pad.top + chartH - (d.y / maxY) * chartH;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.stroke();

  // X labels
  const step = Math.ceil(data.length / 6);
  data.forEach((d, i) => {
    if (i % step !== 0) return;
    const x = pad.left + (d.x / maxX) * chartW;
    ctx.fillStyle = '#64748b'; ctx.font = '10px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(d.x + 's', x, H - pad.bottom + 14);
  });
}

// Generate session ID
function genSessionId() {
  return 'sess_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// Debounce
function debounce(fn, ms) {
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}
