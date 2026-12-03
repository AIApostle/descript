import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNotification } from '../../context/NotificationContext';
import { authenticationService } from '../../services/agentService';
import type { AuthenticationRequest, AuthenticationVerifyResult } from '../../types/agent';
import { buildCanonicalChallengePayloadV21, signChallengeV21 } from '../../utils/crypto';
import { CopyButton } from '../common/CopyButton';
import { SecretInput } from '../common/SecretControls';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

interface ChallengeTesterProps {
  agentId: string;
  onVerified?: () => Promise<void>;
}

export const ChallengeTester: React.FC<ChallengeTesterProps> = ({ agentId, onVerified }) => {
  const { showToast } = useNotification();
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [audience, setAudience] = useState('demobank');
  const [purpose, setPurpose] = useState('account_access');
  const [challenge, setChallenge] = useState<AuthenticationRequest | null>(null);
  const [privateKeyInput, setPrivateKeyInput] = useState('');
  const [showPrivateKey, setShowPrivateKey] = useState(false);
  const [signatureInput, setSignatureInput] = useState('');
  const [loadingChallenge, setLoadingChallenge] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<AuthenticationVerifyResult | null>(null);

  const handleIssueChallenge = async () => {
    if (!clientId.trim() || !clientSecret.trim()) {
      showToast('Enter a registered Platform Client ID and Client Secret first', 'warning');
      return;
    }
    setLoadingChallenge(true);
    setResult(null);
    setSignatureInput('');
    try {
      const chg = await authenticationService.createRequest(
        { clientId: clientId.trim(), clientSecret: clientSecret.trim() },
        {
          agentId,
          audience: audience.trim() || 'demobank',
          purpose: purpose.trim() || 'account_access',
        }
      );
      setChallenge(chg);
      showToast('Platform-bound v2.1 challenge delivered to agent Inbox', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create authentication request', 'error');
    } finally {
      setLoadingChallenge(false);
    }
  };

  const handleSignLocally = async () => {
    if (!challenge || !privateKeyInput.trim()) return;
    try {
      const sig = await signChallengeV21(privateKeyInput, challenge);
      setSignatureInput(sig);
      showToast('Signed canonical v2.1 challenge locally in browser (private key never sent)', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to sign with private key', 'error');
    }
  };

  const handleVerifyChallenge = async () => {
    if (!challenge || !signatureInput.trim() || !clientId.trim() || !clientSecret.trim()) return;
    setVerifying(true);
    try {
      const res = await authenticationService.verify(
        { clientId: clientId.trim(), clientSecret: clientSecret.trim() },
        {
          challengeId: challenge.challengeId,
          requestId: challenge.requestId,
          agentId,
          platformId: challenge.platformId,
          audience: challenge.audience,
          purpose: challenge.purpose,
          contextHash: challenge.contextHash ?? null,
          issuedAt: challenge.issuedAt,
          nonce: challenge.nonce,
          protocolVersion: challenge.protocolVersion,
          signature: signatureInput.trim(),
        }
      );
      setResult(res);
      if (res.verified && onVerified) {
        await onVerified();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verification request failed', 'error');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Card
      title="Platform Challenge-Response Authentication Lab (v2.1)"
      subtitle="Simulate how a registered platform authenticates this agent via /authentication/requests and /authentication/verify."
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="challenge-platform-client-id" className="block text-xs font-medium text-base-700 dark:text-base-300">
                Platform Client ID
              </label>
              {clientId && <CopyButton text={clientId} label="Copy ID" copiedMessage="Client ID copied" />}
            </div>
            <input
              id="challenge-platform-client-id"
              name="platform_client_id"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="dsc_plt_..."
              className="w-full px-3.5 py-2 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 font-mono text-xs text-base-900 dark:text-base-100 focus:border-descript-500 focus:ring-2 focus:ring-descript-500/20 outline-none transition-colors"
            />
          </div>
          <div>
            <label htmlFor="challenge-platform-client-secret" className="block text-xs font-medium text-base-700 dark:text-base-300 mb-1.5">
              Platform Client Secret (kept in memory only)
            </label>
            <SecretInput
              id="challenge-platform-client-secret"
              name="platform_client_secret"
              value={clientSecret}
              onValueChange={setClientSecret}
              placeholder="dsc_sec_..."
              copiedMessage="Platform client secret copied"
            />
          </div>
        </div>

        <p className="text-xs text-base-500 dark:text-base-400">
          Need platform credentials? Create or rotate a platform in{' '}
          <Link to="/platforms" className="text-descript-600 dark:text-descript-400 underline">
            Platforms
          </Link>
          .
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-base-700 dark:text-base-300 mb-1.5">
              Audience
            </label>
            <input
              type="text"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="demobank"
              className="w-full px-3.5 py-2 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 text-sm text-base-900 dark:text-base-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-base-700 dark:text-base-300 mb-1.5">
              Purpose
            </label>
            <input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="account_access"
              className="w-full px-3.5 py-2 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-950 text-sm text-base-900 dark:text-base-100"
            />
          </div>
          <Button
            loading={loadingChallenge}
            disabled={!clientId.trim() || !clientSecret.trim()}
            onClick={handleIssueChallenge}
            icon={<Sparkles className="h-4 w-4" />}
          >
            Create Auth Request
          </Button>
        </div>

        {challenge && (
          <div className="space-y-4 p-4 rounded-xl bg-base-50 dark:bg-base-950 border border-base-200 dark:border-base-800">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-base-500 dark:text-base-400">
                  Canonical v2.1 Challenge Payload ({challenge.platformName} · {challenge.requestId})
                </span>
                <CopyButton text={buildCanonicalChallengePayloadV21(challenge)} label="Copy Payload" />
              </div>
              <pre className="p-2.5 rounded-lg bg-white dark:bg-base-900 border border-base-200 dark:border-base-800 font-mono text-xs whitespace-pre-wrap break-all text-base-800 dark:text-base-200">
                {buildCanonicalChallengePayloadV21(challenge)}
              </pre>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="challenge-private-key" className="block text-xs font-medium text-base-600 dark:text-base-300">
                  Optional: Sign Locally in Browser with Saved Private Key (.pem or base64)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowPrivateKey((prev) => !prev)}
                    aria-label={showPrivateKey ? 'Hide private key' : 'Reveal private key'}
                    aria-pressed={showPrivateKey}
                    className="inline-flex items-center gap-1 rounded-md font-medium border border-base-200 dark:border-base-700 bg-white dark:bg-base-800 text-base-700 dark:text-base-200 hover:bg-base-50 dark:hover:bg-base-700 px-2 py-1 text-[11px] transition-colors"
                  >
                    {showPrivateKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{showPrivateKey ? 'Hide' : 'Show'}</span>
                  </button>
                  {privateKeyInput && (
                    <CopyButton text={privateKeyInput} label="Copy Key" copiedMessage="Private key copied" />
                  )}
                </div>
              </div>
              {showPrivateKey ? (
                <textarea
                  id="challenge-private-key"
                  rows={3}
                  value={privateKeyInput}
                  onChange={(e) => setPrivateKeyInput(e.target.value)}
                  placeholder="Paste private key PEM or base64 to sign v2.1 payload locally (stays in browser memory)"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full p-2.5 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-900 font-mono text-xs text-base-900 dark:text-base-100"
                />
              ) : (
                <input
                  id="challenge-private-key"
                  type="password"
                  value={privateKeyInput}
                  onChange={(e) => setPrivateKeyInput(e.target.value)}
                  placeholder="Paste private key PEM or base64 (masked — click Show to inspect)"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full px-3 py-2 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-900 font-mono text-xs text-base-900 dark:text-base-100"
                />
              )}
              <Button
                variant="outline"
                size="sm"
                disabled={!privateKeyInput.trim()}
                icon={<KeyRound className="h-3.5 w-3.5" />}
                onClick={handleSignLocally}
              >
                Sign v2.1 Challenge Locally
              </Button>
            </div>

            <div>
              <label className="block text-xs font-medium text-base-700 dark:text-base-300 mb-1.5">
                Signature (Base64 or Hex)
              </label>
              <textarea
                rows={2}
                value={signatureInput}
                onChange={(e) => setSignatureInput(e.target.value)}
                placeholder="Paste Ed25519 signature of the canonical payload..."
                className="w-full p-2.5 rounded-lg border border-base-300 dark:border-base-700 bg-white dark:bg-base-900 font-mono text-xs text-base-900 dark:text-base-100"
              />
            </div>

            <Button
              variant="primary"
              loading={verifying}
              disabled={!signatureInput.trim()}
              icon={<ShieldCheck className="h-4 w-4" />}
              onClick={handleVerifyChallenge}
            >
              Verify Proof
            </Button>
          </div>
        )}

        {result && (
          <div
            className={`p-4 rounded-xl border flex items-start gap-3 ${
              result.verified
                ? 'bg-identity-50 dark:bg-identity-950/50 border-identity-200 dark:border-identity-800'
                : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800'
            }`}
          >
            {result.verified ? (
              <CheckCircle2 className="h-5 w-5 text-identity-600 dark:text-identity-400 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            )}
            <div className="text-xs space-y-1">
              <div className="font-semibold text-sm text-base-900 dark:text-base-50">
                {result.verified ? 'Agent Authenticated Successfully' : 'Authentication Rejected'}
              </div>
              <div className="text-base-600 dark:text-base-300">
                {result.verified
                  ? `Matched active credential ${result.credentialId} (${result.fingerprint?.slice(0, 16)}...) for audience '${result.audience}'`
                  : result.reason}
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
};
