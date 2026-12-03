import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Bot,
  ChevronDown,
  ChevronRight,
  Clock3,
  Inbox,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAgents } from '../context/AgentContext';
import { agentService } from '../services/agentService';
import { api } from '../services/api';
import { CopyButton } from '../components/common/CopyButton';
import { Button } from '../components/ui/Button';
import type { AgentInboxItem, AuditEvent } from '../types/agent';
import { formatRelativeTime } from '../utils/formatting';

type ViewPath = '/activity' | '/inboxes';

const pageDetails: Record<ViewPath, { title: string; subtitle: string }> = {
  '/activity': { title: 'Activity', subtitle: 'Agent authentication and verification events' },
  '/inboxes': { title: 'Inbox', subtitle: 'Platform authentication requests delivered to your agents' },
};

function InboxDirectory() {
  const { agents } = useAgents();
  const [agentId, setAgentId] = useState('');
  const selectedAgentId = agentId || agents[0]?.id || '';
  const selectedAgent = agents.find((agent) => agent.id === selectedAgentId);
  const [requests, setRequests] = useState<AgentInboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'expired'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const requestGeneration = useRef(0);

  const fetchInbox = useCallback((targetAgentId: string) =>
    api.get<AgentInboxItem[]>(
      `/agents/${encodeURIComponent(targetAgentId)}/inbox?status=all&messageType=auth_challenge`
    ), []);

  const loadInbox = useCallback(async (targetAgentId: string) => {
    const generation = ++requestGeneration.current;
    setLoading(true);
    setError('');
    try {
      const nextRequests = await fetchInbox(targetAgentId);
      if (generation === requestGeneration.current) setRequests(nextRequests);
    } catch (err) {
      if (generation === requestGeneration.current) {
        setError(err instanceof Error ? err.message : 'Unable to load inbox data.');
      }
    } finally {
      if (generation === requestGeneration.current) setLoading(false);
    }
  }, [fetchInbox]);

  useEffect(() => {
    if (!selectedAgentId) return;
    void loadInbox(selectedAgentId);
  }, [loadInbox, selectedAgentId]);

  const now = Date.now();
  const openCount = requests.filter((request) => request.status === 'pending' && (!request.expiresAt || Date.parse(request.expiresAt) > now)).length;
  const expiredCount = requests.filter((request) => Boolean(request.expiresAt && Date.parse(request.expiresAt) <= now)).length;
  const visibleRequests = useMemo(() => requests.filter((request) => {
    const expired = Boolean(request.expiresAt && Date.parse(request.expiresAt) <= now);
    if (statusFilter === 'open' && (request.status !== 'pending' || expired)) return false;
    if (statusFilter === 'expired' && !expired) return false;
    const purpose = typeof request.payload.purpose === 'string' ? request.payload.purpose : '';
    const requestId = typeof request.payload.requestId === 'string' ? request.payload.requestId : '';
    const haystack = [
      request.platformName, request.platformId, request.audience, request.challengeId,
      request.messageType, request.status, purpose, requestId,
    ].join(' ').toLowerCase();
    return haystack.includes(search.trim().toLowerCase());
  }), [now, requests, search, statusFilter]);

  if (!agents.length) {
    return <div className="resource-empty"><span className="resource-empty-icon"><Bot /></span><h2>Register an agent to view its inbox</h2><p>Platform authentication challenges are delivered to the agent&apos;s inbox and signed with its registered credential.</p><Link to="/agents/new">Register Agent <ArrowUpRight /></Link></div>;
  }

  return (
    <div className="resource-stack">
      <section className="inbox-agent-banner">
        <div className="inbox-agent-mark"><Bot /></div>
        <div className="min-w-0 flex-1">
          <div className="inbox-agent-eyebrow">Selected agent</div>
          <div className="inbox-agent-title">{selectedAgent?.name}</div>
          <div className="inbox-agent-address">{selectedAgent?.address || selectedAgent?.residence} · {selectedAgent?.byteNetwork}</div>
        </div>
        <label className="inbox-agent-picker">
          <span>Switch agent</span>
          <select
            aria-label="Select agent Inbox"
            value={selectedAgentId}
            onChange={(event) => {
              setAgentId(event.target.value);
              setExpandedId(null);
            }}
          >
            {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name} · {agent.byteNetwork}</option>)}
          </select>
        </label>
      </section>

      <div className="inbox-stat-grid">
        <div><span>Requests in Inbox</span><strong>{loading ? '—' : requests.length}</strong></div>
        <div><span>Open requests</span><strong>{loading ? '—' : openCount}</strong></div>
        <div><span>Expired</span><strong>{loading ? '—' : expiredCount}</strong></div>
      </div>

      <section className="resource-panel inbox-workspace">
        <div className="inbox-workspace-heading">
          <div><h2>Authentication requests</h2><p>Requests are signed by the agent runtime with its private key.</p></div>
          <Button variant="outline" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} loading={loading} onClick={() => void loadInbox(selectedAgentId)}>
            Refresh Inbox
          </Button>
        </div>
        <div className="inbox-filterbar">
          <div className="inbox-search"><Search /><input aria-label="Search requests" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search app, audience, purpose, or ID" /></div>
          <div className="inbox-filter-tabs" role="group" aria-label="Filter requests by state">
            {([
              ['all', `All · ${requests.length}`],
              ['open', `Open · ${openCount}`],
              ['expired', `Expired · ${expiredCount}`],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={statusFilter === value} onClick={() => setStatusFilter(value)}>{label}</button>
            ))}
          </div>
        </div>

        {error && <div role="alert" className="resource-error"><AlertCircle />Unable to load Inbox. {error}</div>}
        {loading && !requests.length ? (
          <div className="inbox-loading"><span /><span /><span /></div>
        ) : visibleRequests.length ? (
          <div className="inbox-list">
            {visibleRequests.map((request) => {
              const expired = Boolean(request.expiresAt && Date.parse(request.expiresAt) <= Date.now());
              const expanded = expandedId === request.id;
              const purpose = typeof request.payload.purpose === 'string' ? request.payload.purpose : 'Agent authentication';
              const requestId = typeof request.payload.requestId === 'string' ? request.payload.requestId : request.id;
              const protocol = typeof request.payload.protocolVersion === 'string' ? request.payload.protocolVersion : 'Descript Auth';
              const contextHash = typeof request.payload.contextHash === 'string' ? request.payload.contextHash : null;
              return (
                <article className={`inbox-item ${expanded ? 'inbox-item-expanded' : ''}`} key={request.id}>
                  <button type="button" className="inbox-row-main" aria-expanded={expanded} onClick={() => setExpandedId(expanded ? null : request.id)}>
                    <span className="inbox-row-icon"><ShieldCheck /></span>
                    <span className="inbox-row-copy">
                      <strong>{request.platformName || 'Registered App'}</strong>
                      <span>{purpose}</span>
                      <small>{request.audience || 'No audience'} · Received {formatRelativeTime(request.createdAt)}</small>
                    </span>
                    <span className={`inbox-status-pill ${expired ? 'expired' : 'open'}`}>{expired ? 'Expired' : request.status}</span>
                    {expanded ? <ChevronDown className="inbox-row-chevron" /> : <ChevronRight className="inbox-row-chevron" />}
                  </button>
                  {expanded && (
                    <div className="inbox-item-details">
                      <div className="inbox-detail-grid">
                        <div><span>Request ID</span><div><code>{requestId}</code><CopyButton text={requestId} label="Copy request ID" /></div></div>
                        <div><span>Challenge ID</span><div><code>{request.challengeId || '—'}</code>{request.challengeId && <CopyButton text={request.challengeId} label="Copy challenge ID" />}</div></div>
                        <div><span>Protocol</span><code>{protocol}</code></div>
                        <div><span>Expires</span><code>{request.expiresAt ? new Date(request.expiresAt).toLocaleString() : '—'}</code></div>
                        {contextHash && <div className="inbox-detail-wide"><span>Context hash</span><code>{contextHash}</code></div>}
                      </div>
                      <div className="inbox-detail-footer"><span><Clock3 /> {expired ? 'This challenge is no longer valid. Ask the App to issue a new request.' : 'The agent must sign this request before it expires.'}</span><Link to={`/agents/${selectedAgentId}`}>Open agent settings <ArrowUpRight /></Link></div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="inbox-empty">
            <div className="inbox-empty-icon"><Inbox /></div>
            <h3>{requests.length ? 'No requests match these filters' : 'Your Inbox is clear'}</h3>
            <p>{requests.length ? 'Try another status or search term.' : 'When a registered App requests this agent, its challenge will appear here.'}</p>
            {!requests.length && <Link to="/dashboard/credentials?section=apps">View registered Apps <ArrowUpRight /></Link>}
          </div>
        )}
      </section>

      <div className="resource-notice"><Activity /><p><strong>Agent controlled signing.</strong> The dashboard can display requests, but only the agent runtime can sign them. Use <Link to="/developers#inbox">the Python SDK Inbox guide</Link> to retrieve and sign challenges without sending the private key to Descript.</p></div>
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
