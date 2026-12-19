import React, { useMemo, useState } from 'react';
import {
  Plus,
  Building2,
  Package,
  Inbox,
  Save,
  Trash2,
  Check,
  X,
  AlertCircle,
  Truck,
} from 'lucide-react';
import {
  PART_CATEGORIES,
  PartCategory,
  PartRequest,
  RequestStatus,
  SparePart,
  Supplier,
  UserProfile,
} from '../types/sparelink';
import { formatCurrency, sanitizeSpecEntries, validatePartNumber } from '../utils/matching';

type SupplierTab = 'inventory' | 'requests' | 'profile';

interface Props {
  userProfile: UserProfile | null;
  mySupplier: Supplier | null;
  allParts: SparePart[];
  incomingRequests: PartRequest[];
  isSignedIn: boolean;
  isAdminView: boolean;
  onRequireSignIn: () => void;
  onSaveSupplierProfile: (payload: {
    name: string;
    city: string;
    country: string;
    region: string;
    lat: number;
    lng: number;
    specialties: PartCategory[];
    leadTimeHours: number;
    contactEmail: string;
    contactPhone: string;
    contactAddress: string;
  }) => Promise<void>;
  onAddPart: (payload: {
    partNumber: string;
    name: string;
    category: PartCategory;
    manufacturer: string;
    description: string;
    specs: Record<string, string>;
    unitPrice: number;
    currency: 'INR' | 'EUR' | 'USD';
    stockQty: number;
    reorderLevel: number;
    leadTimeHours: number;
  }) => Promise<void>;
  onUpdatePart: (
    partId: string,
    updates: { unitPrice: number; stockQty: number; reorderLevel: number; leadTimeHours: number }
  ) => Promise<void>;
  onDeletePart: (partId: string) => Promise<void>;
  onRespondToRequest: (
    requestId: string,
    status: RequestStatus,
    supplierResponseNote: string
  ) => Promise<void>;
}

export function SupplierDashboard({
  userProfile,
  mySupplier,
  allParts,
  incomingRequests,
  isSignedIn,
  isAdminView,
  onRequireSignIn,
  onSaveSupplierProfile,
  onAddPart,
  onUpdatePart,
  onDeletePart,
  onRespondToRequest,
}: Props) {
  const [activeTab, setActiveTab] = useState<SupplierTab>(mySupplier || isAdminView ? 'inventory' : 'profile');
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Registration form
  const [supName, setSupName] = useState(mySupplier?.name || userProfile?.companyName || '');
  const [supCity, setSupCity] = useState(mySupplier?.city || userProfile?.city || 'Pune');
  const [supCountry, setSupCountry] = useState(mySupplier?.country || 'India');
  const [supRegion, setSupRegion] = useState(mySupplier?.region || 'Maharashtra · Pimpri-Chinchwad MIDC');
  const [supLat, setSupLat] = useState(String(mySupplier?.lat ?? 18.6298));
  const [supLng, setSupLng] = useState(String(mySupplier?.lng ?? 73.7997));
  const [supLeadTime, setSupLeadTime] = useState(String(mySupplier?.leadTimeHours ?? 4));
  const [supSpecialties, setSupSpecialties] = useState<PartCategory[]>(
    mySupplier?.specialties || ['bearings', 'sensors']
  );
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactAddress, setContactAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Add part form
  const [showAddForm, setShowAddForm] = useState(false);
  const [partNumber, setPartNumber] = useState('');
  const [partName, setPartName] = useState('');
  const [partCategory, setPartCategory] = useState<PartCategory>('bearings');
  const [manufacturer, setManufacturer] = useState('');
  const [description, setDescription] = useState('');
  const [specsText, setSpecsText] = useState('boreMm: 25\nouterDiaMm: 52\nwidthMm: 15\nsealType: 2RS');
  const [unitPrice, setUnitPrice] = useState('480.00');
  const [stockQty, setStockQty] = useState('20');
  const [reorderLevel, setReorderLevel] = useState('5');
  const [leadTimeHours, setLeadTimeHours] = useState(String(mySupplier?.leadTimeHours ?? 4));
  const [addingPart, setAddingPart] = useState(false);

  // Inline inventory edits
  const [drafts, setDrafts] = useState<Record<string, { price: string; stock: string; reorder: string; lead: string }>>({});
  const [savingPartId, setSavingPartId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [updatingReqId, setUpdatingReqId] = useState<string | null>(null);

  const visibleParts = useMemo(() => {
    if (isAdminView && !mySupplier) return allParts;
    if (!mySupplier) return [];
    return allParts.filter((p) => p.supplierId === mySupplier.id);
  }, [allParts, mySupplier, isAdminView]);

  const pendingCount = useMemo(
    () => incomingRequests.filter((r) => r.status === 'pending').length,
    [incomingRequests]
  );

  const flashSuccess = (msg: string) => {
    setBannerError(null);
    setBannerSuccess(msg);
    setTimeout(() => setBannerSuccess(null), 4000);
  };

  const toggleSpecialty = (cat: PartCategory) => {
    setSupSpecialties((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (supName.trim().length < 2) {
      setBannerError('Enter a valid supplier company name.');
      return;
    }
    if (supSpecialties.length === 0) {
      setBannerError('Select at least one spare-part specialty category.');
      return;
    }
    const latNum = Number(supLat);
    const lngNum = Number(supLng);
    if (Number.isNaN(latNum) || latNum < -90 || latNum > 90 || Number.isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
      setBannerError('Enter valid latitude (-90 to 90) and longitude (-180 to 180) coordinates.');
      return;
    }

    setSavingProfile(true);
    try {
      await onSaveSupplierProfile({
        name: supName.trim(),
        city: supCity.trim(),
        country: supCountry.trim(),
        region: supRegion.trim(),
        lat: latNum,
        lng: lngNum,
        specialties: supSpecialties,
        leadTimeHours: Math.max(0, Number(supLeadTime) || 4),
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim(),
        contactAddress: contactAddress.trim(),
      });
      flashSuccess('Supplier profile saved to Firestore.');
      setActiveTab('inventory');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to save supplier profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreatePart = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (!mySupplier) {
      setBannerError('Please register your supplier profile before adding parts.');
      setActiveTab('profile');
      return;
    }
    if (!validatePartNumber(partNumber)) {
      setBannerError('Part number must be 2–64 characters (letters, digits, hyphens, slashes, dots).');
      return;
    }
    if (partName.trim().length < 2) {
      setBannerError('Enter a descriptive part name.');
      return;
    }

    setAddingPart(true);
    try {
      await onAddPart({
        partNumber: partNumber.trim(),
        name: partName.trim(),
        category: partCategory,
        manufacturer: manufacturer.trim(),
        description: description.trim(),
        specs: sanitizeSpecEntries(specsText),
        unitPrice: Math.max(0, Number(unitPrice) || 0),
        currency: 'INR',
        stockQty: Math.max(0, Math.floor(Number(stockQty) || 0)),
        reorderLevel: Math.max(0, Math.floor(Number(reorderLevel) || 0)),
        leadTimeHours: Math.max(0, Math.floor(Number(leadTimeHours) || mySupplier.leadTimeHours)),
      });
      setPartNumber('');
      setPartName('');
      setManufacturer('');
      setDescription('');
      setShowAddForm(false);
      flashSuccess('Spare part added to Firestore inventory.');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not add spare part.');
    } finally {
      setAddingPart(false);
    }
  };

  const handleSaveRow = async (part: SparePart) => {
    const draft = drafts[part.id];
    if (!draft) return;
    setSavingPartId(part.id);
    setBannerError(null);
    try {
      await onUpdatePart(part.id, {
        unitPrice: Math.max(0, Number(draft.price) || 0),
        stockQty: Math.max(0, Math.floor(Number(draft.stock) || 0)),
        reorderLevel: Math.max(0, Math.floor(Number(draft.reorder) || 0)),
        leadTimeHours: Math.max(0, Math.floor(Number(draft.lead) || 0)),
      });
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[part.id];
        return next;
      });
      flashSuccess(`Updated inventory & price for ${part.partNumber}.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update inventory.');
    } finally {
      setSavingPartId(null);
    }
  };

  const handleRequestAction = async (reqId: string, status: RequestStatus) => {
    setUpdatingReqId(reqId);
    setBannerError(null);
    try {
      await onRespondToRequest(reqId, status, noteDrafts[reqId] || '');
      flashSuccess(`Request marked as ${status}.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update request status.');
    } finally {
      setUpdatingReqId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Supplier Profile</div>
          <div className="text-lg font-semibold font-display text-slate-900 mt-1 truncate">
            {mySupplier ? mySupplier.name : isAdminView ? 'Admin Inventory View' : 'Not registered yet'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {mySupplier ? `${mySupplier.city} · ${mySupplier.leadTimeHours} h dispatch` : 'Complete registration to list parts'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Active SKUs</div>
          <div className="text-2xl font-semibold font-display text-slate-900 tabular-nums mt-1">
            {visibleParts.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {visibleParts.reduce((s, p) => s + p.stockQty, 0).toLocaleString('en-IN')} total units in stock
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Pending Requests</div>
          <div className="text-2xl font-semibold font-display text-slate-900 tabular-nums mt-1">
            {pendingCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {incomingRequests.length} total incoming requests
          </div>
        </div>
      </div>

      {!isSignedIn && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Sign in with Google to register as a supplier, persist inventory updates, and accept or reject factory requests.</span>
          </div>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="px-4 py-2 bg-[#2563eb] text-white text-xs font-medium rounded-lg hover:bg-[#1d4ed8] shrink-0"
          >
            Sign In
          </button>
        </div>
      )}

      {bannerError && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{bannerError}</span>
        </div>
      )}

      {bannerSuccess && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{bannerSuccess}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
        {(
          [
            { id: 'inventory', label: `Inventory (${visibleParts.length})`, Icon: Package },
            { id: 'requests', label: `Incoming Requests (${incomingRequests.length})`, Icon: Inbox },
            { id: 'profile', label: mySupplier ? 'Supplier Profile' : 'Register Supplier', Icon: Building2 },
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

      {/* Inventory Tab */}
      {activeTab === 'inventory' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold font-display text-slate-900">
                Spare Parts Inventory
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Adjust stock quantities or unit prices inline and click Save to persist in Firestore.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!isSignedIn) return onRequireSignIn();
                if (!mySupplier) {
                  setActiveTab('profile');
                  setBannerError('Register your supplier profile first to add spare parts.');
                  return;
                }
                setShowAddForm((s) => !s);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#2563eb] text-white text-sm font-medium rounded-lg hover:bg-[#1d4ed8] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {showAddForm ? 'Hide Form' : 'Add Spare Part'}
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleCreatePart}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <h3 className="text-sm font-semibold text-slate-900">New Spare Part Listing</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="part-num" className="block text-xs font-medium text-slate-700 mb-1">
                    Part Number
                  </label>
                  <input
                    id="part-num"
                    type="text"
                    required
                    value={partNumber}
                    onChange={(e) => setPartNumber(e.target.value)}
                    placeholder="SKF-6206-2RS"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="part-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Part Name
                  </label>
                  <input
                    id="part-name"
                    type="text"
                    required
                    value={partName}
                    onChange={(e) => setPartName(e.target.value)}
                    placeholder="Deep Groove Ball Bearing 6206-2RS"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="part-cat" className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    id="part-cat"
                    value={partCategory}
                    onChange={(e) => setPartCategory(e.target.value as PartCategory)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {PART_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="part-mfg" className="block text-xs font-medium text-slate-700 mb-1">
                    Manufacturer
                  </label>
                  <input
                    id="part-mfg"
                    type="text"
                    value={manufacturer}
                    onChange={(e) => setManufacturer(e.target.value)}
                    placeholder="SKF, Festo, Siemens..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="part-price" className="block text-xs font-medium text-slate-700 mb-1">
                    Unit Price (INR)
                  </label>
                  <input
                    id="part-price"
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="part-stock" className="block text-xs font-medium text-slate-700 mb-1">
                    Stock Quantity
                  </label>
                  <input
                    id="part-stock"
                    type="number"
                    min={0}
                    required
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="part-reorder" className="block text-xs font-medium text-slate-700 mb-1">
                    Reorder Alert Level
                  </label>
                  <input
                    id="part-reorder"
                    type="number"
                    min={0}
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="part-lead" className="block text-xs font-medium text-slate-700 mb-1">
                    Lead Time (Hours)
                  </label>
                  <input
                    id="part-lead"
                    type="number"
                    min={0}
                    max={720}
                    value={leadTimeHours}
                    onChange={(e) => setLeadTimeHours(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="md:col-span-3">
                  <label htmlFor="part-desc" className="block text-xs font-medium text-slate-700 mb-1">
                    Technical Description
                  </label>
                  <input
                    id="part-desc"
                    type="text"
                    maxLength={600}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Sealing, mounting footprint, operating temperature..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div className="md:col-span-3">
                  <label htmlFor="part-specs" className="block text-xs font-medium text-slate-700 mb-1">
                    Structured Specs (one `key: value` per line — used by Gemini AI compatibility checks)
                  </label>
                  <textarea
                    id="part-specs"
                    rows={3}
                    value={specsText}
                    onChange={(e) => setSpecsText(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingPart}
                  className="px-4 py-2 text-sm font-medium bg-[#2563eb] text-white rounded-lg hover:bg-[#1d4ed8] disabled:opacity-60"
                >
                  {addingPart ? 'Saving...' : 'Save Part'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {visibleParts.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                {mySupplier
                  ? 'No spare parts listed yet. Click Add Spare Part above to publish your first SKU.'
                  : 'Register your supplier profile first to manage inventory.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-5">Part</th>
                      <th className="py-3 px-4 text-right">Price (INR)</th>
                      <th className="py-3 px-4 text-right">Stock Qty</th>
                      <th className="py-3 px-4 text-right">Reorder</th>
                      <th className="py-3 px-4 text-right">Lead (h)</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {visibleParts.map((part) => {
                      const canEdit = isSignedIn && (isAdminView || part.ownerUid === userProfile?.uid);
                      const draft = drafts[part.id] || {
                        price: String(part.unitPrice),
                        stock: String(part.stockQty),
                        reorder: String(part.reorderLevel),
                        lead: String(part.leadTimeHours),
                      };
                      const isDirty = Boolean(drafts[part.id]);

                      return (
                        <tr key={part.id} className="hover:bg-slate-50/60">
                          <td className="py-3 px-5">
                            <div className="font-medium text-slate-900">{part.name}</div>
                            <div className="text-xs text-slate-500 font-mono mt-0.5">
                              {part.partNumber} · <span className="capitalize">{part.category}</span>
                              {part.isDemo ? ' · Demo data' : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            {canEdit && !part.id.startsWith('demo-part-') ? (
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                aria-label={`Unit price for ${part.partNumber}`}
                                value={draft.price}
                                onChange={(e) =>
                                  setDrafts((prev) => ({
                                    ...prev,
                                    [part.id]: { ...draft, price: e.target.value },
                                  }))
                                }
                                className="w-24 px-2 py-1 text-right border border-slate-300 rounded font-mono text-xs tabular-nums"
                              />
                            ) : (
                              <span className="font-mono text-xs tabular-nums text-slate-900">
                                {formatCurrency(part.unitPrice)}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {canEdit && !part.id.startsWith('demo-part-') ? (
                              <input
                                type="number"
                                min={0}
                                aria-label={`Stock quantity for ${part.partNumber}`}
                                value={draft.stock}
                                onChange={(e) =>
                                  setDrafts((prev) => ({
                                    ...prev,
                                    [part.id]: { ...draft, stock: e.target.value },
                                  }))
                                }
                                className="w-20 px-2 py-1 text-right border border-slate-300 rounded font-mono text-xs tabular-nums"
                              />
                            ) : (
                              <span className="font-mono text-xs tabular-nums text-slate-900">
                                {part.stockQty}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {canEdit && !part.id.startsWith('demo-part-') ? (
                              <input
                                type="number"
                                min={0}
                                aria-label={`Reorder level for ${part.partNumber}`}
                                value={draft.reorder}
                                onChange={(e) =>
                                  setDrafts((prev) => ({
                                    ...prev,
                                    [part.id]: { ...draft, reorder: e.target.value },
                                  }))
                                }
                                className="w-16 px-2 py-1 text-right border border-slate-300 rounded font-mono text-xs tabular-nums"
                              />
                            ) : (
                              <span className="font-mono text-xs tabular-nums text-slate-500">
                                {part.reorderLevel}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {canEdit && !part.id.startsWith('demo-part-') ? (
                              <input
                                type="number"
                                min={0}
                                aria-label={`Lead time for ${part.partNumber}`}
                                value={draft.lead}
                                onChange={(e) =>
                                  setDrafts((prev) => ({
                                    ...prev,
                                    [part.id]: { ...draft, lead: e.target.value },
                                  }))
                                }
                                className="w-16 px-2 py-1 text-right border border-slate-300 rounded font-mono text-xs tabular-nums"
                              />
                            ) : (
                              <span className="font-mono text-xs tabular-nums text-slate-700">
                                {part.leadTimeHours}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-5 text-right whitespace-nowrap">
                            {canEdit && !part.id.startsWith('demo-part-') ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={!isDirty || savingPartId === part.id}
                                  onClick={() => handleSaveRow(part)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#2563eb] text-white rounded-md hover:bg-[#1d4ed8] disabled:opacity-40"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  {savingPartId === part.id ? 'Saving' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${part.partNumber}`}
                                  onClick={() => onDeletePart(part.id)}
                                  className="p-1.5 text-slate-500 hover:text-red-700 rounded-md hover:bg-red-50"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Read-only demo</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Incoming Requests Tab */}
      {activeTab === 'requests' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold font-display text-slate-900">
              Incoming Factory Requests
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Accept, reject, or dispatch urgent spare-part requests from factories.
            </p>
          </div>

          {incomingRequests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No incoming requests yet. Requests submitted by factories for your parts appear here live.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {incomingRequests.map((req) => (
                <li key={req.id} className="p-5 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-900">{req.factoryName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize font-medium text-amber-700">{req.urgency}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize font-semibold text-slate-800">{req.status}</span>
                        {req.isDemo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Demo data</span>
                          </>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-slate-900">
                        {req.quantity}x {req.partName}{' '}
                        <span className="font-mono font-normal text-slate-500 text-xs">
                          ({req.partNumber})
                        </span>
                      </div>
                      {req.notes && (
                        <p className="text-xs text-slate-600 max-w-2xl">{req.notes}</p>
                      )}
                    </div>

                    <div className="text-right font-mono text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                      {formatCurrency(req.quantity * req.unitPriceAtRequest)}
                    </div>
                  </div>

                  {!req.isDemo && isSignedIn && (
                    <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                      <input
                        type="text"
                        maxLength={500}
                        placeholder="Response note (pickup dock, courier ETA, or rejection reason)..."
                        value={noteDrafts[req.id] ?? req.supplierResponseNote ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        {req.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={updatingReqId === req.id}
                              onClick={() => handleRequestAction(req.id, 'accepted')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 text-white text-xs font-medium rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" /> Accept
                            </button>
                            <button
                              type="button"
                              disabled={updatingReqId === req.id}
                              onClick={() => handleRequestAction(req.id, 'rejected')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 border border-red-300 text-red-700 text-xs font-medium rounded-lg hover:bg-red-50 disabled:opacity-50"
                            >
                              <X className="w-3.5 h-3.5" /> Reject
                            </button>
                          </>
                        )}
                        {req.status === 'accepted' && (
                          <button
                            type="button"
                            disabled={updatingReqId === req.id}
                            onClick={() => handleRequestAction(req.id, 'dispatched')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#2563eb] text-white text-xs font-medium rounded-lg hover:bg-[#1d4ed8] disabled:opacity-50"
                          >
                            <Truck className="w-3.5 h-3.5" /> Mark Dispatched
                          </button>
                        )}
                        {req.status === 'dispatched' && (
                          <button
                            type="button"
                            disabled={updatingReqId === req.id}
                            onClick={() => handleRequestAction(req.id, 'completed')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" /> Mark Completed
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Supplier Profile / Registration Tab */}
      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl"
        >
          <div>
            <h2 className="text-base font-semibold font-display text-slate-900">
              {mySupplier ? 'Update Supplier Profile' : 'Register as a SpareLink Supplier'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Public location and specialties appear in the supplier directory. Email, phone, and address are kept private.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="sup-name" className="block text-xs font-medium text-slate-700 mb-1">
                Company Name
              </label>
              <input
                id="sup-name"
                type="text"
                required
                maxLength={120}
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="e.g. Deccan Precision Bearings Pvt. Ltd."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label htmlFor="sup-city" className="block text-xs font-medium text-slate-700 mb-1">
                City
              </label>
              <input
                id="sup-city"
                type="text"
                required
                value={supCity}
                onChange={(e) => setSupCity(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label htmlFor="sup-country" className="block text-xs font-medium text-slate-700 mb-1">
                Country
              </label>
              <input
                id="sup-country"
                type="text"
                required
                value={supCountry}
                onChange={(e) => setSupCountry(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label htmlFor="sup-region" className="block text-xs font-medium text-slate-700 mb-1">
                Region / Industrial Zone
              </label>
              <input
                id="sup-region"
                type="text"
                value={supRegion}
                onChange={(e) => setSupRegion(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label htmlFor="sup-lead" className="block text-xs font-medium text-slate-700 mb-1">
                Typical Dispatch Lead Time (Hours)
              </label>
              <input
                id="sup-lead"
                type="number"
                min={0}
                max={720}
                value={supLeadTime}
                onChange={(e) => setSupLeadTime(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="sup-lat" className="block text-xs font-medium text-slate-700 mb-1">
                Latitude
              </label>
              <input
                id="sup-lat"
                type="number"
                step="0.0001"
                value={supLat}
                onChange={(e) => setSupLat(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="sup-lng" className="block text-xs font-medium text-slate-700 mb-1">
                Longitude
              </label>
              <input
                id="sup-lng"
                type="number"
                step="0.0001"
                value={supLng}
                onChange={(e) => setSupLng(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-2">
              Part Specialties
            </span>
            <div className="flex flex-wrap gap-2">
              {PART_CATEGORIES.map((cat) => {
                const selected = supSpecialties.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleSpecialty(cat.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      selected
                        ? 'bg-[#2563eb] text-white border-[#2563eb]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 text-xs font-semibold text-slate-700">
              Private Dispatch Contact (Stored separately — visible only to you and admin)
            </div>
            <div>
              <label htmlFor="sup-email" className="block text-xs font-medium text-slate-700 mb-1">
                Dispatch Email
              </label>
              <input
                id="sup-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label htmlFor="sup-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Dispatch Phone
              </label>
              <input
                id="sup-phone"
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 20 2745 0000"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="sup-addr" className="block text-xs font-medium text-slate-700 mb-1">
                Warehouse Pickup Address
              </label>
              <input
                id="sup-addr"
                type="text"
                value={contactAddress}
                onChange={(e) => setContactAddress(e.target.value)}
                placeholder="Plot G-14, Pimpri-Chinchwad MIDC, Pune 411018, Maharashtra"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2.5 bg-[#2563eb] text-white text-sm font-medium rounded-lg hover:bg-[#1d4ed8] disabled:opacity-60 transition-colors"
            >
              {savingProfile ? 'Saving...' : mySupplier ? 'Save Changes' : 'Register Supplier'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
