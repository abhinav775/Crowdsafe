Pages.ai = async (el, building) => {
  const sessionId = genSessionId();
  el.innerHTML = `
    <div class="page-header" style="margin-bottom:16px;">
      <h2>🤖 CrowdSafe AI Assistant</h2>
      <p>Conversational AI powered by your simulation data — ask anything about evacuations, emergencies, or event planning</p>
    </div>

    <div style="display:grid;grid-template-columns:1fr 300px;gap:16px;height:calc(100vh - 200px);min-height:500px;">

      <!-- CHAT PANEL -->
      <div style="display:flex;flex-direction:column;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;">

        <!-- Chat header -->
        <div style="padding:14px 18px;border-bottom:1px solid var(--border);background:linear-gradient(90deg,rgba(79,110,247,0.12),rgba(124,58,237,0.08));display:flex;align-items:center;gap:10px;">
          <div style="width:38px;height:38px;background:linear-gradient(135deg,#4f6ef7,#7c3aed);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;">🤖</div>
          <div>
            <div style="font-weight:700;font-size:14px;">CrowdSafe AI Assistant</div>
            <div style="font-size:11px;color:var(--text3);">Analyzing simulation data for ${building ? `<strong style="color:var(--accent)">${building.name}</strong>` : 'all buildings'}</div>
          </div>
          <div id="aiStatus" style="margin-left:auto;font-size:11px;color:var(--success);">● Ready</div>
        </div>

        <!-- Messages -->
        <div id="chatMessages" style="flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:14px;">
          <div class="chat-msg assistant">
            <div class="chat-avatar">🤖</div>
            <div class="chat-bubble">
              <strong>Hello! I'm the CrowdSafe AI Assistant.</strong><br><br>
              I have access to all your evacuation simulation data and can help with:<br>
              • Analyzing past simulation results<br>
              • Identifying bottlenecks and risks<br>
              • Comparing evacuation scenarios<br>
              • Emergency planning recommendations<br>
              • Event safety and crowd management advice<br><br>
              ${building ? `I'm currently analyzing data for <strong>${building.name}</strong>. What would you like to know?` : '⚠️ Select a building from the top bar for building-specific analysis.'}
            </div>
          </div>
        </div>

        <!-- Suggested quick questions -->
        <div id="suggestionsRow" style="padding:8px 12px;border-top:1px solid var(--border);display:flex;gap:6px;overflow-x:auto;flex-shrink:0;">
          ${[
            'What happened when Exit B was blocked?',
            'Which exit performed best?',
            'Where are the bottlenecks?',
            'Worst scenario?',
            'Event for 600 people — suggestions?',
            'How to reduce congestion?',
            'Compare all scenarios',
            'Where to place first aid?'
          ].map(q => `<button class="btn btn-ghost btn-sm" style="white-space:nowrap;font-size:11px;" onclick="askSuggestion('${q.replace(/'/g,"\\'")}')">💬 ${q}</button>`).join('')}
        </div>

        <!-- Input -->
        <div style="padding:12px;border-top:1px solid var(--border);display:flex;gap:8px;background:var(--surface);">
          <textarea id="chatInput" class="chat-input" rows="2"
            placeholder="Ask about simulations, exits, bottlenecks, emergency planning, event safety…"
            onkeydown="handleChatKey(event)"
            style="flex:1;resize:none;"></textarea>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <button class="btn btn-primary" id="sendBtn" onclick="sendMessage()" style="height:100%;">
              <span id="sendBtnText">Send ↵</span>
            </button>
          </div>
        </div>
      </div>

      <!-- RIGHT SIDEBAR -->
      <div style="display:flex;flex-direction:column;gap:12px;overflow-y:auto;">

        <!-- Simulation context -->
        <div class="card">
          <div class="card-header"><span class="card-title">📊 Simulation Data</span></div>
          <div id="contextSummary"><div class="flex items-center gap-2"><div class="spinner"></div></div></div>
        </div>

        <!-- All suggested questions -->
        <div class="card">
          <div class="card-header"><span class="card-title">💡 Suggested Questions</span></div>
          <div style="display:flex;flex-direction:column;gap:5px;">
            ${[
              ['🚪', 'What happened when Exit B was blocked?'],
              ['📊', 'Which exit performed best in previous simulations?'],
              ['⚠️', 'Where are the major bottlenecks?'],
              ['🔴', 'Which scenario had the worst evacuation time?'],
              ['🔀', 'What is the difference between normal and blocked exit scenarios?'],
              ['🎪', 'We are planning an event for 600 people. What improvements can you suggest?'],
              ['🌊', 'How can we reduce congestion near exits?'],
              ['🏥', 'Where should first-aid facilities be placed?'],
              ['💨', 'Which scenario had the most affected occupants?'],
              ['🚨', 'What happens if multiple exits are blocked simultaneously?'],
              ['👥', 'How does crowd familiarity affect evacuation time?'],
              ['♿', 'How do mobility-limited occupants affect evacuation?']
            ].map(([icon, q]) => `
              <button class="btn btn-ghost btn-sm" style="text-align:left;justify-content:flex-start;font-size:12px;padding:7px 10px;" onclick="askSuggestion('${q.replace(/'/g,"\\'")}')">
                ${icon} ${q}
              </button>`).join('')}
          </div>
        </div>

        <!-- Disclaimer -->
        <div style="padding:10px 12px;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.25);border-radius:8px;font-size:11px;color:var(--text2);line-height:1.6;">
          ⚠️ <strong>Disclaimer:</strong> AI recommendations are based on simulation data only. They do not replace official emergency procedures, fire department instructions, or certified safety systems.
        </div>
      </div>
    </div>
  `;

  // Load context summary
  try {
    const results = await API.get('/simulations');
    const simulated = results.filter(r => r.total_evacuation_time);
    if (simulated.length === 0) {
      document.getElementById('contextSummary').innerHTML = `<p class="text-sm text-muted">No simulations yet. Run simulations first.</p>`;
    } else {
      const best = simulated.reduce((a, b) => a.total_evacuation_time < b.total_evacuation_time ? a : b);
      const worst = simulated.reduce((a, b) => a.total_evacuation_time > b.total_evacuation_time ? a : b);
      document.getElementById('contextSummary').innerHTML = `
        <div style="font-size:12px;display:flex;flex-direction:column;gap:6px;">
          <div class="flex justify-between"><span class="text-muted">Simulations:</span><strong>${simulated.length}</strong></div>
          <div class="flex justify-between"><span class="text-muted">Best time:</span><strong class="text-success">${fmtTime(best.total_evacuation_time)}</strong></div>
          <div class="flex justify-between"><span class="text-muted">Worst time:</span><strong class="text-danger">${fmtTime(worst.total_evacuation_time)}</strong></div>
          <div style="margin-top:4px;padding-top:6px;border-top:1px solid var(--border);">
            ${simulated.map(r => `<div style="padding:3px 0;color:var(--text3);font-size:11px;">• ${r.scenario_name}</div>`).join('')}
          </div>
        </div>`;
    }
  } catch {}

  const messages = [];

  window.handleChatKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  window.askSuggestion = (q) => {
    document.getElementById('chatInput').value = q;
    // Hide suggestions row after first use
    document.getElementById('suggestionsRow').style.display = 'none';
    sendMessage();
  };

  window.sendMessage = async () => {
    const input = document.getElementById('chatInput');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';

    appendMessage('user', text);
    messages.push({ role: 'user', content: text });

    const sendBtn = document.getElementById('sendBtn');
    sendBtn.disabled = true;
    document.getElementById('aiStatus').innerHTML = '<span style="color:var(--warning);">● Thinking…</span>';
    const typingId = appendTyping();

    try {
      const res = await API.post('/ai/chat', {
        messages: messages.slice(-12),
        building_id: building?.id || null,
        session_id: sessionId
      });
      removeTyping(typingId);
      appendMessage('assistant', res.reply);
      messages.push({ role: 'assistant', content: res.reply });
      document.getElementById('aiStatus').innerHTML = '<span style="color:var(--success);">● Ready</span>';
    } catch (e) {
      removeTyping(typingId);
      appendMessage('assistant', '❌ Error connecting to AI: ' + e.message);
      document.getElementById('aiStatus').innerHTML = '<span style="color:var(--danger);">● Error</span>';
    }
    sendBtn.disabled = false;
    input.focus();
  };

  function renderContent(text) {
    return text
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/^• (.+)$/gm, '<span style="display:block;padding-left:12px;">• $1</span>')
      .replace(/^(\d+)\. (.+)$/gm, '<span style="display:block;padding-left:12px;">$1. $2</span>')
      .replace(/\n\n/g, '<br><br>')
      .replace(/\n/g, '<br>');
  }

  function appendMessage(role, content) {
    const container = document.getElementById('chatMessages');
    const div = document.createElement('div');
    div.className = `chat-msg ${role}`;
    div.innerHTML = `
      <div class="chat-avatar">${role === 'user' ? '👤' : '🤖'}</div>
      <div class="chat-bubble">${renderContent(content)}</div>
    `;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
  }

  function appendTyping() {
    const container = document.getElementById('chatMessages');
    const id = 'typing_' + Date.now();
    const div = document.createElement('div');
    div.className = 'chat-msg assistant';
    div.id = id;
    div.innerHTML = `<div class="chat-avatar">🤖</div>
      <div class="chat-bubble" style="display:flex;align-items:center;gap:6px;">
        <div class="spinner" style="width:14px;height:14px;"></div>
        <span style="font-size:12px;color:var(--text3);">Analyzing simulation data…</span>
      </div>`;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
    return id;
  }

  function removeTyping(id) { document.getElementById(id)?.remove(); }
};

window.Pages = Pages;
