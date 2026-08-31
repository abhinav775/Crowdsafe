const Pages = window.Pages || {};

Pages.dashboard = async (el, building, buildings) => {
  el.innerHTML = `
    <div class="page-header">
      <h2>Dashboard</h2>
      <p>Overview of CrowdSafe simulation and emergency status</p>
    </div>
    <div id="dashContent"><div class="flex items-center gap-2"><div class="spinner"></div> Loading…</div></div>
  `;

  try {
    const [scenarios, results] = await Promise.all([
      API.get('/scenarios'),
      API.get('/simulations')
    ]);

    let emergency = null;
    if (building) {
      try { emergency = await API.get(`/emergency/${building.id}`); } catch {}
    }

    const latestResult = results[0];
    const totalEvacTime = latestResult ? fmtTime(latestResult.total_evacuation_time) : '—';

    const emHtml = emergency?.is_active ? `
      <div class="emergency-banner">
        <span style="font-size:24px;">🚨</span>
        <div>
          <div style="font-weight:600;color:#fca5a5;">Emergency Active – ${emergency.emergency_type?.toUpperCase()}</div>
          <div style="font-size:12px;color:#94a3b8;margin-top:2px;">${emergency.alert_message || 'No message set'}</div>
        </div>
        <button class="btn btn-danger btn-sm" style="margin-left:auto;" onclick="App.navigate('emergency')">Manage →</button>
      </div>` : '';

    const exitStatusHtml = building && emergency ? (() => {
      const exits = building.layout?.exits || [];
      return exits.map(ex => {
        const blocked = (emergency.blocked_exits || []).includes(ex.id);
        return `<div class="flex items-center justify-between" style="padding:8px 0;border-bottom:1px solid var(--border);">
          <span>${ex.name || ex.id}</span>
          <span class="badge ${blocked ? 'badge-danger' : 'badge-success'}">${blocked ? '🔴 BLOCKED' : '🟢 SAFE'}</span>
        </div>`;
      }).join('');
    })() : '<p class="text-muted text-sm">Select a building to view exit status</p>';

    const trendData = results.slice(0, 8).reverse().map((r, i) => ({
      x: i + 1, y: r.total_evacuation_time
    }));

    document.getElementById('dashContent').innerHTML = `
      ${emHtml}

      <div class="grid grid-4 mb-3">
        <div class="stat-card">
          <div class="stat-label">Buildings</div>
          <div class="stat-value">${buildings.length}</div>
          <div class="stat-sub">Registered venues</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Scenarios</div>
          <div class="stat-value">${scenarios.length}</div>
          <div class="stat-sub">Created scenarios</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Simulations Run</div>
          <div class="stat-value">${results.length}</div>
          <div class="stat-sub">Total simulations</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Latest Evac Time</div>
          <div class="stat-value" style="font-size:20px;">${totalEvacTime}</div>
          <div class="stat-sub">${latestResult?.scenario_name || '—'}</div>
        </div>
      </div>

      <div class="grid grid-2 gap-4 mb-3">
        <div class="card">
          <div class="card-header">
            <span class="card-title">Evacuation Time Trend</span>
            <span class="text-sm text-muted">Last ${trendData.length} simulations</span>
          </div>
          <canvas id="trendChart" width="400" height="200"></canvas>
        </div>
        <div class="card">
          <div class="card-header">
            <span class="card-title">Exit Status</span>
            ${emergency?.is_active ? '<span class="badge badge-danger">EMERGENCY</span>' : '<span class="badge badge-success">Normal</span>'}
          </div>
          ${exitStatusHtml}
        </div>
      </div>

      <div class="grid grid-2 gap-4 mb-3">
        <div class="card">
          <div class="card-header"><span class="card-title">Recent Simulations</span><button class="btn btn-ghost btn-sm" onclick="App.navigate('results')">View All →</button></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Scenario</th><th>Evac Time</th><th>Evacuated</th><th>Bottlenecks</th></tr></thead>
              <tbody>
                ${results.slice(0, 6).map(r => `
                  <tr>
                    <td class="truncate" style="max-width:160px;">${r.scenario_name}</td>
                    <td>${fmtTime(r.total_evacuation_time)}</td>
                    <td>${r.total_evacuated}</td>
                    <td>${r.metrics?.bottleneck_count || 0}</td>
                  </tr>`).join('') || '<tr><td colspan="4" class="text-muted">No simulations yet</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><span class="card-title">Quick Actions</span></div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button class="btn btn-primary" onclick="App.navigate('simulate')">▶️ Run New Simulation</button>
            <button class="btn btn-ghost" onclick="App.navigate('scenarios')">⚙️ Manage Scenarios</button>
            <button class="btn btn-ghost" onclick="App.navigate('compare')">🔀 Compare Scenarios</button>
            <button class="btn btn-ghost" onclick="App.navigate('emergency')">🚨 Emergency Control</button>
            <button class="btn btn-ghost" onclick="App.navigate('qr')">📱 Generate QR Code</button>
          </div>
        </div>
      </div>

      <!-- AI ASSISTANT WIDGET -->
      <div class="card" style="padding:0;overflow:hidden;">
        <div style="padding:14px 18px;border-bottom:1px solid var(--border);background:linear-gradient(90deg,rgba(79,110,247,0.1),rgba(124,58,237,0.08));display:flex;align-items:center;gap:10px;">
          <div style="width:36px;height:36px;background:linear-gradient(135deg,#4f6ef7,#7c3aed);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;">🤖</div>
          <div>
            <div style="font-weight:700;font-size:14px;">CrowdSafe AI Assistant</div>
            <div style="font-size:11px;color:var(--text3);">Ask about your simulations, bottlenecks, exits, or event planning</div>
          </div>
          <button class="btn btn-primary btn-sm" style="margin-left:auto;" onclick="App.navigate('ai')">Full Chat →</button>
        </div>

        <div style="display:flex;gap:8px;padding:8px 12px;border-bottom:1px solid var(--border);overflow-x:auto;flex-shrink:0;">
          ${[
            'Which scenario was worst?',
            'Where are the bottlenecks?',
            'Which exit performed best?',
            'Event for 600 people — suggestions?'
          ].map(q => `<button class="btn btn-ghost btn-sm" style="white-space:nowrap;font-size:11px;" onclick="dashAskSuggestion('${q.replace(/'/g,"\\'")}')">💬 ${q}</button>`).join('')}
        </div>

        <div id="dashAiMessages" style="height:200px;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;">
          <div class="chat-msg assistant">
            <div class="chat-avatar" style="width:30px;height:30px;font-size:14px;">🤖</div>
            <div class="chat-bubble" style="font-size:13px;">Hi! I have access to all ${results.length} simulation result(s). Ask me anything about evacuation performance, bottlenecks, or safety planning.</div>
          </div>
        </div>

        <div style="padding:10px 12px;border-top:1px solid var(--border);display:flex;gap:8px;">
          <input type="text" id="dashAiInput" class="form-control" placeholder="Ask the AI about your simulations…" style="font-size:13px;" onkeydown="if(event.key==='Enter')sendDashAi()">
          <button class="btn btn-primary" onclick="sendDashAi()">Ask</button>
        </div>
      </div>
    `;

    if (trendData.length > 1) {
      drawLineChart(document.getElementById('trendChart'), trendData, 'Evacuation Time (s)', '#4f6ef7');
    }

    // Dashboard AI mini-chat
    const dashMsgs = [];
    window.dashAskSuggestion = (q) => {
      document.getElementById('dashAiInput').value = q;
      sendDashAi();
    };
    window.sendDashAi = async () => {
      const input = document.getElementById('dashAiInput');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      const c = document.getElementById('dashAiMessages');

      const addMsg = (role, content) => {
        const d = document.createElement('div');
        d.className = `chat-msg ${role}`;
        d.innerHTML = `<div class="chat-avatar" style="width:30px;height:30px;font-size:14px;">${role === 'user' ? '👤' : '🤖'}</div>
          <div class="chat-bubble" style="font-size:13px;">${content.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>')}</div>`;
        c.appendChild(d);
        c.scrollTop = c.scrollHeight;
      };

      addMsg('user', text);
      dashMsgs.push({ role: 'user', content: text });

      const typing = document.createElement('div');
      typing.className = 'chat-msg assistant';
      typing.innerHTML = `<div class="chat-avatar" style="width:30px;height:30px;font-size:14px;">🤖</div>
        <div class="chat-bubble" style="font-size:13px;display:flex;align-items:center;gap:6px;"><div class="spinner" style="width:14px;height:14px;"></div> Analyzing…</div>`;
      c.appendChild(typing);
      c.scrollTop = c.scrollHeight;

      try {
        const res = await API.post('/ai/chat', {
          messages: dashMsgs.slice(-6),
          building_id: building?.id || null,
          session_id: 'dash_' + (building?.id || '0')
        });
        typing.remove();
        addMsg('assistant', res.reply);
        dashMsgs.push({ role: 'assistant', content: res.reply });
      } catch (e) {
        typing.remove();
        addMsg('assistant', '❌ ' + e.message);
      }
    };

  } catch (e) {
    document.getElementById('dashContent').innerHTML = `<div class="alert alert-danger">${e.message}</div>`;
  }
};

window.Pages = Pages;
