/**
 * CrowdSafe Simulation Engine
 * Grid-based A* pathfinding with crowd congestion, hazard avoidance, evacuee characteristics
 */

const CELL = 20;
const TICK = 0.5;
const SPEEDS = { healthy: 1.0, sick: 0.55, disabled: 0.35 };
const FAMILIARITY_NOISE = { familiar: 0.05, unfamiliar: 0.35 };

function buildGrid(layout, hazardLocations) {
  const { width, height, walls = [], exits = [] } = layout;
  const cols = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(0));

  // Mark walls
  for (const w of walls) {
    const c1 = Math.floor(w.x / CELL), r1 = Math.floor(w.y / CELL);
    const c2 = Math.min(cols - 1, Math.floor((w.x + w.w - 1) / CELL));
    const r2 = Math.min(rows - 1, Math.floor((w.y + w.h - 1) / CELL));
    for (let r = r1; r <= r2; r++)
      for (let c = c1; c <= c2; c++)
        grid[r][c] = 1;
  }

  // Mark hazard zones (but not walls)
  for (const h of (hazardLocations || [])) {
    const c1 = Math.floor(h.x / CELL), r1 = Math.floor(h.y / CELL);
    const c2 = Math.min(cols - 1, Math.floor((h.x + (h.w || CELL) - 1) / CELL));
    const r2 = Math.min(rows - 1, Math.floor((h.y + (h.h || CELL) - 1) / CELL));
    for (let r = r1; r <= r2; r++)
      for (let c = c1; c <= c2; c++)
        if (grid[r][c] !== 1) grid[r][c] = 2;
  }

  // Carve exit cells as walkable (exits may be on walls)
  for (const ex of exits) {
    const ec = Math.min(cols - 1, Math.max(0, Math.floor(ex.x / CELL)));
    const er = Math.min(rows - 1, Math.max(0, Math.floor(ex.y / CELL)));
    grid[er][ec] = 0;
    // Also carve adjacent cells to ensure connectivity
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = er + dr, nc = ec + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] === 1) {
          grid[nr][nc] = 0;
        }
      }
    }
  }

  return { grid, cols, rows };
}

function heuristic(r1, c1, r2, c2) {
  return Math.abs(r1 - r2) + Math.abs(c1 - c2);
}

function astar(grid, rows, cols, startR, startC, goalR, goalC, avoidHazards) {
  if (avoidHazards === undefined) avoidHazards = true;

  // Clamp
  startR = Math.min(rows - 1, Math.max(0, startR));
  startC = Math.min(cols - 1, Math.max(0, startC));
  goalR = Math.min(rows - 1, Math.max(0, goalR));
  goalC = Math.min(cols - 1, Math.max(0, goalC));

  if (startR === goalR && startC === goalC) return [[goalR, goalC]];

  const key = (r, c) => r * cols + c;
  const gScore = new Float32Array(rows * cols).fill(Infinity);
  const fScore = new Float32Array(rows * cols).fill(Infinity);
  const cameFrom = new Int32Array(rows * cols).fill(-1);
  const inOpen = new Uint8Array(rows * cols);

  const sk = key(startR, startC);
  gScore[sk] = 0;
  fScore[sk] = heuristic(startR, startC, goalR, goalC);
  inOpen[sk] = 1;

  // Simple priority queue using array (good enough for our grid sizes)
  const open = [sk];
  const dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
  const goalK = key(goalR, goalC);

  let iterations = 0;
  const MAX_ITER = rows * cols * 2;

  while (open.length > 0 && iterations++ < MAX_ITER) {
    // Find min fScore in open
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestIdx]]) bestIdx = i;
    }
    const curK = open[bestIdx];
    open.splice(bestIdx, 1);
    inOpen[curK] = 0;

    if (curK === goalK) {
      // Reconstruct path
      const path = [];
      let k = curK;
      while (k !== sk) {
        const r = Math.floor(k / cols), c = k % cols;
        path.unshift([r, c]);
        k = cameFrom[k];
      }
      return path;
    }

    const curR = Math.floor(curK / cols), curC = curK % cols;

    for (const [dr, dc] of dirs) {
      const nr = curR + dr, nc = curC + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const cellVal = grid[nr][nc];
      if (cellVal === 1) continue;
      if (avoidHazards && cellVal === 2) continue;

      const moveCost = (dr !== 0 && dc !== 0) ? 1.414 : 1.0;
      const hazardPenalty = cellVal === 2 ? 8 : 0;
      const nk = key(nr, nc);
      const tentG = gScore[curK] + moveCost + hazardPenalty;

      if (tentG < gScore[nk]) {
        cameFrom[nk] = curK;
        gScore[nk] = tentG;
        fScore[nk] = tentG + heuristic(nr, nc, goalR, goalC);
        if (!inOpen[nk]) {
          open.push(nk);
          inOpen[nk] = 1;
        }
      }
    }
  }

  // Retry without hazard avoidance
  if (avoidHazards) return astar(grid, rows, cols, startR, startC, goalR, goalC, false);
  return null;
}

function generateEvacuees(config, layout) {
  const total = parseInt(config.total_count) || 100;
  const familiar_pct = parseFloat(config.familiar_pct) || 60;
  const healthy_pct = parseFloat(config.healthy_pct) || 80;
  const sick_pct = parseFloat(config.sick_pct) || 10;
  const zones = layout.zones || [];
  const evacuees = [];

  for (let i = 0; i < total; i++) {
    const pct = (i / total) * 100;
    const health = pct < healthy_pct ? 'healthy' : pct < healthy_pct + sick_pct ? 'sick' : 'disabled';
    const familiar = pct < familiar_pct ? 'familiar' : 'unfamiliar';

    let x, y;
    if (zones.length > 0) {
      const zone = zones[i % zones.length];
      const zw = zone.w || 60, zh = zone.h || 60;
      x = zone.x + 5 + Math.random() * (zw - 10);
      y = zone.y + 5 + Math.random() * (zh - 10);
    } else {
      x = 30 + Math.random() * (layout.width - 60);
      y = 30 + Math.random() * (layout.height - 60);
    }

    evacuees.push({
      id: i + 1, health, familiar,
      speed: SPEEDS[health],
      x, y,
      status: 'waiting',
      evacuationTime: null,
      path: null,
      pathIndex: 0,
      progress: 0,
      targetExit: null,
      affected: false
    });
  }
  return evacuees;
}

function selectExit(evacuee, allExits, blockedExits, congestion) {
  const available = allExits.filter(e => !blockedExits.includes(e.id));
  if (available.length === 0) return null;

  const scored = available.map(exit => {
    const dist = Math.sqrt((evacuee.x - exit.x) ** 2 + (evacuee.y - exit.y) ** 2);
    const cong = (congestion[exit.id] || 0) * 2;
    const noise = (Math.random() - 0.5) * FAMILIARITY_NOISE[evacuee.familiar] * dist * 0.4;
    return { exit, score: dist + cong + noise };
  });
  scored.sort((a, b) => a.score - b.score);
  return scored[0].exit;
}

function runSimulation(layout, config, scenario) {
  const blockedExits = scenario.blocked_exits || [];
  const hazardLocations = scenario.hazard_locations || [];
  const allExits = layout.exits || [];

  const { grid, cols, rows } = buildGrid(layout, hazardLocations);

  const evacuees = generateEvacuees(config, layout);
  const congestion = {};
  allExits.forEach(e => { congestion[e.id] = 0; });

  // Assign paths
  for (const ev of evacuees) {
    const exit = selectExit(ev, allExits, blockedExits, congestion);
    if (!exit) { ev.status = 'trapped'; continue; }

    ev.targetExit = exit.id;
    congestion[exit.id]++;

    const startR = Math.min(rows - 1, Math.max(0, Math.floor(ev.y / CELL)));
    const startC = Math.min(cols - 1, Math.max(0, Math.floor(ev.x / CELL)));
    const goalR = Math.min(rows - 1, Math.max(0, Math.floor(exit.y / CELL)));
    const goalC = Math.min(cols - 1, Math.max(0, Math.floor(exit.x / CELL)));

    ev.path = astar(grid, rows, cols, startR, startC, goalR, goalC);
    ev.status = ev.path && ev.path.length > 0 ? 'evacuating' : 'trapped';
  }

  // Simulation loop
  const timeline = [];
  let tick = 0;
  const MAX_TICKS = 3000;

  while (tick < MAX_TICKS) {
    tick++;
    const time = tick * TICK;
    let activeCount = 0;

    // Build occupancy map for congestion
    const cellOcc = {};
    for (const ev of evacuees) {
      if (ev.status === 'evacuating') {
        const k = `${Math.floor(ev.y / CELL)},${Math.floor(ev.x / CELL)}`;
        cellOcc[k] = (cellOcc[k] || 0) + 1;
      }
    }

    for (const ev of evacuees) {
      if (ev.status !== 'evacuating') continue;
      activeCount++;

      // Check if reached end of path
      if (ev.pathIndex >= ev.path.length) {
        ev.status = 'evacuated';
        ev.evacuationTime = time;
        congestion[ev.targetExit] = Math.max(0, (congestion[ev.targetExit] || 1) - 1);
        activeCount--;
        continue;
      }

      const nextCell = ev.path[ev.pathIndex];
      const k = `${nextCell[0]},${nextCell[1]}`;
      const occ = cellOcc[k] || 1;
      const congFactor = Math.max(0.2, 1 - (occ - 1) * 0.12);
      const effectiveSpeed = ev.speed * congFactor;

      ev.progress += effectiveSpeed;
      if (ev.progress >= 1) {
        ev.progress -= 1;
        ev.y = nextCell[0] * CELL + CELL / 2;
        ev.x = nextCell[1] * CELL + CELL / 2;
        ev.pathIndex++;
        if (grid[nextCell[0]]?.[nextCell[1]] === 2) ev.affected = true;
      }
    }

    if (tick % 10 === 0) {
      const evacuated = evacuees.filter(e => e.status === 'evacuated').length;
      const remaining = evacuees.filter(e => e.status === 'evacuating').length;
      timeline.push({ time: Math.round(time), evacuated, remaining });
    }

    if (activeCount === 0) break;
  }

  // Mark remaining as not_evacuated
  for (const ev of evacuees) {
    if (ev.status === 'evacuating' || ev.status === 'waiting') ev.status = 'not_evacuated';
  }

  const evacuated = evacuees.filter(e => e.status === 'evacuated');
  const totalTime = evacuated.length > 0 ? Math.max(...evacuated.map(e => e.evacuationTime)) : tick * TICK;
  const avgTime = evacuated.length > 0 ? evacuated.reduce((s, e) => s + e.evacuationTime, 0) / evacuated.length : 0;

  // Exit utilization
  const exitUtil = {};
  allExits.forEach(ex => {
    const count = evacuees.filter(e => e.targetExit === ex.id && e.status === 'evacuated').length;
    exitUtil[ex.id] = { name: ex.name || ex.id, count, pct: Math.round((count / Math.max(evacuees.length, 1)) * 100) };
  });

  // Bottleneck detection via path overlap
  const pathOverlap = {};
  for (const ev of evacuees) {
    if (!ev.path) continue;
    for (const [r, c] of ev.path) {
      const k = `${r},${c}`;
      pathOverlap[k] = (pathOverlap[k] || 0) + 1;
    }
  }
  const threshold = Math.max(5, evacuees.length * 0.04);
  const bottlenecks = Object.entries(pathOverlap)
    .filter(([, v]) => v >= threshold)
    .map(([k, count]) => {
      const [r, c] = k.split(',').map(Number);
      return { r, c, x: c * CELL + CELL / 2, y: r * CELL + CELL / 2, count };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const densityMap = Object.entries(pathOverlap)
    .filter(([, v]) => v > 2)
    .map(([k, count]) => {
      const [r, c] = k.split(',').map(Number);
      return { x: c * CELL + CELL / 2, y: r * CELL + CELL / 2, count };
    })
    .slice(0, 200);

  return {
    total_evacuation_time: Math.round(totalTime),
    average_evacuation_time: Math.round(avgTime),
    total_evacuated: evacuated.length,
    total_remaining: evacuees.filter(e => e.status === 'not_evacuated').length,
    total_affected: evacuees.filter(e => e.affected).length,
    exit_utilization: exitUtil,
    bottlenecks,
    crowd_density: densityMap,
    timeline,
    evacuee_details: evacuees.map(e => ({
      id: e.id, health: e.health, familiar: e.familiar,
      status: e.status, evacuationTime: e.evacuationTime,
      targetExit: e.targetExit, affected: e.affected,
      finalX: Math.round(e.x), finalY: Math.round(e.y)
    })),
    metrics: {
      trapped: evacuees.filter(e => e.status === 'trapped').length,
      affected_pct: Math.round((evacuees.filter(e => e.affected).length / Math.max(evacuees.length, 1)) * 100),
      bottleneck_count: bottlenecks.length,
      max_density: Math.max(...Object.values(pathOverlap), 0)
    }
  };
}

module.exports = { runSimulation };
