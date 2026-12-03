import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { NotificationProvider } from '../context/NotificationContext';
import { ThemeProvider } from '../context/ThemeContext';
import CredentialsPage from '../pages/CredentialsPage';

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
  it('renders overview metrics, all four sections, and masked prefixes from live backend data', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard/credentials']}>
        <ThemeProvider>
          <NotificationProvider>
            <CredentialsPage />
          </NotificationProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Credentials & Keys', level: 1 })).toBeInTheDocument();
    expect(
      screen.getByText('Manage the credentials and cryptographic keys that secure your Descript integrations.')
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('CI Worker Key')).toBeInTheDocument();
    });

    expect(screen.getByText('dsc_live_••••••••8f21')).toBeInTheDocument();
    const toggleBtns = screen.getAllByRole('button', { name: 'Reveal value' });
    fireEvent.click(toggleBtns[0]);
    expect(screen.getByText('dsc_live_abcd8f21')).toBeInTheDocument();
    expect(screen.getByText('Primary Runtime Key')).toBeInTheDocument();
    expect(screen.getByText('DemoBank')).toBeInTheDocument();
    expect(screen.getByText('dsc_plt_123456')).toBeInTheDocument();
    expect(screen.getByText('Descript Identity Authority')).toBeInTheDocument();
  });
});
