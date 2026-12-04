import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { InboxFilterControls } from '../pages/ResourceDirectoryPage';
import type { Agent, Platform } from '../types/agent';

const apps: Platform[] = [
  {
    id: 'app_1',
    developerId: 'dev_1',
    name: 'Nickel Bank',
    slug: 'nickel-bank',
    allowedAudiences: [],
    status: 'active',
    createdAt: '2026-12-04T10:00:00Z',
    updatedAt: '2026-12-04T10:00:00Z',
    credentials: [],
  },
];

const agents: Agent[] = [
  {
    id: 'agent_1',
    name: 'Buyer',
    byteNetwork: 'atlas',
    residence: 'buyer',
    status: 'active',
    capabilities: [],
    createdAt: '2026-12-04T10:00:00Z',
    updatedAt: '2026-12-04T10:00:00Z',
    credentials: [],
  },
];

function InboxFilterControlsHarness() {
  const [selectedAppIds, setSelectedAppIds] = useState<string[]>([]);
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([]);
  return (
    <InboxFilterControls
      apps={apps}
      agents={agents}
      selectedAppIds={selectedAppIds}
      setSelectedAppIds={setSelectedAppIds}
      selectedAgentIds={selectedAgentIds}
      setSelectedAgentIds={setSelectedAgentIds}
    />
  );
}

describe('InboxFilterControls', () => {
  it('opens suggestions on hover and keeps only one filter menu open', () => {
    render(<InboxFilterControlsHarness />);

    const appButton = screen.getByRole('button', { name: 'Filter Inbox by Apps' });
    const agentButton = screen.getByRole('button', { name: 'Filter Inbox by Agents' });

    expect(screen.queryByRole('group', { name: 'Registered Apps' })).not.toBeInTheDocument();
    fireEvent.mouseEnter(appButton);
    expect(screen.getByRole('group', { name: 'Registered Apps' })).toBeInTheDocument();
    expect(appButton).toHaveAttribute('aria-expanded', 'true');

    fireEvent.mouseEnter(agentButton);
    expect(screen.queryByRole('group', { name: 'Registered Apps' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Registered Agents' })).toBeInTheDocument();
    expect(agentButton).toHaveAttribute('aria-expanded', 'true');
  });
});
