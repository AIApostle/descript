import {
  Activity,
  ArrowRight,
  Bot,
  Code2,
  KeyRound,
  Network,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { DashboardLayout } from '../components/layout/DashboardLayout';

const content = {
  '/platforms': {
    title: 'My Platforms',
    subtitle: 'Relying applications that verify your agents',
    icon: <ShieldCheck className="h-5 w-5" />,
    label: 'No platforms registered',
    body: 'Register a platform to issue authentication challenges and verify agent signatures.',
  },
  '/networks': {
    title: 'Networks',
    subtitle: 'Namespaces for permanent agent Residences',
    icon: <Network className="h-5 w-5" />,
    label: 'Available Networks',
    body: 'Residences are unique within a Network and cannot be renamed or reassigned.',
  },
  '/credentials': {
    title: 'Credentials & Keys',
    subtitle: 'Developer credentials, platform secrets, and agent public keys',
    icon: <KeyRound className="h-5 w-5" />,
    label: 'Credential separation',
    body: 'Agent private keys remain outside Descript. Platform secrets are server-only.',
  },
  '/activity': {
    title: 'Authentication Activity',
    subtitle: 'Challenge issuance and verification outcomes',
    icon: <Activity className="h-5 w-5" />,
    label: 'No authentication activity',
    body: 'Verification events will appear here after a platform completes a challenge flow.',
  },
};

export default function ResourceDirectoryPage() {
  const { pathname } = useLocation();
  const page = content[pathname as keyof typeof content] ?? content['/activity'];

  return (
    <DashboardLayout title={page.title} subtitle={page.subtitle} actions={
      pathname === '/platforms' ? (
        <button type="button" className="inline-flex h-9 items-center gap-2 rounded-lg bg-descript-600 px-3.5 text-sm font-semibold text-white">
          <Plus className="h-4 w-4" />
          Register Platform
        </button>
      ) : null
    }>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="rounded-xl border border-base-200 bg-white dark:border-base-800 dark:bg-base-900">
          <div className="flex min-h-[360px] flex-col items-center justify-center px-6 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-base-100 text-base-700 dark:bg-base-800 dark:text-base-200">
              {page.icon}
            </div>
            <h2 className="text-lg font-semibold text-base-950 dark:text-white">{page.label}</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-base-600 dark:text-base-400">{page.body}</p>
            {pathname === '/platforms' && (
              <button type="button" className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg border border-base-300 px-4 text-sm font-semibold text-base-800 dark:border-base-700 dark:text-base-100">
                Register your first platform
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <div className="rounded-xl border border-base-200 p-5 dark:border-base-800">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-base-900 dark:text-base-100">
              <Bot className="h-4 w-4 text-descript-600" />
              Agent identity
            </div>
            <p className="text-sm leading-relaxed text-base-600 dark:text-base-400">
              Authentication proves control of an Agent ID. It does not grant application permissions.
            </p>
          </div>
          <Link to="/developers" className="flex items-center justify-between rounded-xl border border-base-200 p-5 text-sm font-semibold text-base-900 hover:border-descript-300 dark:border-base-800 dark:text-base-100">
            Integration guide
            <Code2 className="h-4 w-4" />
          </Link>
        </aside>
      </div>
    </DashboardLayout>
  );
}
