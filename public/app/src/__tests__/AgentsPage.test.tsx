import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../context/ThemeContext';
import AgentsPage from '../pages/AgentsPage';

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
        credentials: [],
      },
    ],
    networks: [],
    isLoading: false,
    error: null,
  }),
}));

describe('AgentsPage', () => {
  it('shows the status by the agent name and links to manage the agent', () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <AgentsPage />
        </ThemeProvider>
      </MemoryRouter>
    );

    const manageLink = screen.getByRole('link', { name: /Manage agent/ });
    expect(manageLink).toHaveAttribute('href', '/agents/agent_1');
    expect(manageLink).toHaveTextContent('Treasury Sentinel');
    expect(manageLink).toHaveTextContent('active');
    expect(manageLink).not.toHaveTextContent('Inbox');
  });
});
