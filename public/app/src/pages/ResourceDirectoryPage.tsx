import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Clock3,
  Inbox,
  ListFilter,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAgents } from '../context/AgentContext';
import { agentService } from '../services/agentService';
import { api } from '../services/api';
import { platformService } from '../services/agentService';
import { CopyButton } from '../components/common/CopyButton';
import type { Agent, AgentInboxItem, AuditEvent, Platform } from '../types/agent';
import { formatRelativeTime } from '../utils/formatting';

type ViewPath = '/activity' | '/inboxes';

const pageDetails: Record<ViewPath, { title: string; subtitle: string }> = {
  '/activity': { title: 'Activity', subtitle: 'Agent authentication and verification events' },
  '/inboxes': { title: 'Inbox', subtitle: 'Requests delivered across your agents and registered Apps' },
};

export interface InboxFilters {
  apps: Platform[];
  selectedAppIds: string[];
  setSelectedAppIds: Dispatch<SetStateAction<string[]>>;
  selectedAgentIds: string[];
  setSelectedAgentIds: Dispatch<SetStateAction<string[]>>;
}

export function InboxFilterControls({ agents, apps, selectedAgentIds, setSelectedAgentIds, selectedAppIds, setSelectedAppIds, fixedAgentId }: InboxFilters & { agents: Agent[]; fixedAgentId?: string }) {
  const [openFilter, setOpenFilter] = useState<'apps' | 'agents' | null>(null);
  const toggleSelection = (current: string[], id: string, set: Dispatch<SetStateAction<string[]>>) => {
    set(current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };
  return <div className="inbox-scope-filters">
    <div
      className={`inbox-filter-menu${openFilter === 'apps' ? ' is-open' : ''}`}
      onMouseEnter={() => setOpenFilter('apps')}
      onMouseLeave={() => setOpenFilter(null)}
      onFocus={() => setOpenFilter('apps')}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpenFilter(null);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpenFilter(null);
      }}
    >
      <button
        type="button"
        aria-label="Filter Inbox by Apps"
        aria-expanded={openFilter === 'apps'}
        aria-controls="inbox-app-filter-options"
        onClick={() => setOpenFilter((current) => current === 'apps' ? null : 'apps')}
      >
        <ListFilter /> Apps{selectedAppIds.length > 0 && <span>{selectedAppIds.length}</span>}<ChevronDown />
      </button>
      {openFilter === 'apps' && (
        <div className="inbox-filter-options" id="inbox-app-filter-options" role="group" aria-label="Registered Apps">
          <strong>Registered Apps</strong>
          {apps.length ? apps.map((app) => <label key={app.id}><input type="checkbox" checked={selectedAppIds.includes(app.id)} onChange={() => toggleSelection(selectedAppIds, app.id, setSelectedAppIds)} /><span>{app.name}</span></label>) : <small>No Apps registered</small>}
          {selectedAppIds.length > 0 && <button type="button" onClick={() => setSelectedAppIds([])}>Clear Apps</button>}
        </div>
      )}
    </div>
    <div
      className={`inbox-filter-menu${openFilter === 'agents' ? ' is-open' : ''}`}
      onMouseEnter={() => setOpenFilter('agents')}
      onMouseLeave={() => setOpenFilter(null)}
      onFocus={() => setOpenFilter('agents')}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpenFilter(null);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpenFilter(null);
      }}
    >
      <button
        type="button"
        aria-label="Filter Inbox by Agents"
        aria-expanded={openFilter === 'agents'}
        aria-controls="inbox-agent-filter-options"
        onClick={() => setOpenFilter((current) => current === 'agents' ? null : 'agents')}
      >
        <ListFilter /> Agents{selectedAgentIds.length > 0 && <span>{selectedAgentIds.length}</span>}<ChevronDown />
      </button>
      {openFilter === 'agents' && (
        <div className="inbox-filter-options" id="inbox-agent-filter-options" role="group" aria-label="Registered Agents">
          <strong>Registered Agents</strong>
          {agents.length ? agents.map((agent) => <label key={agent.id}><input type="checkbox" checked={fixedAgentId ? fixedAgentId === agent.id : selectedAgentIds.includes(agent.id)} disabled={Boolean(fixedAgentId)} onChange={() => toggleSelection(selectedAgentIds, agent.id, setSelectedAgentIds)} /><span>{agent.name}</span></label>) : <small>No Agents registered</small>}
          {selectedAgentIds.length > 0 && <button type="button" onClick={() => setSelectedAgentIds([])}>Clear Agents</button>}
        </div>
      )}
    </div>
  </div>;
}

export function InboxDirectory({ fixedAgentId, filters }: { fixedAgentId?: string; filters?: InboxFilters }) {
  const { agents } = useAgents();
  const selectedAgentId = fixedAgentId || '';
  const [localApps, setLocalApps] = useState<Platform[]>([]);
  const [localSelectedAgentIds, setLocalSelectedAgentIds] = useState<string[]>([]);
  const [localSelectedAppIds, setLocalSelectedAppIds] = useState<string[]>([]);
  const apps = filters?.apps ?? localApps;
  const selectedAgentIds = filters?.selectedAgentIds ?? localSelectedAgentIds;
  const setSelectedAgentIds = filters?.setSelectedAgentIds ?? setLocalSelectedAgentIds;
  const selectedAppIds = filters?.selectedAppIds ?? localSelectedAppIds;
  const setSelectedAppIds = filters?.setSelectedAppIds ?? setLocalSelectedAppIds;
  const [requests, setRequests] = useState<AgentInboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'expired'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const requestGeneration = useRef(0);

  useEffect(() => {
    if (filters) return;
    let active = true;
    platformService.list().then((items) => { if (active) setLocalApps(items); }).catch(() => { if (active) setLocalApps([]); });
    return () => { active = false; };
  }, [Boolean(filters)]);

  const fetchInbox = useCallback(() => {
    const params = new URLSearchParams({ status: 'all', messageType: 'auth_challenge' });
    const agentFilters = selectedAgentId ? [selectedAgentId] : selectedAgentIds;
    agentFilters.forEach((id) => params.append('agentId', id));
    selectedAppIds.forEach((id) => params.append('appId', id));
    return api.get<AgentInboxItem[]>(`/dashboard/inbox?${params.toString()}`);
  }, [selectedAgentId, selectedAgentIds, selectedAppIds]);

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

  const hasFilters = selectedAgentIds.length > 0 || selectedAppIds.length > 0;

  return (
    <div className="resource-stack">
      <section className="resource-panel inbox-workspace">
        <div className="inbox-workspace-heading">
          <div className="min-w-0"><h2>{fixedAgentId ? `${agents.find((agent) => agent.id === fixedAgentId)?.name || 'Agent'} Inbox` : 'Authentication requests'}</h2><p>{fixedAgentId ? 'Requests delivered to this agent.' : 'Requests delivered across your registered agents.'}</p></div>
          {!filters && <InboxFilterControls agents={agents} apps={apps} selectedAgentIds={selectedAgentIds} setSelectedAgentIds={setSelectedAgentIds} selectedAppIds={selectedAppIds} setSelectedAppIds={setSelectedAppIds} fixedAgentId={fixedAgentId} />}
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
            <h3>{requests.length || hasFilters ? 'No requests match these filters' : 'Your Inbox is clear'}</h3>
            <p>{requests.length || hasFilters ? 'Try another status, App, Agent, or search term.' : agents.length ? 'When an App requests one of your agents, its challenge will appear here.' : 'Register an agent to receive authentication requests.'}</p>
            {!hasFilters ? <Link to="/apps">View registered Apps <ArrowUpRight /></Link> : selectedAppIds.length && selectedAgentIds.length ? <span className="inbox-empty-links"><Link to="/apps">View registered Apps <ArrowUpRight /></Link><Link to="/agents">View Agents <ArrowUpRight /></Link></span> : selectedAppIds.length ? <Link to="/apps">View registered Apps <ArrowUpRight /></Link> : <Link to="/agents">View Agents <ArrowUpRight /></Link>}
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

function ResourceDirectoryBody({ path, filters }: { path: ViewPath; filters?: InboxFilters }) {
  switch (path) {
    case '/activity': return <ActivityDirectory />;
    case '/inboxes': return <InboxDirectory filters={filters} />;
  }
}

export default function ResourceDirectoryPage() {
  const { pathname } = useLocation();
  const { agents } = useAgents();
  const path = (pathname in pageDetails ? pathname : '/activity') as ViewPath;
  const page = pageDetails[path];
  const [apps, setApps] = useState<Platform[]>([]);
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([]);
  const [selectedAppIds, setSelectedAppIds] = useState<string[]>([]);
  useEffect(() => {
    if (path !== '/inboxes') return;
    let active = true;
    platformService.list().then((items) => { if (active) setApps(items); }).catch(() => { if (active) setApps([]); });
    return () => { active = false; };
  }, [path]);
  const inboxFilters = { apps, selectedAgentIds, setSelectedAgentIds, selectedAppIds, setSelectedAppIds };
  const inboxActions = path === '/inboxes' ? <InboxFilterControls agents={agents} {...inboxFilters} /> : undefined;
  return <DashboardLayout title={page.title} subtitle={page.subtitle} primaryAction={inboxActions}><ResourceDirectoryBody path={path} filters={path === '/inboxes' ? inboxFilters : undefined} /></DashboardLayout>;
}
