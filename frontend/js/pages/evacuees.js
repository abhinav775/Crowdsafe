Pages.evacuees = async (el, building) => {
  el.innerHTML = `
    <div class="page-header flex items-center justify-between">
      <div><h2>Evacuee Configuration</h2><p>Define crowd composition for simulations</p></div>
      <button class="btn btn-primary" id="newConfigBtn">+ New Configuration</button>
    </div>
    ${!building ? '<div class="alert alert-warning">Select a building from the top bar first.</div>' : ''}
    <div id="configList"><div class="flex items-center gap-2"><div class="spinner"></div> Loading…</div></div>
    <div id="configModal" class="modal-overlay hidden"></div>
  `;

  if (!building) return;
  document.getElementById('newConfigBtn').addEventListener('click', () => showModal(null));
  await loadConfigs();

  async function loadConfigs() {
    try {
      const configs = await API.get(`/evacuees?building_id=${building.id}`);
      const container = document.getElementById('configList');
      if (configs.length === 0) {
        container.innerHTML = `<div class="card" style="text-align:center;padding:40px;">
          <div style="font-size:48px;margin-bottom:12px;">👥</div>
          <p class="text-muted">No evacuee configurations yet.</p>
          <button class="btn btn-primary mt-3" onclick="document.getElementById('newConfigBtn').click()">+ Create Configuration</button>
        </div>`; return;
      }
      container.innerHTML = `<div class="grid grid-3">${configs.map(c => configCard(c)).join('')}</div>`;
      configs.forEach(c => {
        document.getElementById(`editConfig_${c.id}`)?.addEventListener('click', () => showModal(c));
        document.getElementById(`delConfig_${c.id}`)?.addEventListener('click', () => deleteConfig(c));
      });
    } catch (e) { document.getElementById('configList').innerHTML = `<div class="alert alert-danger">${e.message}</div>`; }
  }

  function configCard(c) {
    return `<div class="card">
      <div style="font-weight:600;font-size:15px;margin-bottom:4px;">${c.name}</div>
      <div class="text-sm text-muted mb-3">Total: ${c.total_count} evacuees</div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        <div>
          <div class="flex justify-between text-sm mb-1"><span>Familiar</span><span>${c.familiar_pct}%</span></div>
          <div class="progress"><div class="progress-bar progress-accent" style="width:${c.familiar_pct}%"></div></div>
        </div>
        <div>
          <div class="flex justify-between text-sm mb-1"><span>Healthy</span><span>${c.healthy_pct}%</span></div>
          <div class="progress"><div class="progress-bar progress-success" style="width:${c.healthy_pct}%"></div></div>
        </div>
        <div>
          <div class="flex justify-between text-sm mb-1"><span>Sick/Slower</span><span>${c.sick_pct}%</span></div>
          <div class="progress"><div class="progress-bar" style="width:${c.sick_pct}%;background:var(--warning)"></div></div>
        </div>
        <div>
          <div class="flex justify-between text-sm mb-1"><span>Mobility Limited</span><span>${c.disabled_pct}%</span></div>
          <div class="progress"><div class="progress-bar progress-danger" style="width:${c.disabled_pct}%"></div></div>
        </div>
      </div>
      <div class="flex gap-2 mt-3">
        <button class="btn btn-ghost btn-sm" id="editConfig_${c.id}">✏️ Edit</button>
        <button class="btn btn-ghost btn-sm text-danger" id="delConfig_${c.id}">🗑️ Delete</button>
      </div>
    </div>`;
  }

  function showModal(c) {
    const isEdit = !!c;
    document.getElementById('configModal').innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <span class="modal-title">${isEdit ? 'Edit Configuration' : 'New Evacuee Configuration'}</span>
          <button class="btn btn-ghost btn-sm" id="closeConfigModal">✕</button>
        </div>
        <div class="modal-body">
          <div class="form-group"><label class="form-label">Configuration Name *</label>
            <input id="cName" class="form-control" value="${c?.name || ''}" placeholder="e.g. 500 Standard Mix"></div>
          <div class="form-group"><label class="form-label">Total Evacuees</label>
            <input id="cTotal" type="number" class="form-control" value="${c?.total_count || 300}" min="1" max="2000"></div>
          <div style="background:var(--surface2);border-radius:8px;padding:16px;margin-bottom:16px;">
            <div style="font-size:12px;font-weight:600;margin-bottom:12px;">Familiarity Distribution</div>
            <div class="form-group">
              <label class="form-label">Familiar with building: <span id="familiarVal">${c?.familiar_pct || 60}</span>%</label>
              <input type="range" id="cFamiliar" min="0" max="100" value="${c?.familiar_pct || 60}" oninput="document.getElementById('familiarVal').textContent=this.value;document.getElementById('unfamiliarVal').textContent=100-this.value;">
            </div>
            <div class="flex justify-between text-sm text-muted">
              <span>Unfamiliar: <span id="unfamiliarVal">${c?.unfamiliar_pct || 40}</span>%</span>
            </div>
          </div>
          <div style="background:var(--surface2);border-radius:8px;padding:16px;">
            <div style="font-size:12px;font-weight:600;margin-bottom:12px;">Health Distribution</div>
            <div class="form-group">
              <label class="form-label">Healthy: <span id="healthyVal">${c?.healthy_pct || 80}</span>%</label>
              <input type="range" id="cHealthy" min="0" max="100" value="${c?.healthy_pct || 80}" oninput="syncHealth(this,'healthy')">
            </div>
            <div class="form-group">
              <label class="form-label">Sick/Slower: <span id="sickVal">${c?.sick_pct || 10}</span>%</label>
              <input type="range" id="cSick" min="0" max="100" value="${c?.sick_pct || 10}" oninput="syncHealth(this,'sick')">
            </div>
            <div class="form-group">
              <label class="form-label">Mobility Limited: <span id="disabledVal">${c?.disabled_pct || 10}</span>%</label>
              <input type="range" id="cDisabled" min="0" max="100" value="${c?.disabled_pct || 10}" oninput="syncHealth(this,'disabled')">
            </div>
            <div id="healthWarning" class="text-sm text-warning hidden">⚠️ Health percentages should sum to 100%</div>
          </div>
          <div id="cError" class="alert alert-danger hidden mt-3"></div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-ghost" id="closeConfigModal2">Cancel</button>
          <button class="btn btn-primary" id="saveConfig">${isEdit ? 'Save' : 'Create'}</button>
        </div>
      </div>`;
    document.getElementById('configModal').classList.remove('hidden');
    ['closeConfigModal', 'closeConfigModal2'].forEach(id => document.getElementById(id)?.addEventListener('click', () => document.getElementById('configModal').classList.add('hidden')));

    window.syncHealth = (el, type) => {
      const h = parseInt(document.getElementById('cHealthy').value);
      const s = parseInt(document.getElementById('cSick').value);
      const d = parseInt(document.getElementById('cDisabled').value);
      document.getElementById('healthyVal').textContent = h;
      document.getElementById('sickVal').textContent = s;
      document.getElementById('disabledVal').textContent = d;
      const warn = document.getElementById('healthWarning');
      if (h + s + d !== 100) warn.classList.remove('hidden'); else warn.classList.add('hidden');
    };

    document.getElementById('saveConfig').addEventListener('click', async () => {
      const name = document.getElementById('cName').value.trim();
      if (!name) { document.getElementById('cError').textContent = 'Name required'; document.getElementById('cError').classList.remove('hidden'); return; }
      const familiar_pct = parseInt(document.getElementById('cFamiliar').value);
      const healthy_pct = parseInt(document.getElementById('cHealthy').value);
      const sick_pct = parseInt(document.getElementById('cSick').value);
      const disabled_pct = parseInt(document.getElementById('cDisabled').value);
      try {
        const payload = { building_id: building.id, name, total_count: parseInt(document.getElementById('cTotal').value), familiar_pct, unfamiliar_pct: 100 - familiar_pct, healthy_pct, sick_pct, disabled_pct };
        if (isEdit) await API.del(`/evacuees/${c.id}`).catch(() => {});
        await API.post('/evacuees', payload);
        document.getElementById('configModal').classList.add('hidden');
        await loadConfigs(); Toast.show(isEdit ? 'Configuration updated' : 'Configuration created', 'success');
      } catch (e) { document.getElementById('cError').textContent = e.message; document.getElementById('cError').classList.remove('hidden'); }
    });
  }

  async function deleteConfig(c) {
    if (!confirm(`Delete "${c.name}"?`)) return;
    try { await API.del(`/evacuees/${c.id}`); await loadConfigs(); Toast.show('Deleted', 'success'); }
    catch (e) { Toast.show(e.message, 'danger'); }
  }
};

window.Pages = Pages;
