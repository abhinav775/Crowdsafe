Pages.compare = async (el, building) => {
  el.innerHTML = `
    <div class="page-header"><h2>Compare Scenarios</h2><p>Side-by-side comparison of simulation results</p></div>
    <div id="compareContent"><div class="flex items-center gap-2"><div class="spinner"></div> Loading…</div></div>
  `;

  try {
    const allResults = await API.get('/simulations');
    if (allResults.length < 2) {
      document.getElementById('compareContent').innerHTML = `<div class="alert alert-info">Run at least 2 simulations to compare scenarios.</div>`; return;
    }

    document.getElementById('compareContent').innerHTML = `
      <div class="card mb-4">
        <div class="card-header"><span class="card-title">Select Scenarios to Compare</span></div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:16px;">
          ${allResults.map(r => `
            <label style="display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--surface2);border-radius:8px;cursor:pointer;font-size:13px;border:1px solid var(--border);">
              <input type="checkbox" class="compare-check" value="${r.scenario_id}" data-name="${r.scenario_name}">
              ${r.scenario_name} <span class="text-muted">(${fmtTime(r.total_evacuation_time)})</span>
            </label>`).join('')}
        </div>
        <button class="btn btn-primary" id="doCompare">Compare Selected</button>
      </div>
      <div id="comparisonResult"></div>
    `;

    document.getElementById('doCompare').addEventListener('click', async () => {
      const checked = [...document.querySelectorAll('.compare-check:checked')];
      if (checked.length < 2) { Toast.show('Select at least 2 scenarios', 'warning'); return; }
      const ids = checked.map(c => c.value).join(',');
      try {
        const data = await API.get(`/simulations/compare/${ids}`);
        renderComparison(data);
      } catch (e) { Toast.show(e.message, 'danger'); }
    });

    // Auto-select first 3
    const checks = document.querySelectorAll('.compare-check');
    for (let i = 0; i < Math.min(3, checks.length); i++) checks[i].checked = true;

  } catch (e) {
    document.getElementById('compareContent').innerHTML = `<div class="alert alert-danger">${e.message}</div>`;
  }

  function renderComparison(results) {
    if (!results.length) return;
    const best = results.reduce((a, b) => a.total_evacuation_time < b.total_evacuation_time ? a : b);
    const worst = results.reduce((a, b) => a.total_evacuation_time > b.total_evacuation_time ? a : b);

    const tableRows = results.map(r => {
      const isBest = r.id === best.id;
      const isWorst = r.id === worst.id;
      const diff = r.total_evacuation_time - best.total_evacuation_time;
      return `<tr>
        <td><strong>${r.scenario_name}</strong> ${isBest ? '<span class="badge badge-success">Best</span>' : ''} ${isWorst && results.length > 1 ? '<span class="badge badge-danger">Worst</span>' : ''}</td>
        <td>${fmtTime(r.total_evacuation_time)}</td>
        <td>${fmtTime(r.average_evacuation_time)}</td>
        <td>${r.total_evacuated}</td>
        <td>${r.total_remaining}</td>
        <td>${r.total_affected}</td>
        <td>${r.metrics?.bottleneck_count || 0}</td>
        <td>${diff > 0 ? `<span class="text-danger">+${fmtTime(diff)}</span>` : '<span class="text-success">—</span>'}</td>
      </tr>`;
    }).join('');

    const chartLabels = results.map(r => r.scenario_name.substring(0, 15) + (r.scenario_name.length > 15 ? '…' : ''));
    const chartValues = results.map(r => r.total_evacuation_time);

    document.getElementById('comparisonResult').innerHTML = `
      <div class="card mb-4">
        <div class="card-header"><span class="card-title">Comparison Table</span></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Scenario</th><th>Total Time</th><th>Avg Time</th><th>Evacuated</th><th>Remaining</th><th>Affected</th><th>Bottlenecks</th><th>vs Best</th></tr></thead>
            <tbody>${tableRows}</tbody>
          </table>
        </div>
      </div>
      <div class="grid grid-2 gap-4">
        <div class="card">
          <div class="card-header"><span class="card-title">Evacuation Time Comparison</span></div>
          <canvas id="compareTimeChart" width="400" height="220"></canvas>
        </div>
        <div class="card">
          <div class="card-header"><span class="card-title">Evacuated vs Remaining</span></div>
          <canvas id="compareEvacChart" width="400" height="220"></canvas>
        </div>
      </div>
      <div class="card mt-4">
        <div class="card-header"><span class="card-title">Key Insights</span></div>
        <div class="grid grid-3">
          <div style="padding:12px;background:var(--surface2);border-radius:8px;">
            <div class="text-sm text-muted mb-1">Best Scenario</div>
            <div style="font-weight:600;">${best.scenario_name}</div>
            <div class="text-sm text-success">${fmtTime(best.total_evacuation_time)}</div>
          </div>
          <div style="padding:12px;background:var(--surface2);border-radius:8px;">
            <div class="text-sm text-muted mb-1">Worst Scenario</div>
            <div style="font-weight:600;">${worst.scenario_name}</div>
            <div class="text-sm text-danger">${fmtTime(worst.total_evacuation_time)}</div>
          </div>
          <div style="padding:12px;background:var(--surface2);border-radius:8px;">
            <div class="text-sm text-muted mb-1">Time Difference</div>
            <div style="font-weight:600;">${fmtTime(worst.total_evacuation_time - best.total_evacuation_time)}</div>
            <div class="text-sm text-muted">worst vs best</div>
          </div>
        </div>
      </div>
    `;

    drawBarChart(document.getElementById('compareTimeChart'), chartLabels, chartValues, ['#4f6ef7', '#22c55e', '#f59e0b', '#ef4444', '#7c3aed']);
    drawBarChart(document.getElementById('compareEvacChart'), chartLabels, results.map(r => r.total_evacuated), ['#22c55e', '#4f6ef7', '#f59e0b', '#ef4444', '#7c3aed']);
  }
};

window.Pages = Pages;
