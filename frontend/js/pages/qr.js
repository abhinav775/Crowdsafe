Pages.qr = async (el, building) => {
  el.innerHTML = `
    <div class="page-header"><h2>QR Access</h2><p>Generate QR codes for attendee emergency information</p></div>
    ${!building ? '<div class="alert alert-warning">Select a building first.</div>' : '<div id="qrContent"><div class="flex items-center gap-2"><div class="spinner"></div> Loading…</div></div>'}
  `;
  if (!building) return;

  try {
    const qrData = await API.get(`/qr/${building.id}`);
    let status = { is_active: 0, emergency_type: 'none', blocked_exits: [], safe_exits: [], alert_message: '' };
    try { status = await API.get(`/emergency/${building.id}`); } catch {}

    const exits = (building.layout?.exits || []);

    document.getElementById('qrContent').innerHTML = `
      <div class="grid grid-2 gap-4">
        <div class="card">
          <div class="card-header"><span class="card-title">QR Code</span></div>
          <div style="text-align:center;padding:20px;">
            <img src="${qrData.qr}" alt="QR Code" style="border-radius:8px;max-width:250px;">
            <div class="text-sm text-muted mt-3">Scan to view emergency information</div>
            <div style="font-size:11px;color:var(--text3);margin-top:6px;word-break:break-all;">${qrData.url}</div>
            <div style="display:flex;gap:8px;justify-content:center;margin-top:12px;">
              <a href="${qrData.url}" target="_blank" class="btn btn-ghost btn-sm">🔗 Open Page</a>
              <a href="${qrData.qr}" download="crowdsafe-qr.png" class="btn btn-primary btn-sm">⬇ Download QR</a>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><span class="card-title">Page Preview</span></div>
          <div style="background:var(--surface2);border-radius:8px;padding:16px;font-size:13px;">
            <div style="text-align:center;margin-bottom:16px;">
              <div style="font-size:24px;margin-bottom:4px;">🛡️</div>
              <div style="font-weight:700;font-size:16px;">CROWD SAFE</div>
              <div style="color:var(--text2);font-size:12px;">${building.name}</div>
            </div>
            <div style="padding:10px;border-radius:8px;margin-bottom:12px;${status.is_active ? 'background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);' : 'background:rgba(34,197,94,0.1);border:1px solid rgba(34,197,94,0.3);'}">
              <div style="font-weight:600;">${status.is_active ? '🚨 EMERGENCY ACTIVE' : '✅ NO EMERGENCY'}</div>
              ${status.is_active ? `<div style="font-size:12px;margin-top:4px;">${status.emergency_type?.toUpperCase()}</div>` : ''}
            </div>
            <div style="margin-bottom:12px;">
              <div style="font-weight:600;margin-bottom:8px;">Exit Status:</div>
              ${exits.map(ex => {
                const blocked = (status.blocked_exits || []).includes(ex.id);
                return `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);">
                  <span>${ex.name || ex.id}</span>
                  <span style="color:${blocked ? '#ef4444' : '#22c55e'};font-weight:600;">${blocked ? '🔴 BLOCKED' : '🟢 SAFE'}</span>
                </div>`;
              }).join('')}
            </div>
            ${status.alert_message ? `<div style="padding:10px;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.3);border-radius:6px;font-size:12px;">⚠️ ${status.alert_message}</div>` : ''}
            <div style="margin-top:12px;font-size:11px;color:var(--text3);text-align:center;">Follow official evacuation instructions</div>
          </div>
        </div>
      </div>
      <div class="alert alert-info mt-4">
        ℹ️ The QR code links to a public page that does not require login. Attendees can scan it to view current emergency status and exit information. This system does not track user locations.
      </div>
    `;
  } catch (e) {
    document.getElementById('qrContent').innerHTML = `<div class="alert alert-danger">${e.message}</div>`;
  }
};

window.Pages = Pages;
