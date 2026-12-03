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
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAgents } from '../context/AgentContext';
import { agentService } from '../services/agentService';
import { api } from '../services/api';
import { CopyButton } from '../components/common/CopyButton';
import type { AgentInboxItem, AuditEvent } from '../types/agent';
import { formatRelativeTime } from '../utils/formatting';

type ViewPath = '/activity' | '/inboxes';

const pageDetails: Record<ViewPath, { title: string; subtitle: string }> = {
  '/activity': { title: 'Activity', subtitle: 'Agent authentication and verification events' },
  '/inboxes': { title: 'Inbox', subtitle: 'Platform authentication requests delivered to your agents' },
};

export function InboxDirectory({ fixedAgentId }: { fixedAgentId?: string }) {
  const { agents } = useAgents();
  const selectedAgentId = fixedAgentId || '';
  const [requests, setRequests] = useState<AgentInboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'expired'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const requestGeneration = useRef(0);

  const fetchInbox = useCallback(() => {
    const params = new URLSearchParams({ status: 'all', messageType: 'auth_challenge' });
    if (selectedAgentId) params.set('agentId', selectedAgentId);
    return api.get<AgentInboxItem[]>(`/dashboard/inbox?${params.toString()}`);
  }, [selectedAgentId]);

  const loadInbox = useCallback(async () => {
    const generation = ++requestGeneration.current;
    setLoading(true);
    setError('');
    try {
      const nextRequests = await fetchInbox();
      if (generation === requestGeneration.current) setRequests(nextRequests);
    } catch (err) {
      if (generation === requestGeneration.current) {
        setError(err instanceof Error ? err.message : 'Unable to load inbox data.');
      }
    } finally {
      if (generation === requestGeneration.current) setLoading(false);
    }
  }, [fetchInbox]);

  useEffect(() => { void loadInbox(); }, [loadInbox]);

  const now = Date.now();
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
    return <div className="resource-empty"><span className="resource-empty-icon"><Bot /></span><h2>Your Inbox is ready</h2><p>Authentication requests delivered to your agents will appear here.</p><Link to="/agents/new">Register Agent <ArrowUpRight /></Link></div>;
  }

  return (
    <div className="resource-stack">
      <section className="resource-panel inbox-workspace">
        <div className="inbox-workspace-heading">
          <div className="min-w-0"><h2>{fixedAgentId ? `${agents.find((agent) => agent.id === fixedAgentId)?.name || 'Agent'} Inbox` : 'Authentication requests'}</h2><p>{fixedAgentId ? 'Requests delivered to this agent.' : 'Requests delivered across your registered agents.'}</p></div>
        </div>
        <div className="inbox-filterbar">
          <div className="inbox-search"><Search /><input aria-label="Search requests" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search app, audience, purpose, or ID" /></div>
          <div className="inbox-filter-tabs" role="group" aria-label="Filter requests by state">
            {([
              ['all', 'All'],
              ['open', 'Open'],
              ['expired', 'Expired'],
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
                      <small>{request.agentName || agents.find((agent) => agent.id === request.agentId)?.name || 'Agent'} · {request.audience || 'No audience'} · Received {formatRelativeTime(request.createdAt)}</small>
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
                      <div className="inbox-detail-footer"><span><Clock3 /> {expired ? 'This challenge is no longer valid. Ask the App to issue a new request.' : 'This challenge expires at the time shown above.'}</span><Link to={`/agents/${request.agentId}/inbox`}>Open agent Inbox <ArrowUpRight /></Link></div>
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
            {!requests.length && <Link to="/apps">View registered Apps <ArrowUpRight /></Link>}
          </div>
        )}
      </section>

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
  const inboxActions = path === '/inboxes' ? <div className="flex items-center gap-2"><Link className="inbox-scope-link" to="/apps">Apps <ArrowUpRight /></Link><Link className="inbox-scope-link" to="/agents">Agents <ArrowUpRight /></Link></div> : undefined;
  return <DashboardLayout title={page.title} subtitle={page.subtitle} primaryAction={inboxActions}><ResourceDirectoryBody path={path} /></DashboardLayout>;
}
