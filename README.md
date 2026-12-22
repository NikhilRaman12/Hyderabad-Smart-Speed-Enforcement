# VegaTrace Hyderabad

An independent multi-agent road-safety and speed-review pilot prototype modeled on Hyderabad traffic corridors (West / IT Corridor, Central, and East zones). Built to explore how auditable AI workflows can reduce disputed readings, catch reckless lane behavior, exempt emergency vehicles, and preserve an immutable reviewer audit trail.

> **Disclaimer:** This is an **independent pilot prototype** and is **not affiliated with, approved by, or endorsed by any government agency**. Roadside radar/RTSP camera feeds, sample license plates, corridor volumes, and notice dispatch are simulated; the multi-agent review pipeline, uploaded-frame vision inspection, evidence hashing, and cloud audit trail run live.

## Key Features

- **Corridor Overview & Schematic Map** — Interactive map of 6 representative Hyderabad corridors (ORR, PVNR Expressway, Hitech City, KBR Park Perimeter, Begumpet, Uppal) with hourly trend charts and priority review queue.
- **Live Corridor Tracker (Simulated)** — Real-time 60fps HTML5 Canvas tracking across 4 lanes demonstrating dual-gantry average speed (`distance ÷ Δt` with tolerance grace margin), lane-weaving and tailgating flags, and automatic emergency-vehicle exemption handoff to the review workbench.
- **Multi-Agent Adjudication Workbench (Live Gemini)** — Server-side 5-stage pipeline (`POST /api/agents/adjudicate`) using the `@google/genai` Interactions API with strict JSON schema output:
  1. Vision & ANPR Clarity Agent
  2. Speed Calibration Agent
  3. Registry & History Agent
  4. Statutory Rules Agent (reference Motor Vehicles Amendment Act, 2019 rates)
  5. Supervisor Orchestrator
- **Multimodal Frame Inspection (Live Gemini)** — Upload any road photograph (`POST /api/agents/inspect-frame`) to evaluate vehicle class, lighting/visibility conditions, and plate legibility without guessing blurred characters.
- **e-Challan Register & Corridor Rules** — Searchable, filterable, CSV-exportable ledger alongside editable corridor grace margins that feed directly into adjudication runs.
- **Immutable Audit Trail (Firebase Firestore)** — Google sign-in with owner-isolated cloud persistence, SHA-256 evidence fingerprints, and append-only audit logs where updates and deletes are blocked in `firestore.rules`.

## Live vs. Simulated Scope

| Capability | Status |
| --- | --- |
| 5-agent adjudication & structured JSON | Live (`server.ts` via Gemini Interactions API) |
| Uploaded road-frame vision inspection | Live (`server.ts` multimodal Gemini call) |
| Google Auth, Firestore persistence & security rules | Live (owner-isolated, long-polling enabled) |
| SHA-256 evidence hashing & append-only audit trail | Live (CSV export supported) |
| Doppler/LiDAR/RTSP feeds & corridor traffic volume | Simulated in Live Tracker & pilot seed data |
| Vehicle registry & emergency dispatch whitelist APIs | Modeled placeholders |
| External notice dispatch | Draft output only (no notices are sent) |

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide Icons
- **Backend:** Express (`server.ts`) with `@google/genai` Interactions API
- **Persistence & Security:** Firebase Auth (Google) + Cloud Firestore + hardened `firestore.rules`

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
3. Start the full-stack development server (port `3000`):
   ```bash
   npm run dev
   ```
4. Build and type-check:
   ```bash
   npm run lint && npm run build
   ```

## License

Apache-2.0
