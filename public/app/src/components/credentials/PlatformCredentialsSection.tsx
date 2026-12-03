import React, { useState } from 'react';
import {
  AlertCircle,
  Globe,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldOff,
} from 'lucide-react';
import { useNotification } from '../../context/NotificationContext';
import { platformService } from '../../services/agentService';
import type { Platform, PlatformCredential } from '../../types/agent';
import { formatUtcDateTime } from '../../utils/formatting';
import { CopyButton } from '../common/CopyButton';
import { maskSecretValue, SecretRevealRow } from '../common/SecretControls';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { TextField } from '../ui/TextField';

interface PlatformCredentialsSectionProps {
  platforms: Platform[];
  loading: boolean;
  error: string;
  onRefresh: () => Promise<void>;
}

export const PlatformCredentialsSection: React.FC<PlatformCredentialsSectionProps> = ({
  platforms,
  loading,
  error,
  onRefresh,
}) => {
  const { showToast, showConfirm } = useNotification();
  const [rotatingPlatformId, setRotatingPlatformId] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [platformName, setPlatformName] = useState('');
  const [slug, setSlug] = useState('');
  const [domain, setDomain] = useState('');
  const [description, setDescription] = useState('');
  const [audiences, setAudiences] = useState('');
  const [selectedScopes, setSelectedScopes] = useState(['challenges:create', 'challenges:verify']);
  const [oneTimeSecret, setOneTimeSecret] = useState<{
    platformName: string;
    credential: PlatformCredential;
  } | null>(null);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreating(true);
    setCreateError('');
    try {
      const result = await platformService.create({
        name: platformName.trim(),
        slug: slug.trim().toLowerCase(),
        domain: domain.trim() || undefined,
        description: description.trim() || undefined,
        allowedAudiences: audiences.split(',').map((item) => item.trim()).filter(Boolean),
        scopes: selectedScopes,
      });
      setOneTimeSecret({ platformName: result.platform.name, credential: result.credential });
      setPlatformName('');
      setSlug('');
      setDomain('');
      setDescription('');
      setAudiences('');
      setRegisterOpen(false);
      await onRefresh();
      showToast('Platform registered. Copy its secret now.', 'success');
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to register this platform.');
    } finally {
      setCreating(false);
    }
  };

  const toggleScope = (scope: string) => {
    setSelectedScopes((current) =>
      current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope]
    );
  };

  const handleRotate = async (platform: Platform, scopes?: string[]) => {
    const confirmed = await showConfirm({
      title: `Rotate credential for ${platform.name}?`,
      message: 'Existing active credentials for this platform will be deactivated and a new secret will be issued once.',
      confirmLabel: 'Rotate secret',
      variant: 'danger',
    });
    if (!confirmed) return;

    setRotatingPlatformId(platform.id);
    try {
      const cred = await platformService.rotateCredential(platform.id, scopes);
      setOneTimeSecret({ platformName: platform.name, credential: cred });
      await onRefresh();
      showToast('Platform credential rotated. Copy the new secret now.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to rotate platform credential.', 'error');
    } finally {
      setRotatingPlatformId(null);
    }
  };

  const handleRevokeCredential = async (platform: Platform, credential: PlatformCredential) => {
    const confirmed = await showConfirm({
      title: 'Revoke platform credential?',
      message: `Client ID ${credential.clientId} for ${platform.name} will stop working immediately.`,
      confirmLabel: 'Revoke credential',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      await platformService.revokeCredential(platform.id, credential.id);
      await onRefresh();
      showToast('Platform credential revoked.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to revoke platform credential.', 'error');
    }
  };

  const handleRevokePlatform = async (platform: Platform) => {
    const confirmed = await showConfirm({
      title: 'Revoke platform?',
      message: `${platform.name} will no longer be able to create or verify authentication requests.`,
      confirmLabel: 'Revoke platform',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      await platformService.revoke(platform.id);
      await onRefresh();
      showToast('Platform revoked.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to revoke platform.', 'error');
    }
  };

  return (
    <section
      aria-labelledby="platform-credentials-heading"
      className="rounded-xl border border-base-200 bg-white dark:border-base-800 dark:bg-base-900 overflow-hidden"
    >
      <div className="px-6 py-5 border-b border-base-200 dark:border-base-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-descript-600 dark:text-descript-400" />
            <h2 id="platform-credentials-heading" className="text-base font-semibold text-base-950 dark:text-white">
              Platform Credentials
            </h2>
          </div>
          <p className="text-xs text-base-500 dark:text-base-400 mt-1">
            Server-to-server `client_id` and `client_secret` credentials used by relying platforms to issue and verify challenges.
          </p>
        </div>
        <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => {
          setCreateError('');
          setRegisterOpen(true);
        }}>
          Register platform
        </Button>
      </div>

      <div className="p-6 space-y-4">
        {oneTimeSecret && (
          <div
            role="status"
            className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-4 w-4 text-amber-700 dark:text-amber-300 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                    New secret for {oneTimeSecret.platformName}
                  </p>
                  <p className="text-xs text-amber-800 dark:text-amber-200/90 mt-0.5">
                    Store both Client ID and Client Secret in your backend secret manager. The secret cannot be retrieved later.
                  </p>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setOneTimeSecret(null)}>
                Dismiss
              </Button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-base-950 px-3 py-2">
                <span className="font-mono text-base-900 dark:text-base-100">
                  Client ID: {oneTimeSecret.credential.clientId}
                </span>
                <CopyButton text={oneTimeSecret.credential.clientId} label="Copy Client ID" />
              </div>
              {oneTimeSecret.credential.clientSecret && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-base-950 px-3 py-2">
                  <SecretRevealRow
                    value={oneTimeSecret.credential.clientSecret}
                    maskedValue={maskSecretValue(oneTimeSecret.credential.clientSecret, 12, 4)}
                    copyLabel="Copy Secret"
                    copiedMessage="Platform client secret copied"
                    codeClassName="bg-transparent dark:bg-transparent px-0 py-0 text-xs"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading && platforms.length === 0 ? (
          <div className="py-10 text-center text-sm text-base-500 dark:text-base-400">
            Loading platform credentials…
          </div>
        ) : platforms.length === 0 ? (
          <div className="rounded-xl border border-dashed border-base-300 dark:border-base-700 py-10 px-6 text-center">
            <Globe className="h-6 w-6 mx-auto text-base-400 mb-2" />
            <p className="text-sm font-medium text-base-900 dark:text-base-100">No platforms registered</p>
            <p className="text-xs text-base-500 dark:text-base-400 mt-1 mb-4">
              Register a relying platform to receive a `client_id` and `client_secret` for agent authentication.
            </p>
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => {
              setCreateError('');
              setRegisterOpen(true);
            }}>
              Register platform
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {platforms.map((platform) => (
              <div
                key={platform.id}
                className="rounded-xl border border-base-200 dark:border-base-800 overflow-hidden"
              >
                <div className="px-4 py-3 bg-base-50/70 dark:bg-base-950/50 border-b border-base-200 dark:border-base-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-base-950 dark:text-white">
                        {platform.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                          platform.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        }`}
                      >
                        {platform.status}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-base-500 dark:text-base-400">
                      {platform.slug}
                      {platform.domain ? ` · ${platform.domain}` : ''}
                      {platform.allowedAudiences.length > 0
                        ? ` · audiences: ${platform.allowedAudiences.join(', ')}`
                        : ''}
                    </p>
                  </div>
                  {platform.status === 'active' && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        loading={rotatingPlatformId === platform.id}
                        icon={<RotateCcw className="h-3.5 w-3.5" />}
                        onClick={() => void handleRotate(platform)}
                      >
                        Rotate Secret
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        icon={<ShieldOff className="h-3.5 w-3.5" />}
                        onClick={() => void handleRevokePlatform(platform)}
                      >
                        Revoke platform
                      </Button>
                    </div>
                  )}
                </div>

                <div className="divide-y divide-base-200 dark:divide-base-800">
                  {platform.credentials.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-base-500">No credentials attached.</div>
                  ) : (
                    platform.credentials.map((cred) => (
                      <div
                        key={cred.id}
                        className="px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="font-mono text-xs text-base-900 dark:text-base-100">
                              {cred.clientId}
                            </code>
                            <CopyButton text={cred.clientId} label="Copy Client ID" />
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                                cred.status === 'active'
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                              }`}
                            >
                              {cred.status}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-base-500 dark:text-base-400">
                            <span>Secret prefix:</span>
                            <SecretRevealRow
                              value={cred.secretPrefix}
                              maskedValue={`${cred.secretPrefix.slice(0, 8)}••••••••`}
                              copyLabel="Copy Prefix"
                              copiedMessage="Secret prefix copied"
                            />
                            <span>· Scopes: {cred.scopes.join(', ') || 'None'}</span>
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-base-500 dark:text-base-400">
                            <span>Created: {formatUtcDateTime(cred.createdAt)}</span>
                            {cred.lastUsedAt && <span>Last used: {formatUtcDateTime(cred.lastUsedAt)}</span>}
                            {cred.revokedAt && <span>Revoked: {formatUtcDateTime(cred.revokedAt)}</span>}
                          </div>
                        </div>

                        {cred.status === 'active' && platform.status === 'active' && (
                          <Button
                            variant="danger"
                            size="sm"
                            icon={<ShieldOff className="h-3.5 w-3.5" />}
                            onClick={() => void handleRevokeCredential(platform, cred)}
                          >
                            Revoke
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        isOpen={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Register a platform"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setRegisterOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="credential-platform-registration"
              loading={creating}
              disabled={!platformName.trim() || !slug.trim() || selectedScopes.length === 0}
              icon={<Plus className="h-4 w-4" />}
            >
              Register platform
            </Button>
          </>
        }
      >
        <form id="credential-platform-registration" onSubmit={(event) => void handleCreate(event)} className="space-y-4">
          <TextField label="Platform name" value={platformName} onChange={(event) => setPlatformName(event.target.value)} placeholder="Northstar Banking" required />
          <TextField label="Unique slug" value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="northstar-banking" required />
          <TextField label="Domain (optional)" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="bank.example.com" />
          <TextField
            label="Allowed audiences (optional)"
            value={audiences}
            onChange={(event) => setAudiences(event.target.value)}
            placeholder="northstar, bank.example.com"
            hint="Comma-separated. When blank, the platform slug and domain are accepted."
          />
          <TextField label="Description (optional)" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Production relying service" />
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-base-700 dark:text-base-200">Platform permissions</legend>
            {['challenges:create', 'challenges:verify'].map((scope) => (
              <label key={scope} className="flex items-start gap-3 rounded-lg border border-base-200 dark:border-base-700 px-3 py-2.5 text-xs text-base-700 dark:text-base-200 cursor-pointer">
                <input type="checkbox" checked={selectedScopes.includes(scope)} onChange={() => toggleScope(scope)} className="mt-0.5 accent-descript-600" />
                <span>
                  <span className="block font-mono font-medium">{scope}</span>
                  <span className="mt-0.5 block text-base-500 dark:text-base-400">
                    {scope === 'challenges:create'
                      ? 'Create authentication requests for agents.'
                      : 'Verify signed agent authentication proofs.'}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <p className="text-xs text-base-500 dark:text-base-400">
            The client secret appears once after registration. Save it in your server-side secret manager.
          </p>
          {createError && (
            <div role="alert" className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              {createError}
            </div>
          )}
        </form>
      </Modal>
    </section>
  );
};
