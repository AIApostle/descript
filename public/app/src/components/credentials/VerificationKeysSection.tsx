import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { verifyService } from '../../services/agentService';
import type { Bytecript, BytecriptVerifyResult, IssuerInfo } from '../../types/agent';
import { verifyBytecriptOffline } from '../../utils/crypto';
import { formatFingerprint } from '../../utils/formatting';
import { CopyButton } from '../common/CopyButton';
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
}) => {
  const [bytecriptJson, setBytecriptJson] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [parseError, setParseError] = useState('');
  const [verifyOutcome, setVerifyOutcome] = useState<{
    offlineValid: boolean;
    onlineResult: BytecriptVerifyResult | null;
  } | null>(null);

  const handleVerify = async () => {
    setParseError('');
    setVerifyOutcome(null);
    let parsed: Bytecript;
    try {
      parsed = JSON.parse(bytecriptJson) as Bytecript;
    } catch {
      setParseError('Enter valid JSON for a Bytecript credential document.');
      return;
    }

    setVerifying(true);
    try {
      const [offlineValid, onlineResult] = await Promise.all([
        verifyBytecriptOffline(parsed, issuer?.publicKey),
        verifyService.verifyBytecript(parsed as unknown as Record<string, unknown>, true).catch(() => null),
      ]);
      setVerifyOutcome({ offlineValid, onlineResult });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <section
      aria-labelledby="verification-keys-heading"
      className="rounded-xl border border-base-200 bg-white dark:border-base-800 dark:bg-base-900 overflow-hidden"
    >
      <div className="px-6 py-5 border-b border-base-200 dark:border-base-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-descript-600 dark:text-descript-400" />
            <h2 id="verification-keys-heading" className="text-base font-semibold text-base-950 dark:text-white">
              Descript Verification Keys
            </h2>
          </div>
          <p className="text-xs text-base-500 dark:text-base-400 mt-1">
            Public authority keys published by Descript (`/api/v1/issuer`) for verifying Bytecript seals offline or online.
          </p>
        </div>
        <Button variant="outline" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void onRefresh()}>
          Refresh
        </Button>
      </div>

      <div className="p-6 space-y-6">
        {error && (
          <div role="alert" className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading && !issuer ? (
          <div className="py-10 text-center text-sm text-base-500 dark:text-base-400">
            Loading Descript authority verification key…
          </div>
        ) : !issuer ? (
          <div className="rounded-xl border border-dashed border-base-300 dark:border-base-700 py-8 px-6 text-center text-xs text-base-500">
            No Descript verification keys available.
          </div>
        ) : (
          <div className="rounded-xl border border-base-200 dark:border-base-800 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-base-950 dark:text-white">{issuer.issuer}</span>
                <span className="rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 px-2 py-0.5 text-[11px] font-medium">
                  Active Authority Key
                </span>
                <span className="rounded bg-base-100 dark:bg-base-800 px-2 py-0.5 font-mono text-[11px] uppercase text-base-700 dark:text-base-300">
                  {issuer.algorithm}
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-base-500 dark:text-base-400">SHA-256 Fingerprint</span>
                <CopyButton text={issuer.fingerprint} label="Copy Fingerprint" />
              </div>
              <div className="rounded-lg border border-base-200 dark:border-base-800 bg-base-50 dark:bg-base-950 px-3 py-2 font-mono text-xs text-base-800 dark:text-base-200 break-all">
                {formatFingerprint(issuer.fingerprint)}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-base-500 dark:text-base-400">Base64 Public Key</span>
                  <CopyButton text={issuer.publicKey} label="Copy Base64" />
                </div>
                <pre className="rounded-lg border border-base-200 dark:border-base-800 bg-base-50 dark:bg-base-950 p-3 font-mono text-xs text-base-800 dark:text-base-200 break-all whitespace-pre-wrap">
                  {issuer.publicKey}
                </pre>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-base-500 dark:text-base-400">SPKI PEM Public Key</span>
                  <CopyButton text={issuer.publicKeyPem} label="Copy PEM" />
                </div>
                <pre className="rounded-lg border border-base-200 dark:border-base-800 bg-base-50 dark:bg-base-950 p-3 font-mono text-xs text-base-800 dark:text-base-200 break-all whitespace-pre-wrap">
                  {issuer.publicKeyPem}
                </pre>
              </div>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-base-200 dark:border-base-800 bg-base-50/50 dark:bg-base-950/40 p-4 space-y-3">
          <div>
            <h3 className="text-xs font-semibold text-base-900 dark:text-base-100">
              Verify a Bytecript Credential
            </h3>
            <p className="text-[11px] text-base-500 dark:text-base-400 mt-0.5">
              Validate a Bytecript JSON signature locally against Descript&apos;s public key and check live agent status via `POST /api/v1/verify/bytecript`.
            </p>
          </div>
          <textarea
            rows={4}
            value={bytecriptJson}
            onChange={(e) => setBytecriptJson(e.target.value)}
            placeholder='{"type":"Bytecript","agentId":"agent_...","signature":"..."}'
            className="w-full rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 p-3 font-mono text-xs text-base-900 dark:text-base-100"
          />
          {parseError && <p className="text-xs text-red-600 dark:text-red-400">{parseError}</p>}
          <Button
            variant="outline"
            size="sm"
            loading={verifying}
            disabled={!bytecriptJson.trim()}
            icon={<ShieldCheck className="h-3.5 w-3.5" />}
            onClick={() => void handleVerify()}
          >
            Verify Bytecript Signature
          </Button>

          {verifyOutcome && (
            <div className="rounded-lg border border-base-200 dark:border-base-800 bg-white dark:bg-base-900 p-3 text-xs space-y-1.5">
              <div className="flex items-center gap-2">
                {verifyOutcome.offlineValid ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-600" />
                )}
                <span>
                  Offline Ed25519 signature check:{' '}
                  <strong>{verifyOutcome.offlineValid ? 'Valid' : 'Invalid'}</strong>
                </span>
              </div>
              {verifyOutcome.onlineResult && (
                <div className="flex items-center gap-2">
                  {verifyOutcome.onlineResult.verified ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-600" />
                  )}
                  <span>
                    Live backend verification:{' '}
                    <strong>{verifyOutcome.onlineResult.verified ? 'Verified' : 'Rejected'}</strong>
                    {verifyOutcome.onlineResult.liveStatus
                      ? ` (agent status: ${verifyOutcome.onlineResult.liveStatus})`
                      : ''}
                    {verifyOutcome.onlineResult.reason ? ` — ${verifyOutcome.onlineResult.reason}` : ''}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
