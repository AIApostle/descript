import { useMemo, useState } from 'react';
import { Activity, Bot, Plus, Search, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAgents } from '../context/AgentContext';
import { formatRelativeTime, truncateMiddle } from '../utils/formatting';

export default function AgentsPage() {
  const { agents, networks, isLoading, error } = useAgents();
  const [search, setSearch] = useState('');
  const [networkFilter, setNetworkFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const visibleAgents = useMemo(() => agents.filter((agent) => {
    if (networkFilter !== 'all' && agent.byteNetwork !== networkFilter) return false;
    if (statusFilter !== 'all' && agent.status !== statusFilter) return false;
    const query = search.trim().toLowerCase();
    return !query || [agent.name, agent.id, agent.address, agent.residence, agent.byteNetwork].some((value) => value?.toLowerCase().includes(query));
  }), [agents, networkFilter, search, statusFilter]);
  const statuses = [...new Set(agents.map((agent) => agent.status))];

  return (
    <DashboardLayout
      title="Agents"
      subtitle="Permanent identities registered to your account."
      primaryAction={<Link to="/agents/new" className="inline-flex h-9 items-center gap-2 rounded-md bg-descript-600 px-3 text-xs font-semibold text-white hover:bg-descript-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-descript-500"><Plus className="h-4 w-4" />Register Agent</Link>}
    >
      <div className="space-y-5">
        <div className="grid gap-px overflow-hidden rounded-lg border border-base-200 bg-base-200 sm:grid-cols-3 dark:border-base-800 dark:bg-base-800">
          {[
            { label: 'Registered', value: agents.length, icon: <Bot /> },
            { label: 'Active', value: agents.filter((agent) => agent.status === 'active').length, icon: <Activity /> },
            { label: 'Needs attention', value: agents.filter((agent) => !['active', 'revoked'].includes(agent.status)).length, icon: <ShieldAlert /> },
          ].map((metric) => <div key={metric.label} className="flex items-center justify-between bg-white px-4 py-3 dark:bg-base-900"><span className="flex items-center gap-2 text-xs text-base-500">{metric.icon}<span>{metric.label}</span></span><strong className="font-mono text-lg font-medium tabular-nums text-base-900 dark:text-white">{metric.value}</strong></div>)}
        </div>

        <section className="overflow-hidden rounded-lg border border-base-200 bg-white dark:border-base-800 dark:bg-base-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-200 px-4 py-3 dark:border-base-800">
            <div><h2 className="text-sm font-semibold text-base-950 dark:text-white">Registered agents</h2><p className="mt-0.5 text-xs text-base-500">Select an agent to manage its identity, keys, activity, and Inbox.</p></div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative"><span className="sr-only">Search agents</span><Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-base-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search agents" className="h-9 w-44 rounded-md border border-base-200 bg-white pl-8 pr-2 text-xs text-base-800 placeholder:text-base-400 dark:border-base-700 dark:bg-base-950 dark:text-base-100" /></label>
              <label><span className="sr-only">Filter by Network</span><select value={networkFilter} onChange={(event) => setNetworkFilter(event.target.value)} className="h-9 rounded-md border border-base-200 bg-white px-2 text-xs text-base-700 dark:border-base-700 dark:bg-base-950 dark:text-base-200"><option value="all">All Networks</option>{networks.map((network) => <option key={network.slug} value={network.slug}>{network.name}</option>)}</select></label>
              <label><span className="sr-only">Filter by status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-9 rounded-md border border-base-200 bg-white px-2 text-xs text-base-700 dark:border-base-700 dark:bg-base-950 dark:text-base-200"><option value="all">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
            </div>
          </div>
          {error && <div role="alert" className="px-4 py-3 text-sm text-red-600">Unable to load agents. {error}</div>}
          {isLoading && agents.length === 0 ? <div className="space-y-3 p-4" aria-label="Loading agents">{[0, 1, 2].map((row) => <div key={row} className="h-14 animate-pulse rounded-md bg-base-100 dark:bg-base-800" />)}</div> : visibleAgents.length ? (
            <div className="divide-y divide-base-200 dark:divide-base-800">
              {visibleAgents.map((agent) => <article key={agent.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 transition-colors hover:bg-base-50 dark:hover:bg-base-800/50">
                <Link to={`/agents/${agent.id}`} className="flex min-w-0 flex-1 items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-descript-500">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-200"><Bot className="h-4 w-4" /></span>
                  <span className="min-w-0"><strong className="block truncate text-sm font-semibold text-base-900 dark:text-base-100">{agent.name}</strong><span className="mt-1 flex flex-wrap gap-x-2 text-xs text-base-500"><span>{agent.address || agent.residence}</span><code>{truncateMiddle(agent.id, 12)}</code></span></span>
                </Link>
                <div className="flex items-center gap-3"><span className="text-right"><span className={`block rounded px-2 py-1 text-[11px] font-medium capitalize ${agent.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-300'}`}>{agent.status}</span><time className="mt-1 block text-right text-[11px] text-base-400" dateTime={agent.createdAt}>{formatRelativeTime(agent.createdAt)}</time></span><Link to={`/agents/${agent.id}/inbox`} className="rounded-md border border-base-200 px-2.5 py-2 text-xs font-medium text-base-700 hover:bg-base-50 dark:border-base-700 dark:text-base-200 dark:hover:bg-base-800">Inbox</Link></div>
              </article>)}
            </div>
          ) : <div className="px-5 py-14 text-center"><Bot className="mx-auto h-6 w-6 text-base-400" /><h3 className="mt-3 text-sm font-semibold text-base-900 dark:text-base-100">{agents.length ? 'No agents match these filters' : 'No agents registered yet'}</h3><p className="mt-1 text-xs text-base-500">{agents.length ? 'Change the search or filters to see more agents.' : 'Register an agent to create its permanent identity and signing key.'}</p>{!agents.length && <Link to="/agents/new" className="mt-4 inline-flex items-center gap-2 rounded-md bg-descript-600 px-3 py-2 text-xs font-semibold text-white hover:bg-descript-700"><Plus className="h-4 w-4" />Register Agent</Link>}</div>}
        </section>
      </div>
    </DashboardLayout>
  );
}
