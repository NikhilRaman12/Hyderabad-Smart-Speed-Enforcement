import { MV_ACT_FINE_RULES } from '../data/hyderabadData';
import type { Corridor } from '../types';

interface CorridorsRulesViewProps {
  corridors: Corridor[];
  onUpdateGraceMargin: (corridorId: string, margin: number) => void;
}

export function CorridorsRulesView({
  corridors,
  onUpdateGraceMargin,
}: CorridorsRulesViewProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
          Corridors & Statutory Rules
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Configure calibrated grace margins per Hyderabad corridor. Changes apply immediately to multi-agent adjudication runs.
        </p>
      </div>

      {/* Corridors Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">
            Pilot Corridors & Speed Thresholds
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Covers West (IT Corridor), Central, and East zones of the Hyderabad pilot network
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-5 whitespace-nowrap">Corridor</th>
                <th className="py-3 px-4 whitespace-nowrap">Zone Type</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">LMV</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">2-Wheeler</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">HGV</th>
                <th className="py-3 px-4 whitespace-nowrap">Grace Margin (km/h)</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">Gantries</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {corridors.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-5 min-w-[230px]">
                    <div className="font-semibold text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500">
                      {c.code} · {c.zone} · {c.lengthKm} km
                    </div>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-700">
                    {c.specialZone}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono tabular-nums font-medium text-slate-900">
                    {c.speedLimitLmv}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono tabular-nums text-slate-700">
                    {c.speedLimitTwoWheeler === 0 ? 'Restricted' : c.speedLimitTwoWheeler}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono tabular-nums text-slate-700">
                    {c.speedLimitHgv}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={10}
                        step={1}
                        value={c.graceMarginKmh}
                        onChange={(e) => onUpdateGraceMargin(c.id, Number(e.target.value))}
                        aria-label={`Grace margin for ${c.name}`}
                        className="w-24 accent-blue-700 cursor-pointer"
                      />
                      <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 w-10">
                        +{c.graceMarginKmh} km/h
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap font-mono tabular-nums text-xs text-slate-700">
                    {c.activeGantries}/{c.gantryCount} active
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* MV Act Fine Schedule */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">
            Motor Vehicles (Amendment) Act, 2019 — Statutory Penalty Reference
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Applied by the MV Act Adjudication Agent during every case evaluation
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-5 whitespace-nowrap">Vehicle / Offense Category</th>
                <th className="py-3 px-4 whitespace-nowrap">Statutory Section</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">First Offense</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Repeat Offense</th>
                <th className="py-3 px-5 whitespace-nowrap">Escalation Guidance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {MV_ACT_FINE_RULES.map((rule) => (
                <tr key={rule.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-5 font-medium text-slate-900">{rule.vehicleClass}</td>
                  <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-slate-700">
                    {rule.section}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono tabular-nums font-medium text-slate-900">
                    ₹{rule.firstOffenseInr.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono tabular-nums font-semibold text-slate-900">
                    ₹{rule.repeatOffenseInr.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3.5 px-5 text-xs text-slate-600">{rule.suspensionRule}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
