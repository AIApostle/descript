import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AgentKeysSection } from '../components/credentials/AgentKeysSection';
import { DeveloperApiKeysSection } from '../components/credentials/DeveloperApiKeysSection';
import { PlatformCredentialsSection } from '../components/credentials/PlatformCredentialsSection';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAgents } from '../context/AgentContext';
import { apiKeyService, platformService } from '../services/agentService';
import type { ApiKey, Platform } from '../types/agent';

type CredentialsTab = 'all' | 'api-keys' | 'agent-keys' | 'platforms';

function getCredentialsTab(section: string | null): CredentialsTab {
  switch (section) {
    case 'api-keys':
    case 'agent-keys':
    case 'platforms':
      return section;
    default:
      return 'all';
  }
}

export default function CredentialsPage() {
  const { agents, isLoading: agentsLoading, error: agentsError, loadAgents } = useAgents();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = getCredentialsTab(searchParams.get('section'));
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [apiKeysLoading, setApiKeysLoading] = useState(true);
  const [apiKeysError, setApiKeysError] = useState('');

  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [platformsLoading, setPlatformsLoading] = useState(true);
  const [platformsError, setPlatformsError] = useState('');

  const loadApiKeys = useCallback(async () => {
    setApiKeysLoading(true);
    try {
      const data = await apiKeyService.list();
      setApiKeys(data);
      setApiKeysError('');
    } catch (err) {
      setApiKeysError(err instanceof Error ? err.message : 'Unable to load developer API keys.');
    } finally {
      setApiKeysLoading(false);
    }
  }, []);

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
    void Promise.all([loadApiKeys(), loadPlatforms()]);
  }, [loadApiKeys, loadPlatforms]);

  const totalAgentKeyCount = agents.reduce((sum, a) => sum + a.credentials.length, 0);
  const activePlatformCredCount = platforms.reduce(
    (sum, p) => sum + p.credentials.filter((c) => c.status === 'active').length,
    0
  );
  const tabs: Array<{ id: CredentialsTab; label: string; count?: number }> = [
    { id: 'all', label: 'Overview' },
    { id: 'api-keys', label: 'API keys', count: apiKeys.length },
    { id: 'agent-keys', label: 'Agent keys', count: totalAgentKeyCount },
    { id: 'platforms', label: 'Platforms', count: activePlatformCredCount },
  ];

  return (
    <DashboardLayout
      title="Developer credentials"
      subtitle="Manage API access and credentials for your agents and platforms."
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
          {(activeTab === 'all' || activeTab === 'api-keys') && (
            <DeveloperApiKeysSection
              apiKeys={apiKeys}
              loading={apiKeysLoading}
              error={apiKeysError}
              onRefresh={loadApiKeys}
            />
          )}

          {(activeTab === 'all' || activeTab === 'agent-keys') && (
            <AgentKeysSection
              agents={agents}
              loading={agentsLoading}
              error={agentsError || ''}
              onRefresh={loadAgents}
            />
          )}

          {(activeTab === 'all' || activeTab === 'platforms') && (
            <PlatformCredentialsSection
              platforms={platforms}
              loading={platformsLoading}
              error={platformsError}
              onRefresh={loadPlatforms}
            />
          )}

        </div>
      </div>
    </DashboardLayout>
  );
}
