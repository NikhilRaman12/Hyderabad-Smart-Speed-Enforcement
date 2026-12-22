import { Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ViolationEvent, ViolationStatus } from '../types';

interface ChallanRegisterViewProps {
  violations: ViolationEvent[];
  onOpenCase: (id: string) => void;
}

const FILTER_OPTIONS: Array<'All' | ViolationStatus> = [
  'All',
  'Pending Review',
  'Challan Issued',
  'Hold — Verify Plate',
  'Dismissed',
];

export function ChallanRegisterView({
  violations,
  onOpenCase,
}: ChallanRegisterViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ViolationStatus>('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return violations.filter((v) => {
      const matchesStatus = statusFilter === 'All' || v.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        v.id.toLowerCase().includes(q) ||
        v.plateNumber.toLowerCase().includes(q) ||
        v.corridorName.toLowerCase().includes(q) ||
        (v.challanNumber ?? '').toLowerCase().includes(q) ||
        v.zone.toLowerCase().includes(q)
      );
    });
  }, [violations, query, statusFilter]);

  const handleExportCsv = () => {
    const headers = [
      'Case ID',
      'Challan Number',
      'Plate Number',
      'Vehicle Class',
      'Corridor',
      'Zone',
      'Raw Speed km/h',
      'Limit km/h',
      'Plate Clarity %',
      'Prior Offenses 12m',
      'Fine INR',
      'MV Act Section',
      'Status',
    ];
    const rows = filtered.map((v) => [
      v.id,
      v.challanNumber ?? '',
      v.plateNumber,
      v.vehicleClass,
      `"${v.corridorName}"`,
      v.zone,
      v.rawSpeedKmh,
      v.speedLimitKmh,
      v.plateClarityPercent,
      v.priorOffenses12m,
      v.fineAmountInr,
      `"${v.mvActSection}"`,
      v.status,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hyderabad-echallan-register-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const getStatusClass = (status: ViolationStatus) => {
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
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            e-Challan Register
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Audit-ready ledger of verified violations, pending notices, and exempted vehicles across Hyderabad.
          </p>
        </div>
        <button
          onClick={handleExportCsv}
          className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt}
              onClick={() => setStatusFilter(opt)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === opt
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search plate, case, or corridor..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-colors"
          />
        </div>
      </div>

      {/* Register Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-800">
              No matching records found
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Try clearing your search query or selecting a different status filter.
            </p>
            <button
              onClick={() => {
                setQuery('');
                setStatusFilter('All');
              }}
              className="mt-4 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5 whitespace-nowrap">Case / Challan No.</th>
                  <th className="py-3 px-4 whitespace-nowrap">Registration</th>
                  <th className="py-3 px-4 whitespace-nowrap">Corridor</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Speed</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Prior 12m</th>
                  <th className="py-3 px-4 whitespace-nowrap">Section</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Penalty</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 whitespace-nowrap">
                      <div className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                        {item.id}
                      </div>
                      <div className="font-mono tabular-nums text-xs text-slate-500">
                        {item.challanNumber ?? 'Draft / Unissued'}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono tabular-nums font-semibold text-slate-900">
                        {item.plateNumber}
                      </div>
                      <div className="text-xs text-slate-500">{item.districtRto}</div>
                    </td>
                    <td className="py-3 px-4 min-w-[200px]">
                      <div className="text-slate-800 truncate max-w-[250px]">
                        {item.corridorName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {item.zone} · Lane {item.laneNumber}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap font-mono tabular-nums">
                      <div className="font-semibold text-slate-900">{item.rawSpeedKmh} km/h</div>
                      <div className="text-xs text-slate-500">Limit {item.speedLimitKmh}</div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap font-mono tabular-nums text-slate-700">
                      {item.priorOffenses12m}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-700">
                      {item.mvActSection}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap font-mono tabular-nums font-semibold text-slate-900">
                      ₹{item.fineAmountInr.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`text-xs font-semibold ${getStatusClass(item.status)}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        onClick={() => onOpenCase(item.id)}
                        className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        Open
                      </button>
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
