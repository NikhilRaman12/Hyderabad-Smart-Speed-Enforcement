import { ArrowRight } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ASSETS, HOURLY_TREND_DATA } from '../data/hyderabadData';
import type { Corridor, ViolationEvent } from '../types';
import { HyderabadMap } from './HyderabadMap';

interface OverviewViewProps {
  corridors: Corridor[];
  violations: ViolationEvent[];
  selectedCorridorId: string | null;
  onSelectCorridor: (id: string) => void;
  onOpenCase: (violationId: string) => void;
  onNavigate: (tab: 'workbench' | 'register' | 'corridors' | 'architecture') => void;
}

export function OverviewView({
  corridors,
  violations,
  selectedCorridorId,
  onSelectCorridor,
  onOpenCase,
  onNavigate,
}: OverviewViewProps) {
  const pendingCount = violations.filter(
    (v) => v.status === 'Pending Review' || v.status === 'Hold — Verify Plate'
  ).length;
  const issuedChallans = violations.filter((v) => v.status === 'Challan Issued');
  const totalCorridorViolations = corridors.reduce((acc, c) => acc + c.violationsToday, 0);
  const totalGantriesActive = corridors.reduce((acc, c) => acc + c.activeGantries, 0);
  const totalGantries = corridors.reduce((acc, c) => acc + c.gantryCount, 0);
  const totalAssessedInr = violations
    .filter((v) => v.status !== 'Dismissed')
    .reduce((acc, v) => acc + v.fineAmountInr, 0);

  const priorityQueue = violations
    .filter((v) => v.status !== 'Dismissed')
    .slice(0, 5);

  const statusColor = (status: ViolationEvent['status']) => {
    switch (status) {
      case 'Challan Issued':
        return 'text-emerald-700';
      case 'Hold — Verify Plate':
        return 'text-amber-700';
      case 'Dismissed':
        return 'text-slate-500';
      default:
        return 'text-blue-700';
    }
  };

  return (
    <div className="space-y-6">
      {/* Pilot Hero Banner */}
      <section className="relative rounded-xl overflow-hidden border border-slate-200 min-h-[210px] flex items-end">
        <img
          src={ASSETS.orrJunction}
          alt="Overhead traffic enforcement gantry on Hyderabad expressway toward Gachibowli and Shamshabad"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#0B1526]/92 via-[#0B1526]/72 to-[#0B1526]/28"
          aria-hidden="true"
        />
        <div className="relative z-10 p-6 md:p-8 flex flex-col md:flex-row md:items-end justify-between gap-6 w-full">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-blue-200">
              Independent Pilot Prototype · Hyderabad Road Network (Not Government-Endorsed)
            </p>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-white mt-2 tracking-tight text-balance">
              Evidence-backed speed enforcement and multi-agent e-Challan review
            </h2>
            <p className="text-sm text-slate-200 mt-2 leading-relaxed max-w-xl">
              Four specialist agents verify plate clarity, Doppler tolerance, registry history, and reference statutory penalties before a human reviewer signs off any draft notice.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => onNavigate('workbench')}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <span>Open Agent Workbench</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 4-column flat hairline KPI strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Sample Events (24h)</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {totalCorridorViolations}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Representative volume · 6 corridors
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Active Review Queue</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {pendingCount}
          </div>
          <div className="text-xs text-amber-700 mt-1">
            {issuedChallans.length} challans issued in session
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Queue Assessed Value</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            ₹{totalAssessedInr.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            MV (Amendment) Act, 2019 rates
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Pilot Gantries Modeled</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {totalGantriesActive}/{totalGantries}
          </div>
          <div className="text-xs text-emerald-700 mt-1">
            Dual-gantry corridor layout
          </div>
        </div>
      </section>

      {/* Main 2-column split: Hyderabad Map + Hourly Trend Chart */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7">
          <HyderabadMap
            corridors={corridors}
            selectedCorridorId={selectedCorridorId}
            onSelectCorridor={onSelectCorridor}
          />
        </div>

        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Hourly Violations vs Issued Notices
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilot corridors · 24-hour verification window
              </p>
            </div>
            <button
              onClick={() => onNavigate('corridors')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Adjust limits
            </button>
          </div>
          <div className="flex-1 min-h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={HOURLY_TREND_DATA} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="verifiedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="issuedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#15803D" stopOpacity={0.16} />
                    <stop offset="95%" stopColor="#15803D" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="hour"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#0F172A',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="verifiedViolations"
                  name="Verified Violations"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  fill="url(#verifiedFill)"
                />
                <Area
                  type="monotone"
                  dataKey="challansIssued"
                  name="Challans Issued"
                  stroke="#15803D"
                  strokeWidth={2}
                  fill="url(#issuedFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Peak window: 08:00–10:00 IST</span>
            <span className="font-mono tabular-nums text-slate-700">
              Illustrative pilot curve
            </span>
          </div>
        </div>
      </section>

      {/* Priority Queue Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Priority Officer Review Queue
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Select any capture to run live multi-agent verification and issue or hold an e-Challan
            </p>
          </div>
          <button
            onClick={() => onNavigate('register')}
            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            View full register
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-5 whitespace-nowrap">Case ID / Plate</th>
                <th className="py-3 px-4 whitespace-nowrap">Corridor</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Speed / Limit</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Clarity</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Est. Fine</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {priorityQueue.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-5 whitespace-nowrap">
                    <div className="font-mono tabular-nums font-semibold text-slate-900">
                      {item.plateNumber}
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.id} · {item.vehicleClass}
                    </div>
                  </td>
                  <td className="py-3 px-4 min-w-[200px]">
                    <div className="text-slate-800 truncate max-w-[280px]">
                      {item.corridorName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.zone} · {item.gantryCode}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap font-mono tabular-nums">
                    <span className="font-semibold text-slate-900">{item.rawSpeedKmh}</span>
                    <span className="text-slate-400"> / {item.speedLimitKmh} km/h</span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap font-mono tabular-nums text-slate-700">
                    {item.plateClarityPercent}%
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap font-mono tabular-nums font-medium text-slate-900">
                    ₹{item.fineAmountInr.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className={`text-xs font-semibold ${statusColor(item.status)}`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <button
                      onClick={() => onOpenCase(item.id)}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-900 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
