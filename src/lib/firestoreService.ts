import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import {
  PartCategory,
  PartRequest,
  RequestStatus,
  RequestUrgency,
  SparePart,
  Supplier,
  SupplierContact,
  UserProfile,
  UserRole,
} from '../types/sparelink';
import { DEMO_PARTS, DEMO_SUPPLIERS } from '../data/demoData';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100);
  return SAFE_ID_REGEX.test(cleaned) ? cleaned : `id-${Date.now()}`;
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function verifyAdminAccess(uid: string, idToken: string | null): Promise<boolean> {
  let inAdminsCollection = false;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    inAdminsCollection = snap.exists();
  } catch {
    inAdminsCollection = false;
  }

  let isServerAdmin = false;
  if (idToken) {
    try {
      const response = await fetch('/api/auth/access', {
        method: 'GET',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (response.ok) {
        const data = (await response.json()) as { isServerAdmin?: boolean };
        isServerAdmin = Boolean(data.isServerAdmin);
      }
    } catch {
      isServerAdmin = false;
    }
  }

  return inAdminsCollection || isServerAdmin;
}

export async function createUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  role: 'factory' | 'supplier' | 'admin';
  companyName: string;
  city: string;
  allowAdminRole?: boolean;
}): Promise<UserProfile> {
  // Never trust a hardcoded client email; Firestore security rules remain the final authority.
  const resolvedRole: UserRole =
    params.role === 'admin' && params.allowAdminRole
      ? 'admin'
      : params.role === 'supplier'
      ? 'supplier'
      : 'factory';

  const payload = {
    uid: params.uid,
    email: params.email.trim().slice(0, 200),
    displayName: params.displayName.trim().slice(0, 120) || 'SpareLink User',
    role: resolvedRole,
    companyName: params.companyName.trim().slice(0, 120) || 'Industrial Facility',
    city: params.city.trim().slice(0, 80) || 'Pune',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', params.uid), payload);
    return payload as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${params.uid}`);
  }
}

export async function updateUserProfileDetails(
  uid: string,
  updates: { displayName: string; companyName: string; city: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.trim().slice(0, 120),
      companyName: updates.companyName.trim().slice(0, 120),
      city: updates.city.trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchAllUsersForAdmin(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export function subscribeSuppliers(
  onData: (suppliers: Supplier[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'suppliers'), where('leadTimeHours', '>=', 0), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as Omit<Supplier, 'id'>),
        id: d.id,
      }));
      onData(items);
    },
    (error) => {
      console.error('Supplier snapshot error:', error);
      onError(error);
    }
  );
}

export function subscribeParts(
  onData: (parts: SparePart[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'parts'), where('stockQty', '>=', 0), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as Omit<SparePart, 'id'>),
        id: d.id,
      }));
      onData(items);
    },
    (error) => {
      console.error('Parts snapshot error:', error);
      onError(error);
    }
  );
}

export function subscribeRequestsForRole(
  uid: string,
  role: UserRole,
  onData: (requests: PartRequest[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  let q;
  if (role === 'admin') {
    q = query(collection(db, 'requests'), limit(100));
  } else if (role === 'supplier') {
    q = query(collection(db, 'requests'), where('supplierOwnerUid', '==', uid), limit(100));
  } else {
    q = query(collection(db, 'requests'), where('factoryUid', '==', uid), limit(100));
  }
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as Omit<PartRequest, 'id'>),
        id: d.id,
      }));
      onData(items);
    },
    (error) => {
      console.error('Requests snapshot error:', error);
      onError(error);
    }
  );
}

export async function saveSupplierProfile(params: {
  supplierId: string;
  ownerUid: string;
  name: string;
  city: string;
  country: string;
  region: string;
  lat: number;
  lng: number;
  specialties: PartCategory[];
  leadTimeHours: number;
  isNew: boolean;
  contact?: { email: string; phone: string; address: string };
}): Promise<string> {
  const safeId = sanitizeId(params.supplierId);
  const docRef = doc(db, 'suppliers', safeId);

  try {
    if (params.isNew) {
      await setDoc(docRef, {
        ownerUid: params.ownerUid,
        name: params.name.trim().slice(0, 120),
        city: params.city.trim().slice(0, 80),
        country: params.country.trim().slice(0, 80),
        region: params.region.trim().slice(0, 80),
        lat: Number(params.lat),
        lng: Number(params.lng),
        specialties: params.specialties.slice(0, 5),
        leadTimeHours: Math.max(0, Math.min(720, Number(params.leadTimeHours) || 4)),
        verified: false,
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        name: params.name.trim().slice(0, 120),
        city: params.city.trim().slice(0, 80),
        country: params.country.trim().slice(0, 80),
        region: params.region.trim().slice(0, 80),
        lat: Number(params.lat),
        lng: Number(params.lng),
        specialties: params.specialties.slice(0, 5),
        leadTimeHours: Math.max(0, Math.min(720, Number(params.leadTimeHours) || 4)),
        updatedAt: serverTimestamp(),
      });
    }

    if (params.contact && (params.contact.email || params.contact.phone || params.contact.address)) {
      await setDoc(doc(db, 'suppliers', safeId, 'private', 'contact'), {
        ownerUid: params.ownerUid,
        email: params.contact.email.trim().slice(0, 200),
        phone: params.contact.phone.trim().slice(0, 60),
        address: params.contact.address.trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      });
    }

    return safeId;
  } catch (error) {
    handleFirestoreError(error, params.isNew ? OperationType.CREATE : OperationType.UPDATE, `suppliers/${safeId}`);
  }
}

export async function getSupplierContact(supplierId: string): Promise<SupplierContact | null> {
  try {
    const snap = await getDoc(doc(db, 'suppliers', supplierId, 'private', 'contact'));
    if (!snap.exists()) return null;
    return snap.data() as SupplierContact;
  } catch {
    return null;
  }
}

export async function createSparePart(params: {
  supplier: Supplier;
  ownerUid: string;
  partNumber: string;
  name: string;
  category: PartCategory;
  manufacturer: string;
  description: string;
  specs: Record<string, string | number>;
  unitPrice: number;
  currency: 'INR' | 'EUR' | 'USD';
  stockQty: number;
  reorderLevel: number;
  leadTimeHours: number;
}): Promise<string> {
  const newId = sanitizeId(`part-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
  try {
    await setDoc(doc(db, 'parts', newId), {
      supplierId: params.supplier.id,
      supplierName: params.supplier.name.slice(0, 120),
      ownerUid: params.ownerUid,
      partNumber: params.partNumber.trim().slice(0, 64),
      name: params.name.trim().slice(0, 140),
      category: params.category,
      manufacturer: params.manufacturer.trim().slice(0, 80),
      description: params.description.trim().slice(0, 600),
      specs: params.specs,
      unitPrice: Math.max(0, Math.round(params.unitPrice * 100) / 100),
      currency: params.currency,
      stockQty: Math.max(0, Math.floor(params.stockQty)),
      reorderLevel: Math.max(0, Math.floor(params.reorderLevel)),
      leadTimeHours: Math.max(0, Math.min(720, Number(params.leadTimeHours) || params.supplier.leadTimeHours)),
      city: params.supplier.city.slice(0, 80),
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `parts/${newId}`);
  }
}

export async function updatePartInventory(
  partId: string,
  updates: { unitPrice: number; stockQty: number; reorderLevel: number; leadTimeHours: number }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'parts', partId), {
      unitPrice: Math.max(0, Math.round(updates.unitPrice * 100) / 100),
      stockQty: Math.max(0, Math.floor(updates.stockQty)),
      reorderLevel: Math.max(0, Math.floor(updates.reorderLevel)),
      leadTimeHours: Math.max(0, Math.min(720, Math.floor(updates.leadTimeHours))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `parts/${partId}`);
  }
}

export async function deleteSparePart(partId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'parts', partId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `parts/${partId}`);
  }
}

export async function createPartRequest(params: {
  factoryUid: string;
  factoryName: string;
  part: SparePart;
  supplierOwnerUid: string;
  quantity: number;
  urgency: RequestUrgency;
  notes: string;
}): Promise<string> {
  const newId = sanitizeId(`req-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
  try {
    await setDoc(doc(db, 'requests', newId), {
      factoryUid: params.factoryUid,
      factoryName: params.factoryName.trim().slice(0, 120) || 'Factory Facility',
      supplierId: params.part.supplierId,
      supplierOwnerUid: params.supplierOwnerUid,
      supplierName: params.part.supplierName.slice(0, 120),
      partId: params.part.id,
      partNumber: params.part.partNumber.slice(0, 64),
      partName: params.part.name.slice(0, 140),
      quantity: Math.max(1, Math.floor(params.quantity)),
      urgency: params.urgency,
      status: 'pending' as RequestStatus,
      unitPriceAtRequest: params.part.unitPrice,
      notes: params.notes.trim().slice(0, 500),
      supplierResponseNote: '',
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `requests/${newId}`);
  }
}

export async function updateRequestStatus(params: {
  requestId: string;
  status: RequestStatus;
  supplierResponseNote?: string;
}): Promise<void> {
  try {
    const updatePayload: Record<string, unknown> = {
      status: params.status,
      updatedAt: serverTimestamp(),
    };
    if (typeof params.supplierResponseNote === 'string') {
      updatePayload.supplierResponseNote = params.supplierResponseNote.trim().slice(0, 500);
    }
    await updateDoc(doc(db, 'requests', params.requestId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `requests/${params.requestId}`);
  }
}

export async function checkDemoSeedStatus(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'seed'));
    return snap.exists() && Boolean(snap.data()?.seeded);
  } catch {
    return false;
  }
}

export async function seedDemoDataToFirestore(adminUid: string): Promise<{ suppliersCount: number; partsCount: number }> {
  try {
    const batch = writeBatch(db);
    for (const sup of DEMO_SUPPLIERS) {
      batch.set(doc(db, 'suppliers', sup.id), {
        ownerUid: adminUid,
        name: sup.name,
        city: sup.city,
        country: sup.country,
        region: sup.region,
        lat: sup.lat,
        lng: sup.lng,
        specialties: sup.specialties,
        leadTimeHours: sup.leadTimeHours,
        verified: sup.verified,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const part of DEMO_PARTS) {
      batch.set(doc(db, 'parts', part.id), {
        supplierId: part.supplierId,
        supplierName: part.supplierName,
        ownerUid: adminUid,
        partNumber: part.partNumber,
        name: part.name,
        category: part.category,
        manufacturer: part.manufacturer,
        description: part.description,
        specs: part.specs,
        unitPrice: part.unitPrice,
        currency: part.currency,
        stockQty: part.stockQty,
        reorderLevel: part.reorderLevel,
        leadTimeHours: part.leadTimeHours,
        city: part.city,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'meta', 'seed'), {
      seeded: true,
      seededBy: adminUid,
      suppliersCount: DEMO_SUPPLIERS.length,
      partsCount: DEMO_PARTS.length,
      seededAt: serverTimestamp(),
    });
    await batch.commit();
    return { suppliersCount: DEMO_SUPPLIERS.length, partsCount: DEMO_PARTS.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/seed');
  }
}
