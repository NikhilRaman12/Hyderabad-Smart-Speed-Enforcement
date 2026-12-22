import {
  Activity,
  ArrowRight,
  Pause,
  Play,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ASSETS } from '../data/hyderabadData';
import type { Corridor, VehicleClass, ViolationEvent } from '../types';

interface LiveTrackerViewProps {
  corridors: Corridor[];
  onCaptureToWorkbench: (violation: ViolationEvent) => void;
}

type TrackIncidentType =
  | 'Overspeeding'
  | 'Reckless Weaving'
  | 'Tailgating'
  | 'Exempt Emergency';

interface TrackedVehicle {
  trackId: string;
  plate: string;
  vehicleClass: VehicleClass;
  color: string;
  lane: number; // 0..3
  targetLane: number;
  yPos: number; // current smooth lane coordinate 0..3
  xMeters: number; // 0..450 meters along monitored corridor
  speedKmh: number;
  baseSpeedKmh: number;
  laneChanges: number;
  lastLaneChangeAt: number;
  isWeavingAgent: boolean;
  isTailgating: boolean;
  isExempt: boolean;
  g1Timestamp: number | null;
  g1Speed: number | null;
  g2Timestamp: number | null;
  g2Speed: number | null;
  flaggedReasons: TrackIncidentType[];
  lengthPx: number;
  widthPx: number;
}

interface LiveCaptureEvent {
  id: string;
  trackId: string;
  plate: string;
  vehicleClass: VehicleClass;
  incidentType: TrackIncidentType;
  dopplerSpeedKmh: number;
  avgSpeedKmh: number | null;
  limitKmh: number;
  lane: number;
  laneChanges: number;
  detail: string;
  timestamp: string;
  corridor: Corridor;
  isExempt: boolean;
  sentToQueue: boolean;
}

const MONITORED_DISTANCE_M = 400; // Gantry 1 at 40m, Gantry 2 at 440m (400m span)
const GANTRY_1_M = 40;
const GANTRY_2_M = 440;
const ROAD_MAX_M = 500;

const PLATE_PREFIXES = ['TS 09', 'TG 09', 'TS 07', 'TG 07', 'TS 08', 'AP 39'];
const PLATE_SERIES = ['EX', 'KA', 'HQ', 'UB', 'CV', 'MK', 'GQ', 'FN', 'DR'];

function makeRandomPlate(isExempt = false): string {
  if (isExempt) return `TS 09 PA 108${Math.floor(Math.random() * 9)}`;
  const pref = PLATE_PREFIXES[Math.floor(Math.random() * PLATE_PREFIXES.length)];
  const ser = PLATE_SERIES[Math.floor(Math.random() * PLATE_SERIES.length)];
  const num = Math.floor(1000 + Math.random() * 8999);
  return `${pref} ${ser} ${num}`;
}

export function LiveTrackerView({
  corridors,
  onCaptureToWorkbench,
}: LiveTrackerViewProps) {
  const [selectedCorridorId, setSelectedCorridorId] = useState(
    corridors[1]?.id ?? corridors[0]?.id ?? 'cor-pvnr'
  );
  const corridor = corridors.find((c) => c.id === selectedCorridorId) ?? corridors[0];

  const [isRunning, setIsRunning] = useState(true);
  const [simSpeed, setSimSpeed] = useState<1 | 2>(1);
  const [captures, setCaptures] = useState<LiveCaptureEvent[]>([]);
  const [stats, setStats] = useState({
    trackedTotal: 0,
    activeCount: 0,
    overspeedCaught: 0,
    recklessCaught: 0,
    exemptSkipped: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const vehiclesRef = useRef<TrackedVehicle[]>([]);
  const trackSeqRef = useRef(100);
  const simTimeSecRef = useRef(0);
  const lastSpawnSecRef = useRef(0);
  const lastFrameMsRef = useRef<number | null>(null);
  const isRunningRef = useRef(isRunning);
  const simSpeedRef = useRef(simSpeed);
  const corridorRef = useRef(corridor);

  useEffect(() => {
    isRunningRef.current = isRunning;
  }, [isRunning]);

  useEffect(() => {
    simSpeedRef.current = simSpeed;
  }, [simSpeed]);

  useEffect(() => {
    corridorRef.current = corridor;
  }, [corridor]);

  const recordCapture = useCallback(
    (v: TrackedVehicle, incidentType: TrackIncidentType, avgSpeed: number | null, detail: string) => {
      if (v.flaggedReasons.includes(incidentType)) return;
      v.flaggedReasons.push(incidentType);

      const c = corridorRef.current;
      const limit =
        v.vehicleClass === 'Two-Wheeler'
          ? c.speedLimitTwoWheeler || 50
          : v.vehicleClass === 'Heavy Goods Vehicle'
            ? c.speedLimitHgv
            : c.speedLimitLmv;

      const event: LiveCaptureEvent = {
        id: `CAP-${Math.floor(10000 + Math.random() * 89999)}`,
        trackId: v.trackId,
        plate: v.plate,
        vehicleClass: v.vehicleClass,
        incidentType,
        dopplerSpeedKmh: Math.round(v.g2Speed ?? v.g1Speed ?? v.speedKmh),
        avgSpeedKmh: avgSpeed ? Math.round(avgSpeed) : null,
        limitKmh: limit,
        lane: v.lane + 1,
        laneChanges: v.laneChanges,
        detail,
        timestamp: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        corridor: c,
        isExempt: v.isExempt,
        sentToQueue: false,
      };

      setCaptures((prev) => [event, ...prev].slice(0, 14));
      setStats((prev) => ({
        ...prev,
        overspeedCaught:
          incidentType === 'Overspeeding' ? prev.overspeedCaught + 1 : prev.overspeedCaught,
        recklessCaught:
          incidentType === 'Reckless Weaving' || incidentType === 'Tailgating'
            ? prev.recklessCaught + 1
            : prev.recklessCaught,
        exemptSkipped:
          incidentType === 'Exempt Emergency' ? prev.exemptSkipped + 1 : prev.exemptSkipped,
      }));
    },
    []
  );

  const spawnVehicle = useCallback(
    (preset?: 'overspeed-sedan' | 'weaving-suv' | 'speeding-bike' | 'ambulance') => {
      const c = corridorRef.current;
      const limit = c.speedLimitLmv;
      trackSeqRef.current += 1;
      const trackId = `TRK-${trackSeqRef.current}`;

      let vehicleClass: VehicleClass = 'LMV (Private Car)';
      let color = '#64748B';
      let speed = Math.max(40, limit - 8 + Math.random() * 14);
      let lane = Math.floor(Math.random() * 4);
      let isWeavingAgent = false;
      let isExempt = false;
      let lengthPx = 38;
      let widthPx = 19;

      if (preset === 'overspeed-sedan') {
        vehicleClass = 'LMV (Private Car)';
        color = '#B91C1C';
        speed = limit + c.graceMarginKmh + 18 + Math.random() * 12;
        lane = 0;
      } else if (preset === 'weaving-suv') {
        vehicleClass = 'Commercial SUV / Cab';
        color = '#C2410C';
        speed = limit + 10 + Math.random() * 8;
        lane = 1;
        isWeavingAgent = true;
        lengthPx = 44;
        widthPx = 22;
      } else if (preset === 'speeding-bike') {
        vehicleClass = 'Two-Wheeler';
        color = '#7C2D12';
        const bikeLimit = c.speedLimitTwoWheeler || 50;
        speed = bikeLimit + 22 + Math.random() * 10;
        lane = 2;
        lengthPx = 24;
        widthPx = 10;
      } else if (preset === 'ambulance') {
        vehicleClass = 'Emergency / Exempt';
        color = '#1D4ED8';
        speed = limit + 16;
        lane = 0;
        isExempt = true;
        lengthPx = 46;
        widthPx = 22;
      } else {
        const roll = Math.random();
        if (roll < 0.14) {
          // Occasional natural overspeeder
          vehicleClass = 'LMV (Private Car)';
          color = '#991B1B';
          speed = limit + c.graceMarginKmh + 14 + Math.random() * 14;
        } else if (roll < 0.22) {
          // Occasional natural lane weaver
          vehicleClass = 'Commercial SUV / Cab';
          color = '#B45309';
          speed = limit + 6 + Math.random() * 8;
          isWeavingAgent = true;
          lengthPx = 44;
          widthPx = 22;
        } else if (roll < 0.42) {
          vehicleClass = 'Two-Wheeler';
          color = '#475569';
          const bikeLimit = c.speedLimitTwoWheeler || 50;
          speed = Math.max(35, bikeLimit - 6 + Math.random() * 10);
          lane = 2 + (Math.random() > 0.5 ? 1 : 0);
          lengthPx = 24;
          widthPx = 10;
        } else if (roll < 0.56) {
          vehicleClass = 'Heavy Goods Vehicle';
          color = '#334155';
          speed = Math.max(35, c.speedLimitHgv - 8 + Math.random() * 8);
          lane = 3;
          lengthPx = 56;
          widthPx = 23;
        } else {
          vehicleClass = 'LMV (Private Car)';
          color = '#475569';
          lengthPx = 38;
          widthPx = 19;
        }
      }

      const v: TrackedVehicle = {
        trackId,
        plate: makeRandomPlate(isExempt),
        vehicleClass,
        color,
        lane,
        targetLane: lane,
        yPos: lane,
        xMeters: 2,
        speedKmh: speed,
        baseSpeedKmh: speed,
        laneChanges: 0,
        lastLaneChangeAt: simTimeSecRef.current,
        isWeavingAgent,
        isTailgating: false,
        isExempt,
        g1Timestamp: null,
        g1Speed: null,
        g2Timestamp: null,
        g2Speed: null,
        flaggedReasons: [],
        lengthPx,
        widthPx,
      };

      vehiclesRef.current.push(v);
      setStats((prev) => ({
        ...prev,
        trackedTotal: prev.trackedTotal + 1,
      }));
    },
    []
  );

  // Seed initial vehicles on mount
  useEffect(() => {
    vehiclesRef.current = [];
    for (let i = 0; i < 6; i++) {
      spawnVehicle();
      const last = vehiclesRef.current[vehiclesRef.current.length - 1];
      if (last) {
        last.xMeters = 50 + i * 68;
        if (last.xMeters > GANTRY_1_M) {
          last.g1Timestamp = 0;
          last.g1Speed = last.speedKmh;
        }
      }
    }
  }, [spawnVehicle]);

  // Main animation & computer-vision tracking simulation loop
  useEffect(() => {
    let rafId = 0;

    const renderFrame = (nowMs: number) => {
      if (lastFrameMsRef.current === null) lastFrameMsRef.current = nowMs;
      const rawDt = Math.min(0.05, (nowMs - lastFrameMsRef.current) / 1000);
      lastFrameMsRef.current = nowMs;

      const c = corridorRef.current;

      if (isRunningRef.current) {
        // Scale time so 400m expressway segment crosses comfortably in ~11-18 seconds visually
        const dt = rawDt * simSpeedRef.current * 1.45;
        simTimeSecRef.current += dt;

        // Auto-spawn steady traffic flow
        if (simTimeSecRef.current - lastSpawnSecRef.current > 2.35 && vehiclesRef.current.length < 13) {
          spawnVehicle();
          lastSpawnSecRef.current = simTimeSecRef.current;
        }

        const vehicles = vehiclesRef.current;
        for (const v of vehicles) {
          const prevX = v.xMeters;
          // Movement in meters/second = km/h / 3.6
          const mps = v.speedKmh / 3.6;
          v.xMeters += mps * dt;

          // Check headway / tailgating against nearest lead vehicle in same lane
          let leadGapM = 999;
          for (const other of vehicles) {
            if (other.trackId === v.trackId) continue;
            if (Math.abs(other.yPos - v.yPos) < 0.48 && other.xMeters > v.xMeters) {
              const gap = other.xMeters - v.xMeters;
              if (gap < leadGapM) leadGapM = gap;
            }
          }

          const headwaySec = leadGapM / Math.max(8, mps);
          v.isTailgating = !v.isExempt && v.speedKmh > 55 && headwaySec < 1.05;

          if (v.isTailgating && v.xMeters > 80 && v.xMeters < 430) {
            recordCapture(
              v,
              'Tailgating',
              null,
              `Unsafe following gap of ${headwaySec.toFixed(1)}s at ${Math.round(v.speedKmh)} km/h (lane ${v.lane + 1})`
            );
          }

          // Weaving / reckless lane-change behavior
          if (
            v.isWeavingAgent &&
            v.xMeters > 70 &&
            v.xMeters < 380 &&
            simTimeSecRef.current - v.lastLaneChangeAt > 2.4 &&
            v.laneChanges < 3
          ) {
            const nextLane =
              v.targetLane === 0
                ? 1
                : v.targetLane === 3
                  ? 2
                  : v.laneChanges % 2 === 0
                    ? v.targetLane + 1
                    : v.targetLane - 1;
            v.targetLane = Math.max(0, Math.min(3, nextLane));
            v.lane = v.targetLane;
            v.laneChanges += 1;
            v.lastLaneChangeAt = simTimeSecRef.current;

            if (v.laneChanges >= 2) {
              recordCapture(
                v,
                'Reckless Weaving',
                null,
                `${v.laneChanges} rapid lane shifts inside ${MONITORED_DISTANCE_M}m monitored section (Sec 184 MV Act)`
              );
            }
          }

          // Smooth lateral lane interpolation
          v.yPos += (v.targetLane - v.yPos) * Math.min(1, dt * 3.8);

          // Gantry 1 crossing (0m entry timestamp + Doppler)
          if (prevX < GANTRY_1_M && v.xMeters >= GANTRY_1_M) {
            v.g1Timestamp = simTimeSecRef.current;
            v.g1Speed = v.speedKmh;
          }

          // Gantry 2 crossing (400m exit timestamp + Point-to-Point Avg Speed)
          if (prevX < GANTRY_2_M && v.xMeters >= GANTRY_2_M) {
            v.g2Timestamp = simTimeSecRef.current;
            v.g2Speed = v.speedKmh;

            const elapsedSec =
              v.g1Timestamp !== null ? Math.max(1, v.g2Timestamp - v.g1Timestamp) : null;
            const avgKmh = elapsedSec ? (MONITORED_DISTANCE_M / elapsedSec) * 3.6 : v.speedKmh;

            const limit =
              v.vehicleClass === 'Two-Wheeler'
                ? c.speedLimitTwoWheeler || 50
                : v.vehicleClass === 'Heavy Goods Vehicle'
                  ? c.speedLimitHgv
                  : c.speedLimitLmv;

            const threshold = limit + c.graceMarginKmh;
            const confirmedSpeed = Math.max(v.g1Speed ?? v.speedKmh, v.g2Speed);

            if (v.isExempt && confirmedSpeed > threshold) {
              recordCapture(
                v,
                'Exempt Emergency',
                avgKmh,
                `Verified 108 emergency run at ${Math.round(avgKmh)} km/h avg — auto-exempted`
              );
            } else if (confirmedSpeed > threshold || avgKmh > threshold) {
              recordCapture(
                v,
                'Overspeeding',
                avgKmh,
                `Dual-gantry avg ${Math.round(avgKmh)} km/h vs ${limit} limit (+${c.graceMarginKmh} grace)`
              );
            }
          }
        }

        // Remove exited vehicles
        vehiclesRef.current = vehicles.filter((v) => v.xMeters < ROAD_MAX_M);
        setStats((prev) =>
          prev.activeCount === vehiclesRef.current.length
            ? prev
            : { ...prev, activeCount: vehiclesRef.current.length }
        );
      }

      // Draw HTML5 Canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = window.devicePixelRatio || 1;
          const rect = canvas.getBoundingClientRect();
          if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
            canvas.width = Math.round(rect.width * dpr);
            canvas.height = Math.round(rect.height * dpr);
          }

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const W = rect.width;
          const H = rect.height;

          // Background shoulder
          ctx.fillStyle = '#E2E8F0';
          ctx.fillRect(0, 0, W, H);

          const padTop = 36;
          const padBottom = 34;
          const roadH = H - padTop - padBottom;
          const laneH = roadH / 4;

          // Asphalt roadbed
          ctx.fillStyle = '#1E293B';
          ctx.fillRect(0, padTop, W, roadH);

          // Outer edge solid lines
          ctx.strokeStyle = '#F8FAFC';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, padTop + 4);
          ctx.lineTo(W, padTop + 4);
          ctx.moveTo(0, padTop + roadH - 4);
          ctx.lineTo(W, padTop + roadH - 4);
          ctx.stroke();

          // Dashed lane dividers
          ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([14, 14]);
          for (let l = 1; l < 4; l++) {
            const ly = padTop + l * laneH;
            ctx.beginPath();
            ctx.moveTo(0, ly);
            ctx.lineTo(W, ly);
            ctx.stroke();
          }
          ctx.setLineDash([]);

          // Lane labels on left
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.font = '600 10px "IBM Plex Mono", monospace';
          for (let l = 0; l < 4; l++) {
            ctx.fillText(`L${l + 1}`, 10, padTop + l * laneH + laneH / 2 + 3);
          }

          const xToPx = (m: number) => (m / ROAD_MAX_M) * W;

          // Monitored section floor tint
          const g1X = xToPx(GANTRY_1_M);
          const g2X = xToPx(GANTRY_2_M);
          ctx.fillStyle = 'rgba(29, 78, 216, 0.08)';
          ctx.fillRect(g1X, padTop, g2X - g1X, roadH);

          // Distance markers along bottom shoulder
          ctx.fillStyle = '#475569';
          ctx.font = '500 10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('0m · Gantry G1 (Entry ANPR + Doppler)', g1X, H - 12);
          ctx.fillText('200m · Multi-Object Tracking Zone', (g1X + g2X) / 2, H - 12);
          ctx.fillText('400m · Gantry G2 (Exit Avg-Speed)', g2X, H - 12);

          // Top corridor header line
          ctx.fillStyle = '#0F172A';
          ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(
            `${c.code} · ${c.name} · Limit: ${c.speedLimitLmv} km/h (+${c.graceMarginKmh} grace)`,
            12,
            22
          );
          ctx.textAlign = 'right';
          ctx.fillStyle = '#475569';
          ctx.font = '500 11px "IBM Plex Mono", monospace';
          ctx.fillText(`Direction →`, W - 12, 22);
          ctx.textAlign = 'left';

          // Draw Gantry lines (G1 and G2)
          const drawGantry = (gx: number, label: string) => {
            ctx.strokeStyle = '#60A5FA';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.moveTo(gx, padTop);
            ctx.lineTo(gx, padTop + roadH);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.fillStyle = '#1D4ED8';
            ctx.fillRect(gx - 18, padTop - 10, 36, 14);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '600 9px "IBM Plex Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(label, gx, padTop);
            ctx.textAlign = 'left';
          };

          drawGantry(g1X, 'G1');
          drawGantry(g2X, 'G2');

          // Draw Tracked Vehicles & Computer Vision Bounding Boxes
          for (const v of vehiclesRef.current) {
            const vx = xToPx(v.xMeters);
            const vy = padTop + v.yPos * laneH + laneH / 2;

            const isFlagged = v.flaggedReasons.some((r) => r !== 'Exempt Emergency');
            const isExemptFlag = v.isExempt;

            const limit =
              v.vehicleClass === 'Two-Wheeler'
                ? c.speedLimitTwoWheeler || 50
                : v.vehicleClass === 'Heavy Goods Vehicle'
                  ? c.speedLimitHgv
                  : c.speedLimitLmv;
            const isOverThreshold = v.speedKmh > limit + c.graceMarginKmh;

            // Bounding box (ByteTrack-style visual overlay)
            const boxW = v.lengthPx + 10;
            const boxH = v.widthPx + 10;
            const boxColor = isExemptFlag
              ? '#38BDF8'
              : isFlagged || isOverThreshold
                ? '#EF4444'
                : '#22C55E';

            ctx.strokeStyle = boxColor;
            ctx.lineWidth = 1.4;
            ctx.strokeRect(vx - boxW / 2, vy - boxH / 2, boxW, boxH);

            // Vehicle chassis body
            ctx.fillStyle = v.isExempt
              ? '#F8FAFC'
              : isFlagged || isOverThreshold
                ? '#DC2626'
                : v.color;
            ctx.beginPath();
            ctx.roundRect(vx - v.lengthPx / 2, vy - v.widthPx / 2, v.lengthPx, v.widthPx, 4);
            ctx.fill();

            // Windshield highlight
            ctx.fillStyle = v.isExempt ? '#1D4ED8' : 'rgba(255,255,255,0.28)';
            ctx.fillRect(vx + v.lengthPx / 2 - 12, vy - v.widthPx / 2 + 3, 7, v.widthPx - 6);

            // Tag label above bounding box
            const tagText = `${v.trackId} · ${Math.round(v.speedKmh)} km/h`;
            ctx.font = '600 9.5px "IBM Plex Mono", monospace';
            const textW = ctx.measureText(tagText).width;
            ctx.fillStyle = isExemptFlag
              ? '#0284C7'
              : isFlagged || isOverThreshold
                ? '#B91C1C'
                : '#0F172A';
            ctx.fillRect(vx - textW / 2 - 4, vy - boxH / 2 - 15, textW + 8, 13);
            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.fillText(tagText, vx, vy - boxH / 2 - 5);
            ctx.textAlign = 'left';
          }
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [recordCapture, spawnVehicle]);

  const handleSendToQueue = (cap: LiveCaptureEvent) => {
    const fineBase = cap.vehicleClass === 'Heavy Goods Vehicle' ? 2000 : 1000;
    const isReckless =
      cap.incidentType === 'Reckless Weaving' || cap.incidentType === 'Tailgating';
    const image =
      cap.vehicleClass === 'Two-Wheeler'
        ? ASSETS.evidBike
        : cap.vehicleClass === 'Commercial SUV / Cab' || cap.vehicleClass === 'Heavy Goods Vehicle'
          ? ASSETS.evidSuv
          : ASSETS.evidSedan;

    const violation: ViolationEvent = {
      id: `VT-2026-${Math.floor(8500 + Math.random() * 1400)}`,
      challanNumber: null,
      plateNumber: cap.plate,
      plateState: cap.plate.startsWith('AP') ? 'Andhra Pradesh' : 'Telangana',
      vehicleClass: cap.vehicleClass,
      vehicleDescription: `${cap.incidentType} — ${cap.vehicleClass}`,
      corridorId: cap.corridor.id,
      corridorName: cap.corridor.name,
      gantryCode: `${cap.corridor.code}-G2`,
      zone: cap.corridor.zone,
      detectedAt: new Date().toISOString(),
      rawSpeedKmh: cap.dopplerSpeedKmh,
      sensorToleranceKmh: 3,
      speedLimitKmh: cap.limitKmh,
      pointToPointAvgKmh: cap.avgSpeedKmh,
      distanceMeters: MONITORED_DISTANCE_M,
      weatherCondition: 'Clear Daylight',
      lightingCondition: 'Live Corridor Stream',
      plateClarityPercent: 95,
      priorOffenses12m: isReckless ? 1 : 0,
      isExemptCandidate: cap.isExempt,
      status: cap.isExempt ? 'Dismissed' : 'Pending Review',
      fineAmountInr: cap.isExempt ? 0 : isReckless ? 2000 : fineBase,
      mvActSection: cap.isExempt
        ? 'Exempt — Emergency Duty'
        : isReckless
          ? 'Sec 184 (Dangerous Driving)'
          : 'Sec 183(1)(i) MV Act',
      evidenceImage: image,
      laneNumber: cap.lane,
      ownerCategory: cap.isExempt ? 'Public Service / Exempt' : 'Individual',
      districtRto: cap.plate.startsWith('TS 07')
        ? 'TS-07 Attapur'
        : cap.plate.startsWith('AP')
          ? 'AP-39 Vijayawada'
          : 'TS-09 Khairatabad',
      officerNote: `Auto-captured from Live Tracker (${cap.trackId}): ${cap.detail}`,
    };

    setCaptures((prev) =>
      prev.map((item) => (item.id === cap.id ? { ...item, sentToQueue: true } : item))
    );
    onCaptureToWorkbench(violation);
  };

  const handleReset = () => {
    vehiclesRef.current = [];
    setCaptures([]);
    setStats({
      trackedTotal: 0,
      activeCount: 0,
      overspeedCaught: 0,
      recklessCaught: 0,
      exemptSkipped: 0,
    });
    for (let i = 0; i < 4; i++) {
      spawnVehicle();
      const last = vehiclesRef.current[vehiclesRef.current.length - 1];
      if (last) last.xMeters = 30 + i * 90;
    }
  };

  const incidentTextColor = (type: TrackIncidentType) => {
    switch (type) {
      case 'Overspeeding':
        return 'text-red-700';
      case 'Reckless Weaving':
        return 'text-amber-700';
      case 'Tailgating':
        return 'text-orange-700';
      default:
        return 'text-blue-700';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Real-Time Corridor Tracking & Violation Capture
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Simulated live camera-and-radar feed demonstrating how multi-object tracking catches overspeeding, lane weaving, and tailgating while exempting emergency vehicles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={selectedCorridorId}
            onChange={(e) => setSelectedCorridorId(e.target.value)}
            aria-label="Select Hyderabad corridor"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {corridors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.speedLimitLmv} km/h
              </option>
            ))}
          </select>

          <button
            onClick={() => setIsRunning((r) => !r)}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isRunning ? 'Pause' : 'Resume'}</span>
          </button>

          <button
            onClick={() => setSimSpeed((s) => (s === 1 ? 2 : 1))}
            className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-mono font-medium rounded-lg cursor-pointer whitespace-nowrap"
          >
            {simSpeed}× Speed
          </button>

          <button
            onClick={handleReset}
            className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Live Counters Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">Tracked in Zone</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-slate-900 mt-1">
            {stats.activeCount} <span className="text-xs font-normal text-slate-400">({stats.trackedTotal} total)</span>
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Overspeed Caught</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-red-700 mt-1">
            {stats.overspeedCaught}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Reckless Driving Flagged</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-amber-700 mt-1">
            {stats.recklessCaught}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Emergency Exempted</div>
          <div className="font-mono tabular-nums text-xl font-semibold text-blue-700 mt-1">
            {stats.exemptSkipped}
          </div>
        </div>
      </section>

      {/* Main Split: Canvas + Live Capture Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <canvas
              ref={canvasRef}
              className="w-full h-[330px] block"
              aria-label="Live four-lane expressway vehicle tracking canvas showing Entry Gantry G1 and Exit Gantry G2"
            />
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                  Compliant
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" />
                  Violation / Over Threshold
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-500 inline-block" />
                  Exempt Emergency
                </span>
              </div>
              <div className="text-xs text-slate-500">
                Simulated stream · real sensors plug into G1 & G2 webhooks
              </div>
            </div>
          </div>

          {/* Inject Test Vehicle Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-800">
              Inject Test Scenario:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => spawnVehicle('overspeed-sedan')}
                className="px-3 py-1.5 text-xs font-medium bg-red-50 hover:bg-red-100 text-red-800 border border-red-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Overspeed Sedan</span>
              </button>
              <button
                onClick={() => spawnVehicle('weaving-suv')}
                className="px-3 py-1.5 text-xs font-medium bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Weaving SUV</span>
              </button>
              <button
                onClick={() => spawnVehicle('speeding-bike')}
                className="px-3 py-1.5 text-xs font-medium bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Speeding 2-Wheeler</span>
              </button>
              <button
                onClick={() => spawnVehicle('ambulance')}
                className="px-3 py-1.5 text-xs font-medium bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>108 Ambulance</span>
              </button>
            </div>
          </div>
        </div>

        {/* Auto-Capture Feed */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-[430px]">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Activity className="w-4 h-4 text-blue-700" />
              <span>Triggered Captures</span>
            </div>
            <span className="font-mono tabular-nums text-xs text-slate-500">
              {captures.length} logged
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {captures.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Watching lanes at G1 and G2. Overspeeding, weaving, or tailgating events appear here automatically.
              </div>
            ) : (
              captures.map((cap) => (
                <div key={cap.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`font-semibold ${incidentTextColor(cap.incidentType)}`}>
                      {cap.incidentType}
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {cap.timestamp}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                      {cap.plate}
                    </span>
                    <span className="font-mono tabular-nums text-xs text-slate-600">
                      {cap.dopplerSpeedKmh} km/h
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {cap.detail}
                  </p>
                  <button
                    onClick={() => handleSendToQueue(cap)}
                    disabled={cap.sentToQueue}
                    className="mt-1 text-xs font-semibold text-blue-700 hover:text-blue-900 disabled:text-slate-400 flex items-center gap-1 cursor-pointer"
                  >
                    <span>{cap.sentToQueue ? 'Sent to Agent Workbench' : 'Send to Agent Workbench'}</span>
                    {!cap.sentToQueue && <ArrowRight className="w-3 h-3" />}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Physical Deployment Explanation */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-base font-semibold text-slate-900 mb-4">
          How This Runs Live on Hyderabad Roads
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-200 text-xs">
          <div className="space-y-1.5">
            <div className="font-mono font-semibold text-blue-700">01 · Edge Sensors</div>
            <div className="text-sm font-semibold text-slate-900">Doppler Radar + 4K ANPR</div>
            <p className="text-slate-600 leading-relaxed">
              Mounted on overhead gantries along ORR and PVNR Expressway to capture speed, GPS-synced timestamps, and license plate frames at 30–60 fps.
            </p>
          </div>
          <div className="pt-4 md:pt-0 md:pl-6 space-y-1.5">
            <div className="font-mono font-semibold text-blue-700">02 · Real-Time Tracking</div>
            <div className="text-sm font-semibold text-slate-900">ByteTrack / Trajectory AI</div>
            <p className="text-slate-600 leading-relaxed">
              Edge GPUs assign a persistent Track ID to every vehicle across frames to measure lane-change frequency (weaving), headway gaps (tailgating), and wrong-way movement.
            </p>
          </div>
          <div className="pt-4 md:pt-0 md:pl-6 space-y-1.5">
            <div className="font-mono font-semibold text-blue-700">03 · Dual-Gantry Proof</div>
            <div className="text-sm font-semibold text-slate-900">Average-Speed Verification</div>
            <p className="text-slate-600 leading-relaxed">
              Matches the same plate at G1 (0m) and G2 (400m–2km) to compute true section average speed, defeating single-point radar parallax disputes.
            </p>
          </div>
          <div className="pt-4 md:pt-0 md:pl-6 space-y-1.5">
            <div className="font-mono font-semibold text-blue-700">04 · Gemini Adjudication</div>
            <div className="text-sm font-semibold text-slate-900">Multi-Agent e-Challan Draft</div>
            <p className="text-slate-600 leading-relaxed">
              Only flagged events leave the edge device. Our 5-agent backend checks clarity, registry history, emergency exemptions, and reference statutory penalties for human review.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
