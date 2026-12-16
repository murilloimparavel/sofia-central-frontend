import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import api from '@/services/core/api';
import KnowledgeAgentBindings from './KnowledgeAgentBindings';

vi.mock('@/services/agents', () => ({ getAccessibleAgents: vi.fn().mockResolvedValue({ data: [{ id: 'agent-1', name: 'Sofia' }] }) }));
vi.mock('@/contexts/PermissionsContext', () => ({ usePermissions: () => ({ can: () => true }) }));
vi.mock('@/services/core/api', () => ({ default: { get: vi.fn(), put: vi.fn() } }));

describe('knowledge agent bindings', () => {
  it('preserves other bindings and submits the current revision', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: { revision: 4, base_ids: ['other-base'] } } });
    vi.mocked(api.put).mockResolvedValue({ data: { data: { revision: 5 } } });
    render(<KnowledgeAgentBindings baseId="base-1" />);
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Agente'), 'agent-1');
    await user.click(await screen.findByRole('checkbox', { name: /Permitir consulta desta base/ }));
    await user.click(screen.getByRole('button', { name: 'Salvar acesso do agente' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/agents/agent-1/knowledge_bases', { base_ids: ['other-base', 'base-1'], expected_revision: 4 }));
    expect(await screen.findByText('Vínculo atualizado.')).toBeInTheDocument();
  });
  it('keeps the choice and explains a revision conflict', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: { revision: 1, base_ids: [] } } });
    vi.mocked(api.put).mockRejectedValue({ response: { status: 409 } });
    render(<KnowledgeAgentBindings baseId="base-1" />);
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Agente'), 'agent-1');
    const checkbox = await screen.findByRole('checkbox', { name: /Permitir consulta desta base/ });
    await user.click(checkbox);
    await user.click(screen.getByRole('button', { name: 'Salvar acesso do agente' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/vínculos foram alterados/i);
    expect(checkbox).toBeChecked();
  });
});
