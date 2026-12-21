import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/services/core/api';
import KnowledgeAgentBindings from './KnowledgeAgentBindings';

vi.mock('@/services/agents', () => ({ getAccessibleAgents: vi.fn().mockResolvedValue({ data: [{ id: 'agent-1', name: 'Sofia' }, { id: 'agent-2', name: 'Manutenção' }] }) }));
vi.mock('@/contexts/PermissionsContext', () => ({ usePermissions: () => ({ can: () => true }) }));
vi.mock('@/services/core/api', () => ({ default: { get: vi.fn(), put: vi.fn() } }));

describe('knowledge agent bindings', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it('preserves other bindings and submits the current revision', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: { revision: 4, base_ids: ['other-base'] } } });
    vi.mocked(api.put).mockResolvedValue({ data: { data: { revision: 5 } } });
    render(<KnowledgeAgentBindings baseId="base-1" />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('checkbox', { name: /Sofia/ }));
    await user.click(await screen.findByRole('checkbox', { name: /Permitir consulta desta base/ }));
    await user.click(screen.getByRole('button', { name: 'Salvar 1 alteração' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/agents/agent-1/knowledge_bases', { base_ids: ['base-1', 'other-base'], expected_revision: 4 }));
    expect(await screen.findByText('Acesso salvo para 1 agente.')).toBeInTheDocument();
  });
  it('keeps the choice and explains a revision conflict', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: { revision: 1, base_ids: [] } } });
    vi.mocked(api.put).mockRejectedValue({ response: { status: 409 } });
    render(<KnowledgeAgentBindings baseId="base-1" />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('checkbox', { name: /Sofia/ }));
    const checkbox = await screen.findByRole('checkbox', { name: /Permitir consulta desta base/ });
    await user.click(checkbox);
    await user.click(screen.getByRole('button', { name: 'Salvar 1 alteração' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/vínculos mudaram/i);
    expect(checkbox).toBeChecked();
  });
  it('selects more than one agent and saves each revision independently', async () => {
    vi.mocked(api.get).mockImplementation(async url => ({
      data: { data: url.includes('agent-1') ? { revision: 2, base_ids: [] } : { revision: 7, base_ids: [] } },
    }));
    vi.mocked(api.put).mockImplementation(async (_url, payload) => ({
      data: { data: { revision: (payload as { expected_revision: number }).expected_revision + 1 } },
    }));
    render(<KnowledgeAgentBindings baseId="base-1" />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('checkbox', { name: /Sofia/ }));
    await user.click(await screen.findByRole('checkbox', { name: /Manutenção/ }));
    expect(await screen.findAllByRole('checkbox', { name: /Permitir consulta desta base/ })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Permitir para todos' }));
    await user.click(screen.getByRole('button', { name: 'Salvar 2 alterações' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2));
    expect(api.put).toHaveBeenCalledWith('/agents/agent-1/knowledge_bases', { base_ids: ['base-1'], expected_revision: 2 });
    expect(api.put).toHaveBeenCalledWith('/agents/agent-2/knowledge_bases', { base_ids: ['base-1'], expected_revision: 7 });
    expect(await screen.findByText('Acesso salvo para 2 agentes.')).toBeInTheDocument();
  });

});
