export type VehicleClass =
  | 'LMV (Private Car)'
  | 'Two-Wheeler'
  | 'Commercial SUV / Cab'
  | 'Heavy Goods Vehicle'
  | 'Auto-Rickshaw'
  | 'Emergency / Exempt';

export type ViolationStatus =
  | 'Pending Review'
  | 'Challan Issued'
  | 'Hold — Verify Plate'
  | 'Dismissed';

export type EnforcementZone =
  | 'Central Zone'
  | 'West Zone (IT Corridor)'
  | 'East Zone';

export interface Corridor {
  id: string;
  code: string;
  name: string;
  zone: EnforcementZone;
  speedLimitLmv: number;
  speedLimitTwoWheeler: number;
  speedLimitHgv: number;
  graceMarginKmh: number;
  sensorType: string;
  gantryCount: number;
  activeGantries: number;
  lengthKm: number;
  avgSpeedKmh: number;
  violationsToday: number;
  specialZone: 'Standard Arterial' | 'Expressway' | 'School / Hospital Buffer' | 'IT Corridor';
  coordinates: { x: number; y: number };
  waypoints: Array<{ x: number; y: number }>;
}

export interface AgentTraceStep {
  agentId: string;
  agentName: string;
  role: string;
  status: 'completed' | 'flagged' | 'skipped';
  durationMs: number;
  summary: string;
  findings: Array<{ label: string; value: string }>;
  verdict: string;
}

export interface AdjudicationResult {
  caseId: string;
  recommendedAction: 'Issue e-Challan' | 'Hold for Officer Review' | 'Dismiss — Insufficient Evidence';
  confidencePercent: number;
  fineAmountInr: number;
  mvActSection: string;
  calibratedSpeedKmh: number;
  postedLimitKmh: number;
  excessSpeedKmh: number;
  repeatOffenderEscalation: boolean;
  executiveSummary: string;
  citationDraft: string;
  dueProcessChecks: Array<{ check: string; passed: boolean; note: string }>;
  agentSteps: AgentTraceStep[];
  orchestratorModel: string;
  generatedAt: string;
}

export interface ViolationEvent {
  id: string;
  challanNumber: string | null;
  plateNumber: string;
  plateState: string;
  vehicleClass: VehicleClass;
  vehicleDescription: string;
  corridorId: string;
  corridorName: string;
  gantryCode: string;
  zone: EnforcementZone;
  detectedAt: string;
  rawSpeedKmh: number;
  sensorToleranceKmh: number;
  speedLimitKmh: number;
  pointToPointAvgKmh: number | null;
  distanceMeters: number;
  weatherCondition: string;
  lightingCondition: string;
  plateClarityPercent: number;
  priorOffenses12m: number;
  isExemptCandidate: boolean;
  status: ViolationStatus;
  fineAmountInr: number;
  mvActSection: string;
  evidenceImage: string;
  laneNumber: number;
  ownerCategory: 'Individual' | 'Fleet / Commercial' | 'Public Service / Exempt' | 'Unknown';
  districtRto: string;
  evidenceHash?: string;
  adjudication?: AdjudicationResult;
  officerNote?: string;
}

export type AuditLogAction =
  | 'Pilot Seeded'
  | 'Capture Added'
  | 'Agent Review Run'
  | 'Challan Issued'
  | 'Hold — Verify Plate'
  | 'Dismissed'
  | 'Grace Margin Updated';

export interface AuditLogEntry {
  id: string;
  ownerId: string;
  actorId: string;
  actorName: string;
  caseId?: string;
  plateNumber?: string;
  action: AuditLogAction;
  summary: string;
  evidenceHash?: string;
  fineAmountInr?: number;
  createdAtIso: string;
}

export interface FineRule {
  id: string;
  vehicleClass: string;
  section: string;
  firstOffenseInr: number;
  repeatOffenseInr: number;
  suspensionRule: string;
  graceMarginKmh: number;
}

export interface HourlyTrendPoint {
  hour: string;
  detections: number;
  verifiedViolations: number;
  challansIssued: number;
}
