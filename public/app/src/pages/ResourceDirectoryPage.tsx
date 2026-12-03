import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Bot,
  ShieldCheck,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAgents } from '../context/AgentContext';
import { agentService, networkService } from '../services/agentService';
import { api } from '../services/api';
import type { AgentInboxItem, AuditEvent, ByteNetwork } from '../types/agent';
import { formatRelativeTime } from '../utils/formatting';

type ViewPath = '/networks' | '/activity' | '/inboxes';

const pageDetails: Record<ViewPath, { title: string; subtitle: string }> = {
  '/networks': { title: 'Networks', subtitle: 'Namespaces for agent identities and Residences' },
  '/activity': { title: 'Activity', subtitle: 'Agent authentication and verification events' },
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
      if (active) setError(err instanceof Error ? err.message : 'Unable to load activity.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [agents]);

  if (loading) return <div className="resource-state">Loading activity…</div>;
  if (error) return <div className="resource-error"><AlertCircle />Unable to load activity. {error}</div>;
  if (!events.length) return <div className="resource-empty"><span className="resource-empty-icon"><Activity /></span><h2>No activity yet</h2><p>Agent authentication and verification events will appear here.</p></div>;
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
