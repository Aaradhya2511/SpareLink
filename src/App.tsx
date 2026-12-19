import { useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Factory,
  Package,
  BarChart3,
  LogOut,
  Menu,
  X,
  Wrench,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  auth,
  googleProvider,
  testFirestoreConnection,
} from './lib/firebase';
import {
  checkDemoSeedStatus,
  createPartRequest,
  createSparePart,
  createUserProfile,
  deleteSparePart,
  fetchAllUsersForAdmin,
  getUserProfile,
  saveSupplierProfile,
  seedDemoDataToFirestore,
  subscribeParts,
  subscribeRequestsForRole,
  subscribeSuppliers,
  updatePartInventory,
  updateRequestStatus,
  verifyAdminAccess,
} from './lib/firestoreService';
import { getReadableErrorMessage } from './lib/firestoreError';
import {
  HERO_FACTORY_IMAGE,
  PartCategory,
  PartRequest,
  RequestStatus,
  RequestUrgency,
  SparePart,
  Supplier,
  UserProfile,
} from './types/sparelink';
import { DEMO_PARTS, DEMO_REQUESTS_PREVIEW, DEMO_SUPPLIERS } from './data/demoData';
import { FactoryDashboard } from './components/FactoryDashboard';
import { SupplierDashboard } from './components/SupplierDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthGateModal } from './components/AuthGateModal';
import { RequestModal } from './components/RequestModal';

type WorkspaceView = 'factory' | 'supplier' | 'admin';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const [activeView, setActiveView] = useState<WorkspaceView>('factory');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dbSuppliers, setDbSuppliers] = useState<Supplier[]>([]);
  const [dbParts, setDbParts] = useState<SparePart[]>([]);
  const [dbRequests, setDbRequests] = useState<PartRequest[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [demoSeeded, setDemoSeeded] = useState(false);

  const [verifiedAdmin, setVerifiedAdmin] = useState(false);

  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [appError, setAppError] = useState<string | null>(null);
  const [appToast, setAppToast] = useState<string | null>(null);
  const [requestTarget, setRequestTarget] = useState<SparePart | null>(null);

  const isAdmin = userProfile?.role === 'admin' || verifiedAdmin;

  const showToast = (msg: string) => {
    setAppToast(msg);
    setTimeout(() => setAppToast(null), 4000);
  };

  // Boot Firestore connectivity check + Auth state listener
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const [profile, idToken] = await Promise.all([
            getUserProfile(user.uid),
            user.getIdToken().catch(() => null),
          ]);
          const serverOrDbAdmin = await verifyAdminAccess(user.uid, idToken);
          setVerifiedAdmin(serverOrDbAdmin);

          if (profile) {
            setUserProfile(profile);
            setNeedsProfileSetup(false);
            if (serverOrDbAdmin || profile.role === 'admin') setActiveView('admin');
            else if (profile.role === 'supplier') setActiveView('supplier');
            else setActiveView('factory');
          } else {
            setUserProfile(null);
            setNeedsProfileSetup(true);
            setShowAuthModal(true);
          }
        } catch (err) {
          console.error('Failed to fetch user profile:', err);
          setAppError(getReadableErrorMessage(err));
        }
      } else {
        setVerifiedAdmin(false);
        setUserProfile(null);
        setNeedsProfileSetup(false);
        setDbRequests([]);
        setAdminUsers([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Subscribe to public suppliers & parts catalogs once auth check initializes
  useEffect(() => {
    if (!authReady) return;
    setLoadingCatalog(true);

    const unsubSup = subscribeSuppliers(
      (items) => {
        setDbSuppliers(items);
        setLoadingCatalog(false);
      },
      (err) => {
        setAppError(getReadableErrorMessage(err));
        setLoadingCatalog(false);
      }
    );

    const unsubParts = subscribeParts(
      (items) => {
        setDbParts(items);
        setLoadingCatalog(false);
      },
      (err) => {
        setAppError(getReadableErrorMessage(err));
        setLoadingCatalog(false);
      }
    );

    return () => {
      unsubSup();
      unsubParts();
    };
  }, [authReady]);

  // Subscribe to role-scoped requests when signed in with profile
  useEffect(() => {
    if (!authReady || !firebaseUser || !userProfile) {
      setDbRequests([]);
      return;
    }

    const effectiveRole = isAdmin ? 'admin' : userProfile.role;
    const unsub = subscribeRequestsForRole(
      firebaseUser.uid,
      effectiveRole,
      (items) => setDbRequests(items),
      (err) => setAppError(getReadableErrorMessage(err))
    );

    return unsub;
  }, [authReady, firebaseUser, userProfile, isAdmin]);

  // Load Admin directory & demo seed flag when signed in as Admin
  useEffect(() => {
    if (!authReady || !firebaseUser || !isAdmin) return;
    let active = true;

    Promise.all([fetchAllUsersForAdmin(), checkDemoSeedStatus()])
      .then(([users, seeded]) => {
        if (!active) return;
        setAdminUsers(users);
        setDemoSeeded(seeded);
      })
      .catch((err) => {
        console.error('Admin preload error:', err);
      });

    return () => {
      active = false;
    };
  }, [authReady, firebaseUser, isAdmin]);

  // Combine Firestore data with read-only demo fallback when Firestore has no seeded docs yet
  const suppliers = useMemo(() => {
    if (dbSuppliers.length === 0) return DEMO_SUPPLIERS;
    const dbIds = new Set(dbSuppliers.map((s) => s.id));
    const missingDemo = demoSeeded ? [] : DEMO_SUPPLIERS.filter((d) => !dbIds.has(d.id));
    return [...dbSuppliers, ...missingDemo];
  }, [dbSuppliers, demoSeeded]);

  const parts = useMemo(() => {
    if (dbParts.length === 0) return DEMO_PARTS;
    const dbIds = new Set(dbParts.map((p) => p.id));
    const missingDemo = demoSeeded ? [] : DEMO_PARTS.filter((d) => !dbIds.has(d.id));
    return [...dbParts, ...missingDemo];
  }, [dbParts, demoSeeded]);

  const requestsForFactory = useMemo(() => {
    if (firebaseUser && userProfile) {
      return isAdmin
        ? dbRequests
        : dbRequests.filter((r) => r.factoryUid === firebaseUser.uid);
    }
    return DEMO_REQUESTS_PREVIEW;
  }, [dbRequests, firebaseUser, userProfile, isAdmin]);

  const requestsForSupplier = useMemo(() => {
    if (firebaseUser && userProfile) {
      return isAdmin
        ? dbRequests
        : dbRequests.filter((r) => r.supplierOwnerUid === firebaseUser.uid);
    }
    return DEMO_REQUESTS_PREVIEW;
  }, [dbRequests, firebaseUser, userProfile, isAdmin]);

  const mySupplier = useMemo(() => {
    if (!firebaseUser) return null;
    return dbSuppliers.find((s) => s.ownerUid === firebaseUser.uid && !s.isDemo) || null;
  }, [dbSuppliers, firebaseUser]);

  const usingUnseededDemoOnly = dbParts.length === 0;

  const handleGoogleSignIn = async () => {
    setAppError(null);
    await signInWithPopup(auth, googleProvider);
  };

  const handleCompleteProfile = async (payload: {
    role: 'factory' | 'supplier' | 'admin';
    companyName: string;
    city: string;
  }) => {
    if (!firebaseUser) return;
    const created = await createUserProfile({
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      displayName: firebaseUser.displayName || 'SpareLink User',
      role: payload.role,
      companyName: payload.companyName,
      city: payload.city,
      allowAdminRole: verifiedAdmin,
    });
    setUserProfile(created);
    setNeedsProfileSetup(false);
    setActiveView(created.role === 'supplier' ? 'supplier' : created.role === 'admin' ? 'admin' : 'factory');
    showToast(`Welcome to SpareLink, ${created.companyName}.`);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveView('factory');
    showToast('Signed out.');
  };

  const handleSubmitRequest = async (payload: {
    part: SparePart;
    quantity: number;
    urgency: RequestUrgency;
    factoryName: string;
    notes: string;
  }) => {
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }

    const existsInDb = dbParts.some((p) => p.id === payload.part.id);
    if (!existsInDb) {
      throw new Error(
        'This item is currently shown from local preview data. Sign in as Admin to seed demo parts into Firestore, or request a live supplier-listed part.'
      );
    }

    const supplierDoc = dbSuppliers.find((s) => s.id === payload.part.supplierId);
    if (!supplierDoc) {
      throw new Error('Matching supplier record was not found in Firestore.');
    }

    await createPartRequest({
      factoryUid: firebaseUser.uid,
      factoryName: payload.factoryName,
      part: payload.part,
      supplierOwnerUid: supplierDoc.ownerUid,
      quantity: payload.quantity,
      urgency: payload.urgency,
      notes: payload.notes,
    });
    showToast(`Request sent to ${payload.part.supplierName}.`);
  };

  const handleCancelRequest = async (requestId: string) => {
    setAppError(null);
    try {
      await updateRequestStatus({ requestId, status: 'cancelled' });
      showToast('Request cancelled.');
    } catch (err) {
      setAppError(getReadableErrorMessage(err));
    }
  };

  const handleSaveSupplierProfile = async (payload: {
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
  }) => {
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    const supplierId = mySupplier ? mySupplier.id : `sup-${firebaseUser.uid.slice(0, 20)}`;
    await saveSupplierProfile({
      supplierId,
      ownerUid: firebaseUser.uid,
      name: payload.name,
      city: payload.city,
      country: payload.country,
      region: payload.region,
      lat: payload.lat,
      lng: payload.lng,
      specialties: payload.specialties,
      leadTimeHours: payload.leadTimeHours,
      isNew: !mySupplier,
      contact: {
        email: payload.contactEmail,
        phone: payload.contactPhone,
        address: payload.contactAddress,
      },
    });
    showToast('Supplier profile saved.');
  };

  const handleAddPart = async (payload: {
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
  }) => {
    if (!firebaseUser || !mySupplier) {
      throw new Error('Register your supplier profile first.');
    }
    await createSparePart({
      supplier: mySupplier,
      ownerUid: firebaseUser.uid,
      ...payload,
    });
    showToast(`Added ${payload.partNumber} to inventory.`);
  };

  const handleUpdatePart = async (
    partId: string,
    updates: { unitPrice: number; stockQty: number; reorderLevel: number; leadTimeHours: number }
  ) => {
    await updatePartInventory(partId, updates);
    showToast('Inventory updated in Firestore.');
  };

  const handleDeletePart = async (partId: string) => {
    setAppError(null);
    try {
      await deleteSparePart(partId);
      showToast('Part removed from inventory.');
    } catch (err) {
      setAppError(getReadableErrorMessage(err));
    }
  };

  const handleRespondToRequest = async (
    requestId: string,
    status: RequestStatus,
    supplierResponseNote: string
  ) => {
    await updateRequestStatus({ requestId, status, supplierResponseNote });
    showToast(`Request marked as ${status}.`);
  };

  const handleSeedDemoData = async () => {
    if (!firebaseUser || !isAdmin) {
      throw new Error('Only an Admin account can seed demo records to Firestore.');
    }
    const res = await seedDemoDataToFirestore(firebaseUser.uid);
    setDemoSeeded(true);
    showToast(`Seeded ${res.suppliersCount} demo suppliers and ${res.partsCount} demo parts.`);
  };

  const allNavItems: { id: WorkspaceView; label: string; Icon: typeof Factory }[] = [
    { id: 'factory', label: 'Factory Dashboard', Icon: Factory },
    { id: 'supplier', label: 'Supplier Dashboard', Icon: Package },
    { id: 'admin', label: 'Admin Dashboard', Icon: BarChart3 },
  ];

  // Signed-in non-admin users only see their assigned workspace;
  // unauthenticated visitors can still browse the read-only demo preview.
  const navItems = useMemo(() => {
    if (!firebaseUser || !userProfile || isAdmin) return allNavItems;
    if (userProfile.role === 'supplier') {
      return allNavItems.filter((item) => item.id === 'supplier');
    }
    return allNavItems.filter((item) => item.id === 'factory');
  }, [firebaseUser, userProfile, isAdmin]);

  useEffect(() => {
    if (!firebaseUser || !userProfile || isAdmin) return;
    const allowedView: WorkspaceView = userProfile.role === 'supplier' ? 'supplier' : 'factory';
    if (activeView !== allowedView) {
      setActiveView(allowedView);
    }
  }, [firebaseUser, userProfile, isAdmin, activeView]);

  const pageTitle =
    activeView === 'factory'
      ? 'Factory Spare-Part Search'
      : activeView === 'supplier'
      ? 'Supplier Inventory & Requests'
      : 'Admin Operations & Analytics';

  return (
    <div className="min-h-screen bg-[#f4f7fb] flex">
      {/* Desktop Navy Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0b162c] text-white border-r border-[#132240]">
        <div className="px-6 py-5 border-b border-white/10 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#2563eb] flex items-center justify-center shrink-0">
            <Wrench className="w-4 h-4 text-white" />
          </div>
          <span className="text-lg font-bold font-display tracking-tight whitespace-nowrap">
            SpareLink
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Primary workspace navigation">
          {navItems.map(({ id, label, Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveView(id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2563eb] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </button>
            );
          })}
        </nav>

        {firebaseUser && (
          <div className="p-4 border-t border-white/10">
            <div className="space-y-3">
              <div className="text-xs">
                <div className="font-semibold text-white truncate">
                  {userProfile?.companyName || firebaseUser.displayName || 'Signed In'}
                </div>
                <div className="text-slate-400 truncate mt-0.5">{firebaseUser.email}</div>
                <div className="text-[#60a5fa] capitalize mt-1 font-medium">
                  {isAdmin ? 'Admin role' : `${userProfile?.role || 'Pending'} role`}
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-white/10 rounded-lg hover:bg-white/15 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#060e1f]/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 bg-[#0b162c] text-white flex flex-col h-full">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#2563eb] flex items-center justify-center">
                  <Wrench className="w-4 h-4 text-white" />
                </div>
                <span className="text-lg font-bold font-display">SpareLink</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveView(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                    activeView === id
                      ? 'bg-[#2563eb] text-white'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {label}
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-white/10">
              {firebaseUser ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignOut();
                  }}
                  className="w-full py-2 text-xs font-medium bg-white/10 rounded-lg text-white"
                >
                  Sign Out ({firebaseUser.email})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowAuthModal(true);
                  }}
                  className="w-full py-2.5 text-sm font-medium bg-[#2563eb] rounded-lg text-white"
                >
                  Sign In
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Top Header Bar */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold font-display text-slate-900 truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {usingUnseededDemoOnly && (
              <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap">
                Demo catalog preview
              </span>
            )}
            {!firebaseUser ? (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="px-4 py-2 bg-[#2563eb] text-white text-xs font-medium rounded-lg hover:bg-[#1d4ed8] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            ) : (
              <span className="text-xs font-medium text-slate-700 hidden sm:inline truncate max-w-[180px]">
                {userProfile?.displayName || firebaseUser.displayName || firebaseUser.email}
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-4 max-w-[1400px] w-full mx-auto space-y-4">
          {/* Compact Industrial Context Banner on Factory Home */}
          {activeView === 'factory' && (
            <section className="relative rounded-xl overflow-hidden bg-[#0b162c] min-h-[116px] flex items-center">
              <img
                src={HERO_FACTORY_IMAGE}
                alt="Automated industrial manufacturing floor"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#060e1f]/95 via-[#0b162c]/85 to-[#0b162c]/35" />
              <div className="relative z-10 px-6 py-4 max-w-2xl">
                <h2
                  className="text-xl sm:text-2xl font-bold font-display text-white tracking-tight leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  Stop production downtime with verified local spare parts
                </h2>
                <p className="text-xs sm:text-sm text-slate-200 mt-1 leading-relaxed">
                  Compare nearby stock and prices, check technical compatibility with Gemini AI, and send urgent dispatch requests in minutes.
                </p>
              </div>
            </section>
          )}

          {appError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {appError}
              </span>
              <button
                type="button"
                onClick={() => setAppError(null)}
                aria-label="Dismiss error"
                className="text-red-700 hover:text-red-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {appToast && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {appToast}
            </div>
          )}

          {activeView === 'factory' && (
            <FactoryDashboard
              parts={parts}
              suppliers={suppliers}
              requests={requestsForFactory}
              loadingData={loadingCatalog}
              isSignedIn={Boolean(firebaseUser)}
              getIdToken={() => firebaseUser?.getIdToken() ?? Promise.resolve(null)}
              onRequestPart={(part) => setRequestTarget(part)}
              onCancelRequest={handleCancelRequest}
              onRequireSignIn={() => setShowAuthModal(true)}
            />
          )}

          {activeView === 'supplier' && (
            <SupplierDashboard
              userProfile={userProfile}
              mySupplier={mySupplier}
              allParts={parts}
              incomingRequests={requestsForSupplier}
              isSignedIn={Boolean(firebaseUser)}
              isAdminView={isAdmin}
              onRequireSignIn={() => setShowAuthModal(true)}
              onSaveSupplierProfile={handleSaveSupplierProfile}
              onAddPart={handleAddPart}
              onUpdatePart={handleUpdatePart}
              onDeletePart={handleDeletePart}
              onRespondToRequest={handleRespondToRequest}
            />
          )}

          {activeView === 'admin' && (
            <AdminDashboard
              users={adminUsers}
              suppliers={suppliers}
              parts={parts}
              requests={firebaseUser && isAdmin ? dbRequests : DEMO_REQUESTS_PREVIEW}
              isAdmin={isAdmin}
              demoSeeded={demoSeeded}
              onSeedDemoData={handleSeedDemoData}
            />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>SpareLink</span>
          <span>Sample suppliers and parts are labeled as demo data</span>
        </footer>
      </div>

      {requestTarget && (
        <RequestModal
          part={requestTarget}
          isSignedIn={Boolean(firebaseUser)}
          defaultFactoryName={userProfile?.companyName || ''}
          onClose={() => setRequestTarget(null)}
          onRequireSignIn={() => {
            setRequestTarget(null);
            setShowAuthModal(true);
          }}
          onSubmit={handleSubmitRequest}
        />
      )}

      {showAuthModal && (
        <AuthGateModal
          firebaseUser={firebaseUser}
          needsProfileSetup={needsProfileSetup}
          isVerifiedAdmin={verifiedAdmin}
          onGoogleSignIn={handleGoogleSignIn}
          onCompleteProfile={handleCompleteProfile}
          onClose={() => setShowAuthModal(false)}
        />
      )}
    </div>
  );
}
