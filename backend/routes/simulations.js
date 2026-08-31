const router = require('express').Router();
const { getDb } = require('../db');
const auth = require('../middleware/auth');
const { runSimulation } = require('../services/simulation');

router.get('/', auth, (req, res) => {
  const db = getDb();
  const { scenario_id } = req.query;
  const rows = scenario_id
    ? db.prepare('SELECT r.*, s.name as scenario_name FROM simulation_results r JOIN scenarios s ON r.scenario_id=s.id WHERE r.scenario_id=? ORDER BY r.created_at DESC').all(scenario_id)
    : db.prepare('SELECT r.*, s.name as scenario_name FROM simulation_results r JOIN scenarios s ON r.scenario_id=s.id ORDER BY r.created_at DESC').all();
  res.json(rows.map(parseResult));
});

router.get('/:id', auth, (req, res) => {
  const db = getDb();
  const r = db.prepare('SELECT r.*, s.name as scenario_name FROM simulation_results r JOIN scenarios s ON r.scenario_id=s.id WHERE r.id=?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Not found' });
  res.json(parseResult(r));
});

router.post('/run/:scenarioId', auth, (req, res) => {
  const db = getDb();
  const scenario = db.prepare('SELECT * FROM scenarios WHERE id=?').get(req.params.scenarioId);
  if (!scenario) return res.status(404).json({ error: 'Scenario not found' });

  const building = db.prepare('SELECT * FROM buildings WHERE id=?').get(scenario.building_id);
  if (!building) return res.status(404).json({ error: 'Building not found' });

  // Allow inline override of crowd config from the simulate page
  const override = req.body?.override_config;
  let config;
  if (override && override.total_count) {
    config = override;
  } else {
    const configId = scenario.evacuee_config_id;
    config = configId
      ? db.prepare('SELECT * FROM evacuee_configs WHERE id=?').get(configId)
      : db.prepare('SELECT * FROM evacuee_configs WHERE building_id=? ORDER BY created_at DESC LIMIT 1').get(scenario.building_id);
    if (!config) return res.status(400).json({ error: 'No evacuee configuration found. Create one under Evacuee Config first.' });
  }

  const layout = JSON.parse(building.layout);
  const scenarioData = {
    hazard_locations: JSON.parse(scenario.hazard_locations),
    blocked_exits: JSON.parse(scenario.blocked_exits),
    parameters: JSON.parse(scenario.parameters)
  };

  try {
    const result = runSimulation(layout, config, scenarioData);
    const inserted = db.prepare(`
      INSERT INTO simulation_results
        (scenario_id, total_evacuation_time, average_evacuation_time, total_evacuated,
         total_remaining, total_affected, exit_utilization, bottlenecks, crowd_density,
         evacuee_details, timeline, metrics)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(
      scenario.id,
      result.total_evacuation_time, result.average_evacuation_time,
      result.total_evacuated, result.total_remaining, result.total_affected,
      JSON.stringify(result.exit_utilization), JSON.stringify(result.bottlenecks),
      JSON.stringify(result.crowd_density), JSON.stringify(result.evacuee_details),
      JSON.stringify(result.timeline), JSON.stringify(result.metrics)
    );
    res.json({ id: inserted.lastInsertRowid, ...result });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Simulation failed: ' + e.message });
  }
});

router.get('/compare/:ids', auth, (req, res) => {
  const db = getDb();
  const ids = req.params.ids.split(',').map(Number);
  const results = ids.map(id => {
    const r = db.prepare('SELECT r.*, s.name as scenario_name, s.hazard_type, s.blocked_exits FROM simulation_results r JOIN scenarios s ON r.scenario_id=s.id WHERE r.scenario_id=? ORDER BY r.created_at DESC LIMIT 1').get(id);
    return r ? parseResult(r) : null;
  }).filter(Boolean);
  res.json(results);
});

function parseResult(r) {
  return {
    ...r,
    exit_utilization: tryParse(r.exit_utilization, {}),
    bottlenecks: tryParse(r.bottlenecks, []),
    crowd_density: tryParse(r.crowd_density, []),
    evacuee_details: tryParse(r.evacuee_details, []),
    timeline: tryParse(r.timeline, []),
    metrics: tryParse(r.metrics, {})
  };
}

function tryParse(v, def) {
  try { return JSON.parse(v); } catch { return def; }
}

module.exports = router;
