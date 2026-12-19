import { useMemo } from 'react';
import { MapPin, Clock, Package } from 'lucide-react';
import { SparePart, Supplier } from '../types/sparelink';
import { DEMO_FACTORY_COORDS } from '../data/demoData';
import { calculateDistanceKm } from '../utils/matching';

interface Props {
  suppliers: Supplier[];
  parts: SparePart[];
  selectedSupplierId: string | null;
  onSelectSupplier: (id: string) => void;
  onFilterBySupplier: (supplierName: string) => void;
}

export function SupplierLocationMap({
  suppliers,
  parts,
  selectedSupplierId,
  onSelectSupplier,
  onFilterBySupplier,
}: Props) {
  const projected = useMemo(() => {
    const lats = [DEMO_FACTORY_COORDS.lat, ...suppliers.map((s) => s.lat)];
    const lngs = [DEMO_FACTORY_COORDS.lng, ...suppliers.map((s) => s.lng)];
    const minLat = Math.min(...lats) - 0.55;
    const maxLat = Math.max(...lats) + 0.55;
    const minLng = Math.min(...lngs) - 0.9;
    const maxLng = Math.max(...lngs) + 0.9;

    const toSvg = (lat: number, lng: number) => {
      const x = 60 + ((lng - minLng) / Math.max(0.1, maxLng - minLng)) * 560;
      const y = 330 - ((lat - minLat) / Math.max(0.1, maxLat - minLat)) * 270;
      return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    };

    const factoryPt = toSvg(DEMO_FACTORY_COORDS.lat, DEMO_FACTORY_COORDS.lng);
    const items = suppliers.map((s) => {
      const pt = toSvg(s.lat, s.lng);
      const distanceKm = calculateDistanceKm(
        DEMO_FACTORY_COORDS.lat,
        DEMO_FACTORY_COORDS.lng,
        s.lat,
        s.lng
      );
      const stockParts = parts.filter((p) => p.supplierId === s.id);
      const totalUnits = stockParts.reduce((acc, p) => acc + p.stockQty, 0);
      return { supplier: s, pt, distanceKm, partCount: stockParts.length, totalUnits };
    });

    items.sort((a, b) => a.distanceKm - b.distanceKm);
    return { factoryPt, items };
  }, [suppliers, parts]);

  const active =
    projected.items.find((i) => i.supplier.id === selectedSupplierId) || projected.items[0] || null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold font-display text-slate-900">
              Regional Supplier Network
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Relative coordinates from {DEMO_FACTORY_COORDS.name.replace(' (Demo Reference)', '')} · {DEMO_FACTORY_COORDS.city}, {DEMO_FACTORY_COORDS.country} (demo reference)
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
            {suppliers.length} suppliers plotted
          </span>
        </div>

        <div className="bg-[#f8fafd] relative">
          <svg
            viewBox="0 0 680 390"
            className="w-full h-auto block"
            role="img"
            aria-label="Supplier location network map"
          >
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path
                  d="M 40 0 L 0 0 0 40"
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="0.7"
                />
              </pattern>
            </defs>
            <rect width="680" height="390" fill="url(#grid)" />

            {/* Subtle coastline/corridor arcs */}
            <ellipse
              cx={projected.factoryPt.x}
              cy={projected.factoryPt.y}
              rx="100"
              ry="70"
              fill="none"
              stroke="#cbd5e1"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <ellipse
              cx={projected.factoryPt.x}
              cy={projected.factoryPt.y}
              rx="220"
              ry="150"
              fill="none"
              stroke="#cbd5e1"
              strokeWidth="1"
              strokeDasharray="4 4"
            />

            {/* Routes from factory to suppliers */}
            {projected.items.map(({ supplier, pt }) => {
              const isSelected = active?.supplier.id === supplier.id;
              return (
                <line
                  key={`line-${supplier.id}`}
                  x1={projected.factoryPt.x}
                  y1={projected.factoryPt.y}
                  x2={pt.x}
                  y2={pt.y}
                  stroke={isSelected ? '#2563eb' : '#94a3b8'}
                  strokeWidth={isSelected ? 2 : 1}
                  strokeDasharray={isSelected ? undefined : '3 3'}
                  opacity={isSelected ? 0.9 : 0.55}
                />
              );
            })}

            {/* Factory reference marker */}
            <g transform={`translate(${projected.factoryPt.x}, ${projected.factoryPt.y})`}>
              <rect
                x="-8"
                y="-8"
                width="16"
                height="16"
                rx="3"
                fill="#0b162c"
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text
                x="14"
                y="4"
                fontSize="11"
                fontWeight="600"
                fill="#0b162c"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                Factory ({DEMO_FACTORY_COORDS.city})
              </text>
            </g>

            {/* Supplier markers */}
            {projected.items.map(({ supplier, pt, distanceKm }) => {
              const isSelected = active?.supplier.id === supplier.id;
              const lowerCity = supplier.city.toLowerCase();
              const shortCity = lowerCity.includes('sambhajinagar') ? 'Sambhajinagar' : supplier.city;
              let labelX = 0;
              let labelY = pt.y < projected.factoryPt.y ? -14 : 22;
              let anchor: 'middle' | 'start' | 'end' = 'middle';

              if (lowerCity.includes('mumbai')) {
                labelX = -12;
                labelY = 4;
                anchor = 'end';
              } else if (lowerCity.includes('pune')) {
                labelX = 0;
                labelY = 23;
              } else if (lowerCity.includes('nashik')) {
                labelX = 0;
                labelY = -15;
              } else if (lowerCity.includes('sambhajinagar')) {
                labelX = 12;
                labelY = 4;
                anchor = 'start';
              } else if (lowerCity.includes('nagpur')) {
                labelX = 0;
                labelY = -15;
              }

              return (
                <g
                  key={supplier.id}
                  transform={`translate(${pt.x}, ${pt.y})`}
                  onClick={() => onSelectSupplier(supplier.id)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`Select supplier ${supplier.name}, ${distanceKm} km away`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectSupplier(supplier.id);
                    }
                  }}
                >
                  {isSelected && (
                    <circle r="15" fill="#2563eb" opacity="0.16" />
                  )}
                  <circle
                    r={isSelected ? 8 : 6.5}
                    fill={isSelected ? '#2563eb' : '#1d4ed8'}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <text
                    x={labelX}
                    y={labelY}
                    textAnchor={anchor}
                    fontSize="11"
                    fontWeight={isSelected ? '700' : '600'}
                    fill="#0f172a"
                    fontFamily="DM Sans, sans-serif"
                  >
                    {shortCity} · {distanceKm} km
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            Square marker: Factory reference · Circle markers: Registered suppliers (click to inspect)
          </span>
          <span className="font-mono tabular-nums">
            Haversine straight-line distance
          </span>
        </div>
      </div>

      <div className="lg:col-span-4 space-y-4">
        {active ? (
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500 mb-1">
              {active.supplier.isDemo ? 'Demo supplier' : 'Registered supplier'} · {active.supplier.region || active.supplier.country}
            </div>
            <h3 className="text-lg font-semibold font-display text-slate-900">
              {active.supplier.name}
            </h3>
            <div className="mt-4 space-y-2.5 text-sm text-slate-600">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="flex items-center gap-2 text-slate-500">
                  <MapPin className="w-4 h-4" /> Distance
                </span>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {active.distanceKm} km ({active.supplier.city})
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="flex items-center gap-2 text-slate-500">
                  <Clock className="w-4 h-4" /> Typical Dispatch
                </span>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {active.supplier.leadTimeHours} h
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="flex items-center gap-2 text-slate-500">
                  <Package className="w-4 h-4" /> Listed Parts
                </span>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {active.partCount} SKUs ({active.totalUnits} units)
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-500">Specialties</span>
                <span className="text-slate-900 capitalize text-right">
                  {active.supplier.specialties.join(' · ')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onFilterBySupplier(active.supplier.name)}
              className="mt-5 w-full py-2.5 px-4 bg-[#2563eb] text-white text-sm font-medium rounded-lg hover:bg-[#1d4ed8] transition-colors"
            >
              View Supplier Inventory
            </button>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-5 text-sm text-slate-500">
            No suppliers registered yet.
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
            Suppliers by proximity
          </div>
          <ul className="divide-y divide-slate-100">
            {projected.items.map(({ supplier, distanceKm, partCount }) => {
              const isSelected = active?.supplier.id === supplier.id;
              return (
                <li key={supplier.id}>
                  <button
                    type="button"
                    onClick={() => onSelectSupplier(supplier.id)}
                    className={`w-full text-left px-4 py-3 transition-colors flex items-center justify-between gap-3 ${
                      isSelected ? 'bg-blue-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {supplier.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {supplier.city} · {partCount} parts · {supplier.leadTimeHours} h
                      </div>
                    </div>
                    <span className="text-xs font-mono font-medium text-slate-700 tabular-nums shrink-0">
                      {distanceKm} km
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
