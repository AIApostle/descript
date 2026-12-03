import { Activity, AlertCircle, Bot, KeyRound, Network, Plus, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAgents } from '../context/AgentContext';
import { formatRelativeTime, truncateMiddle } from '../utils/formatting';

export default function DashboardPage() {
  const { agents, networks, isLoading, isNetworksLoading, error } = useAgents();
  const activeAgents = agents.filter((agent) => agent.status === 'active').length;
  const activeAgentKeys = agents.reduce(
    (total, agent) => total + agent.credentials.filter((credential) => credential.status === 'active').length,
    0
  );
  const [networkFilter, setNetworkFilter] = useState('all');
  const visibleAgents = networkFilter === 'all'
    ? agents
    : agents.filter((agent) => agent.byteNetwork === networkFilter);
  const needsAttention = agents.filter((agent) => agent.status !== 'active').length;

  const metrics = [
    { label: 'Agents', value: agents.length, loading: isLoading, icon: <Bot className="h-4 w-4" /> },
    { label: 'Active', value: activeAgents, loading: isLoading, icon: <Activity className="h-4 w-4" /> },
    { label: 'Needs attention', value: needsAttention, loading: isLoading, icon: <AlertCircle className="h-4 w-4" /> },
    { label: 'Networks', value: networks.length, loading: isNetworksLoading, icon: <Network className="h-4 w-4" /> },
    { label: 'Agent public keys', value: activeAgentKeys, loading: isLoading, icon: <KeyRound className="h-4 w-4" /> },
  ];

  return (
    <DashboardLayout
      title="Overview"
      subtitle="Identity and authentication operations"
    >
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-base-200 bg-base-200 xl:grid-cols-5 dark:border-base-800 dark:bg-base-800">
        {metrics.map((metric) => (
          <div key={metric.label} className="bg-white px-5 py-5 dark:bg-base-900">
            <div className="flex items-center gap-2 text-xs font-medium text-base-500 dark:text-base-400">
              {metric.icon}
              {metric.label}
            </div>
            {metric.loading ? (
              <div className="mt-3 h-9 w-12 animate-pulse rounded-md bg-base-100 dark:bg-base-800" aria-label={`Loading ${metric.label.toLowerCase()} count`} />
            ) : (
              <div className="mt-3 font-mono text-3xl font-medium tabular-nums tracking-tight text-base-950 dark:text-white">
                {metric.value}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="overflow-hidden rounded-xl border border-base-200 bg-white dark:border-base-800 dark:bg-base-900">
          <div className="flex h-14 items-center justify-between border-b border-base-200 px-5 dark:border-base-800">
            <div>
              <h2 className="text-sm font-semibold text-base-950 dark:text-white">Agents</h2>
              <p className="text-xs text-base-500 dark:text-base-400">Recently registered identities</p>
            </div>
            <div className="flex items-center gap-3">
              <label htmlFor="overview-network" className="sr-only">Filter agents by Network</label>
              <select
                id="overview-network"
                value={networkFilter}
                onChange={(event) => setNetworkFilter(event.target.value)}
                className="max-w-40 rounded-md border border-base-200 bg-white px-2 py-1.5 text-xs text-base-700 dark:border-base-700 dark:bg-base-950 dark:text-base-200"
              >
                <option value="all">All Networks</option>
                {networks.map((network) => <option key={network.slug} value={network.slug}>{network.name}</option>)}
              </select>
              <Link to="/agents" className="text-xs font-semibold text-descript-600 hover:text-descript-700 dark:text-descript-400">All agents</Link>
            </div>
          </div>

          {error ? (
            <div className="p-8 text-sm text-red-600">Unable to load agents. {error}</div>
          ) : isLoading && agents.length === 0 ? (
            <div className="divide-y divide-base-100 dark:divide-base-800" aria-label="Loading agents">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center justify-between gap-4 px-5 py-5" aria-hidden="true">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-3 w-40 max-w-full animate-pulse rounded bg-base-100 dark:bg-base-800" />
                    <div className="h-2.5 w-56 max-w-full animate-pulse rounded bg-base-100 dark:bg-base-800" />
                  </div>
                  <div className="h-5 w-16 animate-pulse rounded bg-base-100 dark:bg-base-800" />
                </div>
              ))}
            </div>
          ) : visibleAgents.length === 0 && !isLoading ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center px-6 text-center">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-base-100 text-base-700 dark:bg-base-800 dark:text-base-200">
                <Bot className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-base-950 dark:text-white">{agents.length ? 'No agents in this Network' : 'No agents registered'}</h3>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-base-600 dark:text-base-400">
                Give an agent a permanent identity and add the key it uses to prove who it is.
              </p>
              <Link to="/agents/new" className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-descript-600 px-4 text-sm font-semibold text-white">
                <Plus className="h-4 w-4" />
                Register Agent
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-base-200 dark:divide-base-800">
              {visibleAgents.slice(0, 6).map((agent) => {
                const statusClass = agent.status === 'active'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : agent.status === 'revoked' || agent.status === 'compromised'
                    ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                    : agent.status === 'pending'
                      ? 'bg-base-100 text-base-600 dark:bg-base-800 dark:text-base-300'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300';
                return (
                  <div key={agent.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 hover:bg-base-50 dark:hover:bg-base-800/60">
                    <Link to={`/agents/${agent.id}`} className="min-w-0">
                      <div className="truncate text-sm font-semibold text-base-900 dark:text-base-100">{agent.name}</div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-base-500 dark:text-base-400">
                        <span className="truncate">{agent.address || agent.residence}</span>
                        <span className="truncate font-mono">{truncateMiddle(agent.id, 12)}</span>
                      </div>
                    </Link>
                    <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
                      <div className="text-right">
                        <span className={`inline-flex rounded-md px-2 py-1 text-[11px] font-medium capitalize ${statusClass}`}>
                          {agent.status}
                        </span>
                        <div className="mt-1 text-[11px] text-base-400">{formatRelativeTime(agent.createdAt)}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <section className="rounded-xl border border-base-200 p-5 dark:border-base-800">
            <div className="flex items-center gap-2 text-sm font-semibold text-base-950 dark:text-white">
              <ShieldCheck className="h-4 w-4 text-descript-600" />
              Quick start
            </div>
            <div className="mt-4 space-y-1">
              {[
                ['Register an agent', '/agents/new'],
                ['Understand platform identity', '/developers'],
                ['Install the Python SDK', '/developers'],
              ].map(([label, to], index) => (
                <Link key={label} to={to} className="flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm text-base-700 hover:bg-base-50 dark:text-base-300 dark:hover:bg-base-800">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-base-300 text-[10px] font-semibold dark:border-base-700">
                    {index + 1}
                  </span>
                  {label}
                </Link>
              ))}
            </div>
          </section>

        </aside>
      </div>
    </DashboardLayout>
  );
}
