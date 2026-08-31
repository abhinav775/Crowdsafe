Pages.buildings = async (el, building, buildings) => {
  el.innerHTML = `
    <div class="page-header flex items-center justify-between">
      <div><h2>Buildings</h2><p>Manage building layouts and floor plans</p></div>
      <button class="btn btn-primary" id="newBuildingBtn">+ New Building</button>
    </div>
    <div id="buildingList"><div class="flex items-center gap-2"><div class="spinner"></div> Loading…</div></div>
    <div id="buildingModal" class="modal-overlay hidden"></div>
    <div id="editorModal" class="modal-overlay hidden"></div>
  `;

  document.getElementById('newBuildingBtn').addEventListener('click', () => showBuildingModal(null));
  await loadBuildings();

  async function loadBuildings() {
    try {
      const list = await API.get('/buildings');
      const container = document.getElementById('buildingList');
      if (list.length === 0) {
        container.innerHTML = `<div class="card" style="text-align:center;padding:40px;">
          <div style="font-size:48px;margin-bottom:12px;">🏢</div>
          <p class="text-muted">No buildings yet. Create your first building to get started.</p>
          <button class="btn btn-primary mt-3" onclick="document.getElementById('newBuildingBtn').click()">+ Create Building</button>
        </div>`;
        return;
      }
      container.innerHTML = `<div class="grid grid-3">${list.map(b => buildingCard(b)).join('')}</div>`;
      list.forEach(b => {
        document.getElementById(`edit_${b.id}`)?.addEventListener('click', () => showBuildingModal(b));
        document.getElementById(`editor_${b.id}`)?.addEventListener('click', () => showLayoutEditor(b));
        document.getElementById(`del_${b.id}`)?.addEventListener('click', () => deleteBuilding(b));
      });
    } catch (e) { document.getElementById('buildingList').innerHTML = `<div class="alert alert-danger">${e.message}</div>`; }
  }

  function buildingCard(b) {
    const layout = b.layout || {};
    const exits = (layout.exits || []).length;
    const zones = (layout.zones || []).length;
    // Mini canvas preview
    const previewId = `preview_${b.id}`;
    setTimeout(() => drawMiniPreview(previewId, layout), 50);
    return `<div class="card">
      <div style="background:#0a0c14;border-radius:8px;height:120px;overflow:hidden;margin-bottom:14px;position:relative;">
        <canvas id="${previewId}" style="width:100%;height:100%;"></canvas>
      </div>
      <div style="font-weight:600;margin-bottom:4px;">${b.name}</div>
      <div class="text-sm text-muted mb-3">${b.description || 'No description'}</div>
      <div class="flex gap-2 mb-3">
        <span class="badge badge-info">${exits} exits</span>
        <span class="badge badge-info">${zones} zones</span>
        <span class="badge badge-info">${layout.width || 0}×${layout.height || 0}</span>
      </div>
      <div class="flex gap-2">
        <button class="btn btn-ghost btn-sm" id="editor_${b.id}">🗺️ Layout</button>
        <button class="btn btn-ghost btn-sm" id="edit_${b.id}">✏️ Edit</button>
        <button class="btn btn-ghost btn-sm text-danger" id="del_${b.id}">🗑️</button>
      </div>
    </div>`;
  }

  function drawMiniPreview(canvasId, layout) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const W = canvas.offsetWidth || 240, H = canvas.offsetHeight || 120;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const scale = Math.min(W / (layout.width || 800), H / (layout.height || 600)) * 0.9;
    const offX = (W - (layout.width || 800) * scale) / 2;
    const offY = (H - (layout.height || 600) * scale) / 2;
    ctx.fillStyle = '#0a0c14'; ctx.fillRect(0, 0, W, H);
    (layout.zones || []).forEach(z => {
      ctx.fillStyle = 'rgba(79,110,247,0.1)';
      ctx.fillRect(offX + z.x * scale, offY + z.y * scale, z.w * scale, z.h * scale);
    });
    (layout.walls || []).forEach(w => {
      ctx.fillStyle = '#374151';
      ctx.fillRect(offX + w.x * scale, offY + w.y * scale, w.w * scale, w.h * scale);
    });
    (layout.exits || []).forEach(ex => {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.arc(offX + ex.x * scale, offY + ex.y * scale, 4, 0, Math.PI * 2); ctx.fill();
    });
  }

  function showBuildingModal(b) {
    const isEdit = !!b;
    const layout = b?.layout || { width: 800, height: 600, walls: [], exits: [], zones: [] };
    document.getElementById('buildingModal').innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <span class="modal-title">${isEdit ? 'Edit Building' : 'New Building'}</span>
          <button class="btn btn-ghost btn-sm" id="closeModal">✕</button>
        </div>
        <div class="modal-body">
          <div class="form-group"><label class="form-label">Building Name *</label>
            <input id="bName" class="form-control" value="${b?.name || ''}" placeholder="e.g. City Auditorium"></div>
          <div class="form-group"><label class="form-label">Description</label>
            <input id="bDesc" class="form-control" value="${b?.description || ''}" placeholder="Optional description"></div>
          <div class="grid grid-2">
            <div class="form-group"><label class="form-label">Width (px)</label>
              <input id="bW" type="number" class="form-control" value="${layout.width || 800}"></div>
            <div class="form-group"><label class="form-label">Height (px)</label>
              <input id="bH" type="number" class="form-control" value="${layout.height || 600}"></div>
          </div>
          <div id="bError" class="alert alert-danger hidden"></div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-ghost" id="closeModal2">Cancel</button>
          <button class="btn btn-primary" id="saveBuilding">${isEdit ? 'Save Changes' : 'Create Building'}</button>
        </div>
      </div>`;
    document.getElementById('buildingModal').classList.remove('hidden');
    document.getElementById('closeModal').addEventListener('click', closeModal);
    document.getElementById('closeModal2').addEventListener('click', closeModal);
    document.getElementById('saveBuilding').addEventListener('click', async () => {
      const name = document.getElementById('bName').value.trim();
      if (!name) { document.getElementById('bError').textContent = 'Name required'; document.getElementById('bError').classList.remove('hidden'); return; }
      const w = parseInt(document.getElementById('bW').value) || 800;
      const h = parseInt(document.getElementById('bH').value) || 600;
      const newLayout = isEdit ? { ...layout, width: w, height: h } : { width: w, height: h, walls: [], exits: [], zones: [] };
      try {
        if (isEdit) await API.put(`/buildings/${b.id}`, { name, description: document.getElementById('bDesc').value, layout: JSON.stringify(newLayout) });
        else await API.post('/buildings', { name, description: document.getElementById('bDesc').value, layout: JSON.stringify(newLayout) });
        closeModal(); await loadBuildings(); App.refreshBuildings(); Toast.show(isEdit ? 'Building updated' : 'Building created', 'success');
      } catch (e) { document.getElementById('bError').textContent = e.message; document.getElementById('bError').classList.remove('hidden'); }
    });
  }

  function showLayoutEditor(b) {
    const layout = b.layout || { width: 800, height: 600, walls: [], exits: [], zones: [] };
    document.getElementById('editorModal').innerHTML = `
      <div class="modal" style="max-width:900px;width:95vw;">
        <div class="modal-header">
          <span class="modal-title">Layout Editor – ${b.name}</span>
          <button class="btn btn-ghost btn-sm" id="closeEditor">✕</button>
        </div>
        <div class="modal-body" style="padding:16px;">
          <div class="flex gap-3 mb-3" style="flex-wrap:wrap;">
            <button class="btn btn-ghost btn-sm tool-btn active" data-tool="wall">🧱 Wall</button>
            <button class="btn btn-ghost btn-sm tool-btn" data-tool="exit">🚪 Exit</button>
            <button class="btn btn-ghost btn-sm tool-btn" data-tool="zone">📍 Zone</button>
            <button class="btn btn-ghost btn-sm tool-btn" data-tool="erase">🗑️ Erase</button>
            <span style="flex:1;"></span>
            <button class="btn btn-ghost btn-sm" id="clearLayout">Clear All</button>
            <button class="btn btn-primary btn-sm" id="saveLayout">💾 Save Layout</button>
          </div>
          <div style="display:flex;gap:12px;">
            <div class="canvas-container" style="flex:1;overflow:auto;">
              <canvas id="layoutCanvas" width="${layout.width}" height="${layout.height}" style="cursor:crosshair;"></canvas>
            </div>
            <div style="width:200px;flex-shrink:0;">
              <div class="card" style="padding:12px;">
                <div style="font-size:12px;font-weight:600;margin-bottom:8px;">Elements</div>
                <div class="text-sm text-muted mb-1">Walls: <span id="wallCount">${(layout.walls||[]).length}</span></div>
                <div class="text-sm text-muted mb-1">Exits: <span id="exitCount">${(layout.exits||[]).length}</span></div>
                <div class="text-sm text-muted mb-3">Zones: <span id="zoneCount">${(layout.zones||[]).length}</span></div>
                <div style="font-size:11px;color:var(--text3);line-height:1.6;">
                  <b>Wall:</b> Click & drag to draw<br>
                  <b>Exit:</b> Click to place<br>
                  <b>Zone:</b> Click & drag to define<br>
                  <b>Erase:</b> Click element to remove
                </div>
                <div style="margin-top:12px;">
                  <div style="font-size:12px;font-weight:600;margin-bottom:6px;">Exit Name</div>
                  <input id="exitName" class="form-control" placeholder="e.g. Exit A" style="font-size:12px;">
                </div>
                <div style="margin-top:8px;">
                  <div style="font-size:12px;font-weight:600;margin-bottom:6px;">Zone Name</div>
                  <input id="zoneName" class="form-control" placeholder="e.g. Zone 1" style="font-size:12px;">
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>`;
    document.getElementById('editorModal').classList.remove('hidden');
    document.getElementById('closeEditor').addEventListener('click', () => { document.getElementById('editorModal').classList.add('hidden'); });

    // Layout editor logic
    const canvas = document.getElementById('layoutCanvas');
    const ctx = canvas.getContext('2d');
    let currentLayout = JSON.parse(JSON.stringify(layout));
    let tool = 'wall';
    let drawing = false, startX = 0, startY = 0;

    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        tool = btn.dataset.tool;
        document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    function getPos(e) {
      const rect = canvas.getBoundingClientRect();
      return { x: Math.round(e.clientX - rect.left), y: Math.round(e.clientY - rect.top) };
    }

    function redraw(previewRect = null) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0a0c14'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      // Grid
      ctx.strokeStyle = '#1a1d27'; ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
      for (let y = 0; y < canvas.height; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }
      // Zones
      (currentLayout.zones || []).forEach(z => {
        ctx.fillStyle = 'rgba(79,110,247,0.1)'; ctx.strokeStyle = '#4f6ef7'; ctx.lineWidth = 1;
        ctx.fillRect(z.x, z.y, z.w, z.h); ctx.strokeRect(z.x, z.y, z.w, z.h);
        ctx.fillStyle = '#4f6ef7'; ctx.font = '11px Inter,sans-serif'; ctx.fillText(z.name || z.id, z.x + 4, z.y + 14);
      });
      // Walls
      (currentLayout.walls || []).forEach(w => {
        ctx.fillStyle = '#4a5568'; ctx.fillRect(w.x, w.y, w.w, w.h);
      });
      // Exits
      (currentLayout.exits || []).forEach(ex => {
        ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(ex.x, ex.y, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 9px Inter,sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(ex.name || 'E', ex.x, ex.y + 3); ctx.textAlign = 'left';
      });
      // Preview
      if (previewRect) {
        ctx.strokeStyle = tool === 'wall' ? '#f59e0b' : tool === 'zone' ? '#4f6ef7' : '#22c55e';
        ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
        ctx.strokeRect(previewRect.x, previewRect.y, previewRect.w, previewRect.h);
        ctx.setLineDash([]);
      }
      document.getElementById('wallCount').textContent = (currentLayout.walls || []).length;
      document.getElementById('exitCount').textContent = (currentLayout.exits || []).length;
      document.getElementById('zoneCount').textContent = (currentLayout.zones || []).length;
    }

    canvas.addEventListener('mousedown', (e) => {
      const pos = getPos(e);
      if (tool === 'erase') {
        currentLayout.walls = (currentLayout.walls || []).filter(w => !(pos.x >= w.x && pos.x <= w.x + w.w && pos.y >= w.y && pos.y <= w.y + w.h));
        currentLayout.exits = (currentLayout.exits || []).filter(ex => Math.hypot(ex.x - pos.x, ex.y - pos.y) > 12);
        currentLayout.zones = (currentLayout.zones || []).filter(z => !(pos.x >= z.x && pos.x <= z.x + z.w && pos.y >= z.y && pos.y <= z.y + z.h));
        redraw(); return;
      }
      if (tool === 'exit') {
        const name = document.getElementById('exitName').value.trim() || `Exit ${String.fromCharCode(65 + (currentLayout.exits || []).length)}`;
        const id = 'exit_' + name.toLowerCase().replace(/\s+/g, '_');
        currentLayout.exits = currentLayout.exits || [];
        currentLayout.exits.push({ id, name, x: pos.x, y: pos.y });
        redraw(); return;
      }
      drawing = true; startX = pos.x; startY = pos.y;
    });

    canvas.addEventListener('mousemove', (e) => {
      if (!drawing) return;
      const pos = getPos(e);
      redraw({ x: Math.min(startX, pos.x), y: Math.min(startY, pos.y), w: Math.abs(pos.x - startX), h: Math.abs(pos.y - startY) });
    });

    canvas.addEventListener('mouseup', (e) => {
      if (!drawing) return;
      drawing = false;
      const pos = getPos(e);
      const x = Math.min(startX, pos.x), y = Math.min(startY, pos.y);
      const w = Math.abs(pos.x - startX), h = Math.abs(pos.y - startY);
      if (w < 4 && h < 4) { redraw(); return; }
      if (tool === 'wall') {
        currentLayout.walls = currentLayout.walls || [];
        currentLayout.walls.push({ x, y, w: Math.max(w, 4), h: Math.max(h, 4) });
      } else if (tool === 'zone') {
        const name = document.getElementById('zoneName').value.trim() || `Zone ${(currentLayout.zones || []).length + 1}`;
        const id = 'zone_' + name.toLowerCase().replace(/\s+/g, '_');
        currentLayout.zones = currentLayout.zones || [];
        currentLayout.zones.push({ id, name, x, y, w, h });
      }
      redraw();
    });

    document.getElementById('clearLayout').addEventListener('click', () => {
      currentLayout = { ...currentLayout, walls: [], exits: [], zones: [] }; redraw();
    });

    document.getElementById('saveLayout').addEventListener('click', async () => {
      try {
        await API.put(`/buildings/${b.id}`, { name: b.name, description: b.description, layout: JSON.stringify(currentLayout) });
        Toast.show('Layout saved', 'success');
        document.getElementById('editorModal').classList.add('hidden');
        await loadBuildings(); App.refreshBuildings();
      } catch (e) { Toast.show(e.message, 'danger'); }
    });

    redraw();
  }

  async function deleteBuilding(b) {
    if (!confirm(`Delete "${b.name}"? This cannot be undone.`)) return;
    try { await API.del(`/buildings/${b.id}`); await loadBuildings(); App.refreshBuildings(); Toast.show('Building deleted', 'success'); }
    catch (e) { Toast.show(e.message, 'danger'); }
  }

  function closeModal() { document.getElementById('buildingModal').classList.add('hidden'); }
};

window.Pages = Pages;
