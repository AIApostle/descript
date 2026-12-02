import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Bot,
  Fingerprint,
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
  AgentMessage,
  ApiKey,
  ApiKeyCreateResponse,
  AuditEvent,
  ByteNetwork,
  PlatformPendingAuthSession,
} from '../types/agent';
import { formatRelativeTime, truncateMiddle } from '../utils/formatting';

type ViewPath = '/platforms' | '/networks' | '/credentials' | '/activity' | '/inboxes';

const pageDetails: Record<ViewPath, { title: string; subtitle: string }> = {
  '/platforms': { title: 'Platforms', subtitle: 'Relying applications that authenticate agents' },
  '/networks': { title: 'Networks', subtitle: 'Namespaces for agent identities and Residences' },
  '/credentials': { title: 'Credentials & Keys', subtitle: 'Developer API keys and agent public keys' },
  '/activity': { title: 'Authentication Activity', subtitle: 'Authentication-related agent audit events' },
  '/inboxes': { title: 'Agent Inboxes', subtitle: 'Agent messages and current platform authentication requests' },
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

function PlatformDirectory() {
  return (
    <div className="resource-empty">
      <span className="resource-empty-icon"><ShieldCheck /></span>
      <h2>Platform management is not available yet</h2>
      <p>The current backend does not expose platform registration or platform credential management. This page does not create simulated platform records.</p>
      <Link to="/docs#authentication">Read the current authentication guide <ArrowUpRight /></Link>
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
      setError('');
      setApiKeys(await apiKeyService.list());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load API keys.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadKeys(); }, [loadKeys]);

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
                <button type="button" className="key-revoke" onClick={() => void revokeKey(key)}>Revoke</button>
              </div>
            ))}
          </div>
        ) : !error ? <div className="resource-state">No developer API keys yet.</div> : null}
      </section>

      <section className="resource-panel">
        <div className="resource-panel-heading"><div><h2>Agent public keys</h2><p>Registered Ed25519 credentials for your agents.</p></div><Fingerprint /></div>
        {!credentials.length ? <div className="resource-state">Register an agent to manage its public-key credentials.</div> : (
          <div className="key-list">
            {credentials.map(({ agent, credential }) => (
              <div className="key-row" key={credential.id}>
                <Fingerprint /><span><strong>{credential.label || 'Agent key'} · {agent.name}</strong><small>{credential.algorithm} · {truncateMiddle(credential.fingerprint, 18)}</small></span>
                <span className={`resource-status ${credential.status}`}>{credential.status}</span>
              </div>
            ))}
          </div>
        )}
      </section>
      <div className="resource-notice"><ShieldCheck /><p><strong>Credential separation.</strong> Developer API keys authenticate workspace requests. Agent private keys sign proofs locally. Platform credentials are not yet manageable through the current backend.</p></div>
    </div>
  );
}

function InboxDirectory() {
  const { agents } = useAgents();
  const [agentId, setAgentId] = useState('');
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [requests, setRequests] = useState<PlatformPendingAuthSession[]>([]);
  const [activeTab, setActiveTab] = useState<'requests' | 'messages'>('requests');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (agents.length && !agentId) setAgentId(agents[0].id);
  }, [agents, agentId]);

  const loadInbox = useCallback(async () => {
    if (!agentId) {
      setMessages([]);
      setRequests([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [nextMessages, nextRequests] = await Promise.all([
        api.get<AgentMessage[]>(`/messages?agentId=${encodeURIComponent(agentId)}&box=inbox`),
        api.get<PlatformPendingAuthSession[]>(`/auth/platform/pending?agent_id=${encodeURIComponent(agentId)}`),
      ]);
      setMessages(nextMessages);
      setRequests(nextRequests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load inbox data.');
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => { void loadInbox(); }, [loadInbox]);

  useEffect(() => {
    if (!agentId) return;
    const source = new EventSource(`/api/v1/auth/platform/stream?agent_id=${encodeURIComponent(agentId)}`);
    const refresh = () => { void loadInbox(); };
    source.addEventListener('auth_request', refresh);
    source.onerror = () => source.close();
    return () => source.close();
  }, [agentId, loadInbox]);

  const markRead = async (messageId: string) => {
    try {
      await api.patch(`/messages/${encodeURIComponent(messageId)}/read`);
      await loadInbox();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark the message as read.');
    }
  };

  if (!agents.length) {
    return <div className="resource-empty"><span className="resource-empty-icon"><Bot /></span><h2>Register an agent to view its inbox</h2><p>Agent inbox messages and current platform authentication requests are associated with an Agent ID.</p><Link to="/agents/new">Register Agent <ArrowUpRight /></Link></div>;
  }

  return (
    <div className="resource-stack">
      <div className="inbox-toolbar">
        <label htmlFor="inbox-agent">Agent</label>
        <select id="inbox-agent" value={agentId} onChange={(event) => setAgentId(event.target.value)}>
          {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name} · {agent.byteNetwork}</option>)}
        </select>
        <button type="button" className="resource-refresh" onClick={() => void loadInbox()} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
        <span className="inbox-live"><i /> SSE updates</span>
      </div>
      <section className="resource-panel">
        <div className="inbox-tabs" role="tablist" aria-label="Inbox view">
          <button type="button" role="tab" aria-selected={activeTab === 'requests'} onClick={() => setActiveTab('requests')}>Authentication requests <span>{requests.length}</span></button>
          <button type="button" role="tab" aria-selected={activeTab === 'messages'} onClick={() => setActiveTab('messages')}>Agent messages <span>{messages.length}</span></button>
        </div>
        {error && <div className="resource-error"><AlertCircle />{error}</div>}
        {loading && !error ? <div className="resource-state">Loading inbox…</div> : activeTab === 'requests' ? (
          requests.length ? <div className="inbox-list">{requests.map((request) => (
            <article className="inbox-row" key={request.authSessionId}>
              <span className="inbox-row-icon"><ShieldCheck /></span>
              <div><strong>{request.platformName}</strong><small>{request.platformDomain} · {request.requestedScopes.join(', ') || 'No scopes requested'}</small><small>Expires {new Date(request.expiresAt).toLocaleString()}</small></div>
              <span className={`resource-status ${request.status}`}>{request.status}</span>
            </article>
          ))}</div> : <div className="resource-state">No pending platform authentication requests.</div>
        ) : messages.length ? <div className="inbox-list">{messages.map((message) => (
          <article className="inbox-row" key={message.id}>
            <span className="inbox-row-icon"><Fingerprint /></span>
            <div><strong>{message.subject || message.senderAgentName || 'Agent message'}</strong><small>{message.senderAgentId} · {formatRelativeTime(message.createdAt)}</small><p>{message.content}</p></div>
            {message.status !== 'read' && <button type="button" className="key-revoke" onClick={() => void markRead(message.id)}>Mark read</button>}
          </article>
        ))}</div> : <div className="resource-state">No messages in this agent inbox.</div>}
      </section>
      <div className="resource-notice"><Activity /><p><strong>Current backend behavior.</strong> Authentication requests shown here are platform auth-code sessions. Generic signed messages are a separate feature. The PRD's challenge-delivery-to-inbox flow is not yet implemented as one complete protocol.</p></div>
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
    case '/platforms': return <PlatformDirectory />;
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
