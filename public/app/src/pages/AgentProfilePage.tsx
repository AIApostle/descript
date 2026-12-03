import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowLeft, Bot, Fingerprint, KeyRound, MapPin, ShieldCheck } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ActivityLog } from '../components/agent/ActivityLog';
import { AgentSettings } from '../components/agent/AgentSettings';
import { CredentialList } from '../components/agent/CredentialList';
import { CopyButton } from '../components/common/CopyButton';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAgents } from '../context/AgentContext';
import { agentService } from '../services/agentService';
import type { Agent, AuditEvent } from '../types/agent';
import { formatRelativeTime, formatUtcDateTime } from '../utils/formatting';
import { InboxDirectory } from './ResourceDirectoryPage';

type ProfileTab = 'overview' | 'inbox' | 'keys' | 'settings' | 'activity';
const validTabs: ProfileTab[] = ['overview', 'inbox', 'keys', 'settings', 'activity'];

export default function AgentProfilePage() {
  const { id = '' } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { upsertAgentInState } = useAgents();
  const routeTab = location.pathname.endsWith('/inbox') ? 'inbox' : searchParams.get('tab');
  const [agent, setAgent] = useState<Agent | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<ProfileTab>(validTabs.includes(routeTab as ProfileTab) ? routeTab as ProfileTab : 'overview');

  const loadAgentData = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    setError('');
    try {
      const [fetchedAgent, fetchedAudit] = await Promise.all([agentService.get(id), agentService.getAudit(id)]);
      setAgent(fetchedAgent);
      setAuditEvents(fetchedAudit);
      upsertAgentInState(fetchedAgent);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load this agent.');
    } finally {
      setIsLoading(false);
    }
  }, [id, upsertAgentInState]);

  useEffect(() => { void loadAgentData(); }, [loadAgentData]);
  useEffect(() => {
    const nextTab = location.pathname.endsWith('/inbox') ? 'inbox' : searchParams.get('tab');
    if (validTabs.includes(nextTab as ProfileTab)) setActiveTab(nextTab as ProfileTab);
  }, [location.pathname, searchParams]);

  const selectTab = (tab: ProfileTab) => {
    setActiveTab(tab);
    if (tab === 'inbox') navigate(`/agents/${id}/inbox`, { replace: true });
    else if (tab === 'overview') navigate(`/agents/${id}`, { replace: true });
    else navigate(`/agents/${id}?tab=${tab}`, { replace: true });
  };

  const tabs: Array<{ key: ProfileTab; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Overview', icon: <Bot className="h-3.5 w-3.5" /> },
    { key: 'inbox', label: 'Inbox', icon: <Activity className="h-3.5 w-3.5" /> },
    { key: 'keys', label: `Keys · ${agent?.credentials.length ?? 0}`, icon: <KeyRound className="h-3.5 w-3.5" /> },
    { key: 'settings', label: 'Settings', icon: <MapPin className="h-3.5 w-3.5" /> },
    { key: 'activity', label: 'Activity', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
  ];

  return (
    <DashboardLayout title={agent?.name || 'Agent'} subtitle={agent?.address || (isLoading ? 'Loading agent identity…' : 'Agent identity details')}>
      <div className="space-y-5">
        <Link to="/agents" className="inline-flex items-center gap-2 text-xs font-medium text-base-500 hover:text-base-900 dark:hover:text-white"><ArrowLeft className="h-3.5 w-3.5" />All agents</Link>

        {error ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{error}</div> : isLoading && !agent ? <div className="space-y-3"><div className="h-24 animate-pulse rounded-lg bg-base-100 dark:bg-base-800" /><div className="h-14 animate-pulse rounded-lg bg-base-100 dark:bg-base-800" /></div> : agent ? <>
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-base-200 bg-white px-5 py-4 dark:border-base-800 dark:bg-base-900">
            <div className="flex min-w-0 items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-base-100 text-base-700 dark:bg-base-800 dark:text-base-200"><Fingerprint className="h-5 w-5" /></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-semibold text-base-950 dark:text-white">{agent.name}</h2><span className={`rounded px-2 py-0.5 text-[10px] font-medium capitalize ${agent.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-300'}`}>{agent.status}</span></div><div className="mt-1 flex flex-wrap gap-x-3 text-xs text-base-500"><span>{agent.address || agent.residence}</span><span>{agent.byteNetwork} Network</span></div></div></div>
            <div className="flex items-center gap-2"><Link to={`/agents/${agent.id}/inbox`} className="inline-flex h-9 items-center gap-2 rounded-md border border-base-200 px-3 text-xs font-medium text-base-700 hover:bg-base-50 dark:border-base-700 dark:text-base-200 dark:hover:bg-base-800"><Activity className="h-3.5 w-3.5" />Agent Inbox</Link></div>
          </section>

          <nav className="flex flex-wrap gap-1 border-b border-base-200 dark:border-base-800" aria-label="Agent details">
            {tabs.map((tab) => <button key={tab.key} type="button" aria-current={activeTab === tab.key ? 'page' : undefined} onClick={() => selectTab(tab.key)} className={`inline-flex items-center gap-2 rounded-t-md border-b-2 px-3 py-2.5 text-xs font-medium transition-colors ${activeTab === tab.key ? 'border-descript-600 text-descript-700 dark:border-descript-400 dark:text-descript-300' : 'border-transparent text-base-500 hover:text-base-900 dark:hover:text-base-100'}`}>{tab.icon}{tab.label}</button>)}
          </nav>

          {activeTab === 'overview' && <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]">
            <section className="rounded-lg border border-base-200 bg-white dark:border-base-800 dark:bg-base-900">
              <div className="border-b border-base-200 px-4 py-3 dark:border-base-800"><h3 className="text-sm font-semibold text-base-950 dark:text-white">Identity details</h3><p className="mt-0.5 text-xs text-base-500">Stable identifiers and the current public signing keys.</p></div>
              <dl className="divide-y divide-base-100 px-4 dark:divide-base-800">
                <div className="grid grid-cols-[115px_minmax(0,1fr)] gap-3 py-3 text-xs"><dt className="text-base-500">Agent ID</dt><dd className="flex min-w-0 flex-wrap items-center gap-2 break-all font-mono text-base-800 dark:text-base-200">{agent.id}<CopyButton text={agent.id} label="Copy Agent ID" /></dd></div>
                <div className="grid grid-cols-[115px_minmax(0,1fr)] gap-3 py-3 text-xs"><dt className="text-base-500">Address</dt><dd className="break-all font-mono text-base-800 dark:text-base-200">{agent.address || 'Not assigned'}</dd></div>
                <div className="grid grid-cols-[115px_minmax(0,1fr)] gap-3 py-3 text-xs"><dt className="text-base-500">Network</dt><dd className="text-base-800 dark:text-base-200">{agent.byteNetwork}</dd></div>
                <div className="grid grid-cols-[115px_minmax(0,1fr)] gap-3 py-3 text-xs"><dt className="text-base-500">Residence</dt><dd className="text-base-800 dark:text-base-200">{agent.residence}</dd></div>
                <div className="grid grid-cols-[115px_minmax(0,1fr)] gap-3 py-3 text-xs"><dt className="text-base-500">Registered</dt><dd className="text-base-800 dark:text-base-200">{formatUtcDateTime(agent.createdAt)}</dd></div>
                <div className="grid grid-cols-[115px_minmax(0,1fr)] gap-3 py-3 text-xs"><dt className="text-base-500">Public keys</dt><dd className="text-base-800 dark:text-base-200">{agent.credentials.filter((credential) => credential.status === 'active').length} active · {agent.credentials.length} total</dd></div>
              </dl>
            </section>
            <section className="overflow-hidden rounded-lg border border-base-200 bg-white dark:border-base-800 dark:bg-base-900">
              <div className="flex items-center justify-between border-b border-base-200 px-4 py-3 dark:border-base-800"><div><h3 className="text-sm font-semibold text-base-950 dark:text-white">Recent activity</h3><p className="mt-0.5 text-xs text-base-500">Latest changes and authentication requests.</p></div><button type="button" onClick={() => selectTab('activity')} className="text-xs font-semibold text-descript-600 dark:text-descript-300">Full history</button></div>
              {auditEvents.slice(0, 6).length ? <div className="divide-y divide-base-100 dark:divide-base-800">{auditEvents.slice(0, 6).map((event) => <div key={event.id} className="flex items-start gap-3 px-4 py-3"><span className="mt-0.5 text-base-500"><Activity className="h-4 w-4" /></span><span className="min-w-0 flex-1"><strong className="block text-xs font-medium text-base-900 dark:text-base-100">{event.summary}</strong><small className="mt-1 block text-[11px] text-base-500">{event.eventType}</small></span><time className="shrink-0 text-[11px] text-base-400" dateTime={event.createdAt}>{formatRelativeTime(event.createdAt)}</time></div>)}</div> : <div className="px-4 py-9 text-center text-xs text-base-500">No activity recorded for this agent yet.</div>}
            </section>
          </div>}
          {activeTab === 'inbox' && <InboxDirectory fixedAgentId={agent.id} />}
          {activeTab === 'keys' && <CredentialList agentId={agent.id} agentStatus={agent.status} credentials={agent.credentials} onRefresh={loadAgentData} />}
          {activeTab === 'settings' && <AgentSettings agent={agent} onUpdated={(updated) => { setAgent(updated); upsertAgentInState(updated); }} />}
          {activeTab === 'activity' && <ActivityLog events={auditEvents} isLoading={isLoading} />}
        </> : <div className="py-12 text-center text-sm text-base-500">Agent not found.</div>}
      </div>
    </DashboardLayout>
  );
}
