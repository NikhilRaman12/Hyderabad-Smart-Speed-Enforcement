import { ArrowRight } from 'lucide-react';

const CHALLENGES = [
  {
    index: '01',
    title: 'Single-point radar parallax & disputes',
    problem:
      'Drivers contest isolated speed-gun readings caused by camera angle drift, adjacent-lane reflections, or brief overtaking bursts.',
    solution:
      'The Speed Calibration Agent pairs Doppler speed with dual-gantry point-to-point average speed and subtracts cosine tolerance before penalizing.',
  },
  {
    index: '02',
    title: 'Occluded, dirty & non-standard plates',
    problem:
      'Monsoon mud, shadowed metro viaducts, and non-HSRP fonts produce misread plates and wrongful notices to innocent owners.',
    solution:
      'The Vision & ANPR Agent scores plate clarity and automatically routes captures below 85% confidence to human plate verification instead of auto-fining.',
  },
  {
    index: '03',
    title: 'Emergency & exempt vehicle false positives',
    problem:
      'Blind automated systems issue fines to 108 ambulances, fire tenders, and police response vehicles operating on active dispatch.',
    solution:
      'The Registry & History Agent cross-checks registration exemptions and active dispatch flags so exempted runs are dismissed with a full audit trail.',
  },
  {
    index: '04',
    title: 'Control-room officer verification backlog',
    problem:
      'Manual review of thousands of daily Hyderabad ORR and arterial captures creates multi-week e-Challan delays and inconsistent fine application.',
    solution:
      'The Supervisor Orchestrator prepares complete, statutory MV Act 2019 citation drafts so officers focus judgment strictly on edge cases.',
  },
];

const PIPELINE_STAGES = [
  {
    step: '01',
    name: 'Field Capture',
    detail: 'Doppler Radar · LiDAR · Dual-Gantry ANPR across ORR, PVNR & arterial flyovers',
  },
  {
    step: '02',
    name: 'Specialist Agents',
    detail: 'Vision, Physics Calibration, Registry History & Statutory Rules run in coordinated ADK 2.0 flow',
  },
  {
    step: '03',
    name: 'Supervisor Synthesis',
    detail: 'Gemini reconciles conflicting sensor signals and verifies due-process checks',
  },
  {
    step: '04',
    name: 'Human Sign-Off',
    detail: 'Reviewer authorization for final issue, manual hold, or exemption dismissal',
  },
  {
    step: '05',
    name: 'Dispatch & Audit',
    detail: 'Export-ready draft violation notice with attached photographic & calibration proof',
  },
];

const ROLLOUT_PHASES = [
  {
    phase: 'Phase 1 · Months 1–2',
    scope: 'ORR (Gachibowli–Shamshabad) & PVNR Expressway',
    goal: 'Shadow-mode calibration against existing speed-gun logs; tune false-positive threshold under 1%.',
  },
  {
    phase: 'Phase 2 · Months 3–4',
    scope: 'West Zone IT Corridor & KBR Park Buffer',
    goal: 'Enable reviewer-assisted draft notices for two-wheelers, school buffers, and peak-hour flyovers.',
  },
  {
    phase: 'Phase 3 · Months 5–6',
    scope: 'City-Wide East & Central Zone Readiness',
    goal: 'Support API integration for repeat-offender flagging and interstate commercial carrier records.',
  },
];

export function ArchitectureView() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
          Multi-Agent System Blueprint
        </h2>
        <p className="text-sm text-slate-600 mt-1 max-w-2xl">
          An independent prototype architected for future adoption by municipal road-safety teams and transport operators, with full audit traceability and human oversight. Not affiliated with or endorsed by any government agency.
        </p>
      </div>

      {/* Horizontal Orchestration Flow */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-base font-semibold text-slate-900 mb-1">
          End-to-End ADK 2.0 Enforcement Pipeline
        </h3>
        <p className="text-xs text-slate-500 mb-5">
          Every stage logs verifiable evidence before a citizen receives a statutory fine notice
        </p>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-stretch">
          {PIPELINE_STAGES.map((stage, idx) => (
            <div key={stage.step} className="relative flex items-stretch gap-2">
              <div className="flex-1 border border-slate-200 rounded-lg p-4 bg-slate-50/70">
                <div className="font-mono text-xs font-semibold text-blue-700">{stage.step}</div>
                <div className="text-sm font-semibold text-slate-900 mt-1">{stage.name}</div>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{stage.detail}</p>
              </div>
              {idx < PIPELINE_STAGES.length - 1 && (
                <div className="hidden md:flex items-center justify-center text-slate-300 shrink-0">
                  <ArrowRight className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Challenges & Solutions */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">
            Solving Systemic Speed-Control Challenges in India
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          <div className="divide-y divide-slate-200">
            {CHALLENGES.slice(0, 2).map((item) => (
              <div key={item.index} className="p-5 space-y-2">
                <div className="text-xs font-mono text-slate-400">{item.index}</div>
                <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  <span className="font-semibold text-slate-800">Challenge: </span>
                  {item.problem}
                </p>
                <p className="text-xs text-slate-700 leading-relaxed">
                  <span className="font-semibold text-blue-800">Agentic Resolution: </span>
                  {item.solution}
                </p>
              </div>
            ))}
          </div>
          <div className="divide-y divide-slate-200">
            {CHALLENGES.slice(2, 4).map((item) => (
              <div key={item.index} className="p-5 space-y-2">
                <div className="text-xs font-mono text-slate-400">{item.index}</div>
                <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  <span className="font-semibold text-slate-800">Challenge: </span>
                  {item.problem}
                </p>
                <p className="text-xs text-slate-700 leading-relaxed">
                  <span className="font-semibold text-blue-800">Agentic Resolution: </span>
                  {item.solution}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pilot Rollout Plan */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-base font-semibold text-slate-900 mb-4">
          Hyderabad 6-Month Municipal Pilot Rollout
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          {ROLLOUT_PHASES.map((item, idx) => (
            <div key={item.phase} className={idx > 0 ? 'pt-4 md:pt-0 md:pl-6' : ''}>
              <div className="font-mono text-xs font-semibold text-blue-700">{item.phase}</div>
              <div className="text-sm font-semibold text-slate-900 mt-1">{item.scope}</div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{item.goal}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Live vs Simulated Transparency Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">
            Prototype Validation Scope & Engineering Transparency
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Clear boundary between live production services running today and mocked hardware connectors
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 text-xs">
          <div className="p-5 space-y-2.5">
            <div className="font-semibold text-emerald-700">Live in This Application</div>
            <ul className="space-y-1.5 text-slate-700 list-disc pl-4 leading-relaxed">
              <li>Server-side 5-agent adjudication via Gemini Interactions API with strict JSON schema</li>
              <li>Multimodal frame inspection on any uploaded road photograph</li>
              <li>Google sign-in with owner-isolated Firestore persistence and security rules</li>
              <li>SHA-256 evidence hashing and append-only immutable audit logs (no update/delete)</li>
              <li>Interactive 60fps dual-gantry tracking simulation and CSV ledger exports</li>
            </ul>
          </div>
          <div className="p-5 space-y-2.5">
            <div className="font-semibold text-amber-700">Simulated / Integration-Ready</div>
            <ul className="space-y-1.5 text-slate-700 list-disc pl-4 leading-relaxed">
              <li>Roadside Doppler radar, LiDAR, and RTSP camera feeds (modeled in Live Tracker)</li>
              <li>Sample corridor traffic volumes and representative Hyderabad plate records</li>
              <li>External vehicle registration history and emergency dispatch whitelist APIs</li>
              <li>Official notice dispatch gateway (outputs draft notices only; nothing is sent)</li>
              <li>Hardware calibration certificates (planned per-gantry webhook field)</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
