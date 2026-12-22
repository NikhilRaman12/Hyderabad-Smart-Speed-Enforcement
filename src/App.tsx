import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Cpu,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Network,
  Radar,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AgentWorkbenchView } from './components/AgentWorkbenchView';
import { ArchitectureView } from './components/ArchitectureView';
import { AuditTrailView } from './components/AuditTrailView';
import { ChallanRegisterView } from './components/ChallanRegisterView';
import { CorridorsRulesView } from './components/CorridorsRulesView';
import { LiveTrackerView } from './components/LiveTrackerView';
import { OverviewView } from './components/OverviewView';
import {
  ASSETS,
  HYDERABAD_CORRIDORS,
  INITIAL_VIOLATIONS,
} from './data/hyderabadData';
import {
  auth,
  createCloudCase,
  isFirebaseConfigured,
  loadUserWorkspace,
  saveCloudAdjudication,
  saveCloudCorridorGrace,
  seedPilotCasesToCloud,
  signInWithGoogle,
  signOutUser,
  testConnection,
  updateCloudCaseStatus,
} from './lib/firebase';
import type {
  AdjudicationResult,
  AuditLogAction,
  AuditLogEntry,
  Corridor,
  ViolationEvent,
  ViolationStatus,
} from './types';

type TabKey =
  | 'overview'
  | 'tracker'
  | 'workbench'
  | 'register'
  | 'audit'
  | 'corridors'
  | 'architecture';

const STORAGE_VIOLATIONS_KEY = 'vegatrace_hyd_violations_v2';
const STORAGE_CORRIDORS_KEY = 'vegatrace_hyd_corridors_v2';
const STORAGE_AUDIT_KEY = 'vegatrace_hyd_audit_v2';

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'tracker', label: 'Live Tracker', icon: Radar },
  { key: 'workbench', label: 'Agent Workbench', icon: Cpu },
  { key: 'register', label: 'e-Challan Register', icon: FileSpreadsheet },
  { key: 'audit', label: 'Audit Trail', icon: History },
  { key: 'corridors', label: 'Corridors & Rules', icon: MapPin },
  { key: 'architecture', label: 'Architecture', icon: Network },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const graceTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const [violations, setViolations] = useState<ViolationEvent[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_VIOLATIONS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore invalid storage
    }
    return INITIAL_VIOLATIONS;
  });

  const [corridors, setCorridors] = useState<Corridor[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CORRIDORS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore invalid storage
    }
    return HYDERABAD_CORRIDORS;
  });

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_AUDIT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore invalid storage
    }
    return [];
  });

  const [selectedCorridorId, setSelectedCorridorId] = useState<string | null>(
    corridors[0]?.id ?? null
  );
  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    violations[0]?.id ?? ''
  );

  // Startup Firestore connectivity probe + Auth subscription
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }
    testConnection();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load authenticated user's persistent cloud workspace once auth resolves
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    setIsSyncing(true);
    setSyncError(null);

    loadUserWorkspace(user.uid)
      .then(async (data) => {
        if (cancelled) return;
        if (data.cases.length === 0) {
          // One-time guarded seed (<= 10 docs) for a brand-new user workspace
          const seeded = await seedPilotCasesToCloud(
            user,
            INITIAL_VIOLATIONS,
            HYDERABAD_CORRIDORS
          );
          if (cancelled) return;
          setViolations(seeded.hashedCases);
          setSelectedCaseId(seeded.hashedCases[0]?.id ?? '');
          setAuditLogs([seeded.seedLog]);
        } else {
          setViolations(data.cases);
          setSelectedCaseId(data.cases[0]?.id ?? '');
          setAuditLogs(data.auditLogs);
          if (Object.keys(data.corridorOverrides).length > 0) {
            setCorridors((prev) =>
              prev.map((c) =>
                data.corridorOverrides[c.id] !== undefined
                  ? { ...c, graceMarginKmh: data.corridorOverrides[c.id] }
                  : c
              )
            );
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setSyncError(
          err instanceof Error ? 'Cloud sync encountered a permissions or network issue.' : String(err)
        );
      })
      .finally(() => {
        if (!cancelled) setIsSyncing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Keep local fallback updated only while signed out (preview mode)
  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(STORAGE_VIOLATIONS_KEY, JSON.stringify(violations));
    } catch {
      // ignore quota errors
    }
  }, [violations, user]);

  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(STORAGE_CORRIDORS_KEY, JSON.stringify(corridors));
    } catch {
      // ignore quota errors
    }
  }, [corridors, user]);

  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(STORAGE_AUDIT_KEY, JSON.stringify(auditLogs));
    } catch {
      // ignore quota errors
    }
  }, [auditLogs, user]);

  const appendLocalLog = (
    action: AuditLogAction,
    summary: string,
    caseItem?: ViolationEvent,
    fineAmountInr?: number
  ) => {
    const entry: AuditLogEntry = {
      id: `LOG-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      ownerId: user?.uid ?? 'local-preview',
      actorId: user?.uid ?? 'local-preview',
      actorName: user?.displayName || user?.email || 'Local Preview Reviewer',
      caseId: caseItem?.id,
      plateNumber: caseItem?.plateNumber,
      action,
      summary,
      evidenceHash: caseItem?.evidenceHash,
      fineAmountInr,
      createdAtIso: new Date().toISOString(),
    };
    setAuditLogs((prev) => [entry, ...prev].slice(0, 100));
  };

  const handleSignIn = async () => {
    setSyncError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    }
  };

  const handleSignOut = async () => {
    setSyncError(null);
    await signOutUser();
  };

  const handleOpenCase = (id: string) => {
    setSelectedCaseId(id);
    setActiveTab('workbench');
    setMobileMenuOpen(false);
  };

  const handleSaveAdjudication = (caseId: string, result: AdjudicationResult) => {
    const target = violations.find((v) => v.id === caseId);
    setViolations((prev) =>
      prev.map((v) =>
        v.id === caseId
          ? {
              ...v,
              adjudication: result,
              fineAmountInr:
                v.status === 'Pending Review' || v.status === 'Hold — Verify Plate'
                  ? result.fineAmountInr
                  : v.fineAmountInr,
              mvActSection:
                v.status === 'Pending Review' || v.status === 'Hold — Verify Plate'
                  ? result.mvActSection
                  : v.mvActSection,
            }
          : v
      )
    );

    if (user && target) {
      setIsSyncing(true);
      saveCloudAdjudication(user, target, result)
        .then((log) => setAuditLogs((prev) => [log, ...prev]))
        .catch(() => setSyncError('Failed to save adjudication log to cloud storage.'))
        .finally(() => setIsSyncing(false));
    } else if (target) {
      appendLocalLog(
        'Agent Review Run',
        `Multi-agent review recommended "${result.recommendedAction}" (₹${result.fineAmountInr}, ${result.confidencePercent}% confidence).`,
        target,
        result.fineAmountInr
      );
    }
  };

  const handleUpdateCaseStatus = (
    caseId: string,
    status: ViolationStatus,
    note?: string,
    overrideFine?: number,
    overrideSection?: string
  ) => {
    const target = violations.find((v) => v.id === caseId);
    if (!target) return;

    const isFinalized =
      target.status === 'Challan Issued' || target.status === 'Dismissed';
    const nextChallanNumber = isFinalized
      ? target.challanNumber
      : status === 'Challan Issued'
        ? target.challanNumber ??
          `HYD-EC-26-${Math.floor(449200 + Math.random() * 7000)}`
        : status === 'Dismissed'
          ? null
          : target.challanNumber;
    const nextFine = isFinalized
      ? target.fineAmountInr
      : status === 'Dismissed'
        ? 0
        : overrideFine !== undefined
          ? overrideFine
          : target.fineAmountInr;
    const nextSection = isFinalized
      ? target.mvActSection
      : overrideSection ?? target.mvActSection;
    const finalNote = note ?? target.officerNote ?? '';

    setViolations((prev) =>
      prev.map((v) =>
        v.id === caseId
          ? {
              ...v,
              status: isFinalized ? v.status : status,
              challanNumber: nextChallanNumber,
              officerNote: finalNote,
              fineAmountInr: nextFine,
              mvActSection: nextSection,
            }
          : v
      )
    );

    if (user) {
      setIsSyncing(true);
      updateCloudCaseStatus(
        user,
        target,
        isFinalized ? target.status : status,
        nextChallanNumber,
        finalNote,
        nextFine,
        nextSection
      )
        .then((log) => setAuditLogs((prev) => [log, ...prev]))
        .catch(() => setSyncError('Failed to persist decision update to cloud storage.'))
        .finally(() => setIsSyncing(false));
    } else {
      appendLocalLog(
        status === 'Challan Issued'
          ? 'Challan Issued'
          : status === 'Dismissed'
            ? 'Dismissed'
            : 'Hold — Verify Plate',
        `Set status to ${status}${nextChallanNumber ? ` (${nextChallanNumber})` : ''} · Fine ₹${nextFine}.`,
        target,
        nextFine
      );
    }
  };

  const handleAddViolation = (violation: ViolationEvent) => {
    setViolations((prev) => [violation, ...prev]);
    setSelectedCaseId(violation.id);

    if (user) {
      setIsSyncing(true);
      createCloudCase(user, violation)
        .then(({ hashed, log }) => {
          setViolations((prev) =>
            prev.map((v) => (v.id === violation.id ? hashed : v))
          );
          setAuditLogs((prev) => [log, ...prev]);
        })
        .catch(() => setSyncError('Failed to persist new capture to cloud storage.'))
        .finally(() => setIsSyncing(false));
    } else {
      appendLocalLog(
        'Capture Added',
        `Added capture ${violation.plateNumber} (${violation.rawSpeedKmh} km/h vs ${violation.speedLimitKmh} limit) on ${violation.gantryCode}.`,
        violation,
        violation.fineAmountInr
      );
    }
  };

  const handleCaptureToWorkbench = (violation: ViolationEvent) => {
    handleAddViolation(violation);
    setActiveTab('workbench');
  };

  const handleUpdateGraceMargin = (corridorId: string, margin: number) => {
    const targetCorridor = corridors.find((c) => c.id === corridorId);
    setCorridors((prev) =>
      prev.map((c) => (c.id === corridorId ? { ...c, graceMarginKmh: margin } : c))
    );

    if (!targetCorridor) return;
    if (graceTimersRef.current[corridorId]) {
      clearTimeout(graceTimersRef.current[corridorId]);
    }
    graceTimersRef.current[corridorId] = setTimeout(() => {
      if (user) {
        setIsSyncing(true);
        saveCloudCorridorGrace(user, targetCorridor, margin)
          .then((log) => setAuditLogs((prev) => [log, ...prev]))
          .catch(() => setSyncError('Failed to persist grace margin update.'))
          .finally(() => setIsSyncing(false));
      } else {
        appendLocalLog(
          'Grace Margin Updated',
          `Updated grace margin for ${targetCorridor.code} (${targetCorridor.name}) to +${margin} km/h.`
        );
      }
    }, 1000);
  };

  const currentTabLabel =
    NAV_ITEMS.find((i) => i.key === activeTab)?.label ?? 'Overview';

  const pendingBadgeCount = violations.filter(
    (v) => v.status === 'Pending Review' || v.status === 'Hold — Verify Plate'
  ).length;

  return (
    <div className="min-h-screen flex bg-[#F4F6F9] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[252px] shrink-0 bg-[#0F1B2D] text-slate-200 border-r border-slate-800 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-white/10">
          <button
            onClick={() => setActiveTab('overview')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap cursor-pointer"
          >
            VegaTrace
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-600/20 text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </span>
                {key === 'workbench' && pendingBadgeCount > 0 && (
                  <span className="font-mono tabular-nums text-xs text-blue-200">
                    {pendingBadgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Account / Cloud Storage Footer */}
        <div className="p-4 border-t border-white/10 space-y-3">
          {user ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={user.photoURL || ASSETS.officerAvatar}
                  alt="Signed in reviewer avatar"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover shrink-0 border border-white/15"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">
                    {user.displayName || 'Reviewer'}
                  </div>
                  <div className="text-[11px] text-emerald-300 truncate">
                    Cloud sync active
                  </div>
                </div>
              </div>
              <button
                onClick={handleSignOut}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer shrink-0"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={handleSignIn}
              className="w-full py-2 px-3 bg-white/10 hover:bg-white/15 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in to Sync Cloud</span>
            </button>
          )}
          <div className="text-[10px] leading-snug text-slate-400">
            Independent pilot prototype · Not affiliated with or endorsed by any government agency.
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-[#0F1B2D] text-slate-200 flex flex-col h-full">
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
              <span className="font-display text-lg font-bold text-white">
                VegaTrace
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
                const active = activeTab === key;
                return (
                  <button
                    key={key}
                    onClick={() => {
                      setActiveTab(key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                      active
                        ? 'bg-blue-600/20 text-white'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10">
              {user ? (
                <button
                  onClick={handleSignOut}
                  className="w-full py-2 px-3 bg-white/10 text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  Sign out ({user.email})
                </button>
              ) : (
                <button
                  onClick={handleSignIn}
                  className="w-full py-2 px-3 bg-blue-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Sign in with Google
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap hidden sm:inline">
                Hyderabad Pilot
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {currentTabLabel}
              </span>
            </div>
          </div>

          <button
            onClick={() => setActiveTab('workbench')}
            className="px-4 py-2 bg-blue-700 hover:bg-blue-600 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Review Next Case
          </button>
        </header>

        {syncError && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-4">
            <span>{syncError}</span>
            <button
              onClick={() => setSyncError(null)}
              className="font-semibold hover:underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1380px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              corridors={corridors}
              violations={violations}
              selectedCorridorId={selectedCorridorId}
              onSelectCorridor={setSelectedCorridorId}
              onOpenCase={handleOpenCase}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'tracker' && (
            <LiveTrackerView
              corridors={corridors}
              onCaptureToWorkbench={handleCaptureToWorkbench}
            />
          )}
          {activeTab === 'workbench' && (
            <AgentWorkbenchView
              violations={violations}
              corridors={corridors}
              selectedId={selectedCaseId}
              onSelectId={setSelectedCaseId}
              onSaveAdjudication={handleSaveAdjudication}
              onUpdateCaseStatus={handleUpdateCaseStatus}
              onAddViolation={handleAddViolation}
            />
          )}
          {activeTab === 'register' && (
            <ChallanRegisterView
              violations={violations}
              onOpenCase={handleOpenCase}
            />
          )}
          {activeTab === 'audit' && (
            <AuditTrailView
              logs={auditLogs}
              isSignedIn={Boolean(user)}
              isSyncing={isSyncing}
              userEmail={user?.email ?? null}
              onSignIn={handleSignIn}
              onOpenCase={handleOpenCase}
            />
          )}
          {activeTab === 'corridors' && (
            <CorridorsRulesView
              corridors={corridors}
              onUpdateGraceMargin={handleUpdateGraceMargin}
            />
          )}
          {activeTab === 'architecture' && <ArchitectureView />}
        </main>
      </div>
    </div>
  );
}
