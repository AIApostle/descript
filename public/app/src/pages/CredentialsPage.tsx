import { useCallback, useEffect, useState } from 'react';
import { Fingerprint, Globe, KeyRound, ShieldCheck } from 'lucide-react';
import { AgentKeysSection } from '../components/credentials/AgentKeysSection';
import { DeveloperApiKeysSection } from '../components/credentials/DeveloperApiKeysSection';
import { PlatformCredentialsSection } from '../components/credentials/PlatformCredentialsSection';
import { VerificationKeysSection } from '../components/credentials/VerificationKeysSection';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAgents } from '../context/AgentContext';
import { apiKeyService, platformService, verifyService } from '../services/agentService';
import type { ApiKey, IssuerInfo, Platform } from '../types/agent';

type CredentialsTab = 'all' | 'api-keys' | 'agent-keys' | 'platforms' | 'verification-keys';

export default function CredentialsPage() {
  const { agents, isLoading: agentsLoading, error: agentsError, loadAgents } = useAgents();

  const [activeTab, setActiveTab] = useState<CredentialsTab>('all');
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [apiKeysLoading, setApiKeysLoading] = useState(true);
  const [apiKeysError, setApiKeysError] = useState('');

  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [platformsLoading, setPlatformsLoading] = useState(true);
  const [platformsError, setPlatformsError] = useState('');

  const [issuer, setIssuer] = useState<IssuerInfo | null>(null);
  const [issuerLoading, setIssuerLoading] = useState(true);
  const [issuerError, setIssuerError] = useState('');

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

  const loadIssuer = useCallback(async () => {
    setIssuerLoading(true);
    try {
      const data = await verifyService.getIssuer();
      setIssuer(data);
      setIssuerError('');
    } catch (err) {
      setIssuerError(err instanceof Error ? err.message : 'Unable to load Descript verification keys.');
    } finally {
      setIssuerLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.all([loadApiKeys(), loadPlatforms(), loadIssuer()]);
  }, [loadApiKeys, loadPlatforms, loadIssuer]);

  const nowMs = Date.now();
  const activeApiKeyCount = apiKeys.filter(
    (k) => !k.revokedAt && (!k.expiresAt || new Date(k.expiresAt).getTime() > nowMs)
  ).length;
  const totalAgentKeyCount = agents.reduce((sum, a) => sum + a.credentials.length, 0);
  const activePlatformCredCount = platforms.reduce(
    (sum, p) => sum + p.credentials.filter((c) => c.status === 'active').length,
    0
  );
  const verificationKeyCount = issuer ? 1 : 0;

  const metrics = [
    {
      label: 'Active Developer API Keys',
      value: apiKeysLoading && apiKeys.length === 0 ? '—' : activeApiKeyCount,
      icon: <KeyRound className="h-4 w-4" />,
    },
    {
      label: 'Registered Agent Public Keys',
      value: agentsLoading && agents.length === 0 ? '—' : totalAgentKeyCount,
      icon: <Fingerprint className="h-4 w-4" />,
    },
    {
      label: 'Active Platform Credentials',
      value: platformsLoading && platforms.length === 0 ? '—' : activePlatformCredCount,
      icon: <Globe className="h-4 w-4" />,
    },
    {
      label: 'Descript Verification Keys',
      value: issuerLoading && !issuer ? '—' : verificationKeyCount,
      icon: <ShieldCheck className="h-4 w-4" />,
    },
  ];

  const tabs: Array<{ id: CredentialsTab; label: string; count?: number }> = [
    { id: 'all', label: 'All Sections' },
    { id: 'api-keys', label: 'Developer API Keys', count: apiKeys.length },
    { id: 'agent-keys', label: 'Agent Keys', count: totalAgentKeyCount },
    { id: 'platforms', label: 'Platform Credentials', count: activePlatformCredCount },
    { id: 'verification-keys', label: 'Descript Verification Keys', count: verificationKeyCount },
  ];

  return (
    <DashboardLayout
      title="Credentials & Keys"
      subtitle="Manage the credentials and cryptographic keys that secure your Descript integrations."
    >
      <div className="space-y-6">
        {/* Overview Metrics */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-base-200 bg-base-200 xl:grid-cols-4 dark:border-base-800 dark:bg-base-800">
          {metrics.map((metric) => (
            <div key={metric.label} className="bg-white px-5 py-5 dark:bg-base-900">
              <div className="flex items-center gap-2 text-xs font-medium text-base-500 dark:text-base-400">
                {metric.icon}
                <span>{metric.label}</span>
              </div>
              <div className="mt-3 text-3xl font-semibold tracking-tight text-base-950 dark:text-white">
                {metric.value}
              </div>
            </div>
          ))}
        </div>

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Credentials and keys sections"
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
                onClick={() => setActiveTab(tab.id)}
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

        {/* Four Primary Sections */}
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

          {(activeTab === 'all' || activeTab === 'verification-keys') && (
            <VerificationKeysSection
              issuer={issuer}
              loading={issuerLoading}
              error={issuerError}
              onRefresh={loadIssuer}
            />
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
