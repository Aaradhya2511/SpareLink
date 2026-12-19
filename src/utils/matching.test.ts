import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDistanceKm,
  filterAndSortParts,
  getStockStatus,
  buildInventoryAnalytics,
  formatCurrency,
  validatePartNumber,
  sanitizeSpecEntries,
} from './matching';
import { DEMO_PARTS, DEMO_SUPPLIERS, DEMO_REQUESTS_PREVIEW } from '../data/demoData';

test('calculateDistanceKm computes expected distance between Pune (Chakan) and Nashik', () => {
  const dist = calculateDistanceKm(18.7606, 73.8636, 19.9975, 73.7898);
  assert.ok(dist > 130 && dist < 145, `Expected ~138 km, got ${dist}`);
  assert.equal(calculateDistanceKm(18.76, 73.86, 18.76, 73.86), 0);
});

test('formatCurrency uses Indian numbering format with INR symbol', () => {
  assert.equal(formatCurrency(4500), '₹4,500.00');
  assert.equal(formatCurrency(125000), '₹1,25,000.00');
});

test('getStockStatus classifies in stock, low stock, and out of stock correctly', () => {
  assert.equal(getStockStatus({ stockQty: 0, reorderLevel: 5 }), 'out_of_stock');
  assert.equal(getStockStatus({ stockQty: 5, reorderLevel: 5 }), 'low_stock');
  assert.equal(getStockStatus({ stockQty: 6, reorderLevel: 5 }), 'in_stock');
});

test('filterAndSortParts filters by category, stock, query and sorts by price', () => {
  const bearings = filterAndSortParts(DEMO_PARTS, {
    query: '6205',
    category: 'bearings',
    inStockOnly: true,
    sortBy: 'price_asc',
  });
  assert.equal(bearings.length, 3);
  assert.equal(bearings[0].partNumber, 'NSK-6205ZZ');
  assert.equal(bearings[2].partNumber, 'SKF-6205-2RSH');

  const electricalInStock = filterAndSortParts(DEMO_PARTS, {
    query: '',
    category: 'electrical',
    inStockOnly: true,
    sortBy: 'relevance',
  });
  assert.equal(electricalInStock.length, 1);
  assert.equal(electricalInStock[0].partNumber, 'SCH-LC1D18BD');

  const dimensionalSearch = filterAndSortParts(DEMO_PARTS, {
    query: '6205 25x52x15mm',
    category: 'all',
    inStockOnly: false,
    sortBy: 'relevance',
  });
  assert.equal(dimensionalSearch.length, 3);
});

test('buildInventoryAnalytics aggregates units, values, stock alerts, and requests', () => {
  const stats = buildInventoryAnalytics(DEMO_PARTS, DEMO_REQUESTS_PREVIEW, DEMO_SUPPLIERS);
  assert.ok(stats.totalUnits > 100);
  assert.ok(stats.totalValueInr > 100000);
  assert.equal(stats.outOfStockCount, 1);
  assert.ok(stats.lowStockCount >= 2);
  assert.equal(stats.byCategory.length, 5);
  assert.equal(stats.requestsByStatus.find((r) => r.status === 'Pending')?.count, 1);
});

test('validatePartNumber accepts valid industrial codes and rejects invalid input', () => {
  assert.equal(validatePartNumber('SKF-6205-2RSH'), true);
  assert.equal(validatePartNumber('G1/4 24VDC'), true);
  assert.equal(validatePartNumber('a'), false);
  assert.equal(validatePartNumber('bad<script>'), false);
});

test('sanitizeSpecEntries parses multiline key: value specs safely', () => {
  const parsed = sanitizeSpecEntries('boreMm: 25\nouterDiaMm: 52; sealType: 2RS');
  assert.deepEqual(parsed, {
    boreMm: '25',
    outerDiaMm: '52',
    sealType: '2RS',
  });
});
