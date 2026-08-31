/**
 * CrowdSafe Simulation Engine
 * Grid-based A* pathfinding with crowd congestion, hazard avoidance, evacuee characteristics
 */

const CELL = 20; // grid cell size in pixels
const TICK = 0.5; // seconds per simulation step

// Speed in cells/tick by health status
const SPEEDS = { healthy: 1.0, sick: 0.55, disabled: 0.35 };
// Familiarity affects exit selection randomness
const FAMILIARITY_NOISE = { familiar: 0.05, unfamiliar: 0.35 };

function buildGrid(layout) {
  const { width, height, walls = [], hazards = [], blockedExits = [] } = layout;
  const cols = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  // 0 = walkable, 1 = wall, 2 = hazard
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(0));

  for (const w of walls) {
    const c1 = Math.floor(w.x / CELL), r1 = Math.floor(w.y / CELL);
    const c2 = Math.floor((w.x + w.w) / CELL), r2 = Math.floor((w.y + w.h) / CELL);
    for (let r = r1; r <= r2 && r < rows; r++)
      for (let c = c1; c <= c2 && c < cols; c++)
        grid[r][c] = 1;
  }

  for (const h of hazards) {
    const c1 = Math.floor(h.x / CELL), r1 = Math.floor(h.y / CELL);
    const c2 = Math.floor((h.x + (h.w || CELL)) / CELL), r2 = Math.floor((h.y + (h.h || CELL)) / CELL);
    for (let r = r1; r <= r2 && r < rows; r++)
      for (let c = c1; c <= c2 && c < cols; c++)
        if (grid[r][c] !== 1) grid[r][c] = 2;
  }

  return { grid, cols, rows };
}

function heuristic(a, b) {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
}

function astar(grid, rows, cols, start, goal, avoidHazards = true) {
  const key = (r, c) => r * cols + c;
  const open = new Map();
  const gScore = new Map();
  const fScore = new Map();
  const cameFrom = new Map();

  const sk = key(start[0], start[1]);
  gScore.set(sk, 0);
  fScore.set(sk, heuristic(start, goal));
  open.set(sk, start);

  const dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];

  while (open.size > 0) {
    let cur = null, curK = null, best = Infinity;
    for (const [k, node] of open) {
      const f = fScore.get(k) ?? Infinity;
      if (f < best) { best = f; cur = node; curK = k; }
    }
    open.delete(curK);

    if (cur[0] === goal[0] && cur[1] === goal[1]) {
      const path = [];
      let k = curK;
      while (cameFrom.has(k)) {
        const n = cameFrom.get(k);
        path.unshift(n);
        k = key(n[0], n[1]);
      }
      path.push(goal);
      return path;
    }

    for (const [dr, dc] of dirs) {
      const nr = cur[0] + dr, nc = cur[1] + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const cell = grid[nr][nc];
      if (cell === 1) continue;
      if (avoidHazards && cell === 2) continue;

      const moveCost = (dr !== 0 && dc !== 0) ? 1.414 : 1;
      const hazardPenalty = cell === 2 ? 5 : 0;
      const nk = key(nr, nc);
      const tentG = (gScore.get(curK) ?? Infinity) + moveCost + hazardPenalty;

      if (tentG < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, cur);
        gScore.set(nk, tentG);
        fScore.set(nk, tentG + heuristic([nr, nc], goal));
        open.set(nk, [nr, nc]);
      }
    }
  }
  // If no path avoiding hazards, retry through hazards
  if (avoidHazards) return astar(grid, rows, cols, start, goal, false);
  return null;
}

function generateEvacuees(config, layout) {
  const { total_count, familiar_pct, healthy_pct, sick_pct, disabled_pct } = config;
  const zones = layout.zones || [];
  const evacuees = [];

  for (let i = 0; i < total_count; i++) {
    const roll = (i / total_count) * 100;
    const health = roll < healthy_pct ? 'healthy' : roll < healthy_pct + sick_pct ? 'sick' : 'disabled';
    const familiar = (i / total_count) * 100 < familiar_pct ? 'familiar' : 'unfamiliar';
    const zone = zones.length > 0 ? zones[i % zones.length] : { x: 50 + Math.random() * (layout.width - 100), y: 50 + Math.random() * (layout.height - 100) };

    evacuees.push({
      id: i + 1,
      health,
      familiar,
      speed: SPEEDS[health],
      x: zone.x + (Math.random() - 0.5) * (zone.w || 40),
      y: zone.y + (Math.random() - 0.5) * (zone.h || 40),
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

function selectExit(evacuee, exits, blockedExits, grid, rows, cols, congestion) {
  const available = exits.filter(e => !blockedExits.includes(e.id));
  if (available.length === 0) return null;

  const ec = Math.floor(evacuee.x / CELL);
  const er = Math.floor(evacuee.y / CELL);

  // Score each exit: distance + congestion penalty + familiarity noise
  const scored = available.map(exit => {
    const xc = Math.floor(exit.x / CELL);
    const xr = Math.floor(exit.y / CELL);
    const dist = Math.sqrt((ec - xc) ** 2 + (er - xr) ** 2);
    const cong = (congestion[exit.id] || 0) * 3;
    const noise = (Math.random() - 0.5) * FAMILIARITY_NOISE[evacuee.familiar] * 20;
    return { exit, score: dist + cong + noise };
  });

  scored.sort((a, b) => a.score - b.score);
  return scored[0].exit;
}

function runSimulation(layout, config, scenario) {
  const { grid, cols, rows } = buildGrid({
    ...layout,
    hazards: scenario.hazard_locations || [],
    blockedExits: scenario.blocked_exits || []
  });

  const exits = (layout.exits || []).filter(e => !(scenario.blocked_exits || []).includes(e.id));
  const allExits = layout.exits || [];
  const blockedExits = scenario.blocked_exits || [];

  const evacuees = generateEvacuees(config, layout);
  const congestion = {}; // exit_id -> count of evacuees heading there
  allExits.forEach(e => { congestion[e.id] = 0; });

  // Assign initial paths
  for (const ev of evacuees) {
    const exit = selectExit(ev, allExits, blockedExits, grid, rows, cols, congestion);
    if (!exit) { ev.status = 'trapped'; continue; }
    ev.targetExit = exit.id;
    congestion[exit.id] = (congestion[exit.id] || 0) + 1;

    const startCell = [Math.min(rows - 1, Math.max(0, Math.floor(ev.y / CELL))), Math.min(cols - 1, Math.max(0, Math.floor(ev.x / CELL)))];
    const goalCell = [Math.min(rows - 1, Math.max(0, Math.floor(exit.y / CELL))), Math.min(cols - 1, Math.max(0, Math.floor(exit.x / CELL)))];
    ev.path = astar(grid, rows, cols, startCell, goalCell);
    ev.status = ev.path ? 'evacuating' : 'trapped';
  }

  // Simulate ticks
  const timeline = [];
  const cellOccupancy = {}; // "r,c" -> count
  let tick = 0;
  const MAX_TICKS = 2000;

  while (tick < MAX_TICKS) {
    tick++;
    const time = tick * TICK;
    let activeCount = 0;

    // Reset occupancy
    Object.keys(cellOccupancy).forEach(k => { cellOccupancy[k] = 0; });
    for (const ev of evacuees) {
      if (ev.status === 'evacuating') {
        const r = Math.floor(ev.y / CELL), c = Math.floor(ev.x / CELL);
        const k = `${r},${c}`;
        cellOccupancy[k] = (cellOccupancy[k] || 0) + 1;
      }
    }

    for (const ev of evacuees) {
      if (ev.status !== 'evacuating') continue;
      activeCount++;

      if (!ev.path || ev.pathIndex >= ev.path.length) {
        ev.status = 'evacuated';
        ev.evacuationTime = time;
        congestion[ev.targetExit] = Math.max(0, (congestion[ev.targetExit] || 1) - 1);
        continue;
      }

      const nextCell = ev.path[ev.pathIndex];
      const k = `${nextCell[0]},${nextCell[1]}`;
      const occ = cellOccupancy[k] || 0;
      // Congestion slowdown: more people = slower movement
      const congestionFactor = Math.max(0.2, 1 - (occ - 1) * 0.15);
      const effectiveSpeed = ev.speed * congestionFactor;

      ev.progress += effectiveSpeed;
      if (ev.progress >= 1) {
        ev.progress = 0;
        ev.y = nextCell[0] * CELL + CELL / 2;
        ev.x = nextCell[1] * CELL + CELL / 2;
        ev.pathIndex++;

        // Check if in hazard zone
        const cell = grid[nextCell[0]]?.[nextCell[1]];
        if (cell === 2) ev.affected = true;
      }
    }

    // Record timeline snapshot every 10 ticks
    if (tick % 10 === 0) {
      const evacuated = evacuees.filter(e => e.status === 'evacuated').length;
      const remaining = evacuees.filter(e => e.status === 'evacuating' || e.status === 'waiting').length;
      timeline.push({ time: Math.round(time), evacuated, remaining });
    }

    if (activeCount === 0) break;
  }

  // Force remaining as trapped/not evacuated
  for (const ev of evacuees) {
    if (ev.status === 'evacuating' || ev.status === 'waiting') {
      ev.status = 'not_evacuated';
    }
  }

  const evacuated = evacuees.filter(e => e.status === 'evacuated');
  const totalTime = evacuated.length > 0 ? Math.max(...evacuated.map(e => e.evacuationTime)) : tick * TICK;
  const avgTime = evacuated.length > 0 ? evacuated.reduce((s, e) => s + e.evacuationTime, 0) / evacuated.length : 0;

  // Exit utilization
  const exitUtil = {};
  allExits.forEach(ex => {
    const count = evacuees.filter(e => e.targetExit === ex.id && e.status === 'evacuated').length;
    exitUtil[ex.id] = { name: ex.name || ex.id, count, pct: Math.round((count / evacuees.length) * 100) };
  });

  // Bottleneck detection: cells with high occupancy at any point
  const bottleneckCells = [];
  const occSnapshot = {};
  for (const ev of evacuees) {
    if (ev.path) {
      for (const cell of ev.path) {
        const k = `${cell[0]},${cell[1]}`;
        occSnapshot[k] = (occSnapshot[k] || 0) + 1;
      }
    }
  }
  const threshold = Math.max(5, evacuees.length * 0.05);
  for (const [k, count] of Object.entries(occSnapshot)) {
    if (count >= threshold) {
      const [r, c] = k.split(',').map(Number);
      bottleneckCells.push({ r, c, x: c * CELL + CELL / 2, y: r * CELL + CELL / 2, count });
    }
  }
  bottleneckCells.sort((a, b) => b.count - a.count);

  // Crowd density map (simplified)
  const densityMap = Object.entries(occSnapshot)
    .filter(([, v]) => v > 2)
    .map(([k, count]) => {
      const [r, c] = k.split(',').map(Number);
      return { x: c * CELL + CELL / 2, y: r * CELL + CELL / 2, count };
    });

  return {
    total_evacuation_time: Math.round(totalTime),
    average_evacuation_time: Math.round(avgTime),
    total_evacuated: evacuated.length,
    total_remaining: evacuees.filter(e => e.status === 'not_evacuated').length,
    total_affected: evacuees.filter(e => e.affected).length,
    exit_utilization: exitUtil,
    bottlenecks: bottleneckCells.slice(0, 10),
    crowd_density: densityMap.slice(0, 200),
    timeline,
    evacuee_details: evacuees.map(e => ({
      id: e.id, health: e.health, familiar: e.familiar,
      status: e.status, evacuationTime: e.evacuationTime,
      targetExit: e.targetExit, affected: e.affected,
      finalX: Math.round(e.x), finalY: Math.round(e.y)
    })),
    metrics: {
      trapped: evacuees.filter(e => e.status === 'trapped').length,
      affected_pct: Math.round((evacuees.filter(e => e.affected).length / evacuees.length) * 100),
      bottleneck_count: bottleneckCells.length,
      max_density: Math.max(...Object.values(occSnapshot), 0)
    }
  };
}

module.exports = { runSimulation };
