import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationProvider } from '../context/NotificationContext';
import { ThemeProvider } from '../context/ThemeContext';
import { platformService } from '../services/agentService';
import CredentialsPage from '../pages/CredentialsPage';

beforeEach(() => {
  window.localStorage.clear();
});

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'usr_1', email: 'dev@descript.id', name: 'Dev User' },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}));

vi.mock('../context/AgentContext', () => ({
  useAgents: () => ({
    agents: [
      {
        id: 'agent_1',
        name: 'Treasury Sentinel',
        byteNetwork: 'atlas',
        residence: 'treasury',
        address: 'treasury@atlas.descript.id',
        status: 'active',
        capabilities: [],
        createdAt: '2026-12-03T10:00:00Z',
        updatedAt: '2026-12-03T10:00:00Z',
        credentials: [
          {
            id: 'cred_1',
            agentId: 'agent_1',
            algorithm: 'ed25519',
            label: 'Primary Runtime Key',
            publicKey: 'lNFhYRz1XGloVLATPy+zqCsOKCoaxsNabswbF0ZwRX0=',
            publicKeyPem: '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAlNFhYRz1XGloVLATPy+zqCsOKCoaxsNabswbF0ZwRX0=\n-----END PUBLIC KEY-----',
            fingerprint: '1d26b109826ea86b602c42d3b27ef99950b1ef6420463fdbafc696f4c2b01c4c',
            publicKeyFingerprint: '1d26b109826ea86b602c42d3b27ef99950b1ef6420463fdbafc696f4c2b01c4c',
            status: 'active',
            createdAt: '2026-12-03T10:00:00Z',
          },
        ],
      },
    ],
    isLoading: false,
    error: null,
    loadAgents: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock('../services/agentService', async () => {
  const actual = await vi.importActual<typeof import('../services/agentService')>('../services/agentService');
  return {
    ...actual,
    apiKeyService: {
      list: vi.fn().mockResolvedValue([
        {
          id: 'key_1',
          name: 'CI Worker Key',
          keyPrefix: 'dsc_live_abcd8f21',
          scopes: ['agents:read', 'verify'],
          createdAt: '2026-12-03T10:00:00Z',
          lastUsedAt: null,
          expiresAt: null,
          revokedAt: null,
        },
      ]),
      create: vi.fn(),
      revoke: vi.fn(),
    },
    platformService: {
      create: vi.fn().mockResolvedValue({
        platform: {
          id: 'plt_1',
          developerId: 'usr_1',
          name: 'DemoBank',
          slug: 'demobank',
          domain: 'demobank.example',
          allowedAudiences: ['demobank.example'],
          status: 'active',
          createdAt: '2026-12-03T10:00:00Z',
          updatedAt: '2026-12-03T10:00:00Z',
          credentials: [],
        },
        credential: {
          id: 'pcred_2',
          platformId: 'plt_1',
          clientId: 'dsc_plt_new123',
          clientSecret: 'dsc_secret_one_time_value',
          secretPrefix: 'dsc_secret_',
          scopes: ['challenges:create', 'challenges:verify'],
          status: 'active',
          createdAt: '2026-12-03T10:00:00Z',
        },
      }),
      list: vi.fn().mockResolvedValue([
        {
          id: 'plt_1',
          developerId: 'usr_1',
          name: 'DemoBank',
          slug: 'demobank',
          domain: 'demobank.example',
          allowedAudiences: ['demobank.example'],
          status: 'active',
          createdAt: '2026-12-03T10:00:00Z',
          updatedAt: '2026-12-03T10:00:00Z',
          credentials: [
            {
              id: 'pcred_1',
              platformId: 'plt_1',
              clientId: 'dsc_plt_123456',
              secretPrefix: 'dsc_sec_abc',
              scopes: ['challenges:create', 'challenges:verify'],
              status: 'active',
              createdAt: '2026-12-03T10:00:00Z',
            },
          ],
        },
      ]),
      rotateCredential: vi.fn(),
      revokeCredential: vi.fn(),
    },
    verifyService: {
      getIssuer: vi.fn().mockResolvedValue({
        issuer: 'Descript Identity Authority',
        algorithm: 'ed25519',
        publicKey: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        publicKeyPem: '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=\n-----END PUBLIC KEY-----',
        fingerprint: '3f4a2b1c9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d9c8b7a695f4e3d2c',
      }),
      verifyBytecript: vi.fn(),
    },
  };
});

describe('CredentialsPage (/dashboard/credentials)', () => {
  it('collapses the desktop sidebar with a symbol toggle and remembers the choice', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard/credentials']}>
        <ThemeProvider>
          <NotificationProvider>
            <CredentialsPage />
          </NotificationProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    const collapseButton = screen.getByRole('button', { name: 'Collapse sidebar' });
    expect(collapseButton).toHaveTextContent('<');
    fireEvent.click(collapseButton);

    const expandButton = screen.getByRole('button', { name: 'Expand sidebar' });
    expect(expandButton).toHaveTextContent('>');
    expect(window.localStorage.getItem('descript:dashboard-sidebar-collapsed')).toBe('true');
    fireEvent.click(expandButton);
    expect(window.localStorage.getItem('descript:dashboard-sidebar-collapsed')).toBe('false');
  });

  it('renders credential sections clearly and reveals masked values with the eye control', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard/credentials']}>
        <ThemeProvider>
          <NotificationProvider>
            <CredentialsPage />
          </NotificationProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Developer credentials', level: 1 })).toBeInTheDocument();
    expect(
      screen.getByText('Manage API access and credentials for your agents and platforms.')
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('CI Worker Key')).toBeInTheDocument();
    });

    expect(screen.getByText('dsc_live_••••••••8f21')).toBeInTheDocument();
    const toggleBtns = screen.getAllByRole('button', { name: 'Reveal value' });
    fireEvent.click(toggleBtns[0]);
    expect(screen.getByText('dsc_live_abcd8f21')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide value' })).toBeInTheDocument();
    expect(screen.queryByText('Hide')).not.toBeInTheDocument();
    expect(screen.getByText('Primary Runtime Key')).toBeInTheDocument();
    expect(screen.getByText('DemoBank')).toBeInTheDocument();
    expect(screen.getByText('dsc_plt_123456')).toBeInTheDocument();
    expect(screen.queryByText('Descript Identity Authority')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Verification Key/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Bytecript/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create API key' }));
    expect(screen.getByText('Read agent profiles and registered public keys.')).toBeInTheDocument();
    expect(screen.getByText('Create agents and update their profiles or keys.')).toBeInTheDocument();
    expect(screen.getByText('Verify signed agent identity data.')).toBeInTheDocument();
    expect(
      screen.getByText('These scopes limit what this key can access. Choose only the permissions this integration needs.')
    ).toBeInTheDocument();
    const scopeCheckboxes = screen.getAllByRole('checkbox');
    expect(scopeCheckboxes[0]).toBeChecked();
    expect(scopeCheckboxes[1]).not.toBeChecked();
    expect(scopeCheckboxes[2]).not.toBeChecked();
    expect(screen.queryByText(/not yet enforced/)).not.toBeInTheDocument();
  });

  it('opens platform registration from the unified section and exposes copy controls', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard/credentials?section=platforms']}>
        <ThemeProvider>
          <NotificationProvider>
            <CredentialsPage />
          </NotificationProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('DemoBank')).toBeInTheDocument());
    expect(screen.getByRole('tab', { name: /Platforms/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('CI Worker Key')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy Client ID' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy Prefix' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Platform name' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Register platform' }));
    expect(screen.getByRole('dialog', { name: 'Register a platform' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Platform name' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Refresh' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a newly issued platform secret once with a reveal and copy action', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard/credentials?section=platforms']}>
        <ThemeProvider>
          <NotificationProvider>
            <CredentialsPage />
          </NotificationProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('DemoBank')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Register platform' }));
    const dialog = screen.getByRole('dialog', { name: 'Register a platform' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Platform name' }), {
      target: { value: 'DemoBank' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Unique slug' }), {
      target: { value: 'demobank' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Register platform' }));

    await waitFor(() => expect(screen.getByText('New secret for DemoBank')).toBeInTheDocument());
    const secretPanel = screen
      .getAllByRole('status')
      .find((status) => status.textContent?.includes('New secret for DemoBank'));
    if (!secretPanel) throw new Error('New platform secret panel was not found.');
    fireEvent.click(within(secretPanel).getByRole('button', { name: 'Reveal value' }));
    expect(screen.getByText('dsc_secret_one_time_value')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy Secret' })).toBeInTheDocument();
    expect(platformService.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'DemoBank', slug: 'demobank' })
    );
  });
});
