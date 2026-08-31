# 🛡️ CrowdSafe
### AI-Powered Evacuation Simulation & Event Safety Management System

A full-stack web application that simulates realistic evacuation scenarios, stores results in a database, and provides an AI-powered chatbot for emergency decision-making and event safety planning.

---

## 🚀 Quick Start

### Prerequisites
- Node.js v18+ 
- No other dependencies needed (uses pure-JS SQLite)

### 1. Install & Seed
```bash
cd backend
npm install
node seed.js        # populates 7 demo scenarios with real simulation data
```

### 2. Start Server
```bash
node server.js
```

### 3. Open App
- **Admin Dashboard:** http://localhost:3001/app.html  
- **Login:** `admin` / `admin123`
- **Public Emergency Page:** http://localhost:3001/emergency.html?building=1

---

## 🔑 Optional: Groq AI (for real LLM responses)

1. Get a free API key at https://console.groq.com
2. Edit `backend/.env`:
```
GROQ_API_KEY=your_key_here
```
3. Restart the server.

> Without a Groq key, the AI Assistant uses a built-in rule-based fallback that still answers questions from real simulation data.

---

## 📁 Project Structure

```
CrowdSafe/
├── backend/
│   ├── routes/          # Express API routes
│   │   ├── auth.js      # Login / register
│   │   ├── buildings.js # Building CRUD + public endpoint
│   │   ├── evacuees.js  # Evacuee configuration
│   │   ├── scenarios.js # Scenario management
│   │   ├── simulations.js # Run simulations + compare
│   │   ├── emergency.js # Emergency status + SSE stream
│   │   ├── ai.js        # AI chatbot endpoint
│   │   └── qr.js        # QR code generation
│   ├── services/
│   │   ├── simulation.js # A* pathfinding engine
│   │   └── ai.js         # Groq + RAG over simulation DB
│   ├── middleware/
│   │   └── auth.js       # JWT middleware
│   ├── db.js             # sql.js database layer
│   ├── server.js         # Express app entry point
│   └── seed.js           # Demo data seeder
└── frontend/
    ├── index.html        # Login page
    ├── app.html          # Admin SPA shell
    ├── emergency.html    # Public QR info page
    ├── css/main.css      # Design system
    └── js/
        ├── api.js        # API client + utilities
        ├── app.js        # SPA router
        └── pages/        # One file per page
            ├── dashboard.js
            ├── buildings.js
            ├── evacuees.js
            ├── scenarios.js
            ├── simulate.js
            ├── results.js
            ├── compare.js
            ├── emergency.js
            ├── qr.js
            └── ai.js
```

---

## 🎯 Features

### Simulation Engine
- Grid-based A* pathfinding (optimised with typed arrays)
- Crowd congestion modelling (cell occupancy slowdown)
- Hazard zone avoidance (fire / smoke)
- Blocked exit handling with automatic rerouting
- Evacuee characteristics: health status, familiarity, movement speed
- Bottleneck detection via path overlap analysis

### Admin Dashboard
| Page | Description |
|------|-------------|
| Dashboard | Overview stats, evacuation trend chart, exit status |
| Buildings | Create buildings, interactive layout editor (draw walls/exits/zones) |
| Evacuee Config | Configure crowd composition with sliders |
| Scenarios | Create scenarios (fire, smoke, blocked exits, custom) |
| Run Simulation | Select scenario, run, watch animated results |
| Results | Detailed metrics, timeline chart, exit utilisation, bottleneck table |
| Compare | Side-by-side comparison of multiple scenarios |
| Emergency Control | Live exit status, hazard zones, alert messages |
| QR Access | Generate QR code for public emergency info page |
| AI Assistant | Conversational chatbot with 10 suggested questions |

### AI Assistant
- Retrieves real simulation data before answering
- Works without Groq key (rule-based fallback)
- Answers questions about: bottlenecks, exit performance, worst scenarios, event planning
- Clearly labels general recommendations vs. simulation-backed findings
- Triggered automatically on emergency status updates

### Real-time Updates
- Server-Sent Events (SSE) for emergency status changes
- Emergency indicator in topbar updates live
- QR page auto-refreshes every 30 seconds

---

## 🧪 Demo Scenarios (pre-seeded)

| # | Scenario | Evacuees | Result |
|---|----------|----------|--------|
| 1 | Normal Evacuation | 300 | ~33s |
| 2 | Exit B Blocked | 300 | ~40s |
| 3 | Exit B Blocked + Smoke | 500 | ~56s |
| 4 | High Unfamiliar Crowd | 500 | ~35s |
| 5 | High Disabled Population | 500 | ~45s |
| 6 | Fire + Smoke + Blocked Exit | 500 | ~62s |
| 7 | Single Exit Crowd | 500 | ~43s |

---

## 🎓 Demonstration Flow

1. Login → Dashboard (see all 7 pre-run simulations)
2. Buildings → Layout Editor (view City Auditorium layout)
3. Run Simulation → select any scenario → watch animation
4. Results → view detailed metrics and charts
5. Compare → select 3+ scenarios → see comparison table
6. AI Assistant → ask: *"What happened when Exit B was blocked?"*
7. Emergency Control → activate emergency, block Exit B
8. QR Access → generate QR, open public page
9. AI Assistant → ask: *"We are planning an event for 600 people. What improvements can you suggest?"*

---

## ⚠️ Important Disclaimer

CrowdSafe is a **simulation and decision-support system** for academic and planning purposes.

AI recommendations do **not** replace:
- Fire department instructions
- Emergency responder decisions  
- Building safety regulations
- Professional evacuation plans
- Certified fire-safety systems

During a real emergency, always follow official instructions.

---

## 🔮 Future Scope

- BLE indoor positioning for live occupant tracking
- IoT fire/smoke sensor integration
- Mobile application (React Native)
- Camera-based crowd density estimation
- Integration with building management systems
- Advanced ML evacuation time prediction
