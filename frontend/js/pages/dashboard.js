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
      </div>` : '';

    const exitStatusHtml = building && emergency ? (() => {
      const layout = building.layout;
      const exits = layout.exits || [];
      return exits.map(ex => {
        const blocked = (emergency.blocked_exits || []).includes(ex.id);
        return `<div class="flex items-center justify-between" style="padding:8px 0;border-bottom:1px solid var(--border);">
          <span>${ex.name || ex.id}</span>
          <span class="badge ${blocked ? 'badge-danger' : 'badge-success'}">${blocked ? '🔴 BLOCKED' : '🟢 SAFE'}</span>
        </div>`;
      }).join('');
    })() : '<p class="text-muted text-sm">Select a building to view exit status</p>';

    // Evacuation time trend
    const trendData = results.slice(0, 8).reverse().map((r, i) => ({
      x: i + 1, y: r.total_evacuation_time, label: r.scenario_name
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

      <div class="grid grid-2 gap-4">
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

      <div class="grid grid-2 gap-4 mt-3">
        <div class="card">
          <div class="card-header"><span class="card-title">Recent Simulations</span></div>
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
            <button class="btn btn-ghost" onclick="App.navigate('ai')">🤖 Open AI Assistant</button>
            <button class="btn btn-ghost" onclick="App.navigate('emergency')">🚨 Emergency Control</button>
            <button class="btn btn-ghost" onclick="App.navigate('compare')">🔀 Compare Scenarios</button>
          </div>
        </div>
      </div>
    `;

    // Draw trend chart
    if (trendData.length > 1) {
      const canvas = document.getElementById('trendChart');
      drawLineChart(canvas, trendData, 'Evacuation Time (s)', '#4f6ef7');
    }
  } catch (e) {
    document.getElementById('dashContent').innerHTML = `<div class="alert alert-danger">${e.message}</div>`;
  }
};

window.Pages = Pages;
