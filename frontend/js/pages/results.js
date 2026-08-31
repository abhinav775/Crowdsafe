Pages.results = async (el, building) => {
  el.innerHTML = `
    <div class="page-header"><h2>Simulation Results</h2><p>Detailed analysis of evacuation simulations</p></div>
    <div id="resultsContent"><div class="flex items-center gap-2"><div class="spinner"></div> Loading…</div></div>
  `;

  try {
    const query = building ? `/simulations?scenario_id=` : '/simulations';
    const allResults = await API.get('/simulations');
    const results = building
      ? allResults.filter(r => r.scenario_name)
      : allResults;

    if (results.length === 0) {
      document.getElementById('resultsContent').innerHTML = `<div class="card" style="text-align:center;padding:40px;">
        <div style="font-size:48px;margin-bottom:12px;">📈</div>
        <p class="text-muted">No simulation results yet. Run a simulation first.</p>
        <button class="btn btn-primary mt-3" onclick="App.navigate('simulate')">▶ Run Simulation</button>
      </div>`; return;
    }

    let selectedId = results[0].id;

    document.getElementById('resultsContent').innerHTML = `
      <div class="flex gap-3 mb-4" style="flex-wrap:wrap;align-items:center;">
        <select id="resultSelect" class="form-control" style="width:280px;">
          ${results.map(r => `<option value="${r.id}">${r.scenario_name} – ${fmtTime(r.total_evacuation_time)}</option>`).join('')}
        </select>
        <span class="text-muted text-sm">${results.length} simulation(s) available</span>
      </div>
      <div id="resultDetail"></div>
    `;

    document.getElementById('resultSelect').addEventListener('change', (e) => {
      selectedId = parseInt(e.target.value);
      renderResult(results.find(r => r.id == selectedId));
    });

    renderResult(results[0]);

    function renderResult(r) {
      if (!r) return;
      const exitUtil = r.exit_utilization || {};
      const bottlenecks = r.bottlenecks || [];
      const timeline = r.timeline || [];
      const metrics = r.metrics || {};

      document.getElementById('resultDetail').innerHTML = `
        <div class="grid grid-4 mb-4">
          <div class="stat-card"><div class="stat-label">Total Evac Time</div><div class="stat-value" style="font-size:22px;color:var(--accent)">${fmtTime(r.total_evacuation_time)}</div></div>
          <div class="stat-card"><div class="stat-label">Avg Evac Time</div><div class="stat-value" style="font-size:22px;">${fmtTime(r.average_evacuation_time)}</div></div>
          <div class="stat-card"><div class="stat-label">Evacuated</div><div class="stat-value" style="color:var(--success)">${r.total_evacuated}</div><div class="stat-sub">${r.total_remaining} remaining</div></div>
          <div class="stat-card"><div class="stat-label">Affected</div><div class="stat-value" style="color:var(--danger)">${r.total_affected}</div><div class="stat-sub">${metrics.affected_pct || 0}% of total</div></div>
        </div>

        <div class="grid grid-2 gap-4 mb-4">
          <div class="card">
            <div class="card-header"><span class="card-title">Evacuation Timeline</span></div>
            <canvas id="timelineChart" width="400" height="200"></canvas>
          </div>
          <div class="card">
            <div class="card-header"><span class="card-title">Exit Utilization</span></div>
            <canvas id="exitChart" width="400" height="200"></canvas>
          </div>
        </div>

        <div class="grid grid-2 gap-4 mb-4">
          <div class="card">
            <div class="card-header"><span class="card-title">Bottleneck Locations</span></div>
            ${bottlenecks.length === 0 ? '<p class="text-muted text-sm">No significant bottlenecks detected</p>' :
              `<div class="table-wrap"><table>
                <thead><tr><th>#</th><th>Location (x,y)</th><th>Traffic Count</th><th>Severity</th></tr></thead>
                <tbody>${bottlenecks.slice(0, 8).map((b, i) => `
                  <tr>
                    <td>${i + 1}</td>
                    <td>(${Math.round(b.x)}, ${Math.round(b.y)})</td>
                    <td>${b.count}</td>
                    <td><span class="badge ${b.count > 50 ? 'badge-danger' : b.count > 25 ? 'badge-warning' : 'badge-info'}">${b.count > 50 ? 'High' : b.count > 25 ? 'Medium' : 'Low'}</span></td>
                  </tr>`).join('')}
                </tbody>
              </table></div>`}
          </div>
          <div class="card">
            <div class="card-header"><span class="card-title">Exit Performance</span></div>
            <div style="display:flex;flex-direction:column;gap:10px;">
              ${Object.entries(exitUtil).map(([id, v]) => `
                <div>
                  <div class="flex justify-between text-sm mb-1">
                    <span>${v.name}</span>
                    <span>${v.count} evacuees (${v.pct}%)</span>
                  </div>
                  <div class="progress"><div class="progress-bar ${v.pct > 60 ? 'progress-danger' : 'progress-accent'}" style="width:${v.pct}%"></div></div>
                </div>`).join('') || '<p class="text-muted text-sm">No exit data</p>'}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <span class="card-title">Simulation Metrics Summary</span>
            <button class="btn btn-ghost btn-sm" onclick="App.navigate('compare')">Compare Scenarios →</button>
          </div>
          <div class="grid grid-4">
            <div style="text-align:center;padding:12px;background:var(--surface2);border-radius:8px;">
              <div style="font-size:20px;font-weight:700;">${metrics.bottleneck_count || 0}</div>
              <div class="text-sm text-muted">Bottleneck Areas</div>
            </div>
            <div style="text-align:center;padding:12px;background:var(--surface2);border-radius:8px;">
              <div style="font-size:20px;font-weight:700;">${metrics.max_density || 0}</div>
              <div class="text-sm text-muted">Max Density</div>
            </div>
            <div style="text-align:center;padding:12px;background:var(--surface2);border-radius:8px;">
              <div style="font-size:20px;font-weight:700;">${metrics.trapped || 0}</div>
              <div class="text-sm text-muted">Trapped</div>
            </div>
            <div style="text-align:center;padding:12px;background:var(--surface2);border-radius:8px;">
              <div style="font-size:20px;font-weight:700;">${metrics.affected_pct || 0}%</div>
              <div class="text-sm text-muted">Affected %</div>
            </div>
          </div>
        </div>
      `;

      // Timeline chart
      if (timeline.length > 1) {
        const canvas = document.getElementById('timelineChart');
        drawLineChart(canvas, timeline.map(t => ({ x: t.time, y: t.evacuated })), 'Evacuated', '#22c55e');
      }

      // Exit utilization chart
      const exitCanvas = document.getElementById('exitChart');
      const exitLabels = Object.values(exitUtil).map(v => v.name);
      const exitValues = Object.values(exitUtil).map(v => v.count);
      if (exitLabels.length > 0) {
        drawBarChart(exitCanvas, exitLabels, exitValues, ['#4f6ef7', '#22c55e', '#f59e0b', '#ef4444']);
      }
    }
  } catch (e) {
    document.getElementById('resultsContent').innerHTML = `<div class="alert alert-danger">${e.message}</div>`;
  }
};

window.Pages = Pages;
