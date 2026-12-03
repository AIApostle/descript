import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowRight, Bell, Bot, CheckCircle2, Globe, Inbox, Plus, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAgents } from '../context/AgentContext';
import { platformService, agentService } from '../services/agentService';
import type { AuditEvent, Platform } from '../types/agent';
import { formatRelativeTime, truncateMiddle } from '../utils/formatting';

interface AgentEvent {
  event: AuditEvent;
  agentId: string;
  agentName: string;
  address?: string | null;
}

export default function DashboardPage() {
  const { agents, isLoading: agentsLoading } = useAgents();
  const [apps, setApps] = useState<Platform[]>([]);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [appsLoading, setAppsLoading] = useState(true);
  const [activityLoading, setActivityLoading] = useState(true);

  useEffect(() => {
    let active = true;
    platformService.list().then((next) => { if (active) setApps(next); }).catch(() => { if (active) setApps([]); }).finally(() => { if (active) setAppsLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!agents.length) {
      setEvents([]);
      setActivityLoading(agentsLoading);
      return () => { active = false; };
    }
    setActivityLoading(true);
    Promise.all(agents.map(async (agent) => ({ agent, events: await agentService.getAudit(agent.id) })))
      .then((rows) => {
        if (!active) return;
        setEvents(rows.flatMap(({ agent, events: audit }) => audit.map((event) => ({
          event,
          agentId: agent.id,
          agentName: agent.name,
          address: agent.address,
        }))).sort((a, b) => Date.parse(b.event.createdAt) - Date.parse(a.event.createdAt)).slice(0, 30));
      })
      .catch(() => { if (active) setEvents([]); })
      .finally(() => { if (active) setActivityLoading(false); });
    return () => { active = false; };
  }, [agents, agentsLoading]);

  const recentAgents = useMemo(() => [...agents].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 5), [agents]);
  const recentVerified = events.filter(({ event }) => event.eventType === 'challenge.verified').length;
  const recentInbox = events.filter(({ event }) => event.eventType === 'challenge.created').slice(0, 5);
  const appNames = useMemo(() => new Map(apps.map((app) => [app.id, app.name])), [apps]);
  const activityIcon = (eventType: string) => eventType === 'challenge.verified' ? <CheckCircle2 className="h-4 w-4" /> : eventType === 'challenge.created' ? <Inbox className="h-4 w-4" /> : eventType.includes('credential') ? <ShieldCheck className="h-4 w-4" /> : <Activity className="h-4 w-4" />;

  return (
    <DashboardLayout title="Overview" subtitle="A live view of your agents, Apps, and authentication activity.">
      <div className="space-y-6">
        <div className="grid gap-px overflow-hidden rounded-lg border border-base-200 bg-base-200 sm:grid-cols-2 xl:grid-cols-4 dark:border-base-800 dark:bg-base-800">
          {[
            { label: 'Agents', value: agents.length, loading: agentsLoading, icon: <Bot className="h-4 w-4" />, to: '/agents' },
            { label: 'Apps', value: apps.length, loading: appsLoading, icon: <Globe className="h-4 w-4" />, to: '/apps' },
            { label: 'Recent verifications', value: recentVerified, loading: activityLoading, icon: <CheckCircle2 className="h-4 w-4" />, to: '/activity' },
            { label: 'Inbox deliveries', value: recentInbox.length, loading: activityLoading, icon: <Inbox className="h-4 w-4" />, to: '/inboxes' },
          ].map((metric) => <Link key={metric.label} to={metric.to} className="flex min-h-[88px] items-center justify-between gap-4 bg-white px-4 py-4 transition-colors hover:bg-base-50 dark:bg-base-900 dark:hover:bg-base-800/60"><span><span className="flex items-center gap-2 text-xs font-medium text-base-500 dark:text-base-400">{metric.icon}{metric.label}</span><strong className="mt-2 block font-mono text-2xl font-medium tabular-nums tracking-tight text-base-950 dark:text-white">{metric.loading ? '…' : metric.value}</strong></span><ArrowRight className="h-4 w-4 text-base-400" /></Link>)}
        </div>

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,.8fr)]">
          <section className="overflow-hidden rounded-lg border border-base-200 bg-white dark:border-base-800 dark:bg-base-900">
            <div className="flex items-center justify-between border-b border-base-200 px-4 py-3 dark:border-base-800"><div><h2 className="text-sm font-semibold text-base-950 dark:text-white">Recent activity</h2><p className="mt-0.5 text-xs text-base-500">Identity changes and authentication outcomes.</p></div><Link to="/activity" className="text-xs font-semibold text-descript-600 hover:text-descript-700 dark:text-descript-300">All activity</Link></div>
            {activityLoading ? <div className="space-y-2 p-4">{[0, 1, 2].map((item) => <div key={item} className="h-12 animate-pulse rounded bg-base-100 dark:bg-base-800" />)}</div> : events.length ? <div className="divide-y divide-base-100 dark:divide-base-800">{events.slice(0, 6).map(({ event, agentId, agentName }) => {
              const platformId = typeof event.metadata.platformId === 'string' ? event.metadata.platformId : null;
              const eventLink = platformId ? `/apps/${platformId}` : `/agents/${agentId}`;
              return <Link key={event.id} to={eventLink} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-base-50 dark:hover:bg-base-800/50"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-200">{activityIcon(event.eventType)}</span><span className="min-w-0 flex-1"><strong className="block truncate text-xs font-medium text-base-900 dark:text-base-100">{event.summary}</strong><small className="mt-1 block truncate text-[11px] text-base-500">{agentName}{platformId ? ` · ${appNames.get(platformId) || 'App'}` : ''}</small></span><time className="shrink-0 text-[11px] text-base-400" dateTime={event.createdAt}>{formatRelativeTime(event.createdAt)}</time></Link>;
            })}</div> : <div className="px-5 py-10 text-center"><Activity className="mx-auto h-5 w-5 text-base-400" /><p className="mt-2 text-xs text-base-500">Activity will appear after an agent is registered or authenticates.</p></div>}
          </section>

          <section className="overflow-hidden rounded-lg border border-base-200 bg-white dark:border-base-800 dark:bg-base-900">
            <div className="flex items-center justify-between border-b border-base-200 px-4 py-3 dark:border-base-800"><div><h2 className="text-sm font-semibold text-base-950 dark:text-white">Recently registered</h2><p className="mt-0.5 text-xs text-base-500">Your latest agent identities.</p></div><Link to="/agents" aria-label="View all agents" className="text-xs font-semibold text-descript-600 dark:text-descript-300">All agents</Link></div>
            {agentsLoading && !agents.length ? <div className="space-y-2 p-4">{[0, 1, 2].map((item) => <div key={item} className="h-12 animate-pulse rounded bg-base-100 dark:bg-base-800" />)}</div> : recentAgents.length ? <div className="divide-y divide-base-100 dark:divide-base-800">{recentAgents.map((agent) => <Link key={agent.id} to={`/agents/${agent.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-base-50 dark:hover:bg-base-800/50"><span className="flex h-8 w-8 items-center justify-center rounded-md bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-200"><Bot className="h-4 w-4" /></span><span className="min-w-0 flex-1"><strong className="block truncate text-xs font-medium text-base-900 dark:text-base-100">{agent.name}</strong><small className="mt-1 block truncate text-[11px] text-base-500">{agent.address || agent.residence} · {truncateMiddle(agent.id, 10)}</small></span><time className="shrink-0 text-[11px] text-base-400" dateTime={agent.createdAt}>{formatRelativeTime(agent.createdAt)}</time></Link>)}</div> : <div className="px-5 py-9 text-center"><Bot className="mx-auto h-5 w-5 text-base-400" /><p className="mt-2 text-xs text-base-500">Register your first agent to get started.</p><Link to="/agents/new" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-descript-600 dark:text-descript-300"><Plus className="h-3.5 w-3.5" />Register Agent</Link></div>}
          </section>
        </div>

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]">
          <section className="overflow-hidden rounded-lg border border-base-200 bg-white dark:border-base-800 dark:bg-base-900">
            <div className="flex items-center justify-between border-b border-base-200 px-4 py-3 dark:border-base-800"><div><h2 className="text-sm font-semibold text-base-950 dark:text-white">Recent Inbox deliveries</h2><p className="mt-0.5 text-xs text-base-500">Authentication requests delivered to agent Inboxes.</p></div><Link to="/inboxes" className="text-xs font-semibold text-descript-600 dark:text-descript-300">Open Inbox</Link></div>
            {recentInbox.length ? <div className="divide-y divide-base-100 dark:divide-base-800">{recentInbox.map(({ event, agentId, agentName }) => { const platformId = typeof event.metadata.platformId === 'string' ? event.metadata.platformId : null; return <Link key={event.id} to={`/agents/${agentId}/inbox`} className="flex items-center gap-3 px-4 py-3 hover:bg-base-50 dark:hover:bg-base-800/50"><span className="flex h-8 w-8 items-center justify-center rounded-md bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-200"><Bell className="h-4 w-4" /></span><span className="min-w-0 flex-1"><strong className="block truncate text-xs font-medium text-base-900 dark:text-base-100">{appNames.get(platformId || '') || 'Registered App'} requested authentication</strong><small className="mt-1 block truncate text-[11px] text-base-500">{agentName} · {typeof event.metadata.audience === 'string' ? event.metadata.audience : 'No audience'}</small></span><time className="text-[11px] text-base-400" dateTime={event.createdAt}>{formatRelativeTime(event.createdAt)}</time></Link>; })}</div> : <div className="px-5 py-8 text-center text-xs text-base-500">No recent requests have been delivered to your agents.</div>}
          </section>

          <section className="overflow-hidden rounded-lg border border-base-200 bg-white dark:border-base-800 dark:bg-base-900">
            <div className="flex items-center justify-between border-b border-base-200 px-4 py-3 dark:border-base-800"><div><h2 className="text-sm font-semibold text-base-950 dark:text-white">Apps</h2><p className="mt-0.5 text-xs text-base-500">Services registered to request agent authentication.</p></div><Link to="/apps" className="text-xs font-semibold text-descript-600 dark:text-descript-300">All Apps</Link></div>
            {appsLoading ? <div className="p-4"><div className="h-12 animate-pulse rounded bg-base-100 dark:bg-base-800" /></div> : apps.length ? <div className="divide-y divide-base-100 dark:divide-base-800">{apps.slice(0, 4).map((app) => <Link key={app.id} to={`/apps/${app.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-base-50 dark:hover:bg-base-800/50"><span className="flex h-8 w-8 items-center justify-center rounded-md bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-200"><Globe className="h-4 w-4" /></span><span className="min-w-0 flex-1"><strong className="block truncate text-xs font-medium text-base-900 dark:text-base-100">{app.name}</strong><small className="mt-1 block truncate text-[11px] text-base-500">{app.domain || app.slug}</small></span><span className="text-[11px] capitalize text-base-500">{app.status}</span></Link>)}</div> : <div className="px-5 py-8 text-center"><Globe className="mx-auto h-5 w-5 text-base-400" /><p className="mt-2 text-xs text-base-500">No Apps registered yet.</p><Link to="/apps" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-descript-600 dark:text-descript-300"><Plus className="h-3.5 w-3.5" />Register App</Link></div>}
          </section>
        </div>
      </div>
    </DashboardLayout>
  );
}
