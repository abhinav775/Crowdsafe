Pages.simulate = async (el, building) => {
  el.innerHTML = `
    <div class="page-header"><h2>Run Simulation</h2><p>Configure crowd, select scenario, and run the evacuation simulation</p></div>
    ${!building ? '<div class="alert alert-warning">Select a building from the top bar first.</div>' : '<div id="simContent"></div>'}
  `;
  if (!building) return;

  const [scenarios, configs] = await Promise.all([
    API.get(`/scenarios?building_id=${building.id}`),
    API.get(`/evacuees?building_id=${building.id}`)
  ]);
  const layout = building.layout || {};

  if (scenarios.length === 0) {
    document.getElementById('simContent').innerHTML = `<div class="alert alert-warning">No scenarios found for this building. <button class="btn btn-primary btn-sm" onclick="App.navigate('scenarios')">Create a Scenario →</button></div>`;
    return;
  }

  document.getElementById('simContent').innerHTML = `
    <div style="display:grid;grid-template-columns:340px 1fr;gap:16px;align-items:start;">

      <!-- LEFT PANEL -->
      <div style="display:flex;flex-direction:column;gap:12px;">

        <!-- Scenario -->
        <div class="card">
          <div class="card-header"><span class="card-title">1. Select Scenario</span></div>
          <select id="simScenSelect" class="form-control mb-2">
            <option value="">Choose a scenario…</option>
            ${scenarios.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
          </select>
          <div id="scenBadges" class="hidden" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;"></div>
        </div>

        <!-- Crowd Config -->
        <div class="card">
          <div class="card-header">
            <span class="card-title">2. Crowd Configuration</span>
            <select id="configPreset" class="form-control" style="width:auto;padding:4px 8px;font-size:12px;">
              <option value="">Custom</option>
              ${configs.map(c => `<option value="${c.id}" data-total="${c.total_count}" data-fam="${c.familiar_pct}" data-healthy="${c.healthy_pct}" data-sick="${c.sick_pct}" data-disabled="${c.disabled_pct}">${c.name}</option>`).join('')}
            </select>
          </div>

          <div class="form-group">
            <label class="form-label">Total Evacuees: <strong id="totalVal">300</strong></label>
            <input type="range" id="totalCount" min="10" max="1000" step="10" value="300"
              oninput="document.getElementById('totalVal').textContent=this.value">
          </div>

          <div style="background:var(--surface2);border-radius:8px;padding:12px;margin-bottom:10px;">
            <div style="font-size:11px;font-weight:600;color:var(--text3);margin-bottom:8px;">FAMILIARITY</div>
            <div class="form-group" style="margin-bottom:4px;">
              <label class="form-label" style="font-size:12px;">Familiar: <strong id="famVal">60</strong>%</label>
              <input type="range" id="famPct" min="0" max="100" value="60"
                oninput="document.getElementById('famVal').textContent=this.value;document.getElementById('unfamVal').textContent=100-this.value">
            </div>
            <div class="text-sm text-muted">Unfamiliar: <span id="unfamVal">40</span>%</div>
          </div>

          <div style="background:var(--surface2);border-radius:8px;padding:12px;">
            <div style="font-size:11px;font-weight:600;color:var(--text3);margin-bottom:8px;">HEALTH STATUS</div>
            <div class="form-group" style="margin-bottom:4px;">
              <label class="form-label" style="font-size:12px;">🟢 Healthy: <strong id="healthyVal">80</strong>%</label>
              <input type="range" id="healthyPct" min="0" max="100" value="80" oninput="syncHealth()">
            </div>
            <div class="form-group" style="margin-bottom:4px;">
              <label class="form-label" style="font-size:12px;">🟡 Sick/Slower: <strong id="sickVal">10</strong>%</label>
              <input type="range" id="sickPct" min="0" max="100" value="10" oninput="syncHealth()">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="font-size:12px;">🔴 Mobility Limited: <strong id="disabledVal">10</strong>%</label>
              <input type="range" id="disabledPct" min="0" max="100" value="10" oninput="syncHealth()">
            </div>
            <div id="healthWarn" class="hidden" style="font-size:11px;color:var(--warning);margin-top:6px;">⚠️ Percentages should sum to 100%</div>
          </div>
        </div>

        <!-- Run Button -->
        <button class="btn btn-success btn-lg w-full" id="runSimBtn" disabled>▶ Run Simulation</button>
        <div id="simProgress" class="hidden">
          <div class="flex items-center gap-2 mb-2"><div class="spinner"></div><span id="simStatus">Running simulation…</span></div>
          <div class="progress"><div class="progress-bar progress-accent" id="simProgressBar" style="width:0%"></div></div>
        </div>

        <!-- Quick Results -->
        <div class="card hidden" id="quickResultCard">
          <div class="card-header"><span class="card-title">Results</span><button class="btn btn-ghost btn-sm" onclick="App.navigate('results')">Full Report →</button></div>
          <div id="quickResults"></div>
        </div>
      </div>

      <!-- RIGHT PANEL: Canvas + Legend -->
      <div>
        <div class="card" style="padding:0;overflow:hidden;">
          <div style="padding:10px 14px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;">
            <span style="font-size:13px;font-weight:600;">Building Layout</span>
            <div style="display:flex;gap:12px;font-size:11px;color:var(--text2);">
              <span>🟢 Exit (safe)</span><span>🔴 Exit (blocked)</span>
              <span style="color:#4f6ef7;">● Healthy</span>
              <span style="color:#f59e0b;">● Sick</span>
              <span style="color:#f97316;">● Disabled</span>
              <span style="color:#22c55e;">● Evacuated</span>
            </div>
          </div>
          <div id="canvasWrap" style="background:#0a0c14;position:relative;">
            <canvas id="simCanvas" style="display:block;width:100%;"></canvas>
            <div id="canvasMsg" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--text3);font-size:13px;">Select a scenario to preview layout</div>
          </div>
          <div class="sim-counters hidden" id="simCounters">
            <div class="sim-counter"><div class="sim-counter-val text-success" id="cEvacuated">0</div><div class="sim-counter-label">Evacuated</div></div>
            <div class="sim-counter"><div class="sim-counter-val text-warning" id="cRemaining">0</div><div class="sim-counter-label">Remaining</div></div>
            <div class="sim-counter"><div class="sim-counter-val text-danger" id="cAffected">0</div><div class="sim-counter-label">Affected</div></div>
            <div class="sim-counter"><div class="sim-counter-val" id="cTime" style="color:var(--accent);">0:00</div><div class="sim-counter-label">Time</div></div>
            <div class="sim-counter"><div class="sim-counter-val" id="cTotal" style="color:var(--text2);">0</div><div class="sim-counter-label">Total</div></div>
          </div>
        </div>

        <!-- Inline AI Assistant -->
        <div class="card mt-3" style="padding:0;overflow:hidden;">
          <div style="padding:10px 14px;border-bottom:1px solid var(--border);background:linear-gradient(90deg,rgba(79,110,247,0.08),rgba(124,58,237,0.08));display:flex;align-items:center;gap:8px;">
            <span style="font-size:16px;">🤖</span>
            <span style="font-weight:600;font-size:13px;">CrowdSafe AI Assistant</span>
            <span style="font-size:11px;color:var(--text3);margin-left:auto;">Ask about this simulation</span>
          </div>
          <div id="inlineChatMessages" style="height:180px;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;">
            <div class="chat-msg assistant">
              <div class="chat-avatar" style="width:26px;height:26px;font-size:12px;">🤖</div>
              <div class="chat-bubble" style="font-size:12px;">Run a simulation and then ask me anything — bottlenecks, exit performance, what-if scenarios, or event planning advice.</div>
            </div>
          </div>
          <div style="padding:8px;border-top:1px solid var(--border);display:flex;gap:6px;">
            <input type="text" id="inlineChatInput" class="form-control" placeholder="Ask about the simulation…" style="font-size:12px;" onkeydown="if(event.key==='Enter')sendInlineChat()">
            <button class="btn btn-primary btn-sm" onclick="sendInlineChat()">Ask</button>
          </div>
        </div>
      </div>
    </div>
  `;

  // Sync health percentages
  window.syncHealth = () => {
    const h = +document.getElementById('healthyPct').value;
    const s = +document.getElementById('sickPct').value;
    const d = +document.getElementById('disabledPct').value;
    document.getElementById('healthyVal').textContent = h;
    document.getElementById('sickVal').textContent = s;
    document.getElementById('disabledVal').textContent = d;
    const warn = document.getElementById('healthWarn');
    (h + s + d !== 100) ? warn.classList.remove('hidden') : warn.classList.add('hidden');
  };

  // Load preset config
  document.getElementById('configPreset').addEventListener('change', (e) => {
    const opt = e.target.selectedOptions[0];
    if (!opt.value) return;
    document.getElementById('totalCount').value = opt.dataset.total;
    document.getElementById('totalVal').textContent = opt.dataset.total;
    document.getElementById('famPct').value = opt.dataset.fam;
    document.getElementById('famVal').textContent = opt.dataset.fam;
    document.getElementById('unfamVal').textContent = 100 - opt.dataset.fam;
    document.getElementById('healthyPct').value = opt.dataset.healthy;
    document.getElementById('sickPct').value = opt.dataset.sick;
    document.getElementById('disabledPct').value = opt.dataset.disabled;
    syncHealth();
  });

  let currentScenario = null;
  let animFrame = null;
  let lastResult = null;

  document.getElementById('simScenSelect').addEventListener('change', (e) => {
    const id = e.target.value;
    if (!id) { document.getElementById('runSimBtn').disabled = true; return; }
    currentScenario = scenarios.find(s => s.id == id);
    document.getElementById('runSimBtn').disabled = false;

    // Show hazard badges
    const badges = document.getElementById('scenBadges');
    const hazardMap = { none: ['badge-success','✅ Normal'], fire: ['badge-danger','🔥 Fire'], smoke: ['badge-warning','💨 Smoke'], 'fire+smoke': ['badge-orange','🔥💨 Fire+Smoke'], custom: ['badge-info','⚙️ Custom'] };
    const [cls, label] = hazardMap[currentScenario.hazard_type] || ['badge-info', currentScenario.hazard_type];
    badges.innerHTML = `<span class="badge ${cls}">${label}</span>` +
      (currentScenario.blocked_exits || []).map(e => `<span class="badge badge-danger">🚫 ${e} blocked</span>`).join('');
    badges.classList.remove('hidden');

    drawStaticLayout(layout, currentScenario);
    document.getElementById('canvasMsg').style.display = 'none';
  });

  document.getElementById('runSimBtn').addEventListener('click', async () => {
    if (!currentScenario) return;

    // Save crowd config inline before running
    const total_count = +document.getElementById('totalCount').value;
    const familiar_pct = +document.getElementById('famPct').value;
    const healthy_pct = +document.getElementById('healthyPct').value;
    const sick_pct = +document.getElementById('sickPct').value;
    const disabled_pct = +document.getElementById('disabledPct').value;

    const btn = document.getElementById('runSimBtn');
    btn.disabled = true; btn.textContent = '⏳ Running…';
    document.getElementById('simProgress').classList.remove('hidden');
    document.getElementById('simCounters').classList.remove('hidden');
    document.getElementById('cTotal').textContent = total_count;

    let prog = 0;
    const progInterval = setInterval(() => {
      prog = Math.min(prog + 1.5, 88);
      document.getElementById('simProgressBar').style.width = prog + '%';
    }, 80);

    try {
      // Create a temporary evacuee config and update scenario
      const configRes = await API.post('/evacuees', {
        building_id: building.id,
        name: `Sim Config ${Date.now()}`,
        total_count, familiar_pct,
        unfamiliar_pct: 100 - familiar_pct,
        healthy_pct, sick_pct, disabled_pct
      });

      // Patch scenario with new config
      await API.post(`/scenarios/${currentScenario.id}/config`, { evacuee_config_id: configRes.id }).catch(() => {});

      const result = await API.post(`/simulations/run/${currentScenario.id}`, {
        override_config: { total_count, familiar_pct, unfamiliar_pct: 100 - familiar_pct, healthy_pct, sick_pct, disabled_pct }
      });

      clearInterval(progInterval);
      document.getElementById('simProgressBar').style.width = '100%';
      document.getElementById('simStatus').textContent = '✅ Simulation complete!';
      lastResult = result;

      animateEvacuation(result, layout, currentScenario);
      showQuickResults(result);

      btn.textContent = '▶ Run Again';
      btn.disabled = false;
    } catch (e) {
      clearInterval(progInterval);
      Toast.show('Simulation error: ' + e.message, 'danger');
      btn.disabled = false; btn.textContent = '▶ Run Simulation';
    }
  });

  function getCanvas() {
    const wrap = document.getElementById('canvasWrap');
    const canvas = document.getElementById('simCanvas');
    const maxW = wrap.clientWidth || 600;
    const scale = Math.min(maxW / layout.width, 420 / layout.height);
    canvas.width = Math.round(layout.width * scale);
    canvas.height = Math.round(layout.height * scale);
    canvas.style.width = canvas.width + 'px';
    canvas.style.height = canvas.height + 'px';
    return { canvas, ctx: canvas.getContext('2d'), scale };
  }

  function drawStaticLayout(layout, scenario) {
    const { canvas, ctx, scale } = getCanvas();
    drawLayout(ctx, layout, scenario, [], scale);
  }

  function animateEvacuation(result, layout, scenario) {
    if (animFrame) cancelAnimationFrame(animFrame);
    const { canvas, ctx, scale } = getCanvas();
    const evacuees = result.evacuee_details || [];
    const timeline = result.timeline || [];
    const totalFrames = 150;
    let frame = 0;

    function animate() {
      const progress = frame / totalFrames;
      const simTime = progress * result.total_evacuation_time;
      const timeIdx = Math.min(Math.floor(progress * timeline.length), timeline.length - 1);
      const snap = timeline[timeIdx] || {};

      drawLayout(ctx, layout, scenario, result.bottlenecks || [], scale);

      // Draw each evacuee at interpolated position
      evacuees.forEach(ev => {
        const evDone = ev.evacuationTime && simTime >= ev.evacuationTime;
        let x, y;
        if (evDone) {
          // Find the exit position
          const exit = (layout.exits || []).find(e => e.id === ev.targetExit);
          x = (exit ? exit.x : ev.finalX) * scale;
          y = (exit ? exit.y : ev.finalY) * scale;
        } else {
          // Interpolate between start and final position
          const evProgress = ev.evacuationTime ? Math.min(simTime / ev.evacuationTime, 1) : progress;
          const startX = ev.finalX * scale;
          const startY = ev.finalY * scale;
          // Approximate: move from zone center toward final
          const zoneCenter = getZoneCenter(ev, layout, scale);
          x = zoneCenter.x + (startX - zoneCenter.x) * evProgress;
          y = zoneCenter.y + (startY - zoneCenter.y) * evProgress;
        }

        const color = evDone ? '#22c55e' :
          ev.health === 'disabled' ? '#f97316' :
          ev.health === 'sick' ? '#f59e0b' : '#4f6ef7';

        ctx.fillStyle = color + (evDone ? '88' : 'cc');
        ctx.beginPath();
        ctx.arc(x, y, Math.max(2, 3 * scale), 0, Math.PI * 2);
        ctx.fill();
      });

      // Update counters
      document.getElementById('cEvacuated').textContent = snap.evacuated || 0;
      document.getElementById('cRemaining').textContent = snap.remaining || 0;
      document.getElementById('cAffected').textContent = result.total_affected || 0;
      document.getElementById('cTime').textContent = fmtTime(Math.round(simTime));

      frame++;
      if (frame <= totalFrames) {
        animFrame = requestAnimationFrame(animate);
      } else {
        document.getElementById('cEvacuated').textContent = result.total_evacuated;
        document.getElementById('cRemaining').textContent = result.total_remaining;
        document.getElementById('cTime').textContent = fmtTime(result.total_evacuation_time);
      }
    }
    animate();
  }

  function getZoneCenter(ev, layout, scale) {
    const zones = layout.zones || [];
    if (zones.length === 0) return { x: (layout.width / 2) * scale, y: (layout.height / 2) * scale };
    const zone = zones[(ev.id - 1) % zones.length];
    return { x: (zone.x + zone.w / 2) * scale, y: (zone.y + zone.h / 2) * scale };
  }

  function drawLayout(ctx, layout, scenario, bottlenecks, scale) {
    const W = layout.width * scale, H = layout.height * scale;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0a0c14'; ctx.fillRect(0, 0, W, H);

    // Grid dots
    ctx.fillStyle = '#1e2235';
    for (let x = 20 * scale; x < W; x += 20 * scale)
      for (let y = 20 * scale; y < H; y += 20 * scale) {
        ctx.beginPath(); ctx.arc(x, y, 0.8, 0, Math.PI * 2); ctx.fill();
      }

    // Zones
    (layout.zones || []).forEach(z => {
      ctx.fillStyle = 'rgba(79,110,247,0.07)';
      ctx.strokeStyle = '#2e3250'; ctx.lineWidth = 1;
      ctx.fillRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
      ctx.strokeRect(z.x * scale, z.y * scale, z.w * scale, z.h * scale);
      ctx.fillStyle = '#4f6ef7'; ctx.font = `${Math.max(9, 10 * scale)}px Inter,sans-serif`;
      ctx.fillText(z.name || z.id, z.x * scale + 4, z.y * scale + 13 * scale);
    });

    // Hazard zones
    (scenario?.hazard_locations || []).forEach(h => {
      const isFire = scenario.hazard_type?.includes('fire');
      ctx.fillStyle = isFire ? 'rgba(239,68,68,0.22)' : 'rgba(245,158,11,0.18)';
      ctx.fillRect(h.x * scale, h.y * scale, (h.w || 40) * scale, (h.h || 40) * scale);
      // Animated shimmer
      ctx.fillStyle = isFire ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)';
      ctx.fillRect(h.x * scale, h.y * scale, (h.w || 40) * scale, (h.h || 40) * scale);
      ctx.font = `${Math.max(14, 16 * scale)}px sans-serif`;
      ctx.fillText(isFire ? '🔥' : '💨', h.x * scale + 4, h.y * scale + 18 * scale);
    });

    // Walls
    (layout.walls || []).forEach(w => {
      ctx.fillStyle = '#374151';
      ctx.fillRect(w.x * scale, w.y * scale, w.w * scale, w.h * scale);
    });

    // Bottleneck highlights
    (bottlenecks || []).forEach(b => {
      const intensity = Math.min(b.count / 100, 1);
      ctx.fillStyle = `rgba(249,115,22,${0.15 + intensity * 0.25})`;
      const r = (10 + intensity * 8) * scale;
      ctx.beginPath(); ctx.arc(b.x * scale, b.y * scale, r, 0, Math.PI * 2); ctx.fill();
    });

    // Exits
    (layout.exits || []).forEach(ex => {
      const blocked = (scenario?.blocked_exits || []).includes(ex.id);
      const color = blocked ? '#ef4444' : '#22c55e';
      // Glow
      ctx.shadowColor = color; ctx.shadowBlur = 8 * scale;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(ex.x * scale, ex.y * scale, 9 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      // Label
      ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(8, 9 * scale)}px Inter,sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(blocked ? '✕' : (ex.name?.charAt(0) || 'E'), ex.x * scale, ex.y * scale + 3 * scale);
      ctx.textAlign = 'left';
      ctx.fillStyle = blocked ? '#fca5a5' : '#86efac';
      ctx.font = `${Math.max(9, 10 * scale)}px Inter,sans-serif`;
      ctx.fillText(ex.name || ex.id, ex.x * scale - 12 * scale, ex.y * scale + 20 * scale);
    });
  }

  function showQuickResults(r) {
    document.getElementById('quickResultCard').classList.remove('hidden');
    const exitRows = Object.values(r.exit_utilization || {}).map(v =>
      `<div class="flex justify-between text-sm" style="padding:4px 0;border-bottom:1px solid var(--border);">
        <span>${v.name}</span><span><strong>${v.count}</strong> <span class="text-muted">(${v.pct}%)</span></span>
      </div>`
    ).join('');
    document.getElementById('quickResults').innerHTML = `
      <div class="grid grid-2 gap-2 mb-3">
        <div style="text-align:center;padding:10px;background:var(--surface2);border-radius:8px;">
          <div style="font-size:20px;font-weight:700;color:var(--accent)">${fmtTime(r.total_evacuation_time)}</div>
          <div class="text-sm text-muted">Total Time</div>
        </div>
        <div style="text-align:center;padding:10px;background:var(--surface2);border-radius:8px;">
          <div style="font-size:20px;font-weight:700;color:var(--success)">${r.total_evacuated}</div>
          <div class="text-sm text-muted">Evacuated</div>
        </div>
        <div style="text-align:center;padding:10px;background:var(--surface2);border-radius:8px;">
          <div style="font-size:20px;font-weight:700;color:var(--danger)">${r.total_remaining}</div>
          <div class="text-sm text-muted">Remaining</div>
        </div>
        <div style="text-align:center;padding:10px;background:var(--surface2);border-radius:8px;">
          <div style="font-size:20px;font-weight:700;color:var(--warning)">${r.metrics?.bottleneck_count || 0}</div>
          <div class="text-sm text-muted">Bottlenecks</div>
        </div>
      </div>
      <div style="font-size:12px;font-weight:600;color:var(--text3);margin-bottom:6px;">EXIT UTILIZATION</div>
      ${exitRows}
    `;
  }

  // Inline AI chat
  const inlineMsgs = [];
  window.sendInlineChat = async () => {
    const input = document.getElementById('inlineChatInput');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    appendInlineMsg('user', text);
    inlineMsgs.push({ role: 'user', content: text });
    const typingDiv = appendInlineTyping();
    try {
      const res = await API.post('/ai/chat', {
        messages: inlineMsgs.slice(-8),
        building_id: building?.id || null,
        session_id: 'sim_inline_' + building?.id
      });
      typingDiv.remove();
      appendInlineMsg('assistant', res.reply);
      inlineMsgs.push({ role: 'assistant', content: res.reply });
    } catch (e) {
      typingDiv.remove();
      appendInlineMsg('assistant', '❌ ' + e.message);
    }
  };

  function appendInlineMsg(role, content) {
    const c = document.getElementById('inlineChatMessages');
    const d = document.createElement('div');
    d.className = `chat-msg ${role}`;
    d.innerHTML = `<div class="chat-avatar" style="width:26px;height:26px;font-size:12px;">${role === 'user' ? '👤' : '🤖'}</div>
      <div class="chat-bubble" style="font-size:12px;">${content.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>')}</div>`;
    c.appendChild(d);
    c.scrollTop = c.scrollHeight;
  }

  function appendInlineTyping() {
    const c = document.getElementById('inlineChatMessages');
    const d = document.createElement('div');
    d.className = 'chat-msg assistant';
    d.innerHTML = `<div class="chat-avatar" style="width:26px;height:26px;font-size:12px;">🤖</div><div class="chat-bubble" style="font-size:12px;"><div class="spinner" style="width:14px;height:14px;"></div></div>`;
    c.appendChild(d);
    c.scrollTop = c.scrollHeight;
    return d;
  }
};

window.Pages = Pages;
