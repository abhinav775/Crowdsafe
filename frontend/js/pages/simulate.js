Pages.simulate = async (el, building) => {
  el.innerHTML = `
    <div class="page-header"><h2>Run Simulation</h2><p>Select a scenario and run the evacuation simulation</p></div>
    ${!building ? '<div class="alert alert-warning">Select a building first.</div>' : '<div id="simContent"></div>'}
  `;
  if (!building) return;

  const scenarios = await API.get(`/scenarios?building_id=${building.id}`);
  const layout = building.layout || {};

  document.getElementById('simContent').innerHTML = `
    <div class="grid grid-2 gap-4">
      <div>
        <div class="card mb-3">
          <div class="card-header"><span class="card-title">Scenario Selection</span></div>
          <div class="form-group">
            <label class="form-label">Select Scenario</label>
            <select id="simScenSelect" class="form-control">
              <option value="">Choose a scenario…</option>
              ${scenarios.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
            </select>
          </div>
          <div id="scenInfo" class="hidden" style="background:var(--surface2);border-radius:8px;padding:12px;margin-bottom:12px;font-size:13px;"></div>
          <button class="btn btn-success btn-lg w-full" id="runSimBtn" disabled>▶ Run Simulation</button>
          <div id="simProgress" class="hidden mt-3">
            <div class="flex items-center gap-2 mb-2"><div class="spinner"></div><span id="simStatus">Running simulation…</span></div>
            <div class="progress"><div class="progress-bar progress-accent" id="simProgressBar" style="width:0%"></div></div>
          </div>
        </div>
        <div class="card" id="simResultCard" style="display:none;">
          <div class="card-header"><span class="card-title">Quick Results</span></div>
          <div id="quickResults"></div>
        </div>
      </div>
      <div>
        <div class="canvas-container" id="canvasWrap">
          <canvas id="simCanvas"></canvas>
          <div style="padding:12px;text-align:center;color:var(--text3);font-size:13px;" id="canvasPlaceholder">Select a scenario to preview the building layout</div>
        </div>
        <div class="sim-counters hidden" id="simCounters">
          <div class="sim-counter"><div class="sim-counter-val text-success" id="cEvacuated">0</div><div class="sim-counter-label">Evacuated</div></div>
          <div class="sim-counter"><div class="sim-counter-val text-warning" id="cRemaining">0</div><div class="sim-counter-label">Remaining</div></div>
          <div class="sim-counter"><div class="sim-counter-val text-danger" id="cAffected">0</div><div class="sim-counter-label">Affected</div></div>
          <div class="sim-counter"><div class="sim-counter-val text-accent" id="cTime">0:00</div><div class="sim-counter-label">Evac Time</div></div>
        </div>
      </div>
    </div>
  `;

  let currentScenario = null;
  let animFrame = null;

  document.getElementById('simScenSelect').addEventListener('change', async (e) => {
    const id = e.target.value;
    if (!id) { document.getElementById('runSimBtn').disabled = true; return; }
    currentScenario = scenarios.find(s => s.id == id);
    document.getElementById('runSimBtn').disabled = false;
    showScenInfo(currentScenario);
    drawStaticLayout(layout, currentScenario);
  });

  function showScenInfo(s) {
    const info = document.getElementById('scenInfo');
    const hazardMap = { none: '✅ Normal', fire: '🔥 Fire', smoke: '💨 Smoke', 'fire+smoke': '🔥💨 Fire + Smoke', custom: '⚙️ Custom' };
    info.innerHTML = `
      <div class="flex gap-2 mb-2" style="flex-wrap:wrap;">
        <span class="badge badge-info">${hazardMap[s.hazard_type] || s.hazard_type}</span>
        ${(s.blocked_exits || []).map(e => `<span class="badge badge-danger">🚫 ${e}</span>`).join('')}
      </div>
      <div class="text-sm text-muted">Hazard zones: ${(s.hazard_locations || []).length}</div>`;
    info.classList.remove('hidden');
  }

  document.getElementById('runSimBtn').addEventListener('click', async () => {
    if (!currentScenario) return;
    const btn = document.getElementById('runSimBtn');
    btn.disabled = true; btn.textContent = '⏳ Running…';
    document.getElementById('simProgress').classList.remove('hidden');
    document.getElementById('simCounters').classList.remove('hidden');

    // Animate progress bar
    let prog = 0;
    const progInterval = setInterval(() => {
      prog = Math.min(prog + 2, 90);
      document.getElementById('simProgressBar').style.width = prog + '%';
    }, 100);

    try {
      const result = await API.post(`/simulations/run/${currentScenario.id}`, {});
      clearInterval(progInterval);
      document.getElementById('simProgressBar').style.width = '100%';
      document.getElementById('simStatus').textContent = 'Simulation complete!';

      // Animate results
      animateResults(result, layout, currentScenario);
      showQuickResults(result);

      btn.textContent = '✅ Complete – Run Again';
      btn.disabled = false;
    } catch (e) {
      clearInterval(progInterval);
      Toast.show('Simulation error: ' + e.message, 'danger');
      btn.disabled = false; btn.textContent = '▶ Run Simulation';
    }
  });

  function drawStaticLayout(layout, scenario) {
    const wrap = document.getElementById('canvasWrap');
    const placeholder = document.getElementById('canvasPlaceholder');
    if (placeholder) placeholder.style.display = 'none';
    const canvas = document.getElementById('simCanvas');
    const scale = Math.min(wrap.clientWidth / layout.width, 400 / layout.height, 1);
    canvas.width = layout.width * scale;
    canvas.height = layout.height * scale;
    const ctx = canvas.getContext('2d');
    drawLayout(ctx, layout, scenario, [], scale);
  }

  function animateResults(result, layout, scenario) {
    const wrap = document.getElementById('canvasWrap');
    const canvas = document.getElementById('simCanvas');
    const scale = Math.min(wrap.clientWidth / layout.width, 400 / layout.height, 1);
    canvas.width = layout.width * scale;
    canvas.height = layout.height * scale;
    const ctx = canvas.getContext('2d');
    const evacuees = result.evacuee_details || [];
    const timeline = result.timeline || [];
    let frame = 0;

    function animate() {
      const progress = Math.min(frame / 120, 1);
      const timeIdx = Math.floor(progress * (timeline.length - 1));
      const snap = timeline[timeIdx] || timeline[timeline.length - 1] || {};

      drawLayout(ctx, layout, scenario, result.bottlenecks || [], scale);

      // Draw evacuees (simplified positions based on progress)
      evacuees.forEach(ev => {
        const evProgress = ev.evacuationTime ? Math.min(progress * result.total_evacuation_time / ev.evacuationTime, 1) : progress;
        const x = (ev.finalX || layout.width / 2) * scale;
        const y = (ev.finalY || layout.height / 2) * scale;
        const color = ev.status === 'evacuated' && evProgress >= 1 ? '#22c55e' :
                      ev.health === 'disabled' ? '#f97316' :
                      ev.health === 'sick' ? '#f59e0b' : '#4f6ef7';
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 3 * scale, 0, Math.PI * 2);
        ctx.fill();
      });

      // Update counters
      document.getElementById('cEvacuated').textContent = snap.evacuated || 0;
      document.getElementById('cRemaining').textContent = snap.remaining || 0;
      document.getElementById('cAffected').textContent = result.total_affected || 0;
      const elapsed = timeline[timeIdx]?.time || 0;
      document.getElementById('cTime').textContent = fmtTime(elapsed);

      frame++;
      if (frame <= 120) animFrame = requestAnimationFrame(animate);
      else {
        // Final state
        document.getElementById('cEvacuated').textContent = result.total_evacuated;
        document.getElementById('cRemaining').textContent = result.total_remaining;
        document.getElementById('cTime').textContent = fmtTime(result.total_evacuation_time);
      }
    }
    if (animFrame) cancelAnimationFrame(animFrame);
    animate();
  }

  function drawLayout(ctx, layout, scenario, bottlenecks, scale = 1) {
    const W = layout.width * scale, H = layout.height * scale;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0a0c14'; ctx.fillRect(0, 0, W, H);

    // Grid
    ctx.strokeStyle = '#1a1d27'; ctx.lineWidth = 0.5;
    for (let x = 0; x < W; x += 20 * scale) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 20 * scale) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    // Zones
    (layout.zones || []).forEach(z => {
      ctx.fillStyle = 'rgba(79,110,247,0.06)'; ctx.strokeStyle = '#2e3250'; ctx.lineWidth = 1;
      ctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
      ctx.strokeRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
      ctx.fillStyle = '#4f6ef7'; ctx.font = `${10 * scale}px Inter,sans-serif`;
      ctx.fillText(z.name || z.id, z.x * scale + 4, z.y * scale + 14 * scale);
    });

    // Hazard zones
    (scenario?.hazard_locations || []).forEach(h => {
      const isSmoke = scenario.hazard_type?.includes('smoke');
      const isFire = scenario.hazard_type?.includes('fire');
      ctx.fillStyle = isFire ? 'rgba(239,68,68,0.25)' : 'rgba(245,158,11,0.2)';
      ctx.fillRect(h.x * scale, h.y * scale, (h.w || 40) * scale, (h.h || 40) * scale);
      ctx.fillStyle = isFire ? '#ef4444' : '#f59e0b';
      ctx.font = `${14 * scale}px sans-serif`;
      ctx.fillText(isFire ? '🔥' : '💨', h.x * scale + 4, h.y * scale + 18 * scale);
    });

    // Walls
    (layout.walls || []).forEach(w => {
      ctx.fillStyle = '#374151';
      ctx.fillRect(w.x * scale, w.y * scale, w.w * scale, w.h * scale);
    });

    // Bottlenecks
    (bottlenecks || []).forEach(b => {
      ctx.fillStyle = 'rgba(249,115,22,0.3)';
      ctx.beginPath(); ctx.arc(b.x * scale, b.y * scale, 12 * scale, 0, Math.PI * 2); ctx.fill();
    });

    // Exits
    (layout.exits || []).forEach(ex => {
      const blocked = (scenario?.blocked_exits || []).includes(ex.id);
      ctx.fillStyle = blocked ? '#ef4444' : '#22c55e';
      ctx.beginPath(); ctx.arc(ex.x * scale, ex.y * scale, 10 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `bold ${9 * scale}px Inter,sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(blocked ? '✕' : ex.name?.charAt(0) || 'E', ex.x * scale, ex.y * scale + 3 * scale);
      ctx.textAlign = 'left';
      ctx.fillStyle = blocked ? '#fca5a5' : '#86efac'; ctx.font = `${10 * scale}px Inter,sans-serif`;
      ctx.fillText(ex.name || ex.id, ex.x * scale - 10 * scale, ex.y * scale + 22 * scale);
    });
  }

  function showQuickResults(r) {
    const card = document.getElementById('simResultCard');
    card.style.display = 'block';
    document.getElementById('quickResults').innerHTML = `
      <div class="grid grid-2 gap-3">
        <div style="text-align:center;padding:12px;background:var(--surface2);border-radius:8px;">
          <div style="font-size:22px;font-weight:700;color:var(--accent)">${fmtTime(r.total_evacuation_time)}</div>
          <div class="text-sm text-muted">Total Evacuation Time</div>
        </div>
        <div style="text-align:center;padding:12px;background:var(--surface2);border-radius:8px;">
          <div style="font-size:22px;font-weight:700;color:var(--success)">${r.total_evacuated}</div>
          <div class="text-sm text-muted">Evacuated</div>
        </div>
        <div style="text-align:center;padding:12px;background:var(--surface2);border-radius:8px;">
          <div style="font-size:22px;font-weight:700;color:var(--danger)">${r.total_remaining}</div>
          <div class="text-sm text-muted">Not Evacuated</div>
        </div>
        <div style="text-align:center;padding:12px;background:var(--surface2);border-radius:8px;">
          <div style="font-size:22px;font-weight:700;color:var(--warning)">${r.metrics?.bottleneck_count || 0}</div>
          <div class="text-sm text-muted">Bottlenecks</div>
        </div>
      </div>
      <button class="btn btn-ghost w-full mt-3" onclick="App.navigate('results')">View Full Results →</button>
    `;
  }
};

window.Pages = Pages;
