const Groq = require('groq-sdk');

let groq = null;
function getGroq() {
  if (!groq && process.env.GROQ_API_KEY && process.env.GROQ_API_KEY !== 'your_groq_api_key_here') {
    groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
  }
  return groq;
}

function retrieveContext(db, question, buildingId) {
  const q = question.toLowerCase();
  const context = { scenarios: [], results: [], emergency: null, building: null };

  if (buildingId) {
    const b = db.prepare('SELECT * FROM buildings WHERE id=?').get(buildingId);
    if (b) context.building = { ...b, layout: JSON.parse(b.layout) };

    const em = db.prepare('SELECT * FROM emergency_status WHERE building_id=? ORDER BY updated_at DESC LIMIT 1').get(buildingId);
    if (em) context.emergency = {
      ...em,
      blocked_exits: tryParse(em.blocked_exits, []),
      safe_exits: tryParse(em.safe_exits, []),
      hazard_zones: tryParse(em.hazard_zones, [])
    };
  }

  // Retrieve all scenarios + latest results for this building
  const scenarioQuery = buildingId
    ? 'SELECT s.*, r.total_evacuation_time, r.average_evacuation_time, r.total_evacuated, r.total_remaining, r.total_affected, r.exit_utilization, r.bottlenecks, r.metrics FROM scenarios s LEFT JOIN simulation_results r ON r.scenario_id=s.id AND r.id=(SELECT MAX(id) FROM simulation_results WHERE scenario_id=s.id) WHERE s.building_id=? ORDER BY s.created_at DESC'
    : 'SELECT s.*, r.total_evacuation_time, r.average_evacuation_time, r.total_evacuated, r.total_remaining, r.total_affected, r.exit_utilization, r.bottlenecks, r.metrics FROM scenarios s LEFT JOIN simulation_results r ON r.scenario_id=s.id AND r.id=(SELECT MAX(id) FROM simulation_results WHERE scenario_id=s.id) ORDER BY s.created_at DESC LIMIT 20';

  const rows = buildingId ? db.prepare(scenarioQuery).all(buildingId) : db.prepare(scenarioQuery).all();

  context.scenarios = rows.map(r => ({
    id: r.id, name: r.name, hazard_type: r.hazard_type,
    blocked_exits: tryParse(r.blocked_exits, []),
    hazard_locations: tryParse(r.hazard_locations, []),
    has_result: r.total_evacuation_time != null,
    total_evacuation_time: r.total_evacuation_time,
    average_evacuation_time: r.average_evacuation_time,
    total_evacuated: r.total_evacuated,
    total_remaining: r.total_remaining,
    total_affected: r.total_affected,
    exit_utilization: tryParse(r.exit_utilization, {}),
    bottlenecks: tryParse(r.bottlenecks, []),
    metrics: tryParse(r.metrics, {})
  }));

  return context;
}

function buildSystemPrompt(context) {
  const { building, scenarios, emergency } = context;
  const simulated = scenarios.filter(s => s.has_result);

  let prompt = `You are CrowdSafe AI Assistant, an expert evacuation simulation analyst and event safety advisor.
You ONLY answer questions based on the simulation data provided below. 
Do NOT invent simulation results. If data is insufficient, say so clearly.
Label general recommendations as "General Recommendation" not based on simulation data.

`;

  if (building) {
    const layout = building.layout;
    const exits = layout.exits || [];
    const zones = layout.zones || [];
    prompt += `BUILDING: ${building.name}\n`;
    prompt += `Exits: ${exits.map(e => e.name || e.id).join(', ')}\n`;
    prompt += `Zones: ${zones.map(z => z.name || z.id).join(', ')}\n\n`;
  }

  if (emergency && emergency.is_active) {
    prompt += `CURRENT EMERGENCY STATUS: ACTIVE\n`;
    prompt += `Type: ${emergency.emergency_type}\n`;
    prompt += `Blocked exits: ${emergency.blocked_exits.join(', ') || 'none'}\n`;
    prompt += `Safe exits: ${emergency.safe_exits.join(', ') || 'none'}\n`;
    prompt += `Hazard zones: ${emergency.hazard_zones.join(', ') || 'none'}\n`;
    prompt += `Alert: ${emergency.alert_message}\n\n`;
  }

  if (simulated.length === 0) {
    prompt += `SIMULATION DATA: No simulations have been run yet.\n`;
  } else {
    prompt += `SIMULATION RESULTS (${simulated.length} scenarios):\n`;
    for (const s of simulated) {
      const mins = Math.floor(s.total_evacuation_time / 60);
      const secs = s.total_evacuation_time % 60;
      const exits = Object.entries(s.exit_utilization).map(([id, v]) => `${v.name}: ${v.count} (${v.pct}%)`).join(', ');
      const bottlenecks = s.bottlenecks.slice(0, 3).map(b => `(${Math.round(b.x)},${Math.round(b.y)})`).join(', ');
      prompt += `\n[Scenario ${s.id}] "${s.name}"
  Hazard: ${s.hazard_type} | Blocked exits: ${s.blocked_exits.join(', ') || 'none'}
  Evacuation time: ${mins}m ${secs}s | Avg: ${Math.round(s.average_evacuation_time)}s
  Evacuated: ${s.total_evacuated} | Remaining: ${s.total_remaining} | Affected: ${s.total_affected}
  Exit utilization: ${exits || 'N/A'}
  Bottlenecks: ${bottlenecks || 'none detected'}
  Bottleneck count: ${s.metrics?.bottleneck_count || 0}\n`;
    }
  }

  prompt += `\nAnswer concisely. Reference specific scenario names/IDs when citing data. Always add: "⚠️ This is a simulation-based recommendation. Follow official emergency procedures during real emergencies."`;
  return prompt;
}

async function chat(db, messages, buildingId) {
  const lastUserMsg = [...messages].reverse().find(m => m.role === 'user')?.content || '';
  const context = retrieveContext(db, lastUserMsg, buildingId);
  const systemPrompt = buildSystemPrompt(context);

  const client = getGroq();
  if (!client) {
    // Fallback: rule-based response using retrieved data
    return fallbackResponse(lastUserMsg, context);
  }

  const completion = await client.chat.completions.create({
    model: 'llama3-8b-8192',
    messages: [
      { role: 'system', content: systemPrompt },
      ...messages.slice(-10)
    ],
    max_tokens: 600,
    temperature: 0.3
  });

  return completion.choices[0].message.content;
}

function fallbackResponse(question, context) {
  const q = question.toLowerCase();
  const simulated = context.scenarios.filter(s => s.has_result);

  if (simulated.length === 0) {
    return "No simulation data is available yet. Please run at least one simulation first, then I can analyze the results for you.";
  }

  // Worst scenario
  if (q.includes('worst') || q.includes('longest')) {
    const worst = simulated.reduce((a, b) => a.total_evacuation_time > b.total_evacuation_time ? a : b);
    const mins = Math.floor(worst.total_evacuation_time / 60), secs = worst.total_evacuation_time % 60;
    return `Based on simulation data, the worst-performing scenario was **"${worst.name}"** with an evacuation time of ${mins}m ${secs}s. It had ${worst.total_remaining} occupants who did not evacuate and ${worst.metrics?.bottleneck_count || 0} bottleneck areas.\n\n⚠️ This is a simulation-based recommendation. Follow official emergency procedures during real emergencies.`;
  }

  // Blocked exit
  if (q.includes('blocked') || q.includes('exit b')) {
    const relevant = simulated.filter(s => s.blocked_exits.length > 0);
    if (relevant.length === 0) return "No simulations with blocked exits found in the database.";
    const summary = relevant.map(s => {
      const mins = Math.floor(s.total_evacuation_time / 60), secs = s.total_evacuation_time % 60;
      return `• "${s.name}": ${mins}m ${secs}s evacuation time, ${s.total_remaining} not evacuated`;
    }).join('\n');
    return `Found ${relevant.length} simulation(s) with blocked exits:\n\n${summary}\n\n⚠️ This is a simulation-based recommendation. Follow official emergency procedures during real emergencies.`;
  }

  // Bottlenecks
  if (q.includes('bottleneck') || q.includes('congestion')) {
    const withBottlenecks = simulated.filter(s => s.bottlenecks.length > 0);
    if (withBottlenecks.length === 0) return "No significant bottlenecks were detected in the available simulations.";
    const worst = withBottlenecks.reduce((a, b) => a.bottlenecks.length > b.bottlenecks.length ? a : b);
    return `The most bottlenecks were found in **"${worst.name}"** with ${worst.bottlenecks.length} congestion points. The top bottleneck had ${worst.bottlenecks[0]?.count || 0} evacuees passing through it.\n\n⚠️ This is a simulation-based recommendation. Follow official emergency procedures during real emergencies.`;
  }

  // Best exit
  if (q.includes('best exit') || q.includes('preferred exit') || q.includes('which exit')) {
    const exitTotals = {};
    for (const s of simulated) {
      for (const [id, v] of Object.entries(s.exit_utilization)) {
        exitTotals[v.name] = (exitTotals[v.name] || 0) + v.count;
      }
    }
    if (Object.keys(exitTotals).length === 0) return "No exit utilization data available.";
    const best = Object.entries(exitTotals).sort((a, b) => b[1] - a[1])[0];
    return `Based on ${simulated.length} simulations, **${best[0]}** was used most frequently (${best[1]} total evacuees). However, high utilization can also indicate congestion — consider distributing crowd flow across multiple exits.\n\n⚠️ This is a simulation-based recommendation. Follow official emergency procedures during real emergencies.`;
  }

  // General summary
  const best = simulated.reduce((a, b) => a.total_evacuation_time < b.total_evacuation_time ? a : b);
  const worst = simulated.reduce((a, b) => a.total_evacuation_time > b.total_evacuation_time ? a : b);
  const bMins = Math.floor(best.total_evacuation_time / 60), bSecs = best.total_evacuation_time % 60;
  const wMins = Math.floor(worst.total_evacuation_time / 60), wSecs = worst.total_evacuation_time % 60;
  return `I have data from ${simulated.length} simulation(s).\n\n• Best scenario: "${best.name}" — ${bMins}m ${bSecs}s\n• Worst scenario: "${worst.name}" — ${wMins}m ${wSecs}s\n\nAsk me about specific scenarios, bottlenecks, exit performance, or emergency planning.\n\n⚠️ This is a simulation-based recommendation. Follow official emergency procedures during real emergencies.`;
}

function tryParse(v, d) { try { return JSON.parse(v); } catch { return d; } }

module.exports = { chat };
