import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Bot,
  KeyRound,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { CopyButton } from '../components/common/CopyButton';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { useAgents } from '../context/AgentContext';
import { useNotification } from '../context/NotificationContext';
import { agentService, apiKeyService, networkService } from '../services/agentService';
import { api } from '../services/api';
import type {
  AgentInboxItem,
  ApiKey,
  ApiKeyCreateResponse,
  AuditEvent,
  ByteNetwork,
} from '../types/agent';
import { formatRelativeTime } from '../utils/formatting';

type ViewPath = '/networks' | '/credentials' | '/activity' | '/inboxes';

const pageDetails: Record<ViewPath, { title: string; subtitle: string }> = {
  '/networks': { title: 'Networks', subtitle: 'Namespaces for agent identities and Residences' },
  '/credentials': { title: 'Credentials & Keys', subtitle: 'Developer API keys and agent public keys' },
  '/activity': { title: 'Authentication Activity', subtitle: 'Authentication-related agent audit events' },
  '/inboxes': { title: 'Inbox', subtitle: 'Platform authentication requests delivered to your agents' },
};

function NetworkDirectory() {
  const [networks, setNetworks] = useState<ByteNetwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    networkService.list().then(setNetworks).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Unable to load Networks.');
    }).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="resource-state">Loading Networks…</div>;
  if (error) return <div className="resource-error"><AlertCircle />{error}</div>;
  if (!networks.length) return <div className="resource-state">No Networks are available to this account.</div>;
  return (
    <div className="resource-table">
      <div className="resource-table-head"><span>Network</span><span>Slug</span><span>Residence domain</span><span>Visibility</span></div>
      {networks.map((network) => (
        <div className="resource-table-row" key={network.slug}>
          <strong>{network.name}</strong><code>{network.slug}</code><span>{network.residenceDomain}</span><span>{network.isPublic ? 'Public' : 'Restricted'}</span>
          <p>{network.description}</p>
        </div>
      ))}
    </div>
  );
}

function CredentialsDirectory() {
  const { agents } = useAgents();
  const { showToast, showConfirm } = useNotification();
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [keyName, setKeyName] = useState('');
  const [createdKey, setCreatedKey] = useState<ApiKeyCreateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const loadKeys = useCallback(async () => {
    try {
      const loadedKeys = await apiKeyService.list();
      setApiKeys(loadedKeys);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load API keys.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiKeyService.list().then((loadedKeys) => {
      if (!active) return;
      setApiKeys(loadedKeys);
      setError('');
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Unable to load API keys.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const createKey = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreating(true);
    setCreatedKey(null);
    try {
      const key = await apiKeyService.create(keyName.trim());
      setCreatedKey(key);
      setKeyName('');
      await loadKeys();
      showToast('Developer API key created. Copy the secret now.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create API key.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const revokeKey = async (key: ApiKey) => {
    const confirmed = await showConfirm({
      title: 'Revoke developer API key?',
      message: `Applications using "${key.name}" will no longer authenticate with this key.`,
      confirmLabel: 'Revoke key',
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await apiKeyService.revoke(key.id);
      await loadKeys();
      showToast('API key revoked.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to revoke API key.', 'error');
    }
  };

  const credentials = agents.flatMap((agent) => agent.credentials.map((credential) => ({ agent, credential })));

  return (
    <div className="resource-stack">
      <section className="resource-panel">
        <div className="resource-panel-heading"><div><h2>Developer API keys</h2><p>Used by server-side SDK clients. A secret is shown only once.</p></div><KeyRound /></div>
        <form className="resource-key-form" onSubmit={createKey}>
          <TextField label="Key name" value={keyName} onChange={(event) => setKeyName(event.target.value)} placeholder="Production agent service" required />
          <Button type="submit" loading={creating} disabled={!keyName.trim()} icon={<Plus className="h-4 w-4" />}>Create key</Button>
        </form>
        {createdKey && (
          <div className="one-time-secret">
            <div><strong>Copy this secret now.</strong><span>Descript will not display it again.</span></div>
            <code>{createdKey.secret}</code><CopyButton text={createdKey.secret} label="Copy secret" />
          </div>
        )}
        {error && <div className="resource-error"><AlertCircle />{error}</div>}
        {loading ? <div className="resource-state">Loading API keys…</div> : apiKeys.length ? (
          <div className="key-list">
            {apiKeys.map((key) => (
              <div className="key-row" key={key.id}>
                <KeyRound /><span><strong>{key.name}</strong><small>{key.keyPrefix}… · Created {formatRelativeTime(key.createdAt)}</small></span>
                <CopyButton text={key.keyPrefix} label="Copy key prefix" />
                <button type="button" className="key-revoke" onClick={() => void revokeKey(key)}>Revoke</button>
              </div>
            ))}
          </div>
        ) : !error ? <div className="resource-state">No developer API keys yet.</div> : null}
      </section>

      <section className="resource-panel">
        <div className="resource-panel-heading"><div><h2>Agent keys</h2><p>Keys registered for your agents.</p></div><KeyRound /></div>
        {!credentials.length ? <div className="resource-state">Register an agent to manage its public-key credentials.</div> : (
          <div className="key-list">
            {credentials.map(({ agent, credential }) => (
              <div className="key-row" key={credential.id}>
                <KeyRound /><span><strong>{credential.label || 'Agent key'}</strong><small>{agent.name}</small></span>
                <CopyButton text={credential.publicKey} label="Copy public key" />
                <div className="flex items-center gap-2">
                  <span className={`resource-status ${credential.status}`}>{credential.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function InboxDirectory() {
  const { agents } = useAgents();
  const [agentId, setAgentId] = useState('');
  const selectedAgentId = agentId || agents[0]?.id || '';
  const [requests, setRequests] = useState<AgentInboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchInbox = useCallback((targetAgentId: string) =>
    api.get<AgentInboxItem[]>(
      `/agents/${encodeURIComponent(targetAgentId)}/inbox?status=all&messageType=auth_challenge`
    ), []);

  useEffect(() => {
    if (!selectedAgentId) return;
    let active = true;
    fetchInbox(selectedAgentId).then((nextRequests) => {
      if (!active) return;
      setRequests(nextRequests);
      setError('');
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Unable to load inbox data.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [fetchInbox, selectedAgentId]);

  if (!agents.length) {
    return <div className="resource-empty"><span className="resource-empty-icon"><Bot /></span><h2>Register an agent to view its inbox</h2><p>Platform authentication challenges are delivered to the agent&apos;s inbox and signed with its registered credential.</p><Link to="/agents/new">Register Agent <ArrowUpRight /></Link></div>;
  }

  return (
    <div className="resource-stack">
      <div className="inbox-toolbar">
        <label htmlFor="inbox-agent">Agent</label>
        <select
          id="inbox-agent"
          value={selectedAgentId}
          onChange={(event) => {
            setAgentId(event.target.value);
            setLoading(true);
            setError('');
          }}
        >
          {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name} · {agent.byteNetwork}</option>)}
        </select>
      </div>
      <section className="resource-panel">
        <div className="inbox-tabs" role="tablist" aria-label="Inbox view">
          <button type="button" role="tab" aria-selected>Platform challenges <span>{requests.length}</span></button>
        </div>
        {error && <div className="resource-error"><AlertCircle />{error}</div>}
        {loading && !error ? <div className="resource-state">Loading inbox…</div> : requests.length ? (
          <div className="inbox-list">{requests.map((request) => (
            <article className="inbox-row" key={request.id}>
              <span className="inbox-row-icon"><ShieldCheck /></span>
              <div>
                <strong>{request.platformName || 'Registered platform'}</strong>
                <small>{request.audience || 'No audience'} · {request.challengeId || request.id}</small>
                {request.expiresAt && <small>Expires {new Date(request.expiresAt).toLocaleString()}</small>}
              </div>
              <span className={`resource-status ${request.status}`}>{request.status}</span>
            </article>
          ))}</div>
        ) : <div className="resource-state">Platform challenges will appear here after an authenticated platform requests agent verification.</div>}
      </section>
      <div className="resource-notice"><Activity /><p><strong>Agent-bound delivery.</strong> Platforms are identified by their registered credentials. Agents should read and sign challenge requests with their own private key through the SDK.</p></div>
    </div>
  );
}

function ActivityDirectory() {
  const { agents } = useAgents();
  const [events, setEvents] = useState<Array<{ event: AuditEvent; agentName: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all(agents.map(async (agent) => ({
      agent,
      events: await agentService.getAudit(agent.id),
    }))).then((rows) => {
      if (!active) return;
      setEvents(rows.flatMap(({ agent, events: audit }) => audit
        .filter((event) => /auth|challenge|verification/i.test(event.eventType))
        .map((event) => ({ event, agentName: agent.name })))
        .sort((a, b) => Date.parse(b.event.createdAt) - Date.parse(a.event.createdAt)));
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Unable to load authentication activity.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [agents]);

  if (loading) return <div className="resource-state">Loading authentication activity…</div>;
  if (error) return <div className="resource-error"><AlertCircle />Unable to load activity. {error}</div>;
  if (!events.length) return <div className="resource-empty"><span className="resource-empty-icon"><Activity /></span><h2>No authentication activity yet</h2><p>Authentication-related audit events will appear after agents complete supported verification flows.</p></div>;
  return <div className="resource-panel activity-list">{events.map(({ event, agentName }) => (
    <div className="activity-row" key={event.id}>
      <span className="activity-icon"><ShieldCheck /></span>
      <div><strong>{event.summary}</strong><small>{agentName} · {event.eventType}</small></div>
      <time dateTime={event.createdAt}>{formatRelativeTime(event.createdAt)}</time>
    </div>
  ))}</div>;
}

function ResourceDirectoryBody({ path }: { path: ViewPath }) {
  switch (path) {
    case '/networks': return <NetworkDirectory />;
    case '/credentials': return <CredentialsDirectory />;
    case '/activity': return <ActivityDirectory />;
    case '/inboxes': return <InboxDirectory />;
  }
}

export default function ResourceDirectoryPage() {
  const { pathname } = useLocation();
  const path = (pathname in pageDetails ? pathname : '/activity') as ViewPath;
  const page = pageDetails[path];
  return <DashboardLayout title={page.title} subtitle={page.subtitle}><ResourceDirectoryBody path={path} /></DashboardLayout>;
}
