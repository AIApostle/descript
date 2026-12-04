import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Globe,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldOff,
  Webhook,
  XCircle,
} from 'lucide-react';
import { useNotification } from '../../context/NotificationContext';
import { platformService } from '../../services/agentService';
import { Link } from 'react-router-dom';
import { RENDER_ORIGIN } from '../../services/api';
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
  registerOpen: boolean;
  onRegisterOpenChange: (open: boolean) => void;
  registerInHeader?: boolean;
  directoryMode?: boolean;
}

export const PlatformCredentialsSection: React.FC<PlatformCredentialsSectionProps> = ({
  platforms,
  loading,
  error,
  onRefresh,
  registerOpen,
  onRegisterOpenChange,
  registerInHeader = false,
  directoryMode = false,
}) => {
  const { showToast, showConfirm } = useNotification();
  const [rotatingPlatformId, setRotatingPlatformId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [updatingCallback, setUpdatingCallback] = useState(false);
  const [testingWebhookId, setTestingWebhookId] = useState<string | null>(null);
  const [webhookTestResults, setWebhookTestResults] = useState<Record<string, 'delivered' | 'failed'>>({});
  const [callbackEditTarget, setCallbackEditTarget] = useState<Platform | null>(null);
  const [callbackDraft, setCallbackDraft] = useState('');
  const [createError, setCreateError] = useState('');
  const [platformName, setPlatformName] = useState('');
  const [slug, setSlug] = useState('');
  const [domain, setDomain] = useState('');
  const [callbackUrl, setCallbackUrl] = useState('');
  const [description, setDescription] = useState('');
  const [audiences, setAudiences] = useState('');
  const [selectedScopes, setSelectedScopes] = useState(['challenges:create', 'challenges:verify']);
  const [oneTimeSecret, setOneTimeSecret] = useState<{
    platformName: string;
    platformId: string;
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
        callbackUrl: callbackUrl.trim() || undefined,
        description: description.trim() || undefined,
        allowedAudiences: audiences.split(',').map((item) => item.trim()).filter(Boolean),
        scopes: selectedScopes,
      });
      setOneTimeSecret({ platformName: result.platform.name, platformId: result.platform.id, credential: result.credential });
      setPlatformName('');
      setSlug('');
      setDomain('');
      setCallbackUrl('');
      setDescription('');
      setAudiences('');
      try {
        await onRefresh();
      } catch (err) {
        showToast(
          `App registered, but the App list could not be updated. ${err instanceof Error ? err.message : 'Try reopening Apps.'}`,
          'error'
        );
      }
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to register this App.');
    } finally {
      setCreating(false);
    }
  };

  const toggleScope = (scope: string) => {
    setSelectedScopes((current) =>
      current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope]
    );
  };

  const closeRegistration = () => {
    setOneTimeSecret(null);
    setCreateError('');
    onRegisterOpenChange(false);
  };

  const handleRegistrationClose = () => {
    if (!oneTimeSecret) closeRegistration();
  };

  const handleRotate = async (platform: Platform, scopes?: string[]) => {
    const confirmed = await showConfirm({
      title: `Rotate credentials for ${platform.name}?`,
      message: 'Existing active credentials for this App will be deactivated and a new secret will be issued once.',
      confirmLabel: 'Rotate secret',
      variant: 'danger',
    });
    if (!confirmed) return;

    setRotatingPlatformId(platform.id);
    try {
      const cred = await platformService.rotateCredential(platform.id, scopes);
      setOneTimeSecret({ platformName: platform.name, platformId: platform.id, credential: cred });
      await onRefresh();
      showToast('App credential rotated. Copy the new secret now.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to rotate app credential.', 'error');
    } finally {
      setRotatingPlatformId(null);
    }
  };

  const handleRevokeCredential = async (platform: Platform, credential: PlatformCredential) => {
    const confirmed = await showConfirm({
      title: 'Revoke app credential?',
      message: `Client ID ${credential.clientId} for ${platform.name} will stop working immediately.`,
      confirmLabel: 'Revoke credential',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      await platformService.revokeCredential(platform.id, credential.id);
      await onRefresh();
      showToast('App credential revoked.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to revoke app credential.', 'error');
    }
  };

  const handleRevokePlatform = async (platform: Platform) => {
    const confirmed = await showConfirm({
      title: 'Revoke app?',
      message: `${platform.name} will no longer be able to create or verify authentication requests.`,
      confirmLabel: 'Revoke App',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      await platformService.revoke(platform.id);
      await onRefresh();
      showToast('App revoked.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to revoke app.', 'error');
    }
  };

  const handleUpdateCallback = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!callbackEditTarget) return;
    setUpdatingCallback(true);
    try {
      await platformService.update(callbackEditTarget.id, { callbackUrl: callbackDraft.trim() || null });
      await onRefresh();
      setCallbackEditTarget(null);
      showToast('App callback URL updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update the callback URL.', 'error');
    } finally {
      setUpdatingCallback(false);
    }
  };

  const handleTestWebhook = async (platform: Platform) => {
    setTestingWebhookId(platform.id);
    try {
      const result = await platformService.testWebhook(platform.id);
      setWebhookTestResults((current) => ({ ...current, [platform.id]: result.status }));
      if (result.status === 'delivered') showToast('Test event delivered to the App callback.', 'success');
      else showToast('The callback did not accept the test event. Check its logs and URL.', 'error');
    } catch (err) {
      setWebhookTestResults((current) => ({ ...current, [platform.id]: 'failed' }));
      showToast(err instanceof Error ? err.message : 'Unable to send the test event.', 'error');
    } finally {
      setTestingWebhookId(null);
    }
  };

  return (
    <section
      aria-labelledby="app-credentials-heading"
      className="rounded-xl border border-base-200 bg-white dark:border-base-800 dark:bg-base-900 overflow-hidden"
    >
      <div className="px-6 py-5 border-b border-base-200 dark:border-base-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-descript-600 dark:text-descript-400" />
          <h2 id="app-credentials-heading" className="text-base font-semibold text-base-950 dark:text-white">
              Apps
            </h2>
          </div>
          <p className="text-xs text-base-500 dark:text-base-400 mt-1">
            Each registered app gets credentials to request agent authentication and verify signed responses.
          </p>
        </div>
        {!registerInHeader && (
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => {
            setCreateError('');
            onRegisterOpenChange(true);
          }}>
            Register App
          </Button>
        )}
      </div>

      {!directoryMode && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-200 bg-base-50/60 px-6 py-3 text-xs dark:border-base-800 dark:bg-base-950/40">
        <div className="min-w-0">
          <span className="font-medium text-base-700 dark:text-base-200">Descript API</span>
          <code className="ml-2 break-all text-base-500 dark:text-base-400">{RENDER_ORIGIN}/api/v1</code>
        </div>
        <CopyButton text={`${RENDER_ORIGIN}/api/v1`} label="Copy API URL" />
      </div>}

      <div className="p-6 space-y-4">
        {error && (
          <div role="alert" className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading && platforms.length === 0 ? (
          <div className="py-10 text-center text-sm text-base-500 dark:text-base-400">
            Loading apps…
          </div>
        ) : platforms.length === 0 ? (
          <div className="rounded-xl border border-dashed border-base-300 dark:border-base-700 py-10 px-6 text-center">
            <Globe className="h-6 w-6 mx-auto text-base-400 mb-2" />
            <p className="text-sm font-medium text-base-900 dark:text-base-100">No apps registered</p>
            <p className="text-xs text-base-500 dark:text-base-400 mt-1 mb-4">
              Register an app to get its App ID, client credentials, and the Descript API URL.
            </p>
            {!registerInHeader && (
              <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => {
                setCreateError('');
                onRegisterOpenChange(true);
              }}>
                Register App
              </Button>
            )}
          </div>
        ) : directoryMode ? (
          <div className="divide-y divide-base-200 dark:divide-base-800">
            {platforms.map((platform) => (
              <Link
                key={platform.id}
                to={`/apps/${platform.id}`}
                className="group flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-lg px-4 py-4 transition-colors hover:bg-base-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-descript-500 dark:hover:bg-base-800/60"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-200"><Globe className="h-4 w-4" /></span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-base-950 dark:text-white">{platform.name}</span>
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium capitalize ${platform.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-300'}`}>{platform.status}</span>
                    </div>
                    <div className="mt-1 flex min-w-0 flex-wrap gap-x-2 text-xs text-base-500 dark:text-base-400">
                      <span>{platform.domain || platform.slug}</span>
                      <span>{platform.credentials.filter((credential) => credential.status === 'active').length} active keys</span>
                      <span>{platform.callbackUrl ? 'Webhook configured' : 'No webhook'}</span>
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-descript-600 group-hover:text-descript-700 dark:text-descript-300">Manage App <ArrowRight className="h-3.5 w-3.5" /></span>
              </Link>
            ))}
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
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-base-500 dark:text-base-400">
                      <span className="font-mono">App ID: {platform.id}</span>
                      <CopyButton text={platform.id} label="Copy App ID" />
                      <span className="font-mono">{platform.slug}
                      {platform.domain ? ` · ${platform.domain}` : ''}
                      {platform.allowedAudiences.length > 0
                        ? ` · audiences: ${platform.allowedAudiences.join(', ')}`
                        : ''}
                      </span>
                    </div>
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
                        Revoke App
                      </Button>
                    </div>
                  )}
                </div>

                <section className="border-b border-base-200 bg-white px-4 py-4 dark:border-base-800 dark:bg-base-900" aria-label={`${platform.name} webhook settings`}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-descript-50 text-descript-700 dark:bg-descript-950/60 dark:text-descript-300"><Webhook className="h-4 w-4" /></span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-base-900 dark:text-base-100">Webhook settings</h3>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${platform.callbackUrl ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-300'}`}>
                            {platform.callbackUrl ? 'Enabled' : 'Not configured'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-base-500 dark:text-base-400">Signed events sent to your App backend when an authentication request is created or verified.</p>
                      </div>
                    </div>
                    {platform.status === 'active' && (
                      <div className="flex flex-wrap gap-2">
                        <Button variant="outline" size="sm" onClick={() => {
                          setCallbackDraft(platform.callbackUrl || '');
                          setCallbackEditTarget(platform);
                        }}>
                          {platform.callbackUrl ? 'Edit endpoint' : 'Configure endpoint'}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Send className="h-3.5 w-3.5" />}
                          loading={testingWebhookId === platform.id}
                          disabled={!platform.callbackUrl}
                          onClick={() => void handleTestWebhook(platform)}
                        >
                          Send test event
                        </Button>
                      </div>
                    )}
                  </div>
                  <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(220px,.8fr)]">
                    <div className="min-w-0 rounded-lg border border-base-200 bg-base-50/70 px-3 py-3 dark:border-base-800 dark:bg-base-950/60">
                      <div className="text-[10px] font-medium uppercase tracking-wide text-base-400">Callback endpoint</div>
                      {platform.callbackUrl ? (
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <code className="min-w-0 break-all text-xs text-base-800 dark:text-base-200">{platform.callbackUrl}</code>
                          <CopyButton text={platform.callbackUrl} label="Copy endpoint" />
                        </div>
                      ) : <p className="mt-1 text-xs text-base-500">No callback URL configured.</p>}
                    </div>
                    <div className="rounded-lg border border-base-200 bg-base-50/70 px-3 py-3 dark:border-base-800 dark:bg-base-950/60">
                      <div className="text-[10px] font-medium uppercase tracking-wide text-base-400">Subscribed events</div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <code className="rounded bg-white px-2 py-1 text-[10px] text-base-700 dark:bg-base-900 dark:text-base-200">auth.request.created</code>
                        <code className="rounded bg-white px-2 py-1 text-[10px] text-base-700 dark:bg-base-900 dark:text-base-200">auth.verification.completed</code>
                      </div>
                    </div>
                  </div>
                  {webhookTestResults[platform.id] && (
                    <div className={`mt-3 flex items-center gap-2 text-xs ${webhookTestResults[platform.id] === 'delivered' ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`} role="status">
                      {webhookTestResults[platform.id] === 'delivered' ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                      {webhookTestResults[platform.id] === 'delivered' ? 'Test event received a successful response.' : 'Test event delivery failed. Check the endpoint response and server logs.'}
                    </div>
                  )}
                  <p className="mt-3 text-[11px] leading-relaxed text-base-500 dark:text-base-400">Verify the signature with the public key from <code>GET /api/v1/issuer</code>. Include timestamp freshness and webhook ID replay checks in your receiver.</p>
                </section>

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
        onClose={handleRegistrationClose}
        title={oneTimeSecret ? 'Save your App credentials' : 'Register an App'}
        size="lg"
        footer={
          oneTimeSecret ? (
            <Button onClick={closeRegistration}>Done</Button>
          ) : (
            <>
              <Button variant="outline" onClick={closeRegistration}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="credential-app-registration"
                loading={creating}
                disabled={!platformName.trim() || !slug.trim() || selectedScopes.length === 0}
                icon={<Plus className="h-4 w-4" />}
              >
                Register App
              </Button>
            </>
          )
        }
      >
        {oneTimeSecret ? (
          <div className="space-y-4">
            <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-700/70 dark:bg-amber-950/40">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
              <div>
                <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                  App registered: {oneTimeSecret.platformName}
                </p>
                <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-200/90">
                  Save the App ID, Client ID, and Client Secret in your backend. The secret cannot be retrieved later.
                </p>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-base-200 bg-white px-3 py-2 dark:border-base-800 dark:bg-base-950">
                <span className="font-mono text-base-900 dark:text-base-100">App ID: {oneTimeSecret.platformId}</span>
                <CopyButton text={oneTimeSecret.platformId} label="Copy App ID" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-base-200 bg-white px-3 py-2 dark:border-base-800 dark:bg-base-950">
                <span className="font-mono text-base-900 dark:text-base-100">Client ID: {oneTimeSecret.credential.clientId}</span>
                <CopyButton text={oneTimeSecret.credential.clientId} label="Copy Client ID" />
              </div>
              {oneTimeSecret.credential.clientSecret && (
                <div className="rounded-lg border border-base-200 bg-white px-3 py-2 dark:border-base-800 dark:bg-base-950">
                  <SecretRevealRow
                    value={oneTimeSecret.credential.clientSecret}
                    maskedValue={maskSecretValue(oneTimeSecret.credential.clientSecret, 12, 4)}
                    copyLabel="Copy Secret"
                    copiedMessage="App client secret copied"
                    codeClassName="bg-transparent dark:bg-transparent px-0 py-0 text-xs"
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          <form id="credential-app-registration" onSubmit={(event) => void handleCreate(event)} className="space-y-4">
            <TextField label="App name" value={platformName} onChange={(event) => setPlatformName(event.target.value)} placeholder="Northstar Banking" required />
            <TextField label="Unique slug" value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="northstar-banking" required />
            <TextField label="Domain (optional)" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="bank.example.com" />
            <TextField label="Callback URL (optional)" value={callbackUrl} onChange={(event) => setCallbackUrl(event.target.value)} placeholder="https://bank.example.com/descript/events" hint="Descript posts signed authentication request and verification events here. HTTPS is required outside local development." />
            <TextField
              label="Allowed audiences (optional)"
              value={audiences}
              onChange={(event) => setAudiences(event.target.value)}
              placeholder="northstar, bank.example.com"
              hint="Comma-separated. When blank, the app slug and domain are accepted."
            />
            <TextField label="Description (optional)" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Production relying service" />
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-base-700 dark:text-base-200">App permissions</legend>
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
        )}
      </Modal>

      <Modal
        isOpen={callbackEditTarget !== null}
        onClose={() => setCallbackEditTarget(null)}
        title={callbackEditTarget?.callbackUrl ? 'Update App callback' : 'Add App callback'}
        footer={(
          <>
            <Button variant="outline" onClick={() => setCallbackEditTarget(null)}>Cancel</Button>
            <Button type="submit" form="app-callback-form" loading={updatingCallback}>Save callback</Button>
          </>
        )}
      >
        <form id="app-callback-form" onSubmit={(event) => void handleUpdateCallback(event)} className="space-y-4">
          <TextField
            label="Callback URL"
            value={callbackDraft}
            onChange={(event) => setCallbackDraft(event.target.value)}
            placeholder="https://your-app.example/descript/events"
            hint="Descript posts signed authentication request and verification events here. Leave blank to disable callbacks."
          />
        </form>
      </Modal>
    </section>
  );
};
