import { useMemo, useState } from 'react';
import {
  Search,
  Sparkles,
  MapPin,
  Package,
  Clock,
  AlertCircle,
  Loader2,
  ArrowUpDown,
  ClipboardList,
} from 'lucide-react';
import {
  AiMatchResult,
  CATEGORY_IMAGES,
  PART_CATEGORIES,
  PartCategory,
  PartRequest,
  SparePart,
  Supplier,
} from '../types/sparelink';
import {
  calculateDistanceKm,
  filterAndSortParts,
  formatCurrency,
  getStockStatus,
  getStockStatusLabel,
} from '../utils/matching';
import { DEMO_FACTORY_COORDS } from '../data/demoData';
import { AiMatchPanel } from './AiMatchPanel';
import { SupplierLocationMap } from './SupplierLocationMap';

type FactoryTab = 'catalog' | 'ai_match' | 'map' | 'requests';

interface Props {
  parts: SparePart[];
  suppliers: Supplier[];
  requests: PartRequest[];
  loadingData: boolean;
  isSignedIn: boolean;
  getIdToken: () => Promise<string | null>;
  onRequestPart: (part: SparePart) => void;
  onCancelRequest: (requestId: string) => Promise<void>;
  onRequireSignIn: () => void;
}

const REQUEST_STATUS_CLASS: Record<string, string> = {
  pending: 'text-amber-700',
  accepted: 'text-emerald-700',
  dispatched: 'text-[#2563eb]',
  completed: 'text-emerald-800',
  rejected: 'text-red-700',
  cancelled: 'text-slate-500',
};

const QUICK_PROMPTS = [
  '6205-2RS sealed ball bearing 25x52x15mm',
  'M12 inductive proximity sensor 4mm PNP 24VDC',
  '5/2 solenoid valve G1/4 24VDC',
  '3-pole motor contactor 18A 24VDC coil',
];

export function FactoryDashboard({
  parts,
  suppliers,
  requests,
  loadingData,
  isSignedIn,
  getIdToken,
  onRequestPart,
  onCancelRequest,
  onRequireSignIn,
}: Props) {
  const [activeTab, setActiveTab] = useState<FactoryTab>('catalog');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<PartCategory | 'all'>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'relevance' | 'price_asc' | 'lead_time' | 'stock_desc'>('relevance');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiMatchResult | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const supplierMap = useMemo(() => {
    const map = new Map<string, Supplier>();
    for (const s of suppliers) map.set(s.id, s);
    return map;
  }, [suppliers]);

  const filteredParts = useMemo(
    () => filterAndSortParts(parts, { query, category, inStockOnly, sortBy }),
    [parts, query, category, inStockOnly, sortBy]
  );

  const openRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'pending' || r.status === 'accepted' || r.status === 'dispatched').length,
    [requests]
  );

  const runAiMatch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? query).trim();
    if (q.length < 2) {
      setAiError('Enter a spare-part name, part number, or specification to run AI matching.');
      return;
    }
    if (!isSignedIn) {
      setActiveTab('ai_match');
      setAiResult(null);
      setAiError('Please sign in with your verified account to run AI spare-part matching.');
      onRequireSignIn();
      return;
    }

    setQuery(q);
    setAiLoading(true);
    setAiError(null);
    setActiveTab('ai_match');

    try {
      const idToken = await getIdToken();
      if (!idToken) {
        onRequireSignIn();
        throw new Error('Could not verify your sign-in session. Please sign in again.');
      }

      const response = await fetch('/api/ai/match', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          query: q,
          categoryHint: category,
          catalog: parts.slice(0, 60).map((p) => ({
            id: p.id,
            partNumber: p.partNumber,
            name: p.name,
            category: p.category,
            manufacturer: p.manufacturer,
            supplierName: p.supplierName,
            unitPrice: p.unitPrice,
            currency: 'INR',
            stockQty: p.stockQty,
            leadTimeHours: p.leadTimeHours,
            city: p.city,
            description: p.description,
            specs: p.specs,
          })),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401) {
          onRequireSignIn();
        }
        throw new Error(data.error || 'Gemini matching request failed.');
      }
      setAiResult(data.result as AiMatchResult);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI matching service.');
      setAiResult(null);
    } finally {
      setAiLoading(false);
    }
  };

  const handleCancel = async (id: string) => {
    setCancellingId(id);
    try {
      await onCancelRequest(id);
    } finally {
      setCancellingId(null);
    }
  };

  const kpiParts = activeTab === 'ai_match' && filteredParts.length === 0 ? parts : filteredParts;
  const kpiReadyUnits = useMemo(
    () => kpiParts.reduce((acc, p) => acc + p.stockQty, 0),
    [kpiParts]
  );

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs text-slate-500">
            {activeTab === 'ai_match' && filteredParts.length === 0 ? 'Catalog Parts' : 'Matching Parts'}
          </div>
          <div className="text-2xl font-semibold font-display text-slate-900 tabular-nums mt-0.5">
            {kpiParts.length}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            Across {suppliers.length} suppliers
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs text-slate-500">Available Stock</div>
          <div className="text-2xl font-semibold font-display text-slate-900 tabular-nums mt-0.5">
            {kpiReadyUnits.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Units ready to ship</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs text-slate-500">Fastest Dispatch</div>
          <div className="text-2xl font-semibold font-display text-slate-900 tabular-nums mt-0.5">
            {kpiParts.length > 0
              ? `${Math.min(...kpiParts.map((p) => p.leadTimeHours))} h`
              : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Nearest regional hub</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs text-slate-500">Active Requests</div>
          <div className="text-2xl font-semibold font-display text-slate-900 tabular-nums mt-0.5">
            {openRequestsCount}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {isSignedIn ? 'Tracked in Firestore' : 'Demo preview'}
          </div>
        </div>
      </div>

      {/* Unified Search & AI Match Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="factory-part-search" className="sr-only">
              Search spare parts by name, part number, or specifications
            </label>
            <input
              id="factory-part-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setActiveTab('catalog');
                }
              }}
              placeholder="Search part number, name, or specs (e.g. 6205-2RS, M12 PNP, G1/4 24VDC)..."
              className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:border-[#2563eb]"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => runAiMatch()}
              disabled={aiLoading}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2563eb] text-white text-sm font-medium rounded-lg hover:bg-[#1d4ed8] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {aiLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {aiLoading ? 'Analyzing...' : 'AI Match'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Filter by part category">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                category === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All
            </button>
            {PART_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  category === cat.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="rounded border-slate-300 text-[#2563eb]"
              />
              In stock only
            </label>

            <div className="flex items-center gap-1.5">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <label htmlFor="sort-parts" className="sr-only">Sort parts</label>
              <select
                id="sort-parts"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'relevance' | 'price_asc' | 'lead_time' | 'stock_desc')
                }
                className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white text-slate-700"
              >
                <option value="relevance">Sort: Best match</option>
                <option value="price_asc">Sort: Lowest price</option>
                <option value="lead_time">Sort: Fastest dispatch</option>
                <option value="stock_desc">Sort: Highest stock</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
          <span>Try AI match:</span>
          {QUICK_PROMPTS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => runAiMatch(sample)}
              className="text-[#2563eb] hover:underline font-medium"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
        {(
          [
            { id: 'catalog', label: `Compare Suppliers (${filteredParts.length})`, Icon: Package },
            { id: 'ai_match', label: 'AI Compatibility Match', Icon: Sparkles },
            { id: 'map', label: `Supplier Locations (${suppliers.length})`, Icon: MapPin },
            { id: 'requests', label: `My Requests (${requests.length})`, Icon: ClipboardList },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`pb-3 text-sm font-medium inline-flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#2563eb] text-[#2563eb]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      {activeTab === 'catalog' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {loadingData ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : filteredParts.length === 0 ? (
            <div className="p-12 text-center">
              <Package className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-slate-900">
                No matching spare parts found
              </h3>
              <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                Adjust your search filter or run Gemini AI Match to search for technically similar alternatives.
              </p>
              <div className="mt-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCategory('all');
                    setInStockOnly(false);
                  }}
                  className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Clear filters
                </button>
                {query.trim().length >= 2 && (
                  <button
                    type="button"
                    onClick={() => runAiMatch()}
                    className="px-4 py-2 text-sm font-medium bg-[#2563eb] text-white rounded-lg hover:bg-[#1d4ed8]"
                  >
                    Ask AI for alternatives
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-5">Part</th>
                    <th className="py-3 px-4">Supplier &amp; Location</th>
                    <th className="py-3 px-4">Key Specs</th>
                    <th className="py-3 px-4 text-right">Stock</th>
                    <th className="py-3 px-4 text-right">Lead Time</th>
                    <th className="py-3 px-4 text-right">Unit Price</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredParts.map((part) => {
                    const supplier = supplierMap.get(part.supplierId);
                    const distance = supplier
                      ? calculateDistanceKm(
                          DEMO_FACTORY_COORDS.lat,
                          DEMO_FACTORY_COORDS.lng,
                          supplier.lat,
                          supplier.lng
                        )
                      : null;
                    const stockState = getStockStatus(part);
                    const stockColor =
                      stockState === 'in_stock'
                        ? 'text-emerald-700'
                        : stockState === 'low_stock'
                        ? 'text-amber-700'
                        : 'text-red-700';
                    const topSpecs = Object.entries(part.specs || {})
                      .slice(0, 3)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ');

                    return (
                      <tr key={part.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-5 align-top">
                          <div className="flex items-start gap-3">
                            <div className="w-12 h-9 rounded-md overflow-hidden border border-slate-200 bg-slate-100 shrink-0 hidden sm:block">
                              <img
                                src={CATEGORY_IMAGES[part.category]}
                                alt={part.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 leading-snug">
                                {part.name}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                                <span className="font-mono text-slate-700">{part.partNumber}</span>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize">{part.category}</span>
                                {part.isDemo && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>Demo data</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="text-slate-900 font-medium text-xs sm:text-sm">
                            {part.supplierName}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {part.city}
                            {distance !== null ? ` · ${distance} km` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top max-w-xs">
                          <div className="text-xs text-slate-600 font-mono leading-relaxed">
                            {topSpecs || 'Standard catalog item'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          <div className="font-mono font-medium text-slate-900 tabular-nums">
                            {part.stockQty}
                          </div>
                          <div className={`text-xs font-medium ${stockColor}`}>
                            {getStockStatusLabel(stockState)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-700 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {part.leadTimeHours} h
                          </span>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(part.unitPrice)}
                          </div>
                        </td>
                        <td className="py-3.5 px-5 align-top text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onRequestPart(part)}
                            className="px-3 py-1.5 text-xs font-medium bg-[#2563eb] text-white rounded-lg hover:bg-[#1d4ed8] transition-colors whitespace-nowrap"
                          >
                            Request
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'ai_match' && (
        <div>
          {aiLoading && (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <Loader2 className="w-7 h-7 text-[#2563eb] animate-spin mx-auto mb-3" />
              <h3 className="text-base font-semibold text-slate-900">
                Matching against supplier technical specs
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                Gemini is analyzing part specifications, exact matches, and safe compatibility caveats.
              </p>
            </div>
          )}

          {!aiLoading && aiError && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-5 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-red-900">AI matching unavailable</h3>
                <p className="text-xs text-red-800 mt-1">{aiError}</p>
              </div>
            </div>
          )}

          {!aiLoading && !aiError && aiResult && (
            <AiMatchPanel result={aiResult} catalog={parts} onRequestPart={onRequestPart} />
          )}

          {!aiLoading && !aiError && !aiResult && (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <Sparkles className="w-8 h-8 text-[#2563eb] mx-auto mb-3" />
              <h3 className="text-base font-semibold font-display text-slate-900">
                Intelligent Spare-Part Matching
              </h3>
              <p className="text-sm text-slate-500 mt-1 max-w-lg mx-auto">
                Enter a broken part description, ISO code, or partial specs above and click AI Match to identify exact inventory matches and conservative alternatives.
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'map' && (
        <SupplierLocationMap
          suppliers={suppliers}
          parts={parts}
          selectedSupplierId={selectedSupplierId}
          onSelectSupplier={setSelectedSupplierId}
          onFilterBySupplier={(name) => {
            setQuery(name.replace(/\s*\(Demo\)$/i, ''));
            setCategory('all');
            setActiveTab('catalog');
          }}
        />
      )}

      {activeTab === 'requests' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold font-display text-slate-900">
                Submitted Spare-Part Requests
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isSignedIn
                  ? 'Live request statuses synced with Firestore.'
                  : 'Showing demo preview requests. Sign in to submit and track live requests.'}
              </p>
            </div>
            {!isSignedIn && (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="px-3.5 py-2 text-xs font-medium bg-[#2563eb] text-white rounded-lg hover:bg-[#1d4ed8] whitespace-nowrap"
              >
                Sign In
              </button>
            )}
          </div>

          {requests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No spare-part requests submitted yet. Find a part in the catalog and click Request to alert a supplier.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-5">Part</th>
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Notes</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {requests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-5 align-top">
                        <div className="font-medium text-slate-900">{req.partName}</div>
                        <div className="text-xs text-slate-500 font-mono mt-0.5">
                          {req.partNumber}
                          {req.isDemo ? ' · Demo data' : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top text-xs sm:text-sm text-slate-700">
                        {req.supplierName}
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums text-slate-900">
                        {req.quantity}
                      </td>
                      <td className="py-3.5 px-4 align-top capitalize text-xs font-medium text-slate-700">
                        {req.urgency}
                      </td>
                      <td className="py-3.5 px-4 align-top capitalize text-xs font-semibold">
                        <span className={REQUEST_STATUS_CLASS[req.status] || 'text-slate-700'}>
                          {req.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 align-top max-w-xs text-xs text-slate-600">
                        <div>{req.notes || '—'}</div>
                        {req.supplierResponseNote && (
                          <div className="text-slate-900 mt-1">
                            <span className="font-medium">Supplier: </span>
                            {req.supplierResponseNote}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-5 align-top text-right whitespace-nowrap">
                        {!req.isDemo && req.status === 'pending' && isSignedIn ? (
                          <button
                            type="button"
                            disabled={cancellingId === req.id}
                            onClick={() => handleCancel(req.id)}
                            className="text-xs font-medium text-red-700 hover:underline disabled:opacity-50"
                          >
                            {cancellingId === req.id ? 'Cancelling...' : 'Cancel'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
