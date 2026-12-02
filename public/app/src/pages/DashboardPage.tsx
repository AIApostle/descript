import { Activity, Bot, KeyRound, Network, Plus, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CopyButton } from '../components/common/CopyButton';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAgents } from '../context/AgentContext';
import { formatRelativeTime, truncateMiddle } from '../utils/formatting';

export default function DashboardPage() {
  const { agents, networks, isLoading, error } = useAgents();
  const activeAgents = agents.filter((agent) => agent.status === 'active').length;

  const metrics = [
    { label: 'Agents', value: agents.length, icon: <Bot className="h-4 w-4" /> },
    { label: 'Active', value: activeAgents, icon: <Activity className="h-4 w-4" /> },
    { label: 'Networks', value: networks.length, icon: <Network className="h-4 w-4" /> },
    { label: 'Public keys', value: agents.reduce((total, agent) =>
      total + agent.credentials.filter((credential) => credential.status === 'active').length, 0), icon: <KeyRound className="h-4 w-4" /> },
  ];

  return (
    <DashboardLayout
      title="Overview"
      subtitle="Identity and authentication operations"
      actions={
        <Link
          to="/agents/new"
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-descript-600 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-descript-700"
        >
          <Plus className="h-4 w-4" />
          Register Agent
        </Link>
      }
    >
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-base-200 bg-base-200 xl:grid-cols-4 dark:border-base-800 dark:bg-base-800">
        {metrics.map((metric) => (
          <div key={metric.label} className="bg-white px-5 py-5 dark:bg-base-900">
            <div className="flex items-center gap-2 text-xs font-medium text-base-500 dark:text-base-400">
              {metric.icon}
              {metric.label}
            </div>
            <div className="mt-3 text-3xl font-semibold tracking-tight text-base-950 dark:text-white">
              {isLoading ? '-' : metric.value}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="overflow-hidden rounded-xl border border-base-200 bg-white dark:border-base-800 dark:bg-base-900">
          <div className="flex h-14 items-center justify-between border-b border-base-200 px-5 dark:border-base-800">
            <div>
              <h2 className="text-sm font-semibold text-base-950 dark:text-white">Your Agents</h2>
              <p className="text-xs text-base-500 dark:text-base-400">Recently registered identities</p>
            </div>
            <Link to="/agents" className="text-xs font-semibold text-descript-600 hover:text-descript-700 dark:text-descript-400">
              View all
            </Link>
          </div>

          {error ? (
            <div className="p-8 text-sm text-red-600">Unable to load agents. {error}</div>
          ) : agents.length === 0 && !isLoading ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center px-6 text-center">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-base-100 text-base-700 dark:bg-base-800 dark:text-base-200">
                <Bot className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-base-950 dark:text-white">No agents registered</h3>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-base-600 dark:text-base-400">
                Give an agent an immutable ID, permanent Network Residence, and Ed25519 public key.
              </p>
              <Link to="/agents/new" className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-descript-600 px-4 text-sm font-semibold text-white">
                <Plus className="h-4 w-4" />
                Register Agent
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-base-200 dark:divide-base-800">
              {agents.slice(0, 6).map((agent) => (
                <Link key={agent.id} to={`/agents/${agent.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 hover:bg-base-50 dark:hover:bg-base-800/60">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-base-900 dark:text-base-100">{agent.name}</div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-base-500 dark:text-base-400">
                      <span>{agent.residence}@{agent.byteNetwork}</span>
                      <CopyButton text={agent.id} label="" />
                      <span className="truncate font-mono">{truncateMiddle(agent.id, 12)}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                      agent.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}>
                      {agent.status}
                    </span>
                    <div className="mt-1 text-[11px] text-base-400">{formatRelativeTime(agent.createdAt)}</div>
                  </div>
                </Link>
              ))}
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
                ['Register a platform', '/platforms'],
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

          <section className="rounded-xl border border-base-200 p-5 dark:border-base-800">
            <div className="text-xs font-medium uppercase tracking-[0.14em] text-base-400">Responsibility boundary</div>
            <p className="mt-3 text-sm leading-relaxed text-base-600 dark:text-base-400">
              Descript verifies identity control. Your platform applies users, roles, permissions, and sessions.
            </p>
          </section>
        </aside>
      </div>
    </DashboardLayout>
  );
}
