import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { NotificationProvider } from '../context/NotificationContext';
import { ThemeProvider } from '../context/ThemeContext';
import { platformService } from '../services/agentService';
import AppsPage from '../pages/AppsPage';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'usr_1', email: 'dev@descript.id', name: 'Dev User' },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}));

vi.mock('../services/agentService', async () => {
  const actual = await vi.importActual<typeof import('../services/agentService')>('../services/agentService');
  return {
    ...actual,
    platformService: {
      ...actual.platformService,
      list: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({
        platform: {
          id: 'plt_1',
          developerId: 'usr_1',
          name: 'Nickel Bank',
          slug: 'nickel-bank',
          domain: 'nickel.example',
          allowedAudiences: ['nickel.example'],
          status: 'active',
          createdAt: '2026-12-04T10:00:00Z',
          updatedAt: '2026-12-04T10:00:00Z',
          credentials: [],
        },
        credential: {
          id: 'pcred_1',
          platformId: 'plt_1',
          clientId: 'dsc_plt_client123',
          clientSecret: 'dsc_sec_one_time_secret',
          secretPrefix: 'dsc_sec_',
          scopes: ['challenges:create', 'challenges:verify'],
          status: 'active',
          createdAt: '2026-12-04T10:00:00Z',
        },
      }),
    },
  };
});

describe('AppsPage registration', () => {
  it('keeps new App credentials in the registration flow until the developer is done', async () => {
    render(
      <MemoryRouter initialEntries={['/apps']}>
        <ThemeProvider>
          <NotificationProvider>
            <AppsPage />
          </NotificationProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Register App' }));
    const dialog = screen.getByRole('dialog', { name: 'Register an App' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'App name' }), {
      target: { value: 'Nickel Bank' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Unique slug' }), {
      target: { value: 'nickel-bank' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Register App' }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Save your App credentials' })).toBeInTheDocument();
    });
    const credentialsDialog = screen.getByRole('dialog', { name: 'Save your App credentials' });
    expect(within(credentialsDialog).getByText('App registered: Nickel Bank')).toBeInTheDocument();
    expect(within(credentialsDialog).getByText('App ID: plt_1')).toBeInTheDocument();
    expect(within(credentialsDialog).getByText('Client ID: dsc_plt_client123')).toBeInTheDocument();
    expect(within(credentialsDialog).getByRole('button', { name: 'Copy App ID' })).toBeInTheDocument();
    expect(within(credentialsDialog).getByRole('button', { name: 'Copy Client ID' })).toBeInTheDocument();
    expect(within(credentialsDialog).getByRole('button', { name: 'Copy Secret' })).toBeInTheDocument();
    expect(within(credentialsDialog).getByRole('button', { name: 'Done' })).toBeInTheDocument();
    expect(platformService.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Nickel Bank', slug: 'nickel-bank' })
    );

    fireEvent.click(within(credentialsDialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText('dsc_sec_one_time_secret')).not.toBeInTheDocument();
  });
});
