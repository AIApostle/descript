import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { PlatformCredentialsSection } from '../components/credentials/PlatformCredentialsSection';
import { Button } from '../components/ui/Button';
import { platformService } from '../services/agentService';
import type { Platform } from '../types/agent';

export default function AppsPage() {
  const [apps, setApps] = useState<Platform[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [registerOpen, setRegisterOpen] = useState(false);

  const loadApps = useCallback(async () => {
    setLoading(true);
    try {
      setApps(await platformService.list());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Apps.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadApps(); }, [loadApps]);

  const registerAction = (
    <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setRegisterOpen(true)}>Register App</Button>
  );

  return (
    <DashboardLayout title="Apps" subtitle="Registered services, authentication activity, and callback settings." primaryAction={registerAction}>
      <PlatformCredentialsSection
        platforms={apps}
        loading={loading}
        error={error}
        onRefresh={loadApps}
        registerOpen={registerOpen}
        onRegisterOpenChange={setRegisterOpen}
        registerInHeader
        directoryMode
      />
    </DashboardLayout>
  );
}
