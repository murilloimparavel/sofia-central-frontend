import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/services/core/api';
import KnowledgeBasesSection from './KnowledgeBasesSection';

const permissions = vi.hoisted(() => ({ can: vi.fn<(resource: string, action: string) => boolean>().mockReturnValue(true), isReady: true }));
vi.mock('@/contexts/PermissionsContext', () => ({ usePermissions: () => permissions }));
vi.mock('@/services/core/api', () => ({ default: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }));

const bases = [
  { id: 'base-1', name: 'Atendimento', status: 'active' },
  { id: 'base-2', name: 'Manutenção', status: 'active' },
  { id: 'base-3', name: 'Antiga', status: 'archived' },
];

beforeEach(() => {
  vi.clearAllMocks();
  permissions.can.mockReturnValue(true);
  vi.mocked(api.get).mockImplementation(async (url: string) => ({
    data: { data: url === '/knowledge_bases' ? bases : { revision: 2, base_ids: ['base-1'] } },
  }));
});

describe('KnowledgeBasesSection', () => {
  it('saves multiple active bases with the current revision and tests saved access', async () => {
    vi.mocked(api.put).mockResolvedValue({ data: { data: { revision: 3 } } });
    vi.mocked(api.post).mockResolvedValue({ data: { data: { results: [
      { id: 'entry-1', title: 'Horário', excerpt: 'A partir das 14h', knowledge_base_name: 'Atendimento' },
    ] } } });
    const user = userEvent.setup();
    render(<KnowledgeBasesSection agentId="agent-1" />);
    await user.click(screen.getByRole('button', { name: 'Gerenciar bases vinculadas' }));
    const first = await screen.findByRole('checkbox', { name: /Atendimento/ });
    expect(first).toBeChecked();
    expect(screen.queryByRole('checkbox', { name: /Antiga/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Manutenção/ }));
    expect(screen.getByRole('button', { name: 'Testar busca' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Salvar vínculos' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/agents/agent-1/knowledge_bases', {
      base_ids: ['base-1', 'base-2'], expected_revision: 2,
    }));
    expect(await screen.findByText('Acesso às bases salvo.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Pergunta'), 'Horário?');
    await user.click(screen.getByRole('button', { name: 'Testar busca' }));
    expect(await screen.findByText('A partir das 14h')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/agents/agent-1/knowledge_bases/test_retrieval', { query: 'Horário?' });
  });

  it('preserves changes on conflict and can reload the current revision', async () => {
    vi.mocked(api.put).mockRejectedValue({ response: { status: 409 } });
    const user = userEvent.setup();
    render(<KnowledgeBasesSection agentId="agent-1" />);
    await user.click(screen.getByRole('button', { name: 'Gerenciar bases vinculadas' }));
    const second = await screen.findByRole('checkbox', { name: /Manutenção/ });
    await user.click(second);
    await user.click(screen.getByRole('button', { name: 'Salvar vínculos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/alterados por outra pessoa/);
    expect(second).toBeChecked();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Recarregar' }));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /Manutenção/ })).not.toBeChecked());
    confirm.mockRestore();
  });

  it('keeps selection read-only without update permission', async () => {
    permissions.can.mockImplementation((...args) => args[1] === 'read');
    const user = userEvent.setup();
    render(<KnowledgeBasesSection agentId="agent-1" />);
    await user.click(screen.getByRole('button', { name: 'Gerenciar bases vinculadas' }));
    expect(await screen.findByRole('checkbox', { name: /Atendimento/ })).toBeDisabled();
    expect(screen.getByText('Seu acesso é somente leitura.')).toBeInTheDocument();
    expect(api.put).not.toHaveBeenCalled();
  });
});
