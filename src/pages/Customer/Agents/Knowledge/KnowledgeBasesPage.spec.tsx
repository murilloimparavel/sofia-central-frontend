import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/services/core/api';
import KnowledgeBasesPage from './KnowledgeBasesPage';

const access = vi.hoisted(() => { const state = { create: true, publish: true }; return { state, can: (_resource: string, action: string) => action === 'create' ? state.create : action === 'publish' ? state.publish : true }; });
vi.mock('@/contexts/PermissionsContext', () => ({ usePermissions: () => ({ isReady: true, can: access.can }) }));
vi.mock('@/components/agents/AgentsTabsLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/services/core/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('@/services/agents', () => ({ getAccessibleAgents: vi.fn().mockResolvedValue({ data: [{ id: 'agent-1', name: 'Sofia' }] }) }));
const base = { id: 'base-1', name: 'Atendimento', description: 'Regras', status: 'active', legacy_default: true, lock_version: 2, entries_count: 1, published_count: 1, can_archive: true, can_publish_entries: true };
function open(path = '/agents/knowledge') { return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/agents/knowledge" element={<KnowledgeBasesPage />} /><Route path="/agents/knowledge/:baseId" element={<KnowledgeBasesPage />} /></Routes></MemoryRouter>); }
describe('knowledge bases', () => {
  beforeEach(() => { vi.clearAllMocks(); access.state.create = true; access.state.publish = true; });
  it('lists bases and opens the selected base with a scoped entry query', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases' ? [base] : url === '/knowledge_bases/base-1' ? base : [] } }));
    open(); const user = userEvent.setup(); await user.click(await screen.findByRole('link', { name: /Atendimento/ }));
    expect(await screen.findByRole('heading', { name: 'Atendimento' })).toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/knowledge_entries', expect.objectContaining({ params: expect.objectContaining({ knowledge_base_id: 'base-1' }) })));
  });
  it('creates a base using the CRM contract and opens its id', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases' ? [] : url === '/knowledge_bases/base-1' ? base : [] } }));
    vi.mocked(api.post).mockResolvedValue({ data: { data: base } }); open(); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Nova base/ })); await user.type(screen.getByLabelText('Nome'), 'Atendimento'); await user.type(screen.getByLabelText('Descrição'), 'Regras'); await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(api.post).toHaveBeenCalledWith('/knowledge_bases', { knowledge_base: { name: 'Atendimento', description: 'Regras' } });
    expect(await screen.findByRole('heading', { name: 'Atendimento' })).toBeInTheDocument();
  });
  it('sends lock version when saving base settings', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? base : [] } }));
    vi.mocked(api.patch).mockResolvedValue({ data: { data: { ...base, name: 'Atualizada', lock_version: 3 } } }); open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Editar base' })); await user.clear(screen.getByLabelText('Nome')); await user.type(screen.getByLabelText('Nome'), 'Atualizada'); await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(api.patch).toHaveBeenCalledWith('/knowledge_bases/base-1', { knowledge_base: { name: 'Atualizada', description: 'Regras', lock_version: 2 } });
  });
  it('does not offer publishing entries in a restricted base', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? { ...base, legacy_default: false, can_publish_entries: false } : [] } })); open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Nova informação' })); expect(screen.queryByRole('button', { name: 'Publicar' })).not.toBeInTheDocument(); expect(screen.getByText(/consulta pelos agentes depende da configuração/i)).toBeInTheDocument();
  });
  it('tests retrieval with the selected base endpoint', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? base : [] } }));
    vi.mocked(api.post).mockResolvedValue({ data: { data: [{ id: 'e1', title: 'Check-in', excerpt: 'Às 14h', source: 'Manual', graph_paths: [{ subject: 'check-in', predicate: 'starts_at', object: '14h', evidence: 'O check-in começa às 14h.' }] }] } }); open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Testar busca' })); await user.type(screen.getByLabelText('Pergunta'), 'Check-in'); await user.click(screen.getAllByRole('button', { name: 'Testar busca' })[1]);
    expect(api.post).toHaveBeenCalledWith('/knowledge_bases/base-1/test_retrieval', { query: 'Check-in' }); expect(await screen.findByText('Às 14h')).toBeInTheDocument();
    expect(screen.queryByText('Relações do grafo (1)')).not.toBeInTheDocument();
  });
  it('ignores an older retrieval response after the question changes', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? base : [] } }));
    let resolveFirst: (value: { data: { data: { id: string; title: string; excerpt: string; source: string }[] } }) => void = () => {};
    vi.mocked(api.post).mockReturnValueOnce(new Promise(resolve => { resolveFirst = resolve; }) as never)
      .mockResolvedValueOnce({ data: { data: [{ id: 'new', title: 'Atual', excerpt: 'Resposta atual', source: 'Manual' }] } } as never);
    open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Testar busca' }));
    const question = screen.getByLabelText('Pergunta');
    await user.type(question, 'primeira'); await user.click(screen.getAllByRole('button', { name: 'Testar busca' }).at(-1)!);
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    await user.clear(question); await user.type(question, 'segunda'); await user.click(screen.getAllByRole('button', { name: 'Testar busca' }).at(-1)!);
    expect(await screen.findByText('Resposta atual')).toBeInTheDocument();
    resolveFirst({ data: { data: [{ id: 'old', title: 'Antiga', excerpt: 'Resposta antiga', source: 'Manual' }] } });
    await waitFor(() => expect(screen.queryByText('Resposta antiga')).not.toBeInTheDocument());
  });
  it('imports a DOCX source into a reviewable draft', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? base : [] } }));
    vi.mocked(api.post).mockResolvedValue({ data: { data: { id: 'entry-1', title: 'Check-in', source: 'Manual de hospedagem.docx', status: 'draft' } } });
    open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Fontes' }));
    const file = new File(['docx'], 'Manual de hospedagem.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    await user.upload(screen.getByLabelText('Documento DOCX ou PDF'), file);
    await user.click(screen.getByRole('button', { name: 'Importar fonte' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/knowledge_bases/base-1/ingest_source', expect.any(FormData)));
    expect(await screen.findByText(/Fonte:.*Manual de hospedagem\.docx/)).toBeInTheDocument();
    expect(screen.getByText(/Status: Rascunho/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revisar conteúdo' })).toBeInTheDocument();
  });
  it('tests as an agent across all bases they can access', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? base : [] } }));
    vi.mocked(api.post).mockResolvedValue({ data: { data: { results: [{ id: 'e2', title: 'Horário', excerpt: 'Check-in às 14h', source: 'Manual', knowledge_base_name: 'Hospedagem', graph_paths: [{ subject: 'Quarto', predicate: 'located_in', object: 'Pousada', evidence: 'O quarto fica na Pousada.' }, { subject: 'Sofia', predicate: 'has_unknown_relation', object: 'CRM', evidence: 'Relação fora da lista.' }] }] } } });
    open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Testar busca' }));
    await user.selectOptions(screen.getByLabelText('Testar como'), 'agent');
    await user.selectOptions(await screen.findByLabelText('Agente'), 'agent-1');
    await user.type(screen.getByLabelText('Pergunta'), 'Check-in');
    await user.click(screen.getAllByRole('button', { name: 'Testar busca' }).at(-1)!);
    expect(api.post).toHaveBeenCalledWith('/agents/agent-1/knowledge_bases/test_retrieval', { query: 'Check-in' });
    expect(await screen.findByText('Hospedagem', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Check-in às 14h')).toBeInTheDocument();
    const graphDetails = screen.getByText('Relações do grafo (2)');
    expect(graphDetails.tagName).toBe('SUMMARY');
    await user.click(graphDetails);
    expect(screen.getByText('está localizado em')).toBeInTheDocument();
    expect(screen.getByText('has unknown relation')).toBeInTheDocument();
    expect(screen.getByText('Quarto')).toBeInTheDocument();
    expect(screen.getByText('Pousada')).toBeInTheDocument();
    expect(screen.getByText('O quarto fica na Pousada.')).toBeInTheDocument();
  });
});
