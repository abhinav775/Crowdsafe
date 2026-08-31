Auth.requireAuth();

const App = {
  currentPage: 'dashboard',
  currentBuilding: null,
  buildings: [],
  sseSource: null,

  async init() {
    const user = Auth.getUser();
    if (user) document.getElementById('sidebarUser').textContent = user.username;

    // Mobile menu
    const menuBtn = document.getElementById('menuBtn');
    if (window.innerWidth <= 768) { menuBtn.style.display = 'flex'; }
    menuBtn.addEventListener('click', () => document.getElementById('sidebar').classList.toggle('open'));

    // Nav
    document.querySelectorAll('.nav-item[data-page]').forEach(btn => {
      btn.addEventListener('click', () => this.navigate(btn.dataset.page));
    });

    // Building selector
    await this.loadBuildings();
    document.getElementById('buildingSelect').addEventListener('change', (e) => {
      this.currentBuilding = this.buildings.find(b => b.id == e.target.value) || null;
      this.render();
      if (this.currentBuilding) this.startSSE(this.currentBuilding.id);
    });

    // Auto-select first building
    if (this.buildings.length > 0) {
      this.currentBuilding = this.buildings[0];
      document.getElementById('buildingSelect').value = this.buildings[0].id;
      this.startSSE(this.buildings[0].id);
    }

    this.navigate('dashboard');
  },

  async loadBuildings() {
    try {
      this.buildings = await API.get('/buildings');
      const sel = document.getElementById('buildingSelect');
      sel.innerHTML = '<option value="">Select Building…</option>';
      this.buildings.forEach(b => {
        const opt = document.createElement('option');
        opt.value = b.id; opt.textContent = b.name;
        sel.appendChild(opt);
      });
    } catch (e) { console.error(e); }
  },

  startSSE(buildingId) {
    if (this.sseSource) this.sseSource.close();
    this.sseSource = new EventSource(`/api/emergency/stream`);
    this.sseSource.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === 'emergency_update') {
        const em = msg.data;
        const ind = document.getElementById('emergencyIndicator');
        if (em.is_active && em.building_id == buildingId) {
          ind.classList.remove('hidden');
        } else {
          ind.classList.add('hidden');
        }
        // Re-render current page if relevant
        if (['dashboard', 'emergency'].includes(this.currentPage)) this.render();
      }
    };
  },

  navigate(page) {
    this.currentPage = page;
    document.querySelectorAll('.nav-item[data-page]').forEach(b => {
      b.classList.toggle('active', b.dataset.page === page);
    });
    const titles = {
      dashboard: 'Dashboard', buildings: 'Buildings', evacuees: 'Evacuee Configuration',
      scenarios: 'Scenarios', simulate: 'Run Simulation', results: 'Simulation Results',
      compare: 'Compare Scenarios', emergency: 'Emergency Control', qr: 'QR Access', ai: 'AI Assistant'
    };
    document.getElementById('pageTitle').textContent = titles[page] || page;
    this.render();
  },

  render() {
    const content = document.getElementById('pageContent');
    const pages = { dashboard: Pages.dashboard, buildings: Pages.buildings, evacuees: Pages.evacuees, scenarios: Pages.scenarios, simulate: Pages.simulate, results: Pages.results, compare: Pages.compare, emergency: Pages.emergency, qr: Pages.qr, ai: Pages.ai };
    const fn = pages[this.currentPage];
    if (fn) fn(content, this.currentBuilding, this.buildings);
  },

  refreshBuildings() {
    this.loadBuildings().then(() => {
      if (this.currentBuilding) {
        document.getElementById('buildingSelect').value = this.currentBuilding.id;
      }
    });
  }
};

App.init();
