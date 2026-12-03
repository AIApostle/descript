import React, { useState } from 'react';
import {
  AlertCircle,
  Eye,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldOff,
} from 'lucide-react';
import { useNotification } from '../../context/NotificationContext';
import { apiKeyService } from '../../services/agentService';
import type { ApiKey, ApiKeyCreateResponse } from '../../types/agent';
import { formatRelativeTime, formatUtcDateTime } from '../../utils/formatting';
import { CopyButton } from '../common/CopyButton';
import { maskSecretValue, SecretRevealRow } from '../common/SecretControls';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { TextField } from '../ui/TextField';

const AVAILABLE_API_KEY_SCOPES = ['agents:read', 'agents:write', 'verify'] as const;
const API_KEY_SCOPE_DESCRIPTIONS: Record<(typeof AVAILABLE_API_KEY_SCOPES)[number], string> = {
  'agents:read': 'Read agent profiles and registered public keys.',
  'agents:write': 'Create agents and update their profiles or keys.',
  verify: 'Verify signed agent identity data.',
};

interface DeveloperApiKeysSectionProps {
  apiKeys: ApiKey[];
  loading: boolean;
  error: string;
  onRefresh: () => Promise<void>;
}

function getApiKeyStatus(key: ApiKey): 'Active' | 'Revoked' | 'Expired' {
  if (key.revokedAt) return 'Revoked';
  if (key.expiresAt && new Date(key.expiresAt).getTime() <= Date.now()) return 'Expired';
  return 'Active';
}

function getApiKeyEnvironment(keyPrefix: string): 'Test' | 'Live' {
  return keyPrefix.startsWith('dsc_test_') || keyPrefix.startsWith('dsk_test_') ? 'Test' : 'Live';
}

function maskKeyPrefix(keyPrefix: string): string {
  const cleaned = keyPrefix.trim();
  const match = /^(ds[ck]_(?:live|test)_)(.*)$/.exec(cleaned);
  if (match) {
    const tail = match[2].slice(-4);
    return `${match[1]}••••••••${tail}`;
  }
  if (cleaned.length <= 8) return `${cleaned}••••••••`;
  return `${cleaned.slice(0, 9)}••••••••${cleaned.slice(-4)}`;
}

export const DeveloperApiKeysSection: React.FC<DeveloperApiKeysSectionProps> = ({
  apiKeys,
  loading,
  error,
  onRefresh,
}) => {
  const { showToast, showConfirm } = useNotification();
  const [createOpen, setCreateOpen] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<string[]>([...AVAILABLE_API_KEY_SCOPES]);
  const [creating, setCreating] = useState(false);
  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [oneTimeKey, setOneTimeKey] = useState<ApiKeyCreateResponse | null>(null);
  const [metadataTarget, setMetadataTarget] = useState<ApiKey | null>(null);

  const toggleScope = (scope: string) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((item) => item !== scope) : [...prev, scope]
    );
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!keyName.trim() || selectedScopes.length === 0) return;
    setCreating(true);
    try {
      const created = await apiKeyService.create(keyName.trim(), selectedScopes);
      setOneTimeKey(created);
      setKeyName('');
      setSelectedScopes([...AVAILABLE_API_KEY_SCOPES]);
      setCreateOpen(false);
      await onRefresh();
      showToast('Developer API key created. Copy the secret now.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create API key.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleRotate = async (key: ApiKey) => {
    const confirmed = await showConfirm({
      title: 'Rotate developer API key?',
      message: `This will issue a replacement key with the same scopes and immediately revoke "${key.name}".`,
      confirmLabel: 'Rotate key',
      variant: 'danger',
    });
    if (!confirmed) return;

    setRotatingId(key.id);
    try {
      const replacementName = key.name.endsWith(' (rotated)') ? key.name : `${key.name} (rotated)`;
      const replacement = await apiKeyService.create(
        replacementName.slice(0, 128),
        key.scopes.length > 0 ? key.scopes : [...AVAILABLE_API_KEY_SCOPES]
      );
      setOneTimeKey(replacement);
      try {
        await apiKeyService.revoke(key.id);
        showToast('Replacement key created and previous key revoked. Copy the new secret now.', 'success');
      } catch {
        showToast(
          'Replacement key created, but the previous key could not be revoked automatically. Revoke it manually below.',
          'warning'
        );
      }
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to rotate API key.', 'error');
    } finally {
      setRotatingId(null);
    }
  };

  const handleRevoke = async (key: ApiKey) => {
    const confirmed = await showConfirm({
      title: 'Revoke developer API key?',
      message: `Requests authenticating with "${key.name}" (${key.keyPrefix}…) will immediately fail.`,
      confirmLabel: 'Revoke key',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      await apiKeyService.revoke(key.id);
      await onRefresh();
      showToast('API key revoked.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to revoke API key.', 'error');
    }
  };

  return (
    <section
      aria-labelledby="developer-api-keys-heading"
      className="rounded-xl border border-base-200 bg-white dark:border-base-800 dark:bg-base-900 overflow-hidden"
    >
      <div className="px-6 py-5 border-b border-base-200 dark:border-base-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-descript-600 dark:text-descript-400" />
            <h2 id="developer-api-keys-heading" className="text-base font-semibold text-base-950 dark:text-white">
              Developer API Keys
            </h2>
          </div>
          <p className="text-xs text-base-500 dark:text-base-400 mt-1">
            Authenticate server-side scripts and the Descript Python SDK against your workspace.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void onRefresh()}>
            Refresh
          </Button>
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            Create API key
          </Button>
        </div>
      </div>

      <div className="p-6 space-y-4">
        {oneTimeKey && (
          <div
            role="status"
            className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-4 w-4 text-amber-700 dark:text-amber-300 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                    Copy your API key secret now
                  </p>
                  <p className="text-xs text-amber-800 dark:text-amber-200/90 mt-0.5">
                    For security, Descript hashes this secret and will never display it again after you leave or dismiss this banner.
                  </p>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setOneTimeKey(null)}>
                Dismiss
              </Button>
            </div>
            <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-base-950 px-3 py-2">
              <SecretRevealRow
                value={oneTimeKey.secret}
                maskedValue={maskSecretValue(oneTimeKey.secret, 12, 4)}
                copyLabel="Copy secret"
                copiedMessage="API key secret copied"
                codeClassName="bg-transparent dark:bg-transparent px-0 py-0 text-xs"
              />
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading && apiKeys.length === 0 ? (
          <div className="py-10 text-center text-sm text-base-500 dark:text-base-400">
            Loading developer API keys…
          </div>
        ) : apiKeys.length === 0 ? (
          <div className="rounded-xl border border-dashed border-base-300 dark:border-base-700 py-10 px-6 text-center">
            <KeyRound className="h-6 w-6 mx-auto text-base-400 mb-2" />
            <p className="text-sm font-medium text-base-900 dark:text-base-100">No developer API keys created</p>
            <p className="text-xs text-base-500 dark:text-base-400 mt-1">
              Create an API key to manage agents, residences, and platforms programmatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-base-200 dark:divide-base-800 rounded-xl border border-base-200 dark:border-base-800">
            {apiKeys.map((key) => {
              const status = getApiKeyStatus(key);
              const environment = getApiKeyEnvironment(key.keyPrefix);
              const isActive = status === 'Active';
              return (
                <div
                  key={key.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-base-950 dark:text-white">{key.name}</span>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          isActive
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        }`}
                      >
                        {status}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-base-100 dark:bg-base-800 px-2 py-0.5 text-[11px] font-medium text-base-700 dark:text-base-300">
                        {environment}
                      </span>
                    </div>

                    <SecretRevealRow
                      value={key.keyPrefix}
                      maskedValue={maskKeyPrefix(key.keyPrefix)}
                      copyLabel="Copy prefix"
                      copiedMessage="Key prefix copied"
                    />

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(key.scopes.length > 0 ? key.scopes : ['default']).map((scope) => (
                        <span
                          key={scope}
                          className="rounded border border-base-200 dark:border-base-700 bg-base-50 dark:bg-base-950 px-2 py-0.5 font-mono text-[11px] text-base-600 dark:text-base-300"
                        >
                          {scope}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-base-500 dark:text-base-400">
                      <span>Created {formatRelativeTime(key.createdAt)} ({formatUtcDateTime(key.createdAt)})</span>
                      <span>Last used: {key.lastUsedAt ? formatUtcDateTime(key.lastUsedAt) : 'Never'}</span>
                      {key.expiresAt && <span>Expires: {formatUtcDateTime(key.expiresAt)}</span>}
                      {key.revokedAt && <span>Revoked: {formatUtcDateTime(key.revokedAt)}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<Eye className="h-3.5 w-3.5" />}
                      onClick={() => setMetadataTarget(key)}
                    >
                      Metadata
                    </Button>
                    {isActive && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          loading={rotatingId === key.id}
                          icon={<RotateCcw className="h-3.5 w-3.5" />}
                          onClick={() => void handleRotate(key)}
                        >
                          Rotate
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          icon={<ShieldOff className="h-3.5 w-3.5" />}
                          onClick={() => void handleRevoke(key)}
                        >
                          Revoke
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Developer API Key"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={creating}
              disabled={!keyName.trim() || selectedScopes.length === 0}
              onClick={(e) => void handleCreate(e)}
            >
              Create Key
            </Button>
          </>
        }
      >
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <TextField
            label="Key Name"
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            placeholder="e.g. Production Agent Worker"
            hint="Use a descriptive label identifying the backend service or CI environment."
            required
          />

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-base-700 dark:text-base-200">
              Permissions
            </legend>
            <div className="space-y-2">
              {AVAILABLE_API_KEY_SCOPES.map((scope) => (
                <label
                  key={scope}
                  className="flex items-start gap-3 rounded-lg border border-base-200 dark:border-base-700 px-3 py-2.5 text-xs text-base-700 dark:text-base-200 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedScopes.includes(scope)}
                    onChange={() => toggleScope(scope)}
                    className="mt-0.5 accent-descript-600"
                  />
                  <span>
                    <span className="block font-mono font-medium">{scope}</span>
                    <span className="mt-0.5 block text-base-500 dark:text-base-400">{API_KEY_SCOPE_DESCRIPTIONS[scope]}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            These permissions are saved with the key, but are not yet enforced by the API. They do not currently restrict what the key can access.
          </p>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(metadataTarget)}
        onClose={() => setMetadataTarget(null)}
        title={metadataTarget ? `API Key Metadata: ${metadataTarget.name}` : 'API Key Metadata'}
        footer={
          <Button variant="outline" onClick={() => setMetadataTarget(null)}>
            Close
          </Button>
        }
      >
        {metadataTarget && (
          <dl className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-3 py-2 border-b border-base-200 dark:border-base-800">
              <dt className="text-base-500 dark:text-base-400">Key ID</dt>
              <dd className="font-mono text-base-900 dark:text-base-100">{metadataTarget.id}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2 border-b border-base-200 dark:border-base-800">
              <dt className="text-base-500 dark:text-base-400">Prefix</dt>
              <dd className="flex items-center gap-2 font-mono text-base-900 dark:text-base-100">
                <span>{maskKeyPrefix(metadataTarget.keyPrefix)}</span>
                <CopyButton text={metadataTarget.keyPrefix} label="Copy prefix" />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2 border-b border-base-200 dark:border-base-800">
              <dt className="text-base-500 dark:text-base-400">Environment</dt>
              <dd className="text-base-900 dark:text-base-100">{getApiKeyEnvironment(metadataTarget.keyPrefix)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2 border-b border-base-200 dark:border-base-800">
              <dt className="text-base-500 dark:text-base-400">Status</dt>
              <dd className="text-base-900 dark:text-base-100">{getApiKeyStatus(metadataTarget)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2 border-b border-base-200 dark:border-base-800">
              <dt className="text-base-500 dark:text-base-400">Scopes</dt>
              <dd className="font-mono text-base-900 dark:text-base-100">
                {metadataTarget.scopes.join(', ') || 'None'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2 border-b border-base-200 dark:border-base-800">
              <dt className="text-base-500 dark:text-base-400">Created</dt>
              <dd className="text-base-900 dark:text-base-100">{formatUtcDateTime(metadataTarget.createdAt)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2 border-b border-base-200 dark:border-base-800">
              <dt className="text-base-500 dark:text-base-400">Last Used</dt>
              <dd className="text-base-900 dark:text-base-100">
                {metadataTarget.lastUsedAt ? formatUtcDateTime(metadataTarget.lastUsedAt) : 'Never used'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="text-base-500 dark:text-base-400">Expiration</dt>
              <dd className="text-base-900 dark:text-base-100">
                {metadataTarget.expiresAt ? formatUtcDateTime(metadataTarget.expiresAt) : 'No expiration configured'}
              </dd>
            </div>
          </dl>
        )}
      </Modal>
    </section>
  );
};
