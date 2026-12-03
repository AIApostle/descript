import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { AgentKeysSection } from '../components/credentials/AgentKeysSection';
import { PlatformCredentialsSection } from '../components/credentials/PlatformCredentialsSection';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAgents } from '../context/AgentContext';
import { platformService } from '../services/agentService';
import type { Platform } from '../types/agent';

type CredentialsTab = 'all' | 'agent-keys' | 'apps';

function getCredentialsTab(section: string | null): CredentialsTab {
  switch (section) {
    case 'agent-keys':
      return section;
    case 'apps':
    case 'platforms':
      return 'apps';
    default:
      return 'all';
  }
}

export default function CredentialsPage() {
  const { agents, isLoading: agentsLoading, error: agentsError, loadAgents } = useAgents();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = getCredentialsTab(searchParams.get('section'));
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [platformsLoading, setPlatformsLoading] = useState(true);
  const [platformsError, setPlatformsError] = useState('');
  const [registerAppOpen, setRegisterAppOpen] = useState(false);

  const loadPlatforms = useCallback(async () => {
    setPlatformsLoading(true);
    try {
      const data = await platformService.list();
      setPlatforms(data);
      setPlatformsError('');
    } catch (err) {
      setPlatformsError(err instanceof Error ? err.message : 'Unable to load platforms.');
    } finally {
      setPlatformsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlatforms();
  }, [loadPlatforms]);

  const totalAgentKeyCount = agents.reduce((sum, a) => sum + a.credentials.length, 0);
  const tabs: Array<{ id: CredentialsTab; label: string; count?: number }> = [
    { id: 'all', label: 'All' },
    { id: 'agent-keys', label: 'Agent keys', count: totalAgentKeyCount },
    { id: 'apps', label: 'Apps', count: platforms.length },
  ];

  const agentAction = (
    <Link to="/agents/new" className="inline-flex h-9 items-center gap-2 rounded-md bg-descript-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-descript-700 sm:text-sm">
      <Plus className="h-4 w-4" />
      <span>Register Agent</span>
    </Link>
  );
  const appAction = (
    <button type="button" onClick={() => setRegisterAppOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-md bg-descript-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-descript-700 sm:text-sm">
      <Plus className="h-4 w-4" />
      <span>Register App</span>
    </button>
  );

  return (
    <DashboardLayout
      title="Apps & Agents"
      subtitle="Register app integrations and manage agent identity keys."
      primaryAction={activeTab === 'apps' ? appAction : agentAction}
    >
      <div className="space-y-6">
        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Developer credential sections"
          className="flex flex-wrap gap-2 border-b border-base-200 dark:border-base-800 pb-3"
        >
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams);
                  if (tab.id === 'all') nextParams.delete('section');
                  else nextParams.set('section', tab.id);
                  setSearchParams(nextParams, { replace: true });
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  selected
                    ? 'bg-descript-50 text-descript-800 border border-descript-200 dark:bg-descript-950/60 dark:text-descript-200 dark:border-descript-800'
                    : 'text-base-600 hover:bg-base-100 dark:text-base-300 dark:hover:bg-base-800'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className="rounded-full bg-base-200/80 dark:bg-base-800 px-2 py-0.5 font-mono text-[10px] text-base-700 dark:text-base-300">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Developer-managed credentials */}
        <div className="space-y-6">
          {(activeTab === 'all' || activeTab === 'agent-keys') && (
            <AgentKeysSection
              agents={agents}
              loading={agentsLoading}
              error={agentsError || ''}
              onRefresh={loadAgents}
            />
          )}

          {(activeTab === 'all' || activeTab === 'apps') && (
            <PlatformCredentialsSection
              platforms={platforms}
              loading={platformsLoading}
              error={platformsError}
              onRefresh={loadPlatforms}
              registerOpen={registerAppOpen}
              onRegisterOpenChange={setRegisterAppOpen}
              registerInHeader={activeTab === 'apps'}
            />
          )}

        </div>
      </div>
    </DashboardLayout>
  );
}
