import { AlertTriangle, CheckCircle2, Info, ArrowRight } from 'lucide-react';
import { AiMatchResult, SparePart } from '../types/sparelink';
import { formatCurrency } from '../utils/matching';

interface Props {
  result: AiMatchResult;
  catalog: SparePart[];
  onRequestPart: (part: SparePart) => void;
}

const STATUS_META = {
  compatible_verified_specs: {
    label: 'Specs matched',
    className: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  conditional_check_required: {
    label: 'Conditional check required',
    className: 'text-amber-700',
    Icon: AlertTriangle,
  },
  insufficient_specs: {
    label: 'Insufficient specs to confirm',
    className: 'text-red-700',
    Icon: Info,
  },
} as const;

export function AiMatchPanel({ result, catalog, onRequestPart }: Props) {
  const findPart = (partId: string) => catalog.find((p) => p.id === partId);
  const extractedEntries = Object.entries(result.identifiedPart.extractedSpecs || {});

  return (
    <div className="space-y-6">
      {/* Identified Part Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <div>
            <div className="text-xs text-[#2563eb] font-medium mb-1">
              Gemini Technical Analysis
            </div>
            <h2 className="text-xl font-semibold font-display text-slate-900">
              {result.identifiedPart.likelyPartType}
            </h2>
          </div>
          <div className="text-xs text-slate-500 font-mono">
            Ref: {result.identifiedPart.inferredPartNumber || 'Not specified'} · Category:{' '}
            <span className="capitalize">{result.identifiedPart.category}</span>
          </div>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
          {result.identifiedPart.querySummary}
        </p>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 mb-2">
              Extracted Technical Specifications
            </h3>
            {extractedEntries.length > 0 ? (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {extractedEntries.map(([k, v]) => (
                  <div key={k} className="py-1 border-b border-slate-100">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="font-mono font-medium text-slate-900 mt-0.5">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-xs text-slate-500">
                No explicit dimensions or electrical ratings provided in the query.
              </p>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold text-amber-800 mb-2">
              Missing Specs Needed Before Ordering
            </h3>
            {result.identifiedPart.missingKeySpecs.length > 0 ? (
              <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                {result.identifiedPart.missingKeySpecs.map((spec) => (
                  <li key={spec}>{spec}</li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-emerald-700">
                Core dimensions and operating specifications appear stated. Still verify OEM datasheet tolerances.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Exact Matches */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h3 className="text-base font-semibold font-display text-slate-900">
            Exact Inventory Matches
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">
            {result.exactMatches.length} found
          </span>
        </div>

        {result.exactMatches.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No exact catalog matches confirmed for all stated specifications. Review conservative alternatives below.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {result.exactMatches.map((match) => {
              const part = findPart(match.partId);
              return (
                <li
                  key={match.partId}
                  className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                      <span className="font-mono font-medium text-slate-900">
                        {match.partNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{match.supplierName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 font-medium">Exact match</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{match.name}</div>
                    <p className="text-xs text-slate-600 max-w-2xl">{match.reason}</p>
                  </div>

                  {part && (
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(part.unitPrice)}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {part.stockQty} in stock · {part.leadTimeHours} h
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRequestPart(part)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2563eb] text-white text-xs font-medium rounded-lg hover:bg-[#1d4ed8] transition-colors whitespace-nowrap"
                      >
                        Request Part <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Compatible Alternatives */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h3 className="text-base font-semibold font-display text-slate-900">
            Suggested Alternatives &amp; Compatibility Notes
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">
            {result.alternatives.length} alternatives
          </span>
        </div>

        {result.alternatives.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No safe substitute parts identified in the current supplier catalog.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {result.alternatives.map((alt) => {
              const part = findPart(alt.partId);
              const meta = STATUS_META[alt.compatibilityStatus] || STATUS_META.insufficient_specs;
              const Icon = meta.Icon;

              return (
                <li key={alt.partId} className="px-6 py-5 space-y-2.5">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs">
                        <span className={`inline-flex items-center gap-1 font-medium ${meta.className}`}>
                          <Icon className="w-3.5 h-3.5" />
                          {meta.label}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="font-mono text-slate-900">{alt.partNumber}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="text-slate-500">{alt.supplierName}</span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900">{alt.name}</div>
                    </div>

                    {part && (
                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(part.unitPrice)}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {part.stockQty} in stock · {part.leadTimeHours} h
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRequestPart(part)}
                          className="px-3.5 py-2 border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                        >
                          Request Alternative
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed max-w-3xl">
                    <span className="font-semibold text-slate-900">Why it may fit: </span>
                    {alt.whyCompatible}
                  </p>

                  {alt.missingOrCriticalSpecs.length > 0 && (
                    <p className="text-xs text-amber-800 leading-relaxed max-w-3xl">
                      <span className="font-semibold">Verify before installing: </span>
                      {alt.missingOrCriticalSpecs.join(' · ')}
                    </p>
                  )}

                  {alt.caveats && (
                    <p className="text-xs text-slate-500 leading-relaxed max-w-3xl">
                      {alt.caveats}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Engineering Safety Notice */}
      <div className="px-5 py-3.5 bg-[#f4f7fb] border border-slate-200 rounded-xl text-xs text-slate-600 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <span>
          <strong className="text-slate-900">Engineering verification required: </strong>
          {result.safetyNotice}
        </span>
      </div>
    </div>
  );
}
