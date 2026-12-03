import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  ChevronLeft,
  ChevronRight,
  Code2,
  Fingerprint,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Network,
  Plus,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

interface DashboardLayoutProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  primaryAction?: React.ReactNode;
}

const navigationGroups = [
  {
    label: 'MAIN',
    items: [
      { to: '/dashboard', label: 'Overview', icon: <LayoutDashboard /> },
      { to: '/agents', label: 'My Agents', icon: <Bot /> },
      { to: '/networks', label: 'Networks', icon: <Network /> },
    ],
  },
  {
    label: 'SECURITY & OPERATIONS',
    items: [
      { to: '/dashboard/credentials', label: 'Credentials', icon: <KeyRound /> },
      { to: '/inboxes', label: 'Inbox', icon: <Inbox /> },
      { to: '/activity', label: 'Activity', icon: <Activity /> },
    ],
  },
  {
    label: 'DEVELOPERS',
    items: [
      { to: '/developers', label: 'API & SDK', icon: <Code2 /> },
      { to: '/settings', label: 'Settings', icon: <Settings /> },
    ],
  },
];

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  children,
  title,
  subtitle,
  actions,
  primaryAction,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('descript:dashboard-sidebar-collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const { user, logout } = useAuth();
  const { isDarkMode, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    try {
      window.localStorage.setItem('descript:dashboard-sidebar-collapsed', String(sidebarCollapsed));
    } catch {
      // Keep the sidebar usable when browser storage is unavailable.
    }
  }, [sidebarCollapsed]);

  const isActive = (to: string) =>
    to === '/dashboard'
      ? location.pathname === '/dashboard'
      : to === '/dashboard/credentials'
        ? location.pathname === '/dashboard/credentials' || location.pathname === '/credentials'
        : location.pathname === to || location.pathname.startsWith(`${to}/`);

  const renderSidebar = (compact = false, navigationId: string) => (
    <div className="flex h-full flex-col bg-white dark:bg-base-950">
      <div className={`border-b border-base-200 dark:border-base-800 ${compact ? 'flex flex-col items-center px-2 pb-3 pt-5' : 'flex items-center justify-between gap-2 px-4 pb-4 pt-5'}`}>
        <Link to="/" title="Descript home" className={`flex min-w-0 items-center rounded-lg py-1.5 ${compact ? 'justify-center px-0' : 'gap-3 px-2'}`}>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-descript-600 text-white">
            <Fingerprint className="h-4 w-4" />
          </span>
          {!compact && <span className="min-w-0">
            <span className="block text-sm font-semibold tracking-tight text-base-950 dark:text-white">DESCRIPT</span>
            <span className="block text-xs text-base-500 dark:text-base-400">Developer Console</span>
          </span>}
        </Link>
        <button
          type="button"
          onClick={() => setSidebarCollapsed((value) => !value)}
          aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!compact}
          aria-controls={navigationId}
          title={compact ? 'Expand sidebar' : 'Collapse sidebar'}
          className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-md border border-base-200 font-mono text-sm text-base-500 transition-colors hover:bg-base-100 hover:text-base-900 focus-visible:ring-2 focus-visible:ring-descript-500 dark:border-base-800 dark:text-base-300 dark:hover:bg-base-900 dark:hover:text-white lg:inline-flex ${compact ? 'mt-3' : ''}`}
        >
          {compact ? <ChevronRight className="h-4 w-4" aria-hidden="true" /> : <ChevronLeft className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      <div className={compact ? 'px-2 pb-4 pt-3' : 'px-4 pb-5 pt-4'}>
        <div title="My Workspace" className={`flex items-center rounded-lg border border-base-200 bg-base-50 dark:border-base-800 dark:bg-base-900 ${compact ? 'justify-center p-2.5' : 'gap-3 px-3 py-2.5'}`}>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white text-base-500 dark:bg-base-800 dark:text-base-300">
            <Network className="h-4 w-4" />
          </span>
          {!compact && <span className="min-w-0">
            <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-base-400">Workspace</span>
            <span className="mt-0.5 block truncate text-sm font-medium text-base-800 dark:text-base-100">My Workspace</span>
          </span>}
        </div>
      </div>

      <nav id={navigationId} className={`flex-1 space-y-5 overflow-y-auto pb-5 pt-4 ${compact ? 'px-2' : 'px-3'}`} aria-label="Developer console">
        {navigationGroups.map((group) => (
          <div key={group.label} className={compact ? 'border-b border-base-100 pb-3 last:border-0 dark:border-base-900' : ''}>
            <h2 className={`mb-2 px-3 text-[10px] font-semibold tracking-[0.12em] text-base-400 ${compact ? 'sr-only' : ''}`}>
              {group.label}
            </h2>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    aria-label={compact ? item.label : undefined}
                    title={compact ? item.label : undefined}
                    className={`group flex items-center rounded-md py-2 text-[13px] transition-colors ${compact ? 'justify-center px-0' : 'gap-3 px-3'} ${
                      active
                        ? 'bg-descript-50 font-medium text-descript-800 dark:bg-descript-950/60 dark:text-descript-200'
                        : 'text-base-600 hover:bg-base-100 hover:text-base-950 dark:text-base-300 dark:hover:bg-base-900 dark:hover:text-white'
                    }`}
                  >
                    {React.cloneElement(item.icon, { className: 'h-4 w-4 shrink-0' })}
                    {!compact && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-base-200 p-3 dark:border-base-800">
        <div className={`rounded-lg px-2 py-2 ${compact ? 'flex flex-col items-center gap-2' : 'flex items-center gap-2'}`}>
          <div title={user?.name || user?.email || 'Developer'} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-base-100 text-xs font-semibold text-base-700 dark:bg-base-800 dark:text-base-200">
            {(user?.name || user?.email || 'D').slice(0, 1).toUpperCase()}
          </div>
          {!compact && <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-medium text-base-900 dark:text-base-100">{user?.name || 'Developer'}</div>
            <div className="truncate text-[11px] text-base-500 dark:text-base-400">{user?.email}</div>
          </div>}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${isDarkMode ? 'light' : 'dark'} theme`}
            title={`Switch to ${isDarkMode ? 'light' : 'dark'} theme`}
            className="rounded-md p-2 text-base-500 hover:bg-base-100 hover:text-base-900 dark:hover:bg-base-800 dark:hover:text-white"
          >
            {isDarkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-md p-2 text-base-500 hover:bg-base-100 hover:text-base-900 dark:hover:bg-base-800 dark:hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-base-50 text-base-900 dark:bg-base-950 dark:text-base-50">
      <aside className={`fixed inset-y-0 left-0 z-30 hidden border-r border-base-200 transition-[width] duration-200 ease-out dark:border-base-800 lg:block ${sidebarCollapsed ? 'w-[76px]' : 'w-[252px]'}`}>
        {renderSidebar(sidebarCollapsed, 'dashboard-sidebar-navigation')}
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-base-950/50"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 h-full w-[280px] max-w-[86vw] border-r border-base-200 shadow-xl dark:border-base-800">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 z-20 rounded-md p-2 text-base-500 hover:bg-base-100 dark:hover:bg-base-800"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebar(false, 'mobile-dashboard-sidebar-navigation')}
          </aside>
        </div>
      )}

      <div className={`min-h-screen transition-[padding] duration-200 ease-out ${sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-[252px]'}`}>
        <header className="sticky top-0 z-20 flex min-h-[64px] items-center justify-between gap-4 border-b border-base-200 bg-white/90 px-4 backdrop-blur-md dark:border-base-800 dark:bg-base-950/90 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="rounded-md p-2 text-base-600 hover:bg-base-100 dark:text-base-300 dark:hover:bg-base-900 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-base-950 dark:text-white">{title}</h1>
              {subtitle && <p className="hidden truncate text-xs text-base-500 dark:text-base-400 sm:block">{subtitle}</p>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {actions}
            {primaryAction ?? (
              <Link
                to="/agents/new"
                className="inline-flex h-9 items-center gap-2 rounded-md bg-descript-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-descript-700 active:translate-y-px sm:text-sm"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Register Agent</span>
                <span className="sm:hidden">New agent</span>
              </Link>
            )}
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-7 sm:py-8">{children}</main>
      </div>
    </div>
  );
};
