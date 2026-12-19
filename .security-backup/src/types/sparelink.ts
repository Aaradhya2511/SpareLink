export type UserRole = 'factory' | 'supplier' | 'admin';

export type PartCategory = 'bearings' | 'belts' | 'sensors' | 'valves' | 'electrical';

export type RequestUrgency = 'critical' | 'urgent' | 'standard';

export type RequestStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'dispatched'
  | 'completed'
  | 'cancelled';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  companyName: string;
  city: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  ownerUid: string;
  name: string;
  city: string;
  country: string;
  region: string;
  lat: number;
  lng: number;
  specialties: PartCategory[];
  leadTimeHours: number;
  verified: boolean;
  isDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupplierContact {
  email: string;
  phone: string;
  address: string;
  updatedAt?: unknown;
}

export interface PartSpecs {
  [key: string]: string | number;
}

export interface SparePart {
  id: string;
  supplierId: string;
  supplierName: string;
  ownerUid: string;
  partNumber: string;
  name: string;
  category: PartCategory;
  manufacturer: string;
  description: string;
  specs: PartSpecs;
  unitPrice: number;
  currency: 'EUR' | 'USD';
  stockQty: number;
  reorderLevel: number;
  leadTimeHours: number;
  city: string;
  isDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PartRequest {
  id: string;
  factoryUid: string;
  factoryName: string;
  supplierId: string;
  supplierOwnerUid: string;
  supplierName: string;
  partId: string;
  partNumber: string;
  partName: string;
  quantity: number;
  urgency: RequestUrgency;
  status: RequestStatus;
  unitPriceAtRequest: number;
  notes: string;
  supplierResponseNote: string;
  isDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiExactMatch {
  partId: string;
  partNumber: string;
  name: string;
  supplierName: string;
  reason: string;
}

export interface AiAlternativeMatch {
  partId: string;
  partNumber: string;
  name: string;
  supplierName: string;
  compatibilityStatus: 'compatible_verified_specs' | 'conditional_check_required' | 'insufficient_specs';
  whyCompatible: string;
  missingOrCriticalSpecs: string[];
  caveats: string;
}

export interface AiMatchResult {
  identifiedPart: {
    querySummary: string;
    likelyPartType: string;
    inferredPartNumber: string;
    category: string;
    extractedSpecs: Record<string, string>;
    missingKeySpecs: string[];
  };
  exactMatches: AiExactMatch[];
  alternatives: AiAlternativeMatch[];
  safetyNotice: string;
}

export const PART_CATEGORIES: { id: PartCategory; label: string }[] = [
  { id: 'bearings', label: 'Bearings' },
  { id: 'belts', label: 'Belts' },
  { id: 'sensors', label: 'Sensors' },
  { id: 'valves', label: 'Valves' },
  { id: 'electrical', label: 'Electrical' },
];

export const CATEGORY_IMAGES: Record<PartCategory, string> = {
  bearings: '/src/assets/images/part_bearing_steel_1797656243184.jpg',
  belts: '/src/assets/images/part_belt_electrical_1797656243463.jpg',
  sensors: '/src/assets/images/part_valve_sensor_1797656242833.jpg',
  valves: '/src/assets/images/part_valve_sensor_1797656242833.jpg',
  electrical: '/src/assets/images/part_belt_electrical_1797656243463.jpg',
};

export const HERO_FACTORY_IMAGE = '/src/assets/images/sparelink_hero_factory_1797656243408.jpg';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'aaradhy6.chaudhari8b@gmail.com';
