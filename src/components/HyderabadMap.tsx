import { useState } from 'react';
import type { Corridor } from '../types';

interface HyderabadMapProps {
  corridors: Corridor[];
  selectedCorridorId: string | null;
  onSelectCorridor: (id: string) => void;
}

export function HyderabadMap({
  corridors,
  selectedCorridorId,
  onSelectCorridor,
}: HyderabadMapProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const activeId = hoveredId ?? selectedCorridorId ?? corridors[0]?.id;
  const activeCorridor = corridors.find((c) => c.id === activeId) ?? corridors[0];

  const getZoneColor = (zone: Corridor['zone']) => {
    switch (zone) {
      case 'West Zone (IT Corridor)':
        return '#1D4ED8';
      case 'East Zone':
        return '#0F766E';
      default:
        return '#B45309';
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col h-full">
      <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Hyderabad Pilot Enforcement Grid
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Select a corridor to inspect posted limits, active gantries, and daily volume
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-700 inline-block" aria-hidden="true" />
            West Zone
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-700 inline-block" aria-hidden="true" />
            Central Zone
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-700 inline-block" aria-hidden="true" />
            East Zone
          </span>
        </div>
      </div>

      <div className="relative flex-1 min-h-[290px] bg-[#EEF2F6]">
        <svg
          viewBox="0 0 100 92"
          className="w-full h-full block"
          role="img"
          aria-label="Schematic enforcement map of Hyderabad corridors including Outer Ring Road, PVNR Expressway, Hitech City, KBR Park, Begumpet, and Uppal"
        >
          {/* Subtle coordinate grid */}
          <defs>
            <pattern id="hyd-grid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path
                d="M 10 0 L 0 0 0 10"
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="0.18"
              />
            </pattern>
          </defs>
          <rect width="100" height="92" fill="url(#hyd-grid)" />

          {/* Outer Ring Road loop (schematic) */}
          <ellipse
            cx="49"
            cy="46"
            rx="38"
            ry="36"
            fill="#F8FAFC"
            fillOpacity="0.6"
            stroke="#94A3B8"
            strokeWidth="0.7"
            strokeDasharray="1.8 1.2"
          />

          {/* Urban inner ring */}
          <ellipse
            cx="49"
            cy="43"
            rx="21"
            ry="19"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="0.45"
          />

          {/* Musi River schematic */}
          <path
            d="M 10 58 C 28 53, 44 50, 56 54 C 70 59, 82 55, 95 60"
            fill="none"
            stroke="#93C5FD"
            strokeWidth="1.5"
            strokeOpacity="0.65"
            strokeLinecap="round"
          />

          {/* Hussain Sagar Lake schematic */}
          <path
            d="M 48 33 C 51 31, 56 32, 57 36 C 57 40, 52 42, 49 39 C 47 37, 47 34, 48 33 Z"
            fill="#BFDBFE"
            stroke="#60A5FA"
            strokeWidth="0.35"
          />

          {/* Subtle geographic labels */}
          <text x="52.5" y="37" fontSize="2.2" fill="#1E40AF" fontWeight="500" textAnchor="middle">
            Hussain Sagar
          </text>
          <text x="86" y="14" fontSize="2.2" fill="#64748B" textAnchor="end">
            ORR Loop (158 km)
          </text>
          <text x="15" y="61.5" fontSize="2.0" fill="#3B82F6" fontWeight="500">
            Musi River
          </text>
          <text x="52" y="84.5" fontSize="2.1" fill="#475569" fontWeight="600" textAnchor="middle">
            Shamshabad / RGIA
          </text>
          <text x="17" y="24" fontSize="2.1" fill="#475569" fontWeight="600">
            Gachibowli / IT Park
          </text>
          <text x="82" y="33" fontSize="2.1" fill="#475569" fontWeight="600" textAnchor="middle">
            Uppal
          </text>

          {/* Corridor route segments */}
          {corridors.map((corridor) => {
            const isSelected = corridor.id === activeId;
            const color = getZoneColor(corridor.zone);
            const pathData = corridor.waypoints
              .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
              .join(' ');

            return (
              <g
                key={corridor.id}
                onMouseEnter={() => setHoveredId(corridor.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onSelectCorridor(corridor.id)}
                className="cursor-pointer"
              >
                <path
                  d={pathData}
                  fill="none"
                  stroke={color}
                  strokeWidth={isSelected ? '2.2' : '1.15'}
                  strokeOpacity={isSelected ? 0.95 : 0.45}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {isSelected && (
                  <circle
                    cx={corridor.coordinates.x}
                    cy={corridor.coordinates.y}
                    r="4.2"
                    fill={color}
                    fillOpacity="0.16"
                  />
                )}
                <circle
                  cx={corridor.coordinates.x}
                  cy={corridor.coordinates.y}
                  r={isSelected ? '2.3' : '1.7'}
                  fill={color}
                  stroke="#FFFFFF"
                  strokeWidth="0.7"
                />
                <text
                  x={corridor.coordinates.x}
                  y={corridor.coordinates.y - 3.3}
                  fontSize={isSelected ? '2.45' : '2.05'}
                  fill={isSelected ? '#0F172A' : '#334155'}
                  fontWeight={isSelected ? '700' : '500'}
                  textAnchor="middle"
                >
                  {corridor.code}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {activeCorridor && (
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div className="col-span-2 sm:col-span-2 min-w-0">
            <div className="font-semibold text-slate-900 truncate">
              {activeCorridor.name}
            </div>
            <div className="text-slate-500 mt-0.5 truncate">
              {activeCorridor.zone} · {activeCorridor.sensorType}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Speed Limit (LMV)</div>
            <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
              {activeCorridor.speedLimitLmv} km/h (+{activeCorridor.graceMarginKmh} grace)
            </div>
          </div>
          <div className="sm:text-right">
            <div className="text-slate-500">Violations Today</div>
            <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
              {activeCorridor.violationsToday} · {activeCorridor.activeGantries}/{activeCorridor.gantryCount} gantries
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
