import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/services/core/api';
import KnowledgeBasesPage from './KnowledgeBasesPage';

const access = vi.hoisted(() => { const state = { create: true, publish: true, apiKeysRead: true }; return { state, can: (resource: string, action: string) => resource === 'ai_api_keys' && action === 'read' ? state.apiKeysRead : action === 'create' ? state.create : action === 'publish' ? state.publish : true }; });
vi.mock('@/contexts/PermissionsContext', () => ({ usePermissions: () => ({ isReady: true, can: access.can }) }));
vi.mock('@/components/agents/AgentsTabsLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/services/core/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('@/services/agents', () => ({ getAccessibleAgents: vi.fn().mockResolvedValue({ data: [{ id: 'agent-1', name: 'Sofia' }] }) }));
const base = { id: 'base-1', name: 'Atendimento', description: 'Regras', status: 'active', legacy_default: true, lock_version: 2, entries_count: 1, published_count: 1, can_archive: true, can_publish_entries: true };
function open(path = '/agents/knowledge') { return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/agents/knowledge" element={<KnowledgeBasesPage />} /><Route path="/agents/knowledge/:baseId" element={<KnowledgeBasesPage />} /></Routes></MemoryRouter>); }
describe('knowledge bases', () => {
  beforeEach(() => { vi.clearAllMocks(); access.state.create = true; access.state.publish = true; access.state.apiKeysRead = true; });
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
  it('guards SPA section changes while an entry has unsaved edits', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? base : url === '/knowledge_entries' ? [{ id: 'entry-1', title: 'Check-in', body: 'Às 14h', content_type: 'faq', tags: [], source: '', status: 'draft', can_edit: true }] : [] } }));
    open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('heading', { name: 'Check-in' }));
    await user.clear(screen.getByLabelText('Conteúdo')); await user.type(screen.getByLabelText('Conteúdo'), 'Às 15h');
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const sourcesTab = document.querySelector('nav[aria-label="Seções da base"] button:nth-child(2)')!;
    fireEvent.click(sourcesTab);
    expect(confirmSpy).toHaveBeenCalledWith('Descartar alteração não salva?');
    expect(screen.getByLabelText('Conteúdo')).toHaveValue('Às 15h');
    expect(document.querySelector('nav[aria-label="Seções da base"] button:first-child')).toHaveAttribute('aria-current', 'page');
    confirmSpy.mockReturnValue(true);
    fireEvent.click(sourcesTab);
    await waitFor(() => expect(document.querySelector('nav[aria-label="Seções da base"] button:nth-child(2)')).toHaveAttribute('aria-current', 'page'));
    expect(screen.queryByLabelText('Conteúdo')).not.toBeInTheDocument();
    confirmSpy.mockRestore();
  });
  it('clears the section dirty guard after saving an entry', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? base : [] } }));
    vi.mocked(api.post).mockResolvedValue({ data: { data: { id: 'entry-1', title: 'Check-in', body: 'Às 14h', content_type: 'faq', tags: [], source: '', status: 'draft' } } });
    open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Nova informação' }));
    await user.type(screen.getByLabelText('Título'), 'Check-in'); await user.type(screen.getByLabelText('Conteúdo'), 'Às 14h');
    await user.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
    await waitFor(() => expect(screen.queryByLabelText('Conteúdo')).not.toBeInTheDocument());
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await user.click(screen.getByRole('button', { name: 'Fontes' }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Fontes' })).toHaveAttribute('aria-current', 'page');
    confirmSpy.mockRestore();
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
  it('shows inherited ETL defaults and saves a base provider/model override without credentials', async () => {
    const settings = { provider: null, model: null, inherited: { provider: 'openrouter', model: 'model-a' }, providers: [{ id: 'openrouter', label: 'OpenRouter', models: [{ id: 'model-a', label: 'Modelo A' }] }, { id: 'anthropic', label: 'Anthropic', models: [{ id: 'model-b', label: 'Modelo B' }] }], lock_version: 3 };
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? base : url === '/knowledge_bases/base-1/etl_settings' ? settings : [] } }));
    vi.mocked(api.patch)
      .mockResolvedValueOnce({ data: { data: { provider: 'anthropic', model: 'model-b', inherited: settings.inherited, lock_version: 4 } } })
      .mockResolvedValueOnce({ data: { data: { provider: 'openrouter', model: 'model-a', inherited: settings.inherited, lock_version: 5 } } });
    open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Processamento do grafo' }));
    const inheritedStatus = (await screen.findAllByRole('status'))[0];
    expect(inheritedStatus).toHaveTextContent('OpenRouter');
    expect(inheritedStatus).toHaveTextContent('Modelo A');
    await user.click(screen.getByRole('checkbox', { name: /Usar padrão herdado/ }));
    await user.selectOptions(screen.getByLabelText('Provedor do ETL'), 'anthropic');
    await user.selectOptions(screen.getByLabelText('Modelo do ETL'), 'model-b');
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await user.click(screen.getByRole('button', { name: 'Processamento do grafo' }));
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
    expect(screen.getByLabelText('Provedor do ETL')).toHaveValue('anthropic');
    await user.click(screen.getByRole('button', { name: 'Salvar configuração' }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/knowledge_bases/base-1/etl_settings', { provider: 'anthropic', model: 'model-b', lock_version: 3 }));
    expect(await screen.findByText('Configuração do ETL salva.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Provedor do ETL'), 'openrouter');
    await user.selectOptions(screen.getByLabelText('Modelo do ETL'), 'model-a');
    await user.click(screen.getByRole('button', { name: 'Salvar configuração' }));
    await waitFor(() => expect(api.patch).toHaveBeenLastCalledWith('/knowledge_bases/base-1/etl_settings', { provider: 'openrouter', model: 'model-a', lock_version: 4 }));
  });
  it('keeps archived ETL settings read-only', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? { ...base, status: 'archived' } : { provider: 'openai', model: 'model-a', inherited: null, providers: [{ id: 'openai', label: 'OpenAI', models: [{ id: 'model-a', label: 'Modelo A' }] }], lock_version: 1 } } }));
    open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Processamento do grafo' }));
    expect(await screen.findByText('Esta base está arquivada. A configuração é somente leitura.')).toBeInTheDocument();
    expect(screen.getByLabelText('Provedor do ETL')).toBeDisabled();
    expect(screen.getByLabelText('Modelo do ETL')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Salvar configuração' })).toBeDisabled();
  });
  it('offers an explicit reload after an ETL settings conflict', async () => {
    const settings = { provider: null, model: null, inherited: { provider: 'openrouter', model: 'model-a' }, providers: [{ id: 'anthropic', label: 'Anthropic', models: [{ id: 'model-b', label: 'Modelo B' }] }], lock_version: 3 };
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? base : settings } }));
    vi.mocked(api.patch).mockRejectedValue({ response: { status: 409 } });
    open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Processamento do grafo' }));
    await user.click(screen.getByRole('checkbox', { name: /Usar padrão herdado/ }));
    await user.selectOptions(screen.getByLabelText('Provedor do ETL'), 'anthropic');
    await user.selectOptions(screen.getByLabelText('Modelo do ETL'), 'model-b');
    await user.click(screen.getByRole('button', { name: 'Salvar configuração' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/foi alterada por outra pessoa/);
    await user.click(screen.getByRole('button', { name: 'Recarregar configuração' }));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/knowledge_bases/base-1/etl_settings'));
    expect(await screen.findByRole('checkbox', { name: /Usar padrão herdado/ })).toBeChecked();
  });
  it('shows a saved override that is no longer in the provider catalog', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? base : { provider: 'openai', model: 'retired-model', inherited: null, providers: [{ id: 'openai', label: 'OpenAI', models: [{ id: 'current-model', label: 'Modelo atual' }] }], lock_version: 5 } } }));
    open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Processamento do grafo' }));
    expect(await screen.findByText(/A escolha salva \(openai · retired-model\) não está disponível no catálogo atual/)).toBeInTheDocument();
    expect(screen.getByLabelText('Provedor do ETL')).toBeEnabled();
  });
  it('labels an inherited installation endpoint without exposing its internal provider id', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? base : { provider: null, model: null, inherited: { provider: 'legacy_openai_compatible', model: 'gpt-4.1-nano' }, providers: [], lock_version: 1 } } }));
    open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Processamento do grafo' }));
    const inheritedStatus = (await screen.findAllByRole('status'))[0];
    expect(inheritedStatus).toHaveTextContent('Endpoint da instalação');
    expect(inheritedStatus).toHaveTextContent('gpt-4.1-nano');
    expect(screen.queryByText('legacy_openai_compatible')).not.toBeInTheDocument();
    expect(screen.getByText(/Se o ETL estiver habilitado.*poderá gerar custo/)).toBeInTheDocument();
  });
  it('does not allow manual model selection when the provider catalog is unavailable', async () => {
    access.state.apiKeysRead = false;
    vi.mocked(api.get).mockImplementation(async (url: string) => ({ data: { data: url === '/knowledge_bases/base-1' ? base : { provider: null, model: null, inherited: null, providers: [], catalog_available: false, lock_version: 1 } } }));
    open('/agents/knowledge/base-1'); const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Processamento do grafo' }));
    expect(await screen.findByText(/O catálogo de provedores não está disponível/)).toBeInTheDocument();
    expect(screen.getByLabelText('Provedor do ETL')).toBeDisabled();
    expect(screen.getByLabelText('Modelo do ETL')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Salvar configuração' })).toBeDisabled();
  });
});
