Pages.scenarios = async (el, building) => {
  el.innerHTML = `
    <div class="page-header flex items-center justify-between">
      <div><h2>Scenarios</h2><p>Create and manage evacuation scenarios</p></div>
      <button class="btn btn-primary" id="newScenBtn">+ New Scenario</button>
    </div>
    ${!building ? '<div class="alert alert-warning">Select a building first.</div>' : ''}
    <div id="scenList"><div class="flex items-center gap-2"><div class="spinner"></div> Loading…</div></div>
    <div id="scenModal" class="modal-overlay hidden"></div>
  `;

  if (!building) return;
  document.getElementById('newScenBtn').addEventListener('click', () => showModal(null));
  await loadScenarios();

  async function loadScenarios() {
    try {
      const [scenarios, configs] = await Promise.all([
        API.get(`/scenarios?building_id=${building.id}`),
        API.get(`/evacuees?building_id=${building.id}`)
      ]);
      const container = document.getElementById('scenList');
      if (scenarios.length === 0) {
        container.innerHTML = `<div class="card" style="text-align:center;padding:40px;">
          <div style="font-size:48px;margin-bottom:12px;">⚙️</div>
          <p class="text-muted">No scenarios yet. Create your first scenario.</p>
          <button class="btn btn-primary mt-3" onclick="document.getElementById('newScenBtn').click()">+ Create Scenario</button>
        </div>`; return;
      }
      container.innerHTML = `<div class="grid grid-3">${scenarios.map(s => scenCard(s)).join('')}</div>`;
      scenarios.forEach(s => {
        document.getElementById(`runScen_${s.id}`)?.addEventListener('click', () => { App.navigate('simulate'); setTimeout(() => { const sel = document.getElementById('simScenSelect'); if (sel) { sel.value = s.id; sel.dispatchEvent(new Event('change')); } }, 300); });
        document.getElementById(`delScen_${s.id}`)?.addEventListener('click', () => deleteScenario(s));
      });
    } catch (e) { document.getElementById('scenList').innerHTML = `<div class="alert alert-danger">${e.message}</div>`; }
  }

  function hazardBadge(type) {
    const map = { none: ['badge-success', '✅ Normal'], fire: ['badge-danger', '🔥 Fire'], smoke: ['badge-warning', '💨 Smoke'], 'fire+smoke': ['badge-orange', '🔥💨 Fire+Smoke'], custom: ['badge-info', '⚙️ Custom'] };
    const [cls, label] = map[type] || ['badge-info', type];
    return `<span class="badge ${cls}">${label}</span>`;
  }

  function scenCard(s) {
    const blocked = s.blocked_exits || [];
    return `<div class="card">
      <div style="font-weight:600;font-size:15px;margin-bottom:6px;">${s.name}</div>
      <div class="flex gap-2 mb-3" style="flex-wrap:wrap;">
        ${hazardBadge(s.hazard_type)}
        ${blocked.length > 0 ? `<span class="badge badge-danger">🚫 ${blocked.length} exit(s) blocked</span>` : ''}
      </div>
      <div class="text-sm text-muted mb-1">Building: ${s.building_name}</div>
      <div class="text-sm text-muted mb-3">Created: ${new Date(s.created_at).toLocaleDateString()}</div>
      <div class="flex gap-2">
        <button class="btn btn-success btn-sm" id="runScen_${s.id}">▶ Run</button>
        <button class="btn btn-ghost btn-sm text-danger" id="delScen_${s.id}">🗑️</button>
      </div>
    </div>`;
  }

  async function showModal(s) {
    const configs = await API.get(`/evacuees?building_id=${building.id}`);
    const layout = building.layout || {};
    const exits = layout.exits || [];
    const zones = layout.zones || [];

    document.getElementById('scenModal').innerHTML = `
      <div class="modal" style="max-width:600px;">
        <div class="modal-header">
          <span class="modal-title">New Scenario</span>
          <button class="btn btn-ghost btn-sm" id="closeScenModal">✕</button>
        </div>
        <div class="modal-body">
          <div class="form-group"><label class="form-label">Scenario Name *</label>
            <input id="sName" class="form-control" placeholder="e.g. Exit B Blocked + Smoke"></div>
          <div class="form-group"><label class="form-label">Evacuee Configuration</label>
            <select id="sConfig" class="form-control">
              <option value="">Use latest config</option>
              ${configs.map(c => `<option value="${c.id}">${c.name} (${c.total_count} people)</option>`).join('')}
            </select></div>
          <div class="form-group"><label class="form-label">Hazard Type</label>
            <select id="sHazard" class="form-control">
              <option value="none">✅ Normal – No hazard</option>
              <option value="fire">🔥 Fire</option>
              <option value="smoke">💨 Smoke</option>
              <option value="fire+smoke">🔥💨 Fire + Smoke</option>
              <option value="custom">⚙️ Custom</option>
            </select></div>
          <div id="hazardZoneSection" class="form-group hidden">
            <label class="form-label">Hazard Zones (select affected zones)</label>
            <div id="zoneCheckboxes" style="display:flex;flex-direction:column;gap:6px;">
              ${zones.map(z => `<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
                <input type="checkbox" class="zone-check" value='${JSON.stringify(z)}'> ${z.name || z.id}
              </label>`).join('') || '<span class="text-muted text-sm">No zones defined in layout</span>'}
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Blocked Exits</label>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${exits.map(ex => `<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
                <input type="checkbox" class="exit-check" value="${ex.id}"> ${ex.name || ex.id}
              </label>`).join('') || '<span class="text-muted text-sm">No exits defined in layout</span>'}
            </div>
          </div>
          <div id="sError" class="alert alert-danger hidden"></div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-ghost" id="closeScenModal2">Cancel</button>
          <button class="btn btn-primary" id="saveScen">Create Scenario</button>
        </div>
      </div>`;
    document.getElementById('scenModal').classList.remove('hidden');
    ['closeScenModal', 'closeScenModal2'].forEach(id => document.getElementById(id)?.addEventListener('click', () => document.getElementById('scenModal').classList.add('hidden')));

    document.getElementById('sHazard').addEventListener('change', (e) => {
      const sec = document.getElementById('hazardZoneSection');
      e.target.value !== 'none' ? sec.classList.remove('hidden') : sec.classList.add('hidden');
    });

    document.getElementById('saveScen').addEventListener('click', async () => {
      const name = document.getElementById('sName').value.trim();
      if (!name) { document.getElementById('sError').textContent = 'Name required'; document.getElementById('sError').classList.remove('hidden'); return; }
      const hazard_type = document.getElementById('sHazard').value;
      const blocked_exits = [...document.querySelectorAll('.exit-check:checked')].map(c => c.value);
      const hazard_locations = [...document.querySelectorAll('.zone-check:checked')].map(c => JSON.parse(c.value));
      const evacuee_config_id = document.getElementById('sConfig').value || null;
      try {
        await API.post('/scenarios', { building_id: building.id, evacuee_config_id, name, hazard_type, hazard_locations, blocked_exits });
        document.getElementById('scenModal').classList.add('hidden');
        await loadScenarios(); Toast.show('Scenario created', 'success');
      } catch (e) { document.getElementById('sError').textContent = e.message; document.getElementById('sError').classList.remove('hidden'); }
    });
  }

  async function deleteScenario(s) {
    if (!confirm(`Delete "${s.name}"?`)) return;
    try { await API.del(`/scenarios/${s.id}`); await loadScenarios(); Toast.show('Deleted', 'success'); }
    catch (e) { Toast.show(e.message, 'danger'); }
  }
};

window.Pages = Pages;
