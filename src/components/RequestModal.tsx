import React, { useState } from 'react';
import { X, AlertCircle, Send } from 'lucide-react';
import { RequestUrgency, SparePart } from '../types/sparelink';
import { formatCurrency } from '../utils/matching';

interface Props {
  part: SparePart;
  isSignedIn: boolean;
  defaultFactoryName: string;
  onClose: () => void;
  onRequireSignIn: () => void;
  onSubmit: (payload: {
    part: SparePart;
    quantity: number;
    urgency: RequestUrgency;
    factoryName: string;
    notes: string;
  }) => Promise<void>;
}

export function RequestModal({
  part,
  isSignedIn,
  defaultFactoryName,
  onClose,
  onRequireSignIn,
  onSubmit,
}: Props) {
  const [quantity, setQuantity] = useState(1);
  const [urgency, setUrgency] = useState<RequestUrgency>('urgent');
  const [factoryName, setFactoryName] = useState(defaultFactoryName || 'My Manufacturing Plant');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const estimatedTotal = quantity * part.unitPrice;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000) {
      setError('Enter a valid whole-number quantity between 1 and 10,000.');
      return;
    }

    if (factoryName.trim().length < 2) {
      setError('Enter your factory or facility name.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        part,
        quantity,
        urgency,
        factoryName: factoryName.trim(),
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit spare-part request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#060e1f]/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="request-modal-title" className="text-lg font-semibold font-display text-slate-900">
              Submit Urgent Part Request
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {part.partNumber} · {part.supplierName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close request dialog"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="p-3.5 bg-[#f4f7fb] border border-slate-200 rounded-lg text-sm">
            <div className="font-medium text-slate-900">{part.name}</div>
            <div className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-x-2 tabular-nums">
              <span>{formatCurrency(part.unitPrice)} / unit</span>
              <span aria-hidden="true">·</span>
              <span>{part.stockQty} in stock</span>
              <span aria-hidden="true">·</span>
              <span>{part.leadTimeHours} h dispatch</span>
              {part.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Demo data</span>
                </>
              )}
            </div>
          </div>

          {!isSignedIn && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Sign in with Google to save this request to Firestore and track supplier approval in real time.
              </span>
            </div>
          )}

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="req-qty" className="block text-xs font-medium text-slate-700 mb-1.5">
                Quantity Required
              </label>
              <input
                id="req-qty"
                type="number"
                min={1}
                max={10000}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums focus:border-[#2563eb]"
                required
              />
            </div>

            <div>
              <label htmlFor="req-urgency" className="block text-xs font-medium text-slate-700 mb-1.5">
                Urgency Priority
              </label>
              <select
                id="req-urgency"
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as RequestUrgency)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:border-[#2563eb]"
              >
                <option value="critical">Critical — Line Down</option>
                <option value="urgent">Urgent — Same Day</option>
                <option value="standard">Standard — Planned Maintenance</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="req-factory" className="block text-xs font-medium text-slate-700 mb-1.5">
              Factory / Facility Name
            </label>
            <input
              id="req-factory"
              type="text"
              maxLength={120}
              value={factoryName}
              onChange={(e) => setFactoryName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-[#2563eb]"
              required
            />
          </div>

          <div>
            <label htmlFor="req-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
              Machine / Delivery Notes
            </label>
            <textarea
              id="req-notes"
              rows={3}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Specify production line, courier pickup window, or spec confirmation checks..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-[#2563eb] resize-none"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">Estimated Subtotal</div>
              <div className="text-base font-semibold font-mono text-slate-900 tabular-nums">
                {formatCurrency(estimatedTotal)}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#2563eb] rounded-lg hover:bg-[#1d4ed8] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                {isSignedIn ? (submitting ? 'Submitting...' : 'Submit Request') : 'Sign In to Submit'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
