import { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Database, Users, Package, ClipboardList, Check, AlertCircle } from 'lucide-react';
import { PartRequest, SparePart, Supplier, UserProfile } from '../types/sparelink';
import { buildInventoryAnalytics, formatCurrency, getStockStatus, getStockStatusLabel } from '../utils/matching';

type AdminTab = 'analytics' | 'organizations' | 'inventory' | 'requests';

interface Props {
  users: UserProfile[];
  suppliers: Supplier[];
  parts: SparePart[];
  requests: PartRequest[];
  isAdmin: boolean;
  demoSeeded: boolean;
  onSeedDemoData: () => Promise<void>;
}

export function AdminDashboard({
  users,
  suppliers,
  parts,
  requests,
  isAdmin,
  demoSeeded,
  onSeedDemoData,
}: Props) {
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
  const [seeding, setSeeding] = useState(false);
  const [seedMsg, setSeedMsg] = useState<string | null>(null);
  const [seedErr, setSeedErr] = useState<string | null>(null);

  const analytics = useMemo(
    () => buildInventoryAnalytics(parts, requests, suppliers),
    [parts, requests, suppliers]
  );

  const factoriesCount = useMemo(
    () => users.filter((u) => u.role === 'factory').length,
    [users]
  );

  const handleSeed = async () => {
    setSeeding(true);
    setSeedErr(null);
    setSeedMsg(null);
    try {
      await onSeedDemoData();
      setSeedMsg('Demo suppliers and industrial spare parts seeded to Firestore.');
    } catch (err) {
      setSeedErr(err instanceof Error ? err.message : 'Failed to seed demo records.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Catalog Inventory Value</div>
          <div className="text-2xl font-semibold font-display text-slate-900 tabular-nums mt-1">
            {formatCurrency(analytics.totalValueInr)}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {analytics.totalUnits.toLocaleString('en-IN')} total units
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Stock Alerts</div>
          <div className="text-2xl font-semibold font-display text-amber-700 tabular-nums mt-1">
            {analytics.lowStockCount + analytics.outOfStockCount}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {analytics.lowStockCount} low · {analytics.outOfStockCount} out of stock
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Suppliers / Factories</div>
          <div className="text-2xl font-semibold font-display text-slate-900 tabular-nums mt-1">
            {suppliers.length} / {factoriesCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Avg dispatch {analytics.avgLeadTimeHours} h
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Tracked Requests</div>
          <div className="text-2xl font-semibold font-display text-slate-900 tabular-nums mt-1">
            {requests.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Across active catalog
          </div>
        </div>
      </div>

      {/* Admin Seed Bar */}
      {isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Database className="w-4 h-4 text-[#2563eb]" />
              Demo Firestore Dataset
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {demoSeeded
                ? 'Sample Indian suppliers and spare parts are already persisted in Firestore (labeled as Demo data).'
                : 'Seed 5 realistic Indian demo suppliers and 12 spare parts into Firestore so all dashboards share live records.'}
            </p>
          </div>
          <button
            type="button"
            disabled={seeding || demoSeeded}
            onClick={handleSeed}
            className="px-4 py-2 text-xs font-medium bg-[#0b162c] text-white rounded-lg hover:bg-[#132240] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {demoSeeded ? 'Already Seeded' : seeding ? 'Seeding...' : 'Seed Demo Data'}
          </button>
        </div>
      )}

      {seedMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          {seedMsg}
        </div>
      )}
      {seedErr && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {seedErr}
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
        {(
          [
            { id: 'analytics', label: 'Analytics Overview', Icon: Database },
            { id: 'organizations', label: `Factories & Suppliers (${users.length + suppliers.length})`, Icon: Users },
            { id: 'inventory', label: `Inventory Monitor (${parts.length})`, Icon: Package },
            { id: 'requests', label: `Requests Monitor (${requests.length})`, Icon: ClipboardList },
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

      {/* Analytics Charts */}
      {activeTab === 'analytics' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold font-display text-slate-900">
              Inventory Value by Category
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-5">
              Stock valuation in INR across all listed suppliers
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.byCategory} margin={{ top: 4, right: 12, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="category" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis
                    width={64}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(val) => `₹${Math.round(Number(val) / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(val) => [formatCurrency(Number(val)), 'Value']}
                    contentStyle={{ borderRadius: 8, borderColor: '#cbd5e1', fontSize: 12 }}
                  />
                  <Bar dataKey="valueInr" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold font-display text-slate-900">
              Spare-Part Requests by Status
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-5">
              Distribution of urgent and standard maintenance requests
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.requestsByStatus} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="status" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(val) => [Number(val), 'Requests']}
                    contentStyle={{ borderRadius: 8, borderColor: '#cbd5e1', fontSize: 12 }}
                  />
                  <Bar dataKey="count" fill="#0b162c" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Organizations */}
      {activeTab === 'organizations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Registered Suppliers</h3>
            </div>
            <ul className="divide-y divide-slate-100 text-sm">
              {suppliers.map((s) => (
                <li key={s.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{s.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5 capitalize">
                      {s.city}, {s.country} · {s.specialties.join(', ')}
                      {s.isDemo ? ' · Demo data' : ''}
                    </div>
                  </div>
                  <span className="text-xs font-mono text-slate-700 tabular-nums shrink-0">
                    {s.leadTimeHours} h
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Registered User Accounts</h3>
            </div>
            {users.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">
                No registered Firestore user accounts loaded yet (visible when signed in as Admin).
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {users.map((u) => (
                  <li key={u.uid} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        {u.companyName || u.displayName}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {u.displayName} · {u.email}
                      </div>
                    </div>
                    <span className="text-xs font-medium capitalize text-[#2563eb] shrink-0">
                      {u.role}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Inventory Monitor */}
      {activeTab === 'inventory' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Part Number</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4 text-right">Stock</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {parts.map((part) => {
                  const status = getStockStatus(part);
                  const cls =
                    status === 'in_stock'
                      ? 'text-emerald-700'
                      : status === 'low_stock'
                      ? 'text-amber-700'
                      : 'text-red-700';
                  return (
                    <tr key={part.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-5 font-mono text-xs text-slate-900">
                        {part.partNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-900">
                        {part.name}
                        {part.isDemo && (
                          <span className="text-xs text-slate-400 ml-1.5">· Demo</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{part.supplierName}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                        {part.stockQty} / {part.reorderLevel} min
                      </td>
                      <td className={`py-3 px-4 text-xs font-semibold ${cls}`}>
                        {getStockStatusLabel(status)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-xs tabular-nums text-slate-900">
                        {formatCurrency(part.unitPrice * part.stockQty)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Requests Monitor */}
      {activeTab === 'requests' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {requests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No requests recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-5">Part</th>
                    <th className="py-3 px-4">Factory</th>
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {requests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900">{req.partName}</div>
                        <div className="text-xs font-mono text-slate-500">
                          {req.partNumber}
                          {req.isDemo ? ' · Demo' : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{req.factoryName}</td>
                      <td className="py-3 px-4 text-xs text-slate-700">{req.supplierName}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                        {req.quantity}
                      </td>
                      <td className="py-3 px-4 capitalize text-xs text-slate-700">{req.urgency}</td>
                      <td className="py-3 px-5 capitalize text-xs font-semibold text-slate-900">
                        {req.status}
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
