import React, { useState } from 'react';
import { X, AlertCircle, Factory, Package } from 'lucide-react';
import { User } from 'firebase/auth';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../types/sparelink';

interface Props {
  firebaseUser: User | null;
  needsProfileSetup: boolean;
  onGoogleSignIn: () => Promise<void>;
  onCompleteProfile: (payload: {
    role: 'factory' | 'supplier' | 'admin';
    companyName: string;
    city: string;
  }) => Promise<void>;
  onClose: () => void;
}

export function AuthGateModal({
  firebaseUser,
  needsProfileSetup,
  onGoogleSignIn,
  onCompleteProfile,
  onClose,
}: Props) {
  const isBootstrappedAdmin =
    firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  const [role, setRole] = useState<'factory' | 'supplier'>('factory');
  const [companyName, setCompanyName] = useState('');
  const [city, setCity] = useState('Espoo');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (companyName.trim().length < 2) {
      setError('Enter your company or plant name.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCompleteProfile({
        role: isBootstrappedAdmin ? 'admin' : role,
        companyName: companyName.trim(),
        city: city.trim() || 'Espoo',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save account profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#060e1f]/65 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 id="auth-modal-title" className="text-lg font-semibold font-display text-slate-900">
            {needsProfileSetup ? 'Complete Your SpareLink Profile' : 'Sign in to SpareLink'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!needsProfileSetup ? (
            <>
              <p className="text-sm text-slate-600 leading-relaxed">
                Sign in with your Google account to submit urgent factory requests, register as a supplier, update live Firestore inventory, and track fulfillment.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleSignIn}
                className="w-full py-2.5 px-4 bg-[#2563eb] text-white text-sm font-medium rounded-lg hover:bg-[#1d4ed8] disabled:opacity-60 transition-colors"
              >
                {busy ? 'Opening Google Sign-In...' : 'Continue with Google'}
              </button>
              <p className="text-xs text-slate-500 text-center">
                Authenticated via Firebase Authentication.
              </p>
            </>
          ) : (
            <form onSubmit={handleSetup} className="space-y-4">
              <p className="text-xs text-slate-600">
                Signed in as <strong className="text-slate-900">{firebaseUser?.email}</strong>.
                {isBootstrappedAdmin
                  ? ' This email is configured as a SpareLink Administrator with access to all dashboards.'
                  : ' Choose your primary account role below.'}
              </p>

              {!isBootstrappedAdmin && (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRole('factory')}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      role === 'factory'
                        ? 'border-[#2563eb] bg-blue-50 text-slate-900'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <Factory className="w-4 h-4 text-[#2563eb] mb-1.5" />
                    <div className="text-sm font-semibold">Factory</div>
                    <div className="text-xs text-slate-500 mt-0.5">Search &amp; request parts</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('supplier')}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      role === 'supplier'
                        ? 'border-[#2563eb] bg-blue-50 text-slate-900'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <Package className="w-4 h-4 text-[#2563eb] mb-1.5" />
                    <div className="text-sm font-semibold">Supplier</div>
                    <div className="text-xs text-slate-500 mt-0.5">List &amp; fulfill stock</div>
                  </button>
                </div>
              )}

              <div>
                <label htmlFor="setup-company" className="block text-xs font-medium text-slate-700 mb-1">
                  Company / Plant Name
                </label>
                <input
                  id="setup-company"
                  type="text"
                  required
                  maxLength={120}
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Otaniemi Precision Plant"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label htmlFor="setup-city" className="block text-xs font-medium text-slate-700 mb-1">
                  City
                </label>
                <input
                  id="setup-city"
                  type="text"
                  required
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 bg-[#2563eb] text-white text-sm font-medium rounded-lg hover:bg-[#1d4ed8] disabled:opacity-60 transition-colors"
              >
                {busy ? 'Saving Profile...' : 'Enter Workspace'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
