Pages.emergency = async (el, building) => {
  el.innerHTML = `
    <div class="page-header"><h2>Emergency Control</h2><p>Manage live emergency status and exit conditions</p></div>
    ${!building ? '<div class="alert alert-warning">Select a building first.</div>' : '<div id="emergencyContent"><div class="flex items-center gap-2"><div class="spinner"></div> Loading…</div></div>'}
  `;
  if (!building) return;

  const layout = building.layout || {};
  const exits = layout.exits || [];

  async function load() {
    let status = { is_active: 0, emergency_type: 'none', blocked_exits: [], safe_exits: exits.map(e => e.id), hazard_zones: [], alert_message: '' };
    try { status = await API.get(`/emergency/${building.id}`); } catch {}

    document.getElementById('emergencyContent').innerHTML = `
      <div class="grid grid-2 gap-4">
        <div>
          <div class="card mb-4">
            <div class="card-header">
              <span class="card-title">Emergency Status</span>
              <span class="badge ${status.is_active ? 'badge-danger' : 'badge-success'}">${status.is_active ? '🚨 ACTIVE' : '✅ NORMAL'}</span>
            </div>
            <div class="form-group">
              <label class="form-label">Emergency Active</label>
              <div style="display:flex;gap:10px;">
                <button class="btn ${status.is_active ? 'btn-danger' : 'btn-ghost'}" id="emActiveBtn" onclick="toggleActive(true)">🚨 ACTIVATE</button>
                <button class="btn ${!status.is_active ? 'btn-success' : 'btn-ghost'}" id="emInactiveBtn" onclick="toggleActive(false)">✅ DEACTIVATE</button>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Emergency Type</label>
              <select id="emType" class="form-control">
                <option value="none" ${status.emergency_type === 'none' ? 'selected' : ''}>None</option>
                <option value="fire" ${status.emergency_type === 'fire' ? 'selected' : ''}>🔥 Fire</option>
                <option value="smoke" ${status.emergency_type === 'smoke' ? 'selected' : ''}>💨 Smoke</option>
                <option value="fire+smoke" ${status.emergency_type === 'fire+smoke' ? 'selected' : ''}>🔥💨 Fire + Smoke</option>
                <option value="evacuation" ${status.emergency_type === 'evacuation' ? 'selected' : ''}>🚶 General Evacuation</option>
                <option value="lockdown" ${status.emergency_type === 'lockdown' ? 'selected' : ''}>🔒 Lockdown</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Alert Message</label>
              <textarea id="emMessage" class="form-control" rows="3" placeholder="e.g. Smoke detected near Zone 3. Please evacuate immediately.">${status.alert_message || ''}</textarea>
            </div>
          </div>

          <div class="card">
            <div class="card-header"><span class="card-title">Exit Status</span></div>
            <div id="exitControls" style="display:flex;flex-direction:column;gap:10px;">
              ${exits.map(ex => {
                const isBlocked = (status.blocked_exits || []).includes(ex.id);
                return `<div class="flex items-center justify-between" style="padding:10px;background:var(--surface2);border-radius:8px;">
                  <span style="font-weight:500;">${ex.name || ex.id}</span>
                  <div style="display:flex;gap:8px;">
                    <button class="btn btn-sm ${!isBlocked ? 'btn-success' : 'btn-ghost'}" onclick="setExit('${ex.id}', false)" id="safe_${ex.id}">🟢 Safe</button>
                    <button class="btn btn-sm ${isBlocked ? 'btn-danger' : 'btn-ghost'}" onclick="setExit('${ex.id}', true)" id="blocked_${ex.id}">🔴 Blocked</button>
                  </div>
                </div>`;
              }).join('') || '<p class="text-muted text-sm">No exits defined in layout</p>'}
            </div>
          </div>
        </div>

        <div>
          <div class="card mb-4">
            <div class="card-header"><span class="card-title">Hazard Zones</span></div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${(layout.zones || []).map(z => {
                const isHazard = (status.hazard_zones || []).includes(z.id);
                return `<label style="display:flex;align-items:center;gap:10px;padding:8px;background:var(--surface2);border-radius:8px;cursor:pointer;">
                  <input type="checkbox" class="hazard-zone-check" value="${z.id}" ${isHazard ? 'checked' : ''}>
                  <span>${z.name || z.id}</span>
                  ${isHazard ? '<span class="badge badge-warning">⚠️ Hazard</span>' : ''}
                </label>`;
              }).join('') || '<p class="text-muted text-sm">No zones defined</p>'}
            </div>
          </div>

          <div class="card mb-4">
            <button class="btn btn-primary w-full btn-lg" id="updateEmBtn">🔄 Update Emergency Status</button>
            <div id="emFeedback" class="hidden mt-3"></div>
          </div>

          <div class="card" id="aiAnalysisCard" style="${status.is_active ? '' : 'display:none;'}">
            <div class="card-header"><span class="card-title">🤖 AI Emergency Analysis</span></div>
            <div id="aiAnalysis"><div class="flex items-center gap-2"><div class="spinner"></div> Analyzing…</div></div>
          </div>
        </div>
      </div>
    `;

    let isActive = !!status.is_active;
    window.toggleActive = (val) => {
      isActive = val;
      document.getElementById('emActiveBtn').className = `btn ${val ? 'btn-danger' : 'btn-ghost'}`;
      document.getElementById('emInactiveBtn').className = `btn ${!val ? 'btn-success' : 'btn-ghost'}`;
    };

    const exitStates = {};
    exits.forEach(ex => { exitStates[ex.id] = (status.blocked_exits || []).includes(ex.id); });
    window.setExit = (id, blocked) => {
      exitStates[id] = blocked;
      document.getElementById(`safe_${id}`).className = `btn btn-sm ${!blocked ? 'btn-success' : 'btn-ghost'}`;
      document.getElementById(`blocked_${id}`).className = `btn btn-sm ${blocked ? 'btn-danger' : 'btn-ghost'}`;
    };

    document.getElementById('updateEmBtn').addEventListener('click', async () => {
      const blocked_exits = Object.entries(exitStates).filter(([, v]) => v).map(([k]) => k);
      const safe_exits = Object.entries(exitStates).filter(([, v]) => !v).map(([k]) => k);
      const hazard_zones = [...document.querySelectorAll('.hazard-zone-check:checked')].map(c => c.value);
      const payload = {
        emergency_type: document.getElementById('emType').value,
        is_active: isActive,
        blocked_exits, safe_exits, hazard_zones,
        alert_message: document.getElementById('emMessage').value
      };
      try {
        await API.post(`/emergency/${building.id}`, payload);
        const fb = document.getElementById('emFeedback');
        fb.innerHTML = '<div class="alert alert-success">✅ Emergency status updated. Dashboard and QR page refreshed.</div>';
        fb.classList.remove('hidden');
        setTimeout(() => fb.classList.add('hidden'), 4000);

        if (isActive) {
          document.getElementById('aiAnalysisCard').style.display = '';
          triggerAIAnalysis(payload, building.id);
        }
        Toast.show('Emergency status updated', 'success');
      } catch (e) { Toast.show(e.message, 'danger'); }
    });

    if (status.is_active) triggerAIAnalysis(status, building.id);
  }

  async function triggerAIAnalysis(status, buildingId) {
    const container = document.getElementById('aiAnalysis');
    if (!container) return;
    container.innerHTML = '<div class="flex items-center gap-2"><div class="spinner"></div> Analyzing emergency with AI…</div>';
    const blocked = (status.blocked_exits || []).join(', ') || 'none';
    const hazards = (status.hazard_zones || []).join(', ') || 'none';
    const question = `Emergency analysis: Type=${status.emergency_type}, Blocked exits=${blocked}, Hazard zones=${hazards}. What are the risks and recommendations based on previous simulations?`;
    try {
      const res = await API.post('/ai/chat', {
        messages: [{ role: 'user', content: question }],
        building_id: buildingId,
        session_id: 'emergency_' + buildingId
      });
      container.innerHTML = `<div style="font-size:13px;line-height:1.7;white-space:pre-wrap;">${res.reply}</div>`;
    } catch (e) {
      container.innerHTML = `<div class="text-muted text-sm">AI analysis unavailable: ${e.message}</div>`;
    }
  }

  await load();
};

window.Pages = Pages;
