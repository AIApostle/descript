import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { CopyButton } from '../components/common/CopyButton';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { useAgents } from '../context/AgentContext';
import { useNotification } from '../context/NotificationContext';
import { agentService, apiKeyService, networkService, platformService } from '../services/agentService';
import { api } from '../services/api';
import type {
  AgentInboxItem,
  AgentMessage,
  ApiKey,
  ApiKeyCreateResponse,
  AuditEvent,
  ByteNetwork,
  Platform,
  PlatformCredential,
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
  const { showToast, showConfirm } = useNotification();
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [domain, setDomain] = useState('');
  const [description, setDescription] = useState('');
  const [audiences, setAudiences] = useState('');
  const [scopes, setScopes] = useState(['challenges:create', 'challenges:verify']);
  const [oneTimeCredential, setOneTimeCredential] = useState<PlatformCredential | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const loadPlatforms = useCallback(async () => {
    try {
      const loadedPlatforms = await platformService.list();
      setPlatforms(loadedPlatforms);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platforms.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    platformService.list().then((loadedPlatforms) => {
      if (!active) return;
      setPlatforms(loadedPlatforms);
      setError('');
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Unable to load platforms.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const createPlatform = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreating(true);
    setError('');
    setOneTimeCredential(null);
    try {
      const result = await platformService.create({
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        domain: domain.trim() || undefined,
        description: description.trim() || undefined,
        allowedAudiences: audiences.split(',').map((item) => item.trim()).filter(Boolean),
        scopes,
      });
      setOneTimeCredential(result.credential);
      setPlatforms((current) => [result.platform, ...current]);
      setName('');
      setSlug('');
      setDomain('');
      setDescription('');
      setAudiences('');
      showToast('Platform registered. Save its client secret now.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register this platform.');
    } finally {
      setCreating(false);
    }
  };

  const rotateCredential = async (platform: Platform) => {
    const confirmed = await showConfirm({
      title: 'Rotate platform credential?',
      message: `The current credential for ${platform.name} will stop working immediately.`,
      confirmLabel: 'Rotate credential',
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      const credential = await platformService.rotateCredential(platform.id);
      setOneTimeCredential(credential);
      await loadPlatforms();
      showToast('Platform credential rotated. Save the new secret now.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to rotate the platform credential.');
    }
  };

  const revokeCredential = async (platform: Platform, credential: PlatformCredential) => {
    const confirmed = await showConfirm({
      title: 'Revoke platform credential?',
      message: `Requests signed with this credential will be rejected.`,
      confirmLabel: 'Revoke credential',
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await platformService.revokeCredential(platform.id, credential.id);
      await loadPlatforms();
      showToast('Platform credential revoked.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke this platform credential.');
    }
  };

  const revokePlatform = async (platform: Platform) => {
    const confirmed = await showConfirm({
      title: 'Revoke platform?',
      message: `${platform.name} will no longer be able to create or verify authentication requests.`,
      confirmLabel: 'Revoke platform',
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await platformService.revoke(platform.id);
      await loadPlatforms();
      showToast('Platform revoked.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke this platform.');
    }
  };

  const toggleScope = (scope: string) => {
    setScopes((current) =>
      current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope]
    );
  };

  return (
    <div className="resource-stack">
      <section className="resource-panel">
        <div className="resource-panel-heading">
          <div><h2>Register a platform</h2><p>Platform credentials identify the relying service making each request.</p></div>
          <ShieldCheck />
        </div>
        <form className="resource-platform-form" onSubmit={(event) => void createPlatform(event)}>
          <TextField label="Platform name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Northstar Banking" required />
          <TextField label="Unique slug" value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="northstar-banking" required />
          <TextField label="Domain (optional)" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="bank.example.com" />
          <TextField label="Allowed audiences (optional)" value={audiences} onChange={(event) => setAudiences(event.target.value)} placeholder="northstar, bank.example.com" hint="Comma-separated. When blank, the platform slug and domain are accepted." />
          <TextField label="Description (optional)" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Production relying service" />
          <fieldset className="resource-platform-scopes">
            <legend>Credential scopes</legend>
            {['challenges:create', 'challenges:verify'].map((scope) => (
              <label key={scope}>
                <input type="checkbox" checked={scopes.includes(scope)} onChange={() => toggleScope(scope)} />
                <span>{scope}</span>
              </label>
            ))}
          </fieldset>
          <div className="resource-platform-submit">
            <p>The secret is displayed once. Store it in your server-side secret manager.</p>
            <Button type="submit" loading={creating} disabled={!name.trim() || !slug.trim() || scopes.length === 0} icon={<Plus className="h-4 w-4" />}>
              Register platform
            </Button>
          </div>
        </form>
        {error && <div role="alert" className="resource-error"><AlertCircle />{error}</div>}
        {oneTimeCredential && (
          <div className="one-time-secret">
            <div><strong>Copy this platform secret now.</strong><span>Descript cannot show it again.</span></div>
            <span className="resource-platform-client-id">Client ID: <code>{oneTimeCredential.clientId}</code></span>
            <code>{oneTimeCredential.clientSecret}</code>
            {oneTimeCredential.clientSecret && <CopyButton text={oneTimeCredential.clientSecret} label="Copy secret" />}
          </div>
        )}
      </section>

      <section className="resource-panel">
        <div className="resource-panel-heading">
          <div><h2>Registered platforms</h2><p>Manage platform credentials and allowed audiences.</p></div>
          <button type="button" className="resource-refresh" onClick={() => {
            setLoading(true);
            setError('');
            void loadPlatforms();
          }} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
        {loading ? <div className="resource-state">Loading platforms…</div> : platforms.length ? (
          <div className="resource-platform-list">
            {platforms.map((platform) => (
              <article className="resource-platform-row" key={platform.id}>
                <div className="resource-platform-details">
                  <div className="resource-platform-title">
                    <strong>{platform.name}</strong>
                    <span className={`resource-status ${platform.status}`}>{platform.status}</span>
                  </div>
                  <code>{platform.slug}{platform.domain ? ` · ${platform.domain}` : ''}</code>
                  <small>Audiences: {platform.allowedAudiences.join(', ') || 'platform slug and domain'}</small>
                  {platform.description && <p>{platform.description}</p>}
                </div>
                <div className="resource-platform-credentials">
                  {platform.credentials.map((credential) => (
                    <div className="resource-platform-credential" key={credential.id}>
                      <span>
                        <code>{credential.secretPrefix}…</code>
                        <small>{credential.scopes.join(', ') || 'No scopes'} · {credential.status}</small>
                      </span>
                      {credential.status === 'active' && platform.status === 'active' && (
                        <button type="button" className="key-revoke" onClick={() => void revokeCredential(platform, credential)}>Revoke</button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="resource-platform-actions">
                  {platform.status === 'active' && (
                    <>
                      <Button variant="outline" size="sm" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => void rotateCredential(platform)}>Rotate secret</Button>
                      <button type="button" className="key-revoke" onClick={() => void revokePlatform(platform)}>Revoke platform</button>
                    </>
                  )}
                  {platform.status === 'revoked' && <span className="resource-platform-revoked"><CheckCircle2 />Revoked</span>}
                </div>
              </article>
            ))}
          </div>
        ) : !error ? <div className="resource-state">No platforms registered yet.</div> : null}
      </section>
      <div className="resource-notice"><ShieldCheck /><p><strong>Credential separation.</strong> Developer API keys manage this workspace. Platform credentials authenticate server-to-server challenge requests. Agent private keys remain with each agent runtime.</p></div>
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
      <div className="resource-notice"><ShieldCheck /><p><strong>Credential separation.</strong> Developer API keys authenticate workspace requests. Agent private keys sign proofs locally. Platform credentials identify server-side integrations and are managed separately.</p></div>
    </div>
  );
}

function InboxDirectory() {
  const { agents } = useAgents();
  const [agentId, setAgentId] = useState('');
  const selectedAgentId = agentId || agents[0]?.id || '';
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [requests, setRequests] = useState<AgentInboxItem[]>([]);
  const [activeTab, setActiveTab] = useState<'requests' | 'messages'>('requests');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchInbox = useCallback((targetAgentId: string) => Promise.all([
    api.get<AgentMessage[]>(`/messages?agentId=${encodeURIComponent(targetAgentId)}&box=inbox`),
    api.get<AgentInboxItem[]>(
      `/agents/${encodeURIComponent(targetAgentId)}/inbox?status=all&messageType=auth_challenge`
    ),
  ]), []);

  const loadInbox = useCallback(async () => {
    if (!selectedAgentId) return;
    try {
      const [nextMessages, nextRequests] = await fetchInbox(selectedAgentId);
      setMessages(nextMessages);
      setRequests(nextRequests);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load inbox data.');
    } finally {
      setLoading(false);
    }
  }, [fetchInbox, selectedAgentId]);

  useEffect(() => {
    if (!selectedAgentId) return;
    let active = true;
    fetchInbox(selectedAgentId).then(([nextMessages, nextRequests]) => {
      if (!active) return;
      setMessages(nextMessages);
      setRequests(nextRequests);
      setError('');
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Unable to load inbox data.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [fetchInbox, selectedAgentId]);

  const markRead = async (messageId: string) => {
    setLoading(true);
    setError('');
    try {
      await api.patch(`/messages/${encodeURIComponent(messageId)}/read`);
      await loadInbox();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark the message as read.');
    } finally {
      setLoading(false);
    }
  };

  if (!agents.length) {
    return <div className="resource-empty"><span className="resource-empty-icon"><Bot /></span><h2>Register an agent to view its inbox</h2><p>Platform authentication challenges are delivered to the agent's inbox and signed with its registered credential.</p><Link to="/agents/new">Register Agent <ArrowUpRight /></Link></div>;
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
        <button type="button" className="resource-refresh" onClick={() => {
          setLoading(true);
          setError('');
          void loadInbox();
        }} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
      </div>
      <section className="resource-panel">
        <div className="inbox-tabs" role="tablist" aria-label="Inbox view">
          <button type="button" role="tab" aria-selected={activeTab === 'requests'} onClick={() => setActiveTab('requests')}>Platform challenges <span>{requests.length}</span></button>
          <button type="button" role="tab" aria-selected={activeTab === 'messages'} onClick={() => setActiveTab('messages')}>Agent messages <span>{messages.length}</span></button>
        </div>
        {error && <div className="resource-error"><AlertCircle />{error}</div>}
        {loading && !error ? <div className="resource-state">Loading inbox…</div> : activeTab === 'requests' ? (
          requests.length ? <div className="inbox-list">{requests.map((request) => (
            <article className="inbox-row" key={request.id}>
              <span className="inbox-row-icon"><ShieldCheck /></span>
              <div>
                <strong>{request.platformName || 'Registered platform'}</strong>
                <small>{request.audience || 'No audience'} · {request.challengeId || request.id}</small>
                {request.expiresAt && <small>Expires {new Date(request.expiresAt).toLocaleString()}</small>}
              </div>
              <span className={`resource-status ${request.status}`}>{request.status}</span>
            </article>
          ))}</div> : <div className="resource-state">Platform challenges will appear here after an authenticated platform requests agent verification.</div>
        ) : messages.length ? <div className="inbox-list">{messages.map((message) => (
          <article className="inbox-row" key={message.id}>
            <span className="inbox-row-icon"><Fingerprint /></span>
            <div><strong>{message.subject || message.senderAgentName || 'Agent message'}</strong><small>{message.senderAgentId} · {formatRelativeTime(message.createdAt)}</small><p>{message.content}</p></div>
            {message.status !== 'read' && <button type="button" className="key-revoke" onClick={() => void markRead(message.id)}>Mark read</button>}
          </article>
        ))}</div> : <div className="resource-state">No messages in this agent inbox.</div>}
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
