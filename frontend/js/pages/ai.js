Pages.ai = async (el, building) => {
  const sessionId = genSessionId();
  el.innerHTML = `
    <div class="page-header"><h2>🤖 CrowdSafe AI Assistant</h2><p>Ask questions about simulations, emergencies, and event safety planning</p></div>
    <div class="grid grid-2 gap-4" style="align-items:start;">
      <div>
        <div class="chat-container">
          <div style="padding:12px 16px;border-bottom:1px solid var(--border);background:linear-gradient(90deg,rgba(79,110,247,0.1),rgba(124,58,237,0.1));">
            <div style="font-weight:600;font-size:14px;">🤖 CrowdSafe AI Assistant</div>
            <div style="font-size:11px;color:var(--text3);">Powered by simulation data • ${building ? building.name : 'No building selected'}</div>
          </div>
          <div class="chat-messages" id="chatMessages">
            <div class="chat-msg assistant">
              <div class="chat-avatar">🤖</div>
              <div class="chat-bubble">Hello! I'm the CrowdSafe AI Assistant. I can analyze your evacuation simulation data and help with emergency planning.

Ask me about:
• Previous simulation results
• Bottleneck locations
• Exit performance
• Emergency scenarios
• Event safety planning

${building ? `Currently analyzing: **${building.name}**` : '⚠️ Select a building from the top bar for building-specific analysis.'}</div>
            </div>
          </div>
          <div class="chat-input-row">
            <textarea class="chat-input" id="chatInput" rows="2" placeholder="Ask about simulations, exits, bottlenecks, event planning…" onkeydown="handleChatKey(event)"></textarea>
            <button class="btn btn-primary" id="sendBtn" onclick="sendMessage()">Send</button>
          </div>
        </div>
        <div class="alert alert-warning mt-3" style="font-size:12px;">
          ⚠️ AI recommendations are based on simulation data only. They do not replace official emergency procedures, fire department instructions, or certified safety systems.
        </div>
      </div>
      <div>
        <div class="card mb-3">
          <div class="card-header"><span class="card-title">Suggested Questions</span></div>
          <div style="display:flex;flex-direction:column;gap:6px;" id="suggestions">
            ${[
              'What happened when Exit B was blocked?',
              'Which exit performed best in previous simulations?',
              'Where are the major bottlenecks?',
              'Which scenario had the worst evacuation time?',
              'What is the difference between normal and blocked exit scenarios?',
              'We are planning an event for 600 people. What improvements can you suggest?',
              'How can we reduce congestion near exits?',
              'Where should first-aid facilities be placed?',
              'Which scenario had the most affected occupants?',
              'What happens if multiple exits are blocked simultaneously?'
            ].map(q => `<button class="btn btn-ghost btn-sm" style="text-align:left;justify-content:flex-start;" onclick="askSuggestion('${q.replace(/'/g, "\\'")}')">💬 ${q}</button>`).join('')}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><span class="card-title">Simulation Context</span></div>
          <div id="contextSummary"><div class="flex items-center gap-2"><div class="spinner"></div> Loading…</div></div>
        </div>
      </div>
    </div>
  `;

  // Load context summary
  try {
    const results = await API.get('/simulations');
    const simulated = results.filter(r => r.total_evacuation_time);
    document.getElementById('contextSummary').innerHTML = simulated.length === 0
      ? '<p class="text-muted text-sm">No simulations available. Run simulations first for AI analysis.</p>'
      : `<div style="font-size:13px;">
          <div class="flex justify-between mb-2"><span class="text-muted">Simulations available:</span><strong>${simulated.length}</strong></div>
          <div class="flex justify-between mb-2"><span class="text-muted">Best time:</span><strong class="text-success">${fmtTime(Math.min(...simulated.map(r => r.total_evacuation_time)))}</strong></div>
          <div class="flex justify-between mb-2"><span class="text-muted">Worst time:</span><strong class="text-danger">${fmtTime(Math.max(...simulated.map(r => r.total_evacuation_time)))}</strong></div>
          <div style="margin-top:10px;font-size:12px;color:var(--text3);">Scenarios: ${simulated.map(r => r.scenario_name).join(', ')}</div>
        </div>`;
  } catch {}

  const messages = [];

  window.handleChatKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  window.askSuggestion = (q) => {
    document.getElementById('chatInput').value = q;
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
    const typingId = appendTyping();

    try {
      const res = await API.post('/ai/chat', {
        messages: messages.slice(-10),
        building_id: building?.id || null,
        session_id: sessionId
      });
      removeTyping(typingId);
      appendMessage('assistant', res.reply);
      messages.push({ role: 'assistant', content: res.reply });
    } catch (e) {
      removeTyping(typingId);
      appendMessage('assistant', '❌ Error: ' + e.message);
    }
    sendBtn.disabled = false;
  };

  function appendMessage(role, content) {
    const container = document.getElementById('chatMessages');
    const div = document.createElement('div');
    div.className = `chat-msg ${role}`;
    div.innerHTML = `
      <div class="chat-avatar">${role === 'user' ? '👤' : '🤖'}</div>
      <div class="chat-bubble">${escapeHtml(content).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>')}</div>
    `;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
    return div;
  }

  function appendTyping() {
    const container = document.getElementById('chatMessages');
    const id = 'typing_' + Date.now();
    const div = document.createElement('div');
    div.className = 'chat-msg assistant';
    div.id = id;
    div.innerHTML = `<div class="chat-avatar">🤖</div><div class="chat-bubble"><div class="spinner" style="width:16px;height:16px;"></div></div>`;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
    return id;
  }

  function removeTyping(id) {
    document.getElementById(id)?.remove();
  }

  function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
};

window.Pages = Pages;
