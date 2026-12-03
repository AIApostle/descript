import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowLeft, CheckCircle2, CircleAlert, Globe, KeyRound, Link2, RotateCcw, ShieldOff, Webhook } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { CopyButton } from '../components/common/CopyButton';
import { SecretRevealRow, maskSecretValue } from '../components/common/SecretControls';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { useNotification } from '../context/NotificationContext';
import { platformService } from '../services/agentService';
import type { Platform, PlatformAuthenticationActivity, PlatformCredential } from '../types/agent';
import { formatRelativeTime, formatUtcDateTime } from '../utils/formatting';

type AppTab = 'overview' | 'agents' | 'credentials' | 'webhooks';

export default function AppProfilePage() {
  const { id = '' } = useParams<{ id: string }>();
  const { showToast, showConfirm } = useNotification();
  const [app, setApp] = useState<Platform | null>(null);
  const [activity, setActivity] = useState<PlatformAuthenticationActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<AppTab>('overview');
  const [callbackUrl, setCallbackUrl] = useState('');
  const [savingCallback, setSavingCallback] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [testResult, setTestResult] = useState<'delivered' | 'failed' | null>(null);
  const [rotating, setRotating] = useState(false);
  const [oneTimeCredential, setOneTimeCredential] = useState<PlatformCredential | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const [nextApp, nextActivity] = await Promise.all([
        platformService.get(id),
        platformService.getAuthenticationActivity(id),
      ]);
      setApp(nextApp);
      setCallbackUrl(nextApp.callbackUrl || '');
      setActivity(nextActivity);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load this App.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const verifiedAgents = useMemo(() => {
    const unique = new Map<string, PlatformAuthenticationActivity>();
    for (const event of activity) {
      if (event.status === 'verified' && !unique.has(event.agentId)) unique.set(event.agentId, event);
    }
    return [...unique.values()];
  }, [activity]);

  const handleSaveCallback = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!app) return;
    setSavingCallback(true);
    try {
      const updated = await platformService.update(app.id, { callbackUrl: callbackUrl.trim() || null });
      setApp(updated);
      setCallbackUrl(updated.callbackUrl || '');
      showToast('Webhook endpoint saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save the callback URL.', 'error');
    } finally {
      setSavingCallback(false);
    }
  };

  const handleTestWebhook = async () => {
    if (!app) return;
    setTestingWebhook(true);
    setTestResult(null);
    try {
      const result = await platformService.testWebhook(app.id);
      setTestResult(result.status);
      showToast(result.status === 'delivered' ? 'Test event delivered.' : 'The callback did not accept the test event.', result.status === 'delivered' ? 'success' : 'error');
    } catch (err) {
      setTestResult('failed');
      showToast(err instanceof Error ? err.message : 'Unable to send a test event.', 'error');
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleRotate = async () => {
    if (!app) return;
    const confirmed = await showConfirm({
      title: 'Rotate App secret?',
      message: 'The current active secret will stop working. Save the new secret immediately; it cannot be retrieved again.',
      confirmLabel: 'Rotate secret',
    });
    if (!confirmed) return;
    setRotating(true);
    try {
      const credential = await platformService.rotateCredential(app.id);
      setOneTimeCredential(credential);
      await load();
      showToast('App secret rotated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to rotate the App secret.', 'error');
    } finally {
      setRotating(false);
    }
  };

  const handleRevokeCredential = async (credential: PlatformCredential) => {
    if (!app) return;
    const confirmed = await showConfirm({ title: 'Revoke this credential?', message: `Requests using ${credential.clientId} will be rejected.`, confirmLabel: 'Revoke credential', variant: 'danger' });
    if (!confirmed) return;
    try {
      await platformService.revokeCredential(app.id, credential.id);
      await load();
      showToast('App credential revoked.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to revoke the credential.', 'error');
    }
  };

  const handleRevokeApp = async () => {
    if (!app) return;
    const confirmed = await showConfirm({ title: 'Revoke this App?', message: 'This App and its active credentials will no longer create or verify agent authentication requests.', confirmLabel: 'Revoke App', variant: 'danger' });
    if (!confirmed) return;
    try {
      setApp(await platformService.revoke(app.id));
      showToast('App revoked.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to revoke the App.', 'error');
    }
  };

  const tabs: Array<{ key: AppTab; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Overview', icon: <Globe className="h-3.5 w-3.5" /> },
    { key: 'agents', label: `Agents · ${verifiedAgents.length}`, icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
    { key: 'credentials', label: 'Credentials', icon: <KeyRound className="h-3.5 w-3.5" /> },
    { key: 'webhooks', label: 'Webhooks', icon: <Webhook className="h-3.5 w-3.5" /> },
  ];

  return (
    <DashboardLayout title={app?.name || 'App'} subtitle={app?.domain || app?.slug || (loading ? 'Loading App details…' : 'App details')}>
      <div className="space-y-5">
        <Link to="/apps" className="inline-flex items-center gap-2 text-xs font-medium text-base-500 hover:text-base-900 dark:hover:text-white"><ArrowLeft className="h-3.5 w-3.5" />All Apps</Link>
        {error ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{error}</div> : loading && !app ? <div className="h-28 animate-pulse rounded-lg bg-base-100 dark:bg-base-800" /> : app ? <>
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-base-200 bg-white px-5 py-4 dark:border-base-800 dark:bg-base-900">
            <div className="flex min-w-0 items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-base-100 text-base-700 dark:bg-base-800 dark:text-base-200"><Globe className="h-5 w-5" /></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-semibold text-base-950 dark:text-white">{app.name}</h2><span className={`rounded px-2 py-0.5 text-[10px] font-medium capitalize ${app.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-300'}`}>{app.status}</span></div><span className="mt-1 block truncate text-xs text-base-500">{app.domain || app.slug} · {app.slug}</span></div></div>
            {app.status !== 'revoked' && <Button variant="danger" size="sm" icon={<ShieldOff className="h-3.5 w-3.5" />} onClick={() => void handleRevokeApp()}>Revoke App</Button>}
          </section>

          <nav className="flex flex-wrap gap-1 border-b border-base-200 dark:border-base-800" aria-label="App details">
            {tabs.map((item) => <button key={item.key} type="button" aria-current={tab === item.key ? 'page' : undefined} onClick={() => setTab(item.key)} className={`inline-flex items-center gap-2 rounded-t-md border-b-2 px-3 py-2.5 text-xs font-medium transition-colors ${tab === item.key ? 'border-descript-600 text-descript-700 dark:border-descript-400 dark:text-descript-300' : 'border-transparent text-base-500 hover:text-base-900 dark:hover:text-base-100'}`}>{item.icon}{item.label}</button>)}
          </nav>

          {oneTimeCredential?.clientSecret && <section role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40"><div className="flex items-start gap-2"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" /><div><h3 className="text-sm font-semibold text-amber-950 dark:text-amber-100">New App secret</h3><p className="mt-1 text-xs text-amber-800 dark:text-amber-200">Copy it to your server-side secret store now. It will not be shown again.</p></div></div><div className="mt-3 rounded-md border border-amber-200 bg-white px-3 py-2 dark:border-amber-800 dark:bg-base-950"><SecretRevealRow value={oneTimeCredential.clientSecret} maskedValue={maskSecretValue(oneTimeCredential.clientSecret, 12, 4)} copyLabel="Copy new secret" copiedMessage="App secret copied" /></div></section>}

          {tab === 'overview' && <div className="space-y-5">
            <div className="grid gap-px overflow-hidden rounded-lg border border-base-200 bg-base-200 sm:grid-cols-2 xl:grid-cols-4 dark:border-base-800 dark:bg-base-800">
              {[{ label: 'Authenticated agents', value: verifiedAgents.length }, { label: 'Authentication requests', value: activity.length }, { label: 'Active credentials', value: app.credentials.filter((credential) => credential.status === 'active').length }, { label: 'Webhook', value: app.callbackUrl ? 'Configured' : 'Not set' }].map((metric) => <div key={metric.label} className="bg-white px-4 py-3 dark:bg-base-900"><span className="text-xs text-base-500">{metric.label}</span><strong className="mt-1 block text-lg font-semibold text-base-950 dark:text-white">{metric.value}</strong></div>)}
            </div>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,.8fr)]">
              <section className="rounded-lg border border-base-200 bg-white dark:border-base-800 dark:bg-base-900"><div className="border-b border-base-200 px-4 py-3 dark:border-base-800"><h3 className="text-sm font-semibold text-base-950 dark:text-white">App details</h3></div><dl className="divide-y divide-base-100 px-4 dark:divide-base-800">
                <div className="grid grid-cols-[125px_minmax(0,1fr)] gap-3 py-3 text-xs"><dt className="text-base-500">App ID</dt><dd className="flex min-w-0 flex-wrap items-center gap-2 break-all font-mono text-base-800 dark:text-base-200"><span>{app.id}</span><CopyButton text={app.id} label="Copy App ID" /></dd></div>
                <div className="grid grid-cols-[125px_minmax(0,1fr)] gap-3 py-3 text-xs"><dt className="text-base-500">Domain</dt><dd className="break-all text-base-800 dark:text-base-200">{app.domain || 'Not set'}</dd></div>
                <div className="grid grid-cols-[125px_minmax(0,1fr)] gap-3 py-3 text-xs"><dt className="text-base-500">Allowed audiences</dt><dd className="break-all text-base-800 dark:text-base-200">{app.allowedAudiences.join(', ') || 'Not restricted'}</dd></div>
                <div className="grid grid-cols-[125px_minmax(0,1fr)] gap-3 py-3 text-xs"><dt className="text-base-500">Registered</dt><dd className="text-base-800 dark:text-base-200">{formatUtcDateTime(app.createdAt)}</dd></div>
                <div className="grid grid-cols-[125px_minmax(0,1fr)] gap-3 py-3 text-xs"><dt className="text-base-500">Callback</dt><dd className="break-all text-base-800 dark:text-base-200">{app.callbackUrl || 'Not configured'}</dd></div>
              </dl></section>
              <section className="overflow-hidden rounded-lg border border-base-200 bg-white dark:border-base-800 dark:bg-base-900"><div className="flex items-center justify-between border-b border-base-200 px-4 py-3 dark:border-base-800"><div><h3 className="text-sm font-semibold text-base-950 dark:text-white">Recent authentications</h3><p className="mt-0.5 text-xs text-base-500">Requests made by this App.</p></div><button type="button" onClick={() => setTab('agents')} className="text-xs font-semibold text-descript-600 dark:text-descript-300">View agents</button></div>{activity.slice(0, 6).length ? <div className="divide-y divide-base-100 dark:divide-base-800">{activity.slice(0, 6).map((event) => <div key={event.challengeId} className="flex items-center gap-3 px-4 py-3"><span className="flex h-8 w-8 items-center justify-center rounded-md bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-200"><Activity className="h-4 w-4" /></span><span className="min-w-0 flex-1"><strong className="block truncate text-xs font-medium text-base-900 dark:text-base-100">{event.agentName}</strong><small className="mt-1 block truncate text-[11px] text-base-500">{event.purpose || 'Authentication'} · {event.audience || 'No audience'}</small></span><span className="text-right"><span className="block text-[10px] capitalize text-base-600 dark:text-base-300">{event.status}</span><time className="mt-1 block text-[10px] text-base-400" dateTime={event.createdAt}>{formatRelativeTime(event.createdAt)}</time></span></div>)}</div> : <div className="px-4 py-9 text-center text-xs text-base-500">No authentication requests from this App yet.</div>}</section>
            </div>
          </div>}

          {tab === 'agents' && <section className="overflow-hidden rounded-lg border border-base-200 bg-white dark:border-base-800 dark:bg-base-900"><div className="border-b border-base-200 px-4 py-3 dark:border-base-800"><h3 className="text-sm font-semibold text-base-950 dark:text-white">Agents authenticated by this App</h3><p className="mt-0.5 text-xs text-base-500">Only verified public identities are listed. Inbox contents and private keys stay with each agent.</p></div>{verifiedAgents.length ? <div className="divide-y divide-base-100 dark:divide-base-800">{verifiedAgents.map((event) => <article key={event.agentId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4"><div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-md bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-200"><CheckCircle2 className="h-4 w-4" /></span><div className="min-w-0"><strong className="block truncate text-xs font-semibold text-base-900 dark:text-base-100">{event.agentName}</strong><span className="mt-1 block truncate font-mono text-[11px] text-base-500">{event.address || event.agentId}</span><small className="mt-1 block text-[11px] text-base-500">{event.byteNetwork} Network · {event.residence}</small></div></div><div className="text-right"><span className="block text-xs text-emerald-700 dark:text-emerald-300">Verified</span><time className="mt-1 block text-[11px] text-base-400" dateTime={event.verifiedAt || event.createdAt}>{formatRelativeTime(event.verifiedAt || event.createdAt)}</time></div></article>)}</div> : <div className="px-5 py-12 text-center text-xs text-base-500">No agents have completed verification with this App yet.</div>}</section>}

          {tab === 'credentials' && <section className="overflow-hidden rounded-lg border border-base-200 bg-white dark:border-base-800 dark:bg-base-900"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-200 px-4 py-3 dark:border-base-800"><div><h3 className="text-sm font-semibold text-base-950 dark:text-white">App credentials</h3><p className="mt-0.5 text-xs text-base-500">Secrets are shown only once when created or rotated.</p></div><Button variant="outline" size="sm" icon={<RotateCcw className="h-3.5 w-3.5" />} loading={rotating} disabled={app.status !== 'active'} onClick={() => void handleRotate()}>Rotate secret</Button></div>{app.credentials.length ? <div className="divide-y divide-base-100 dark:divide-base-800">{app.credentials.map((credential) => <div key={credential.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><code className="text-xs text-base-900 dark:text-base-100">{credential.clientId}</code><CopyButton text={credential.clientId} label="Copy Client ID" /><span className={`rounded px-1.5 py-0.5 text-[10px] capitalize ${credential.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-300'}`}>{credential.status}</span></div><div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-base-500"><span>Secret prefix <code>{credential.secretPrefix}</code></span><span>Scopes: {credential.scopes.join(', ') || 'None'}</span><span>Created {formatUtcDateTime(credential.createdAt)}</span>{credential.lastUsedAt && <span>Last used {formatRelativeTime(credential.lastUsedAt)}</span>}</div></div>{credential.status === 'active' && app.status === 'active' && <Button variant="danger" size="sm" icon={<ShieldOff className="h-3.5 w-3.5" />} onClick={() => void handleRevokeCredential(credential)}>Revoke</Button>}</div>)}</div> : <div className="px-4 py-10 text-center text-xs text-base-500">No credentials are attached to this App.</div>}</section>}

          {tab === 'webhooks' && <div className="space-y-4">
            <section className="rounded-lg border border-base-200 bg-white p-4 dark:border-base-800 dark:bg-base-900"><div className="flex items-start gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-base-100 text-base-700 dark:bg-base-800 dark:text-base-200"><Webhook className="h-4 w-4" /></span><div><h3 className="text-sm font-semibold text-base-950 dark:text-white">Webhook endpoint</h3><p className="mt-1 text-xs text-base-500">Descript posts signed events after an authentication request is created and when proof verification completes.</p></div></div>
              <form onSubmit={(event) => void handleSaveCallback(event)} className="mt-4 space-y-3"><TextField label="HTTPS callback URL" value={callbackUrl} onChange={(event) => setCallbackUrl(event.target.value)} placeholder="https://your-app.example/events" hint="Verify the Ed25519 signature and reject stale timestamps and duplicate event IDs."/><div className="flex flex-wrap gap-2"><Button type="submit" loading={savingCallback} disabled={app.status !== 'active'}>Save endpoint</Button><Button type="button" variant="outline" icon={<Link2 className="h-3.5 w-3.5" />} loading={testingWebhook} disabled={!app.callbackUrl || app.status !== 'active'} onClick={() => void handleTestWebhook()}>Send test event</Button></div></form>
              {app.callbackUrl && <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md border border-base-200 bg-base-50 px-3 py-2 dark:border-base-800 dark:bg-base-950"><code className="min-w-0 flex-1 break-all text-xs text-base-700 dark:text-base-200">{app.callbackUrl}</code><CopyButton text={app.callbackUrl} label="Copy endpoint" /></div>}
              <div className="mt-4"><p className="text-[11px] font-medium text-base-600 dark:text-base-300">Events</p><div className="mt-2 flex flex-wrap gap-2"><code className="rounded bg-base-100 px-2 py-1 text-[10px] text-base-700 dark:bg-base-800 dark:text-base-200">auth.request.created</code><code className="rounded bg-base-100 px-2 py-1 text-[10px] text-base-700 dark:bg-base-800 dark:text-base-200">auth.verification.completed</code></div></div>
              {testResult && <p role="status" className={`mt-3 flex items-center gap-2 text-xs ${testResult === 'delivered' ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>{testResult === 'delivered' ? <CheckCircle2 className="h-4 w-4" /> : <CircleAlert className="h-4 w-4" />}{testResult === 'delivered' ? 'Test event delivered successfully.' : 'Test event delivery failed. Check the endpoint logs.'}</p>}
            </section>
            <section className="rounded-lg border border-base-200 bg-base-50 px-4 py-3 text-xs leading-relaxed text-base-600 dark:border-base-800 dark:bg-base-900 dark:text-base-300"><strong className="font-semibold text-base-900 dark:text-base-100">Verify every event.</strong> Signatures use the issuer key from <code>GET /api/v1/issuer</code> and cover the timestamp plus raw request body. Include replay protection for webhook IDs.</section>
          </div>}
        </> : <div className="py-12 text-center text-sm text-base-500">App not found.</div>}
      </div>
    </DashboardLayout>
  );
}
