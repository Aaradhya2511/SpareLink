import { PartCategory, PartRequest, SparePart, Supplier } from '../types/sparelink';

/**
 * Computes approximate great-circle distance in kilometers using the Haversine formula.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export function getStockStatus(part: Pick<SparePart, 'stockQty' | 'reorderLevel'>): StockStatus {
  if (part.stockQty <= 0) return 'out_of_stock';
  if (part.stockQty <= part.reorderLevel) return 'low_stock';
  return 'in_stock';
}

export function getStockStatusLabel(status: StockStatus): string {
  switch (status) {
    case 'in_stock':
      return 'In stock';
    case 'low_stock':
      return 'Low stock';
    case 'out_of_stock':
      return 'Out of stock';
  }
}

export interface PartFilterOptions {
  query: string;
  category: PartCategory | 'all';
  inStockOnly: boolean;
  sortBy: 'relevance' | 'price_asc' | 'lead_time' | 'stock_desc';
}

export function filterAndSortParts(
  parts: SparePart[],
  options: PartFilterOptions
): SparePart[] {
  const q = options.query.trim().toLowerCase();
  const rawTokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const tokens: string[] = [];
  for (const tok of rawTokens) {
    // Expand dimensional shorthand like "25x52x15mm" into ["25", "52", "15"]
    if (/^\d+(?:\.\d+)?x\d+(?:\.\d+)?(?:x\d+(?:\.\d+)?)?(?:mm)?$/i.test(tok)) {
      const dims = tok.replace(/mm$/i, '').split('x').filter(Boolean);
      tokens.push(...dims);
    } else if (/^\d+(?:\.\d+)?mm$/i.test(tok)) {
      tokens.push(tok.replace(/mm$/i, ''));
    } else {
      tokens.push(tok);
    }
  }

  const filtered = parts.filter((part) => {
    if (options.category !== 'all' && part.category !== options.category) {
      return false;
    }
    if (options.inStockOnly && part.stockQty <= 0) {
      return false;
    }
    if (tokens.length === 0) {
      return true;
    }
    const specText = Object.entries(part.specs ?? {})
      .map(([k, v]) => `${k} ${v}`)
      .join(' ');
    const haystack = [
      part.partNumber,
      part.name,
      part.category,
      part.manufacturer,
      part.supplierName,
      part.city,
      part.description,
      specText,
    ]
      .join(' ')
      .toLowerCase();

    return tokens.every((tok) => haystack.includes(tok));
  });

  const sorted = [...filtered];
  if (options.sortBy === 'price_asc') {
    sorted.sort((a, b) => a.unitPrice - b.unitPrice);
  } else if (options.sortBy === 'lead_time') {
    sorted.sort((a, b) => a.leadTimeHours - b.leadTimeHours || a.unitPrice - b.unitPrice);
  } else if (options.sortBy === 'stock_desc') {
    sorted.sort((a, b) => b.stockQty - a.stockQty);
  } else if (q) {
    sorted.sort((a, b) => {
      const aExact = a.partNumber.toLowerCase() === q ? 3 : a.partNumber.toLowerCase().includes(q) ? 2 : a.name.toLowerCase().includes(q) ? 1 : 0;
      const bExact = b.partNumber.toLowerCase() === q ? 3 : b.partNumber.toLowerCase().includes(q) ? 2 : b.name.toLowerCase().includes(q) ? 1 : 0;
      if (bExact !== aExact) return bExact - aExact;
      return a.leadTimeHours - b.leadTimeHours;
    });
  }
  return sorted;
}

export function buildInventoryAnalytics(parts: SparePart[], requests: PartRequest[], suppliers: Supplier[]) {
  const categoryTotals: Record<string, { category: string; units: number; valueInr: number; partCount: number }> = {
    bearings: { category: 'Bearings', units: 0, valueInr: 0, partCount: 0 },
    belts: { category: 'Belts', units: 0, valueInr: 0, partCount: 0 },
    sensors: { category: 'Sensors', units: 0, valueInr: 0, partCount: 0 },
    valves: { category: 'Valves', units: 0, valueInr: 0, partCount: 0 },
    electrical: { category: 'Electrical', units: 0, valueInr: 0, partCount: 0 },
  };

  let totalValueInr = 0;
  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const part of parts) {
    const val = part.unitPrice * part.stockQty;
    totalValueInr += val;
    totalUnits += part.stockQty;
    const status = getStockStatus(part);
    if (status === 'low_stock') lowStockCount += 1;
    if (status === 'out_of_stock') outOfStockCount += 1;

    const bucket = categoryTotals[part.category];
    if (bucket) {
      bucket.units += part.stockQty;
      bucket.valueInr = Math.round((bucket.valueInr + val) * 100) / 100;
      bucket.partCount += 1;
    }
  }

  const requestStatusCounts: Record<string, number> = {
    pending: 0,
    accepted: 0,
    dispatched: 0,
    completed: 0,
    rejected: 0,
    cancelled: 0,
  };

  for (const req of requests) {
    requestStatusCounts[req.status] = (requestStatusCounts[req.status] ?? 0) + 1;
  }

  const avgLeadTimeHours =
    suppliers.length > 0
      ? Math.round((suppliers.reduce((sum, s) => sum + s.leadTimeHours, 0) / suppliers.length) * 10) / 10
      : 0;

  return {
    totalValueInr: Math.round(totalValueInr * 100) / 100,
    totalUnits,
    lowStockCount,
    outOfStockCount,
    avgLeadTimeHours,
    byCategory: Object.values(categoryTotals),
    requestsByStatus: [
      { status: 'Pending', count: requestStatusCounts.pending },
      { status: 'Accepted', count: requestStatusCounts.accepted },
      { status: 'Dispatched', count: requestStatusCounts.dispatched },
      { status: 'Completed', count: requestStatusCounts.completed },
      { status: 'Rejected', count: requestStatusCounts.rejected },
    ],
  };
}

export function validatePartNumber(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 2 && trimmed.length <= 64 && /^[A-Za-z0-9\-_./ ]+$/.test(trimmed);
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function sanitizeSpecEntries(raw: string): Record<string, string> {
  const specs: Record<string, string> = {};
  const lines = raw.split(/\n|;/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(0, 12)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().slice(0, 40);
    const val = line.slice(idx + 1).trim().slice(0, 80);
    if (key && val) {
      specs[key] = val;
    }
  }
  return specs;
}
