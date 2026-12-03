import React from 'react';
import { AlertCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import type { IssuerInfo } from '../../types/agent';
import { SecretRevealRow } from '../common/SecretControls';
import { Button } from '../ui/Button';

interface VerificationKeysSectionProps {
  issuer: IssuerInfo | null;
  loading: boolean;
  error: string;
  onRefresh: () => Promise<void>;
}

export const VerificationKeysSection: React.FC<VerificationKeysSectionProps> = ({
  issuer,
  loading,
  error,
  onRefresh,
}) => (
  <section
    aria-labelledby="verification-keys-heading"
    className="rounded-xl border border-base-200 bg-white dark:border-base-800 dark:bg-base-900 overflow-hidden"
  >
    <div className="px-6 py-5 border-b border-base-200 dark:border-base-800 flex flex-wrap items-center justify-between gap-4">
      <div>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-descript-600 dark:text-descript-400" />
          <h2 id="verification-keys-heading" className="text-base font-semibold text-base-950 dark:text-white">
            Descript Verification Key
          </h2>
        </div>
        <p className="text-xs text-base-500 dark:text-base-400 mt-1">
          Use this public key in your application to check that a signature was issued by Descript.
        </p>
      </div>
      <Button variant="outline" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void onRefresh()}>
        Refresh
      </Button>
    </div>

    <div className="p-6">
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !issuer ? (
        <div className="py-10 text-center text-sm text-base-500 dark:text-base-400">
          Loading Descript verification key…
        </div>
      ) : !issuer ? (
        <div className="rounded-xl border border-dashed border-base-300 dark:border-base-700 py-8 px-6 text-center text-xs text-base-500">
          No Descript verification key available.
        </div>
      ) : (
        <div className="rounded-xl border border-base-200 dark:border-base-800 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-base-950 dark:text-white">{issuer.issuer}</span>
            <span className="rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 px-2 py-0.5 text-[11px] font-medium">
              Active
            </span>
          </div>
          <div>
            <span className="mb-1 block text-xs font-medium text-base-500 dark:text-base-400">Public key</span>
            <SecretRevealRow
              value={issuer.publicKey}
              maskedValue="••••••••••••••••••••••••••••••••"
              copyLabel="Copy public key"
            />
          </div>
        </div>
      )}
    </div>
  </section>
);
