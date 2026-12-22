import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AdjudicationResult,
  AuditLogAction,
  AuditLogEntry,
  Corridor,
  ViolationEvent,
  ViolationStatus,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
  },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    const code = (error as { code?: string })?.code;
    // Expected under default-deny rules when Firestore server IS reachable
    if (code === 'permission-denied' || code === 'unauthenticated') {
      return true;
    }
    try {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await getDocFromServer(doc(db, 'test', 'connection'));
      return true;
    } catch (retryError) {
      const retryCode = (retryError as { code?: string })?.code;
      if (retryCode === 'permission-denied' || retryCode === 'unauthenticated') {
        return true;
      }
      console.warn(
        'Firestore connectivity check could not reach server:',
        retryCode ?? (retryError instanceof Error ? retryError.message : retryError)
      );
      return false;
    }
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await upsertUserProfile(result.user);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function computeEvidenceHash(v: ViolationEvent): Promise<string> {
  const canonical = [
    v.id,
    v.plateNumber,
    v.corridorId,
    v.gantryCode,
    v.rawSpeedKmh,
    v.speedLimitKmh,
    v.sensorToleranceKmh,
    v.detectedAt,
    v.evidenceImage,
  ].join('|');
  const encoded = new TextEncoder().encode(canonical);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
}

async function upsertUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Reviewer').slice(0, 120);
    const email = (user.email || '').slice(0, 254);

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email,
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserWorkspace(userId: string): Promise<{
  cases: ViolationEvent[];
  corridorOverrides: Record<string, number>;
  auditLogs: AuditLogEntry[];
}> {
  const casesPath = `users/${userId}/cases`;
  const corridorsPath = `users/${userId}/corridors`;
  const logsPath = `users/${userId}/auditLogs`;

  try {
    const casesQuery = query(
      collection(db, casesPath),
      where('ownerId', '==', userId),
      limit(50)
    );
    const corridorsQuery = query(
      collection(db, corridorsPath),
      where('ownerId', '==', userId),
      limit(25)
    );
    const logsQuery = query(
      collection(db, logsPath),
      where('ownerId', '==', userId),
      limit(100)
    );

    const [casesSnap, corridorsSnap, logsSnap] = await Promise.all([
      getDocs(casesQuery),
      getDocs(corridorsQuery),
      getDocs(logsQuery),
    ]);

    const cases: ViolationEvent[] = casesSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        challanNumber: data.challanNumber ?? null,
        plateNumber: data.plateNumber,
        plateState: data.plateState ?? 'Telangana',
        vehicleClass: data.vehicleClass,
        vehicleDescription: data.vehicleDescription ?? '',
        corridorId: data.corridorId,
        corridorName: data.corridorName,
        gantryCode: data.gantryCode,
        zone: data.zone,
        detectedAt: data.detectedAt ?? new Date().toISOString(),
        rawSpeedKmh: data.rawSpeedKmh,
        sensorToleranceKmh: data.sensorToleranceKmh,
        speedLimitKmh: data.speedLimitKmh,
        pointToPointAvgKmh: data.pointToPointAvgKmh ?? null,
        distanceMeters: data.distanceMeters ?? 1000,
        weatherCondition: data.weatherCondition ?? 'Clear Daylight',
        lightingCondition: data.lightingCondition ?? 'Even Daylight',
        plateClarityPercent: data.plateClarityPercent,
        priorOffenses12m: data.priorOffenses12m,
        isExemptCandidate: data.isExemptCandidate,
        status: data.status,
        fineAmountInr: data.fineAmountInr,
        mvActSection: data.mvActSection,
        evidenceImage: data.evidenceImage,
        evidenceHash: data.evidenceHash,
        laneNumber: data.laneNumber ?? 1,
        ownerCategory: data.ownerCategory ?? 'Individual',
        districtRto: data.districtRto ?? 'TS-09',
        officerNote: data.officerNote ?? undefined,
        adjudication: data.adjudication ?? undefined,
      };
    });

    cases.sort((a, b) => (a.detectedAt < b.detectedAt ? 1 : -1));

    const corridorOverrides: Record<string, number> = {};
    corridorsSnap.docs.forEach((d) => {
      const data = d.data();
      if (typeof data.graceMarginKmh === 'number') {
        corridorOverrides[data.corridorId] = data.graceMarginKmh;
      }
    });

    const auditLogs: AuditLogEntry[] = logsSnap.docs
      .map((d) => {
        const data = d.data();
        const ts = data.createdAt?.toDate?.() ?? new Date();
        return {
          id: data.id,
          ownerId: data.ownerId,
          actorId: data.actorId,
          actorName: data.actorName,
          caseId: data.caseId ?? undefined,
          plateNumber: data.plateNumber ?? undefined,
          action: data.action,
          summary: data.summary,
          evidenceHash: data.evidenceHash ?? undefined,
          fineAmountInr: typeof data.fineAmountInr === 'number' ? data.fineAmountInr : undefined,
          createdAtIso: ts.toISOString(),
        };
      })
      .sort((a, b) => (a.createdAtIso < b.createdAtIso ? 1 : -1));

    return { cases, corridorOverrides, auditLogs };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, casesPath);
  }
}

export async function seedPilotCasesToCloud(
  user: User,
  seedCases: ViolationEvent[],
  seedCorridors: Corridor[]
): Promise<{ hashedCases: ViolationEvent[]; seedLog: AuditLogEntry }> {
  const path = `users/${user.uid}/cases`;
  try {
    const batch = writeBatch(db);
    const limitedCases = seedCases.slice(0, 10);
    const hashedCases: ViolationEvent[] = [];

    for (const v of limitedCases) {
      const caseId = sanitizeId(v.id);
      const evidenceHash = v.evidenceHash ?? (await computeEvidenceHash(v));
      const hashed: ViolationEvent = { ...v, id: caseId, evidenceHash };
      hashedCases.push(hashed);

      const caseRef = doc(db, 'users', user.uid, 'cases', caseId);
      batch.set(caseRef, {
        id: caseId,
        ownerId: user.uid,
        challanNumber: hashed.challanNumber ?? null,
        plateNumber: hashed.plateNumber.slice(0, 24),
        plateState: (hashed.plateState || 'Telangana').slice(0, 48),
        vehicleClass: hashed.vehicleClass,
        vehicleDescription: (hashed.vehicleDescription || '').slice(0, 160),
        corridorId: sanitizeId(hashed.corridorId),
        corridorName: hashed.corridorName.slice(0, 160),
        gantryCode: hashed.gantryCode.slice(0, 48),
        zone: hashed.zone,
        detectedAt: hashed.detectedAt.slice(0, 64),
        rawSpeedKmh: hashed.rawSpeedKmh,
        sensorToleranceKmh: hashed.sensorToleranceKmh,
        speedLimitKmh: hashed.speedLimitKmh,
        pointToPointAvgKmh: hashed.pointToPointAvgKmh ?? null,
        distanceMeters: hashed.distanceMeters,
        weatherCondition: hashed.weatherCondition.slice(0, 80),
        lightingCondition: hashed.lightingCondition.slice(0, 80),
        plateClarityPercent: hashed.plateClarityPercent,
        priorOffenses12m: hashed.priorOffenses12m,
        isExemptCandidate: hashed.isExemptCandidate,
        status: hashed.status,
        fineAmountInr: hashed.fineAmountInr,
        mvActSection: hashed.mvActSection.slice(0, 96),
        evidenceImage: hashed.evidenceImage.slice(0, 256),
        evidenceHash,
        laneNumber: hashed.laneNumber,
        ownerCategory: hashed.ownerCategory,
        districtRto: hashed.districtRto.slice(0, 64),
        officerNote: (hashed.officerNote ?? '').slice(0, 1000) || null,
        adjudication: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const c of seedCorridors.slice(0, 10)) {
      const corId = sanitizeId(c.id);
      const corRef = doc(db, 'users', user.uid, 'corridors', corId);
      batch.set(corRef, {
        corridorId: corId,
        ownerId: user.uid,
        graceMarginKmh: Math.min(15, Math.max(0, c.graceMarginKmh)),
        updatedAt: serverTimestamp(),
      });
    }

    const logId = `LOG-${Date.now()}`;
    const actorName = (user.displayName || user.email || 'Reviewer').slice(0, 120);
    const summary = `Initialized cloud workspace with ${hashedCases.length} pilot captures and ${seedCorridors.length} corridor profiles.`;
    const logRef = doc(db, 'users', user.uid, 'auditLogs', logId);
    batch.set(logRef, {
      id: logId,
      ownerId: user.uid,
      actorId: user.uid,
      actorName,
      action: 'Pilot Seeded' satisfies AuditLogAction,
      summary,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      hashedCases,
      seedLog: {
        id: logId,
        ownerId: user.uid,
        actorId: user.uid,
        actorName,
        action: 'Pilot Seeded',
        summary,
        createdAtIso: new Date().toISOString(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createCloudCase(
  user: User,
  violation: ViolationEvent
): Promise<{ hashed: ViolationEvent; log: AuditLogEntry }> {
  const caseId = sanitizeId(violation.id);
  const path = `users/${user.uid}/cases/${caseId}`;
  try {
    const evidenceHash = violation.evidenceHash ?? (await computeEvidenceHash(violation));
    const hashed: ViolationEvent = { ...violation, id: caseId, evidenceHash };
    const logId = `LOG-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const actorName = (user.displayName || user.email || 'Reviewer').slice(0, 120);
    const summary = `Added capture ${hashed.plateNumber} (${hashed.rawSpeedKmh} km/h vs ${hashed.speedLimitKmh} limit) on ${hashed.gantryCode}.`.slice(0, 500);

    const batch = writeBatch(db);
    batch.set(doc(db, 'users', user.uid, 'cases', caseId), {
      id: caseId,
      ownerId: user.uid,
      challanNumber: hashed.challanNumber ?? null,
      plateNumber: hashed.plateNumber.slice(0, 24),
      plateState: (hashed.plateState || 'Telangana').slice(0, 48),
      vehicleClass: hashed.vehicleClass,
      vehicleDescription: (hashed.vehicleDescription || '').slice(0, 160),
      corridorId: sanitizeId(hashed.corridorId),
      corridorName: hashed.corridorName.slice(0, 160),
      gantryCode: hashed.gantryCode.slice(0, 48),
      zone: hashed.zone,
      detectedAt: hashed.detectedAt.slice(0, 64),
      rawSpeedKmh: hashed.rawSpeedKmh,
      sensorToleranceKmh: hashed.sensorToleranceKmh,
      speedLimitKmh: hashed.speedLimitKmh,
      pointToPointAvgKmh: hashed.pointToPointAvgKmh ?? null,
      distanceMeters: hashed.distanceMeters,
      weatherCondition: hashed.weatherCondition.slice(0, 80),
      lightingCondition: hashed.lightingCondition.slice(0, 80),
      plateClarityPercent: hashed.plateClarityPercent,
      priorOffenses12m: hashed.priorOffenses12m,
      isExemptCandidate: hashed.isExemptCandidate,
      status: hashed.status,
      fineAmountInr: hashed.fineAmountInr,
      mvActSection: hashed.mvActSection.slice(0, 96),
      evidenceImage: hashed.evidenceImage.slice(0, 256),
      evidenceHash,
      laneNumber: hashed.laneNumber,
      ownerCategory: hashed.ownerCategory,
      districtRto: hashed.districtRto.slice(0, 64),
      officerNote: (hashed.officerNote ?? '').slice(0, 1000) || null,
      adjudication: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', user.uid, 'auditLogs', logId), {
      id: logId,
      ownerId: user.uid,
      actorId: user.uid,
      actorName,
      caseId,
      plateNumber: hashed.plateNumber.slice(0, 32),
      action: 'Capture Added' satisfies AuditLogAction,
      summary,
      evidenceHash,
      fineAmountInr: hashed.fineAmountInr,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      hashed,
      log: {
        id: logId,
        ownerId: user.uid,
        actorId: user.uid,
        actorName,
        caseId,
        plateNumber: hashed.plateNumber,
        action: 'Capture Added',
        summary,
        evidenceHash,
        fineAmountInr: hashed.fineAmountInr,
        createdAtIso: new Date().toISOString(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveCloudAdjudication(
  user: User,
  violation: ViolationEvent,
  result: AdjudicationResult
): Promise<AuditLogEntry> {
  const caseId = sanitizeId(violation.id);
  const path = `users/${user.uid}/cases/${caseId}`;
  try {
    const logId = `LOG-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const actorName = (user.displayName || user.email || 'Reviewer').slice(0, 120);
    const summary = `Multi-agent review recommended "${result.recommendedAction}" (₹${result.fineAmountInr}, ${result.confidencePercent}% confidence).`.slice(0, 500);
    const canUpdateCase =
      violation.status === 'Pending Review' || violation.status === 'Hold — Verify Plate';

    const batch = writeBatch(db);
    if (canUpdateCase) {
      batch.update(doc(db, 'users', user.uid, 'cases', caseId), {
        adjudication: result,
        fineAmountInr: result.fineAmountInr,
        mvActSection: result.mvActSection.slice(0, 96),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'users', user.uid, 'auditLogs', logId), {
      id: logId,
      ownerId: user.uid,
      actorId: user.uid,
      actorName,
      caseId,
      plateNumber: violation.plateNumber.slice(0, 32),
      action: 'Agent Review Run' satisfies AuditLogAction,
      summary,
      evidenceHash: violation.evidenceHash ?? null,
      fineAmountInr: result.fineAmountInr,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id: logId,
      ownerId: user.uid,
      actorId: user.uid,
      actorName,
      caseId,
      plateNumber: violation.plateNumber,
      action: 'Agent Review Run',
      summary,
      evidenceHash: violation.evidenceHash,
      fineAmountInr: result.fineAmountInr,
      createdAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudCaseStatus(
  user: User,
  violation: ViolationEvent,
  nextStatus: ViolationStatus,
  challanNumber: string | null,
  note: string,
  fineAmountInr: number,
  mvActSection: string
): Promise<AuditLogEntry> {
  const caseId = sanitizeId(violation.id);
  const path = `users/${user.uid}/cases/${caseId}`;
  try {
    const logId = `LOG-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const actorName = (user.displayName || user.email || 'Reviewer').slice(0, 120);
    const isFinalized =
      violation.status === 'Challan Issued' || violation.status === 'Dismissed';
    const action: AuditLogAction =
      nextStatus === 'Challan Issued'
        ? 'Challan Issued'
        : nextStatus === 'Dismissed'
          ? 'Dismissed'
          : 'Hold — Verify Plate';
    const summary = isFinalized
      ? `Updated audit remark on finalized case ${caseId}.`.slice(0, 500)
      : `Set status to ${nextStatus}${challanNumber ? ` (${challanNumber})` : ''} · Fine ₹${fineAmountInr}.${note ? ` Note: ${note}` : ''}`.slice(0, 500);

    const batch = writeBatch(db);
    if (isFinalized) {
      batch.update(doc(db, 'users', user.uid, 'cases', caseId), {
        officerNote: note.slice(0, 1000) || null,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'users', user.uid, 'cases', caseId), {
        status: nextStatus,
        challanNumber: challanNumber ? challanNumber.slice(0, 64) : null,
        officerNote: note.slice(0, 1000) || null,
        fineAmountInr: Math.max(0, Math.min(100000, fineAmountInr)),
        mvActSection: mvActSection.slice(0, 96),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'users', user.uid, 'auditLogs', logId), {
      id: logId,
      ownerId: user.uid,
      actorId: user.uid,
      actorName,
      caseId,
      plateNumber: violation.plateNumber.slice(0, 32),
      action,
      summary,
      evidenceHash: violation.evidenceHash ?? null,
      fineAmountInr: isFinalized ? violation.fineAmountInr : fineAmountInr,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      id: logId,
      ownerId: user.uid,
      actorId: user.uid,
      actorName,
      caseId,
      plateNumber: violation.plateNumber,
      action,
      summary,
      evidenceHash: violation.evidenceHash,
      fineAmountInr: isFinalized ? violation.fineAmountInr : fineAmountInr,
      createdAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudCorridorGrace(
  user: User,
  corridor: Corridor,
  graceMarginKmh: number
): Promise<AuditLogEntry> {
  const corId = sanitizeId(corridor.id);
  const path = `users/${user.uid}/corridors/${corId}`;
  try {
    const safeMargin = Math.min(15, Math.max(0, Math.round(graceMarginKmh)));
    const logId = `LOG-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const actorName = (user.displayName || user.email || 'Reviewer').slice(0, 120);
    const summary = `Updated grace margin for ${corridor.code} (${corridor.name}) to +${safeMargin} km/h.`.slice(0, 500);

    const batch = writeBatch(db);
    batch.set(doc(db, 'users', user.uid, 'corridors', corId), {
      corridorId: corId,
      ownerId: user.uid,
      graceMarginKmh: safeMargin,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', user.uid, 'auditLogs', logId), {
      id: logId,
      ownerId: user.uid,
      actorId: user.uid,
      actorName,
      action: 'Grace Margin Updated' satisfies AuditLogAction,
      summary,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      id: logId,
      ownerId: user.uid,
      actorId: user.uid,
      actorName,
      action: 'Grace Margin Updated',
      summary,
      createdAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
