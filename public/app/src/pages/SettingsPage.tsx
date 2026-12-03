import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { TextField } from '../components/ui/TextField';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';

export default function SettingsPage() {
  const { user, updateUser } = useAuth();
  const { showToast } = useNotification();

  const [name, setName] = useState(user?.name || '');
  const [organization, setOrganization] = useState(user?.organization || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateUser({
        name: name.trim() || undefined,
        organization: organization.trim() || undefined,
      });
      showToast('Controller profile updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="Workspace Settings" subtitle="Manage your developer profile and integration settings.">
      <div className="max-w-2xl space-y-6">
        <Card title="Controller Profile">
          <form onSubmit={handleSave} className="space-y-4">
            <TextField label="Email Address" value={user?.email || ''} disabled />
            <TextField
              label="Display Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Elena Vance"
            />
            <TextField
              label="Organization (optional)"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="Bytecraft Labs"
            />
            <div className="flex justify-end">
              <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
                Save Profile
              </Button>
            </div>
          </form>
        </Card>

        <Card title="Python SDK" subtitle="Integrate agent registration and authentication into your runtime.">
          <Link
            to="/developers"
            className="inline-flex items-center gap-2 text-sm font-semibold text-descript-600 dark:text-descript-400 hover:underline"
          >
            Read the Python SDK guide
          </Link>
        </Card>
      </div>
    </DashboardLayout>
  );
}
