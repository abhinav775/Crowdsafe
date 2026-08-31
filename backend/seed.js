require('dotenv').config();
const { initDb, getDb } = require('./db');
const { runSimulation } = require('./services/simulation');

async function main() {
  await initDb();
  const db = getDb();

  const layout = {
    width: 800, height: 600,
    walls: [
      { x: 0, y: 0, w: 800, h: 20 },
      { x: 0, y: 580, w: 800, h: 20 },
      { x: 0, y: 0, w: 20, h: 600 },
      { x: 780, y: 0, w: 20, h: 600 },
      { x: 200, y: 100, w: 20, h: 200 },
      { x: 580, y: 100, w: 20, h: 200 },
      { x: 200, y: 350, w: 180, h: 20 },
      { x: 420, y: 350, w: 180, h: 20 }
    ],
    exits: [
      { id: 'exit_a', name: 'Exit A', x: 100, y: 580 },
      { id: 'exit_b', name: 'Exit B', x: 400, y: 0 },
      { id: 'exit_c', name: 'Exit C', x: 700, y: 580 }
    ],
    zones: [
      { id: 'zone_1', name: 'Zone 1 (Stage)', x: 220, y: 30, w: 360, h: 80 },
      { id: 'zone_2', name: 'Zone 2 (Left Seating)', x: 30, y: 120, w: 160, h: 220 },
      { id: 'zone_3', name: 'Zone 3 (Center Seating)', x: 230, y: 120, w: 340, h: 220 },
      { id: 'zone_4', name: 'Zone 4 (Right Seating)', x: 610, y: 120, w: 160, h: 220 },
      { id: 'zone_5', name: 'Zone 5 (Lobby)', x: 30, y: 380, w: 740, h: 180 }
    ]
  };

  // Insert building if not exists
  let building = db.prepare('SELECT id FROM buildings WHERE name=?').get('City Auditorium');
  if (!building) {
    const r = db.prepare('INSERT INTO buildings (name, description, layout) VALUES (?,?,?)').run(
      'City Auditorium', 'Main demonstration venue with 3 exits and 5 zones', JSON.stringify(layout)
    );
    building = { id: r.lastInsertRowid };
  }
  const buildingId = building.id;
  console.log('Building ID:', buildingId);

  // Evacuee configs
  const configDefs = [
    { name: '300 Standard', total_count: 300, familiar_pct: 60, unfamiliar_pct: 40, healthy_pct: 80, sick_pct: 10, disabled_pct: 10 },
    { name: '500 Standard', total_count: 500, familiar_pct: 60, unfamiliar_pct: 40, healthy_pct: 80, sick_pct: 10, disabled_pct: 10 },
    { name: '500 Unfamiliar', total_count: 500, familiar_pct: 20, unfamiliar_pct: 80, healthy_pct: 80, sick_pct: 10, disabled_pct: 10 },
    { name: '500 High Disabled', total_count: 500, familiar_pct: 60, unfamiliar_pct: 40, healthy_pct: 50, sick_pct: 20, disabled_pct: 30 }
  ];

  const configIds = {};
  for (const c of configDefs) {
    let existing = db.prepare('SELECT id FROM evacuee_configs WHERE name=? AND building_id=?').get(c.name, buildingId);
    if (!existing) {
      const r = db.prepare('INSERT INTO evacuee_configs (building_id, name, total_count, familiar_pct, unfamiliar_pct, healthy_pct, sick_pct, disabled_pct) VALUES (?,?,?,?,?,?,?,?)').run(
        buildingId, c.name, c.total_count, c.familiar_pct, c.unfamiliar_pct, c.healthy_pct, c.sick_pct, c.disabled_pct
      );
      configIds[c.name] = r.lastInsertRowid;
    } else {
      configIds[c.name] = existing.id;
    }
  }

  // Scenarios
  const scenarioDefs = [
    { name: 'Test 1 – Normal Evacuation (300)', hazard_type: 'none', hazard_locations: [], blocked_exits: [], config: '300 Standard' },
    { name: 'Test 2 – Exit B Blocked (300)', hazard_type: 'none', hazard_locations: [], blocked_exits: ['exit_b'], config: '300 Standard' },
    { name: 'Test 3 – Exit B Blocked + Smoke (500)', hazard_type: 'smoke', hazard_locations: [{ x: 230, y: 120, w: 340, h: 220 }], blocked_exits: ['exit_b'], config: '500 Standard' },
    { name: 'Test 4 – High Unfamiliar (500)', hazard_type: 'none', hazard_locations: [], blocked_exits: [], config: '500 Unfamiliar' },
    { name: 'Test 5 – High Disabled (500)', hazard_type: 'none', hazard_locations: [], blocked_exits: [], config: '500 High Disabled' },
    { name: 'Test 6 – Fire + Smoke + Blocked Exit (500)', hazard_type: 'fire', hazard_locations: [{ x: 230, y: 120, w: 200, h: 150 }, { x: 30, y: 380, w: 300, h: 100 }], blocked_exits: ['exit_b'], config: '500 Standard' },
    { name: 'Test 7 – Single Exit Crowd (500)', hazard_type: 'none', hazard_locations: [], blocked_exits: ['exit_a', 'exit_c'], config: '500 Standard' }
  ];

  console.log('Running seed simulations...');
  for (const s of scenarioDefs) {
    const existing = db.prepare('SELECT id FROM scenarios WHERE name=? AND building_id=?').get(s.name, buildingId);
    if (existing) { console.log(`  Skipping: ${s.name}`); continue; }

    const sResult = db.prepare('INSERT INTO scenarios (building_id, evacuee_config_id, name, hazard_type, hazard_locations, blocked_exits) VALUES (?,?,?,?,?,?)').run(
      buildingId, configIds[s.config], s.name, s.hazard_type, JSON.stringify(s.hazard_locations), JSON.stringify(s.blocked_exits)
    );
    const scenarioId = sResult.lastInsertRowid;

    const config = db.prepare('SELECT * FROM evacuee_configs WHERE id=?').get(configIds[s.config]);
    const result = runSimulation(layout, config, { hazard_locations: s.hazard_locations, blocked_exits: s.blocked_exits });

    db.prepare('INSERT INTO simulation_results (scenario_id, total_evacuation_time, average_evacuation_time, total_evacuated, total_remaining, total_affected, exit_utilization, bottlenecks, crowd_density, evacuee_details, timeline, metrics) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(
      scenarioId, result.total_evacuation_time, result.average_evacuation_time,
      result.total_evacuated, result.total_remaining, result.total_affected,
      JSON.stringify(result.exit_utilization), JSON.stringify(result.bottlenecks),
      JSON.stringify(result.crowd_density), JSON.stringify(result.evacuee_details),
      JSON.stringify(result.timeline), JSON.stringify(result.metrics)
    );

    const mins = Math.floor(result.total_evacuation_time / 60), secs = result.total_evacuation_time % 60;
    console.log(`  ✓ ${s.name}: ${mins}m ${secs}s, evacuated ${result.total_evacuated}`);
  }

  // Default emergency status
  const emExisting = db.prepare('SELECT id FROM emergency_status WHERE building_id=?').get(buildingId);
  if (!emExisting) {
    db.prepare('INSERT INTO emergency_status (building_id, emergency_type, is_active, blocked_exits, safe_exits, hazard_zones, alert_message) VALUES (?,?,?,?,?,?,?)').run(
      buildingId, 'none', 0, '[]', '["exit_a","exit_b","exit_c"]', '[]', ''
    );
  }

  const { persist } = require('./db');
  persist();
  console.log('\n✅ Seed complete. Building ID:', buildingId);
  console.log('   Admin login: admin / admin123');
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
