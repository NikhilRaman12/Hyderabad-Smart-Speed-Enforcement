import { Cloud, Download, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AuditLogAction, AuditLogEntry } from '../types';

interface AuditTrailViewProps {
  logs: AuditLogEntry[];
  isSignedIn: boolean;
  isSyncing: boolean;
  userEmail: string | null;
  onSignIn: () => void;
  onOpenCase: (caseId: string) => void;
}

const ACTION_FILTERS: Array<'All' | AuditLogAction> = [
  'All',
  'Capture Added',
  'Agent Review Run',
  'Challan Issued',
  'Hold — Verify Plate',
  'Dismissed',
  'Grace Margin Updated',
];

export function AuditTrailView({
  logs,
  isSignedIn,
  isSyncing,
  userEmail,
  onSignIn,
  onOpenCase,
}: AuditTrailViewProps) {
  const [filter, setFilter] = useState<'All' | AuditLogAction>('All');

  const filtered = useMemo(() => {
    if (filter === 'All') return logs;
    return logs.filter((l) => l.action === filter);
  }, [logs, filter]);

  const handleExportCsv = () => {
    const headers = [
      'Log ID',
      'Timestamp (ISO)',
      'Action',
      'Actor',
      'Case ID',
      'Plate Number',
      'Fine INR',
      'SHA-256 Evidence Hash',
      'Summary',
    ];
    const rows = filtered.map((l) => [
      l.id,
      l.createdAtIso,
      l.action,
      `"${l.actorName}"`,
      l.caseId ?? '',
      l.plateNumber ?? '',
      l.fineAmountInr ?? '',
      l.evidenceHash ?? '',
      `"${l.summary.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vegatrace-audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const actionColor = (action: AuditLogAction) => {
    switch (action) {
      case 'Challan Issued':
        return 'text-emerald-700';
      case 'Hold — Verify Plate':
        return 'text-amber-700';
      case 'Dismissed':
        return 'text-slate-500';
      case 'Agent Review Run':
        return 'text-blue-700';
      default:
        return 'text-slate-800';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Immutable Audit Trail
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Append-only log of captures, multi-agent runs, threshold edits, and reviewer determinations with SHA-256 evidence fingerprints.
          </p>
        </div>
        <button
          onClick={handleExportCsv}
          className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Export Audit CSV</span>
        </button>
      </div>

      {/* Cloud Storage Status Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          {isSignedIn ? (
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
          ) : (
            <Cloud className="w-5 h-5 text-slate-500 shrink-0" />
          )}
          <div className="text-xs">
            {isSignedIn ? (
              <>
                <span className="font-semibold text-slate-900">
                  Cloud Audit Sync Active ({userEmail})
                </span>
                <span className="text-slate-500 block sm:inline sm:ml-2">
                  {isSyncing
                    ? 'Saving latest entry to Firestore...'
                    : 'Records are append-only — update and delete are blocked by security rules.'}
                </span>
              </>
            ) : (
              <>
                <span className="font-semibold text-slate-900">Local Preview Mode</span>
                <span className="text-slate-500 block sm:inline sm:ml-2">
                  Sign in with Google to persist cases and immutable reviewer audit logs in cloud storage.
                </span>
              </>
            )}
          </div>
        </div>
        {!isSignedIn && (
          <button
            onClick={onSignIn}
            className="px-3.5 py-2 bg-blue-700 hover:bg-blue-600 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sign in with Google
          </button>
        )}
      </div>

      {/* Action Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
        {ACTION_FILTERS.map((opt) => (
          <button
            key={opt}
            onClick={() => setFilter(opt)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === opt
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt}
          </button>
        ))}
      </div>

      {/* Audit Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-800">No audit entries yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Run a multi-agent review, update a case decision, or adjust a corridor grace margin to generate an immutable entry.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5 whitespace-nowrap">Timestamp</th>
                  <th className="py-3 px-4 whitespace-nowrap">Action</th>
                  <th className="py-3 px-4 whitespace-nowrap">Reviewer</th>
                  <th className="py-3 px-4 whitespace-nowrap">Case / Plate</th>
                  <th className="py-3 px-4 whitespace-nowrap">Evidence Hash</th>
                  <th className="py-3 px-5 whitespace-nowrap">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 whitespace-nowrap font-mono tabular-nums text-xs text-slate-600">
                      {new Date(entry.createdAtIso).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`text-xs font-semibold ${actionColor(entry.action)}`}>
                        {entry.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-800">
                      {entry.actorName}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs">
                      {entry.caseId ? (
                        <button
                          onClick={() => onOpenCase(entry.caseId!)}
                          className="font-mono tabular-nums font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          {entry.plateNumber || entry.caseId}
                        </button>
                      ) : (
                        <span className="text-slate-400">System config</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums text-[11px] text-slate-500">
                      {entry.evidenceHash ? `${entry.evidenceHash.slice(0, 12)}…` : '—'}
                    </td>
                    <td className="py-3 px-5 text-xs text-slate-700 min-w-[240px]">
                      {entry.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
