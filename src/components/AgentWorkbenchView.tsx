import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  FileText,
  Loader2,
  Play,
  Plus,
  Scale,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ASSETS } from '../data/hyderabadData';
import type {
  AdjudicationResult,
  Corridor,
  VehicleClass,
  ViolationEvent,
  ViolationStatus,
} from '../types';

interface AgentWorkbenchViewProps {
  violations: ViolationEvent[];
  corridors: Corridor[];
  selectedId: string;
  onSelectId: (id: string) => void;
  onSaveAdjudication: (caseId: string, result: AdjudicationResult) => void;
  onUpdateCaseStatus: (
    caseId: string,
    status: ViolationStatus,
    note?: string,
    overrideFine?: number,
    overrideSection?: string
  ) => void;
  onAddViolation: (violation: ViolationEvent) => void;
}

interface FrameInspectionResult {
  detectedPlateText: string;
  plateReadable: boolean;
  vehicleClass: string;
  vehicleDescription: string;
  visibilityCondition: string;
  evidenceSuitability: string;
  observations: string[];
}

const STAGE_LABELS = [
  'Vision & ANPR Agent',
  'Speed Calibration Agent',
  'Registry & History Agent',
  'MV Act Adjudication Agent',
  'Supervisor Orchestrator',
];

export function AgentWorkbenchView({
  violations,
  corridors,
  selectedId,
  onSelectId,
  onSaveAdjudication,
  onUpdateCaseStatus,
  onAddViolation,
}: AgentWorkbenchViewProps) {
  const activeCase = violations.find((v) => v.id === selectedId) ?? violations[0];
  const activeCorridor = corridors.find((c) => c.id === activeCase?.corridorId) ?? corridors[0];

  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [officerNote, setOfficerNote] = useState(activeCase?.officerNote ?? '');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const [isInspectingFrame, setIsInspectingFrame] = useState(false);
  const [framePreview, setFramePreview] = useState<string | null>(null);
  const [frameResult, setFrameResult] = useState<FrameInspectionResult | null>(null);
  const [frameError, setFrameError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [showNewModal, setShowNewModal] = useState(false);
  const [newPlate, setNewPlate] = useState('TG 09 MK 6140');
  const [newCorridorId, setNewCorridorId] = useState(corridors[0]?.id ?? 'cor-orr-w');
  const [newVehicleClass, setNewVehicleClass] = useState<VehicleClass>('LMV (Private Car)');
  const [newRawSpeed, setNewRawSpeed] = useState(118);
  const [newClarity, setNewClarity] = useState(94);
  const [newPrior, setNewPrior] = useState(1);
  const [newExempt, setNewExempt] = useState(false);

  const isFinalized =
    activeCase?.status === 'Challan Issued' || activeCase?.status === 'Dismissed';

  useEffect(() => {
    const current = violations.find((v) => v.id === selectedId);
    setOfficerNote(current?.officerNote ?? '');
    setRunError(null);
    setActionFeedback(null);
    setFramePreview(null);
    setFrameResult(null);
    setFrameError(null);
  }, [selectedId]);

  if (!activeCase) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <p className="text-sm font-medium text-slate-800">No captures available</p>
      </div>
    );
  }

  const graceMargin = activeCorridor?.graceMarginKmh ?? 4;
  const calibratedEstimate = Math.max(0, activeCase.rawSpeedKmh - activeCase.sensorToleranceKmh);
  const thresholdSpeed = activeCase.speedLimitKmh + graceMargin;
  const excessEstimate = calibratedEstimate - activeCase.speedLimitKmh;

  const handleSelectCase = (id: string) => {
    onSelectId(id);
    const next = violations.find((v) => v.id === id);
    setOfficerNote(next?.officerNote ?? '');
    setRunError(null);
    setActionFeedback(null);
    setFramePreview(null);
    setFrameResult(null);
    setFrameError(null);
  };

  const handleRunAgents = async () => {
    setIsRunning(true);
    setRunError(null);
    setActionFeedback(null);
    try {
      const response = await fetch('/api/agents/adjudicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          violation: activeCase,
          graceMarginKmh: graceMargin,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to complete multi-agent review.');
      }
      onSaveAdjudication(activeCase.id, data as AdjudicationResult);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Unable to run multi-agent review.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleUploadFrame = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFrameError(null);
    setFrameResult(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result);
      setFramePreview(dataUrl);
      setIsInspectingFrame(true);
      try {
        const res = await fetch('/api/agents/inspect-frame', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: file.type || 'image/jpeg',
            corridorName: activeCase.corridorName,
            speedLimitKmh: activeCase.speedLimitKmh,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Vision inspection failed.');
        }
        setFrameResult(data as FrameInspectionResult);
      } catch (err) {
        setFrameError(err instanceof Error ? err.message : 'Unable to inspect uploaded frame.');
      } finally {
        setIsInspectingFrame(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleOfficerDecision = (status: ViolationStatus) => {
    const adj = activeCase.adjudication;
    onUpdateCaseStatus(
      activeCase.id,
      status,
      officerNote.trim() || adj?.executiveSummary,
      adj?.fineAmountInr,
      adj?.mvActSection
    );
    setActionFeedback(
      status === 'Challan Issued'
        ? `Notice queued for dispatch under ${activeCase.plateNumber}.`
        : status === 'Dismissed'
          ? `Case ${activeCase.id} marked dismissed with audit note.`
          : `Case ${activeCase.id} placed on manual verification hold.`
    );
  };

  const handleCreateTestCase = (e: React.FormEvent) => {
    e.preventDefault();
    const corridor = corridors.find((c) => c.id === newCorridorId) ?? corridors[0];
    const limit =
      newVehicleClass === 'Two-Wheeler'
        ? corridor.speedLimitTwoWheeler || 50
        : newVehicleClass === 'Heavy Goods Vehicle'
          ? corridor.speedLimitHgv
          : corridor.speedLimitLmv;
    const fineBase = newVehicleClass === 'Heavy Goods Vehicle' ? 2000 : 1000;
    const computedFine = newExempt ? 0 : newPrior > 0 ? fineBase * 2 : fineBase;
    const nextNum = 8492 + violations.length;
    const image =
      newVehicleClass === 'Two-Wheeler'
        ? ASSETS.evidBike
        : newVehicleClass === 'Commercial SUV / Cab' || newVehicleClass === 'Heavy Goods Vehicle'
          ? ASSETS.evidSuv
          : ASSETS.evidSedan;

    const created: ViolationEvent = {
      id: `VT-2026-${nextNum}`,
      challanNumber: null,
      plateNumber: newPlate.trim().toUpperCase() || 'TS 09 XX 0000',
      plateState: newPlate.trim().toUpperCase().startsWith('AP') ? 'Andhra Pradesh' : 'Telangana',
      vehicleClass: newVehicleClass,
      vehicleDescription: newExempt
        ? 'Emergency Response Vehicle'
        : `${newVehicleClass} (Pilot Capture)`,
      corridorId: corridor.id,
      corridorName: corridor.name,
      gantryCode: `${corridor.code}-T01`,
      zone: corridor.zone,
      detectedAt: new Date().toISOString(),
      rawSpeedKmh: Number(newRawSpeed),
      sensorToleranceKmh: 3,
      speedLimitKmh: limit,
      pointToPointAvgKmh: Math.max(limit, Number(newRawSpeed) - 3),
      distanceMeters: 1450,
      weatherCondition: 'Clear Daylight',
      lightingCondition: newClarity < 85 ? 'Backlit Glare' : 'Even Daylight',
      plateClarityPercent: Number(newClarity),
      priorOffenses12m: Number(newPrior),
      isExemptCandidate: newExempt,
      status: newClarity < 85 ? 'Hold — Verify Plate' : 'Pending Review',
      fineAmountInr: computedFine,
      mvActSection: newExempt
        ? 'Exempt — Emergency Duty'
        : newVehicleClass === 'Heavy Goods Vehicle'
          ? 'Sec 183(1)(ii) MV Act'
          : 'Sec 183(1)(i) MV Act',
      evidenceImage: image,
      laneNumber: 2,
      ownerCategory: newExempt ? 'Public Service / Exempt' : 'Individual',
      districtRto: newPlate.trim().toUpperCase().startsWith('TS 07')
        ? 'TS-07 Attapur'
        : newPlate.trim().toUpperCase().startsWith('TG 09')
          ? 'TG-09 Khairatabad'
          : 'TS-09 Khairatabad',
    };
    onAddViolation(created);
    handleSelectCase(created.id);
    setShowNewModal(false);
  };

  const adj = activeCase.adjudication;

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Multi-Agent Adjudication Workbench
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Inspect raw sensor evidence, trigger the 5-agent Gemini review pipeline, and sign off final enforcement actions.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadFrame}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Frame</span>
          </button>
          <button
            onClick={() => setShowNewModal(true)}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Simulate Capture</span>
          </button>
        </div>
      </div>

      {/* Horizontal case selector strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {violations.map((v) => {
          const isActive = v.id === activeCase.id;
          return (
            <button
              key={v.id}
              onClick={() => handleSelectCase(v.id)}
              className={`px-3.5 py-2 rounded-lg border text-left transition-colors shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#0F1B2D] border-[#0F1B2D] text-white'
                  : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono tabular-nums font-semibold whitespace-nowrap">
                  {v.plateNumber}
                </span>
                <span className={`font-mono tabular-nums ${isActive ? 'text-blue-200' : 'text-slate-500'}`}>
                  {v.rawSpeedKmh} km/h
                </span>
              </div>
              <div className={`text-[11px] mt-0.5 whitespace-nowrap ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                {v.id} · {v.status}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main 2-column split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Evidence Frame & Sensor Telemetry */}
        <div className="xl:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <div>
                <div className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                  {activeCase.plateNumber}
                </div>
                <div className="text-xs text-slate-500">
                  {activeCase.id} · {activeCase.gantryCode} · Lane {activeCase.laneNumber}
                </div>
              </div>
              <span className="text-xs font-semibold text-slate-700">
                {activeCase.status}
              </span>
            </div>

            <div className="relative bg-slate-900 aspect-[4/3] overflow-hidden">
              <img
                src={framePreview ?? activeCase.evidenceImage}
                alt={`Enforcement capture of ${activeCase.vehicleDescription} at ${activeCase.corridorName}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-4 text-white flex items-end justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-200">{activeCase.corridorName}</div>
                  <div className="text-xs text-slate-300 mt-0.5">
                    {activeCase.weatherCondition} · {activeCase.lightingCondition}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono tabular-nums text-lg font-semibold leading-none">
                    {activeCase.rawSpeedKmh} km/h
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-amber-300 mt-1">
                    Limit {activeCase.speedLimitKmh} km/h
                  </div>
                </div>
              </div>
            </div>

            {/* Clean unboxed telemetry grid */}
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="px-5 py-3 grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-slate-500">Vehicle Class</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">{activeCase.vehicleClass}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Registered RTO</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                    {activeCase.districtRto}
                  </dd>
                </div>
              </div>
              <div className="px-5 py-3 grid grid-cols-3 gap-3">
                <div>
                  <dt className="text-slate-500">Calibrated</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    {calibratedEstimate} km/h
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Point-to-Point</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    {activeCase.pointToPointAvgKmh ? `${activeCase.pointToPointAvgKmh} km/h` : 'N/A'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Grace Band</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    ≤ {thresholdSpeed} km/h
                  </dd>
                </div>
              </div>
              <div className="px-5 py-3 grid grid-cols-3 gap-3">
                <div>
                  <dt className="text-slate-500">Net Excess</dt>
                  <dd
                    className={`font-mono tabular-nums font-semibold mt-0.5 ${
                      excessEstimate > graceMargin ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {excessEstimate > 0 ? `+${excessEstimate}` : excessEstimate} km/h
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Plate Clarity</dt>
                  <dd
                    className={`font-mono tabular-nums font-semibold mt-0.5 ${
                      activeCase.plateClarityPercent < 85 ? 'text-amber-700' : 'text-slate-900'
                    }`}
                  >
                    {activeCase.plateClarityPercent}%
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Prior (12 mo)</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    {activeCase.priorOffenses12m} offense{activeCase.priorOffenses12m === 1 ? '' : 's'}
                  </dd>
                </div>
              </div>
            </dl>
          </div>

          {/* Multimodal Frame Inspection Result */}
          {(isInspectingFrame || frameResult || frameError) && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">
                  Uploaded Frame Vision Inspection
                </h4>
                {isInspectingFrame && (
                  <Loader2 className="w-4 h-4 text-blue-700 animate-spin" />
                )}
              </div>
              {frameError && (
                <p className="text-xs text-red-700">{frameError}</p>
              )}
              {frameResult && (
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-3 pb-2.5 border-b border-slate-100">
                    <div>
                      <span className="text-slate-500 block">Plate Reading</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {frameResult.detectedPlateText}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Suitability</span>
                      <span className="font-semibold text-blue-700">
                        {frameResult.evidenceSuitability}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Vehicle Class</span>
                      <span className="font-medium text-slate-800">{frameResult.vehicleClass}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Visibility</span>
                      <span className="font-medium text-slate-800">{frameResult.visibilityCondition}</span>
                    </div>
                  </div>
                  <ul className="space-y-1 text-slate-700 list-disc pl-4">
                    {frameResult.observations.map((obs, idx) => (
                      <li key={idx}>{obs}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: ADK 2.0 Multi-Agent Trace & Officer Sign-Off */}
        <div className="xl:col-span-7 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 md:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  ADK 2.0 Multi-Agent Orchestration
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Executes Vision, Speed Calibration, Registry History, Statutory Rules, and Supervisor synthesis via Gemini
                </p>
              </div>
              <button
                onClick={handleRunAgents}
                disabled={isRunning}
                className="px-4 py-2.5 bg-blue-700 hover:bg-blue-600 disabled:bg-blue-400 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isRunning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Running Agents...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>{adj ? 'Re-run Agent Review' : 'Run Multi-Agent Review'}</span>
                  </>
                )}
              </button>
            </div>

            {runError && (
              <div className="mt-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{runError}</span>
              </div>
            )}

            {isRunning && (
              <div className="mt-5 space-y-3">
                {STAGE_LABELS.map((label, i) => (
                  <div
                    key={label}
                    className="py-3 px-4 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between text-xs"
                  >
                    <span className="font-medium text-slate-700">
                      0{i + 1}. {label}
                    </span>
                    <span className="text-blue-700 font-medium">Coordinating...</span>
                  </div>
                ))}
              </div>
            )}

            {!isRunning && !adj && (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-800">
                  Ready to evaluate {activeCase.plateNumber}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Click <strong className="font-semibold text-slate-700">Run Multi-Agent Review</strong> to invoke the five specialist agents on this Hyderabad capture and generate a due-process e-Challan recommendation.
                </p>
                <div className="pt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-slate-500">
                  <span>01. Vision & ANPR</span>
                  <span>·</span>
                  <span>02. Speed Calibration</span>
                  <span>·</span>
                  <span>03. Registry History</span>
                  <span>·</span>
                  <span>04. MV Act Rules</span>
                  <span>·</span>
                  <span>05. Supervisor</span>
                </div>
              </div>
            )}

            {!isRunning && adj && (
              <div className="mt-5 space-y-6">
                {/* Consensus Verdict Summary */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900">Supervisor Recommendation:</span>
                      <span
                        className={`font-semibold ${
                          adj.recommendedAction === 'Issue e-Challan'
                            ? 'text-emerald-700'
                            : adj.recommendedAction === 'Hold for Officer Review'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {adj.recommendedAction}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {adj.confidencePercent}% confidence
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {adj.executiveSummary}
                    </p>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <div className="text-xs text-slate-500">Assessed Penalty</div>
                    <div className="font-mono tabular-nums text-2xl font-bold text-slate-900">
                      ₹{adj.fineAmountInr.toLocaleString('en-IN')}
                    </div>
                    <div className="text-xs text-slate-600">{adj.mvActSection}</div>
                  </div>
                </div>

                {/* Ordered Agent Trace */}
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {adj.agentSteps.map((step, idx) => (
                    <div key={step.agentId} className="p-4 bg-white">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <span className="font-mono text-xs text-slate-400">0{idx + 1}.</span>
                          <span>{step.agentName}</span>
                          <span className="text-slate-300">/</span>
                          <span className="text-xs font-normal text-slate-500">{step.role}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className={`font-semibold ${
                              step.status === 'flagged'
                                ? 'text-amber-700'
                                : step.status === 'skipped'
                                  ? 'text-slate-500'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {step.status === 'flagged'
                              ? 'Flagged'
                              : step.status === 'skipped'
                                ? 'Skipped'
                                : 'Verified'}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {step.durationMs} ms
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                        {step.summary}
                      </p>
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">
                        {step.findings.map((f, fIdx) => (
                          <div key={fIdx} className="flex flex-col">
                            <span className="text-slate-400">{f.label}</span>
                            <span className="font-medium text-slate-800 mt-0.5">{f.value}</span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2.5 pt-2 border-t border-slate-100 text-xs text-slate-700 flex items-center gap-1.5">
                        <ChevronRight className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                        <span className="font-medium">{step.verdict}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Due Process & Draft Citation */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      <span>Due-Process Checks</span>
                    </div>
                    <div className="space-y-2 text-xs">
                      {adj.dueProcessChecks.map((dc, i) => (
                        <div key={i} className="flex items-start gap-2">
                          {dc.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="font-medium text-slate-900">{dc.check}</div>
                            <div className="text-slate-500">{dc.note}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                      <FileText className="w-4 h-4 text-blue-700" />
                      <span>Draft Notice (Prototype — Not Dispatched)</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {adj.citationDraft}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Reviewer Human-in-the-Loop Sign-off Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Scale className="w-4 h-4 text-slate-700" />
                <span>Reviewer Final Determination</span>
              </div>
              {isFinalized && (
                <span className="text-xs font-medium text-slate-500">
                  Finalized · Status & penalty locked
                </span>
              )}
            </div>
            <textarea
              value={officerNote}
              onChange={(e) => setOfficerNote(e.target.value)}
              rows={2}
              placeholder="Optional reviewer audit remark (saved in the immutable case audit log)..."
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
            {isFinalized ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  This record is marked <strong className="text-slate-700">{activeCase.status}</strong>. Only the audit remark can be updated to preserve trail integrity.
                </p>
                <button
                  onClick={() => handleOfficerDecision(activeCase.status)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Save Audit Remark
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => handleOfficerDecision('Challan Issued')}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Mark Draft Issued
                </button>
                <button
                  onClick={() => handleOfficerDecision('Hold — Verify Plate')}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Hold for Plate Review
                </button>
                <button
                  onClick={() => handleOfficerDecision('Dismissed')}
                  className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Dismiss / Exempt
                </button>
              </div>
            )}
            {actionFeedback && (
              <p className="text-xs font-medium text-emerald-700">{actionFeedback}</p>
            )}
          </div>
        </div>
      </div>

      {/* Simulate Capture Modal */}
      {showNewModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="simulate-capture-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 id="simulate-capture-title" className="text-base font-semibold text-slate-900">
                Simulate Hyderabad Camera Capture
              </h3>
              <button
                onClick={() => setShowNewModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTestCase} className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-medium text-slate-700">Registration Plate</span>
                  <input
                    type="text"
                    value={newPlate}
                    onChange={(e) => setNewPlate(e.target.value)}
                    className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs uppercase focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700">Vehicle Class</span>
                  <select
                    value={newVehicleClass}
                    onChange={(e) => setNewVehicleClass(e.target.value as VehicleClass)}
                    className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="LMV (Private Car)">LMV (Private Car)</option>
                    <option value="Two-Wheeler">Two-Wheeler</option>
                    <option value="Commercial SUV / Cab">Commercial SUV / Cab</option>
                    <option value="Heavy Goods Vehicle">Heavy Goods Vehicle</option>
                    <option value="Emergency / Exempt">Emergency / Exempt</option>
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">Corridor</span>
                <select
                  value={newCorridorId}
                  onChange={(e) => setNewCorridorId(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {corridors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name} (LMV {c.speedLimitLmv} km/h)
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-700">Raw Speed (km/h)</span>
                  <input
                    type="number"
                    min={20}
                    max={220}
                    value={newRawSpeed}
                    onChange={(e) => setNewRawSpeed(Number(e.target.value))}
                    className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700">Clarity (%)</span>
                  <input
                    type="number"
                    min={40}
                    max={100}
                    value={newClarity}
                    onChange={(e) => setNewClarity(Number(e.target.value))}
                    className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700">Prior (12 mo)</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={newPrior}
                    onChange={(e) => setNewPrior(Number(e.target.value))}
                    className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newExempt}
                  onChange={(e) => setNewExempt(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>Flag as verified emergency / exempt vehicle (e.g. 108 Ambulance, Fire Service)</span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-600 cursor-pointer"
                >
                  Add to Review Queue
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
