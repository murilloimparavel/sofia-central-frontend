import { useEffect, useState } from 'react';
import { Button, Dialog, DialogContent, DialogTitle } from '@evoapi/design-system';
import { BookOpen, Search } from 'lucide-react';
import { usePermissions } from '@/contexts/PermissionsContext';
import api from '@/services/core/api';

type Base = { id: string; name: string; description?: string | null; status: string };
type Binding = { revision: number; base_ids: string[] };
type Evidence = { id: string; title: string; excerpt: string; knowledge_base_name?: string };
const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every(id => b.includes(id));

export default function KnowledgeBasesSection({ agentId }: { agentId: string }) {
  const { can, isReady } = usePermissions();
  const readable = can('ai_agents', 'read') && can('ai_knowledge', 'read');
  const editable = can('ai_agents', 'update') && can('ai_knowledge', 'update');
  const [open, setOpen] = useState(false);
  const [bases, setBases] = useState<Base[]>([]);
  const [binding, setBinding] = useState<Binding | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [conflict, setConflict] = useState(false);
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Evidence[] | null>(null);
  const [testing, setTesting] = useState(false);
  const dirty = !!binding && !sameIds(selected, binding.base_ids);

  useEffect(() => {
    if (!isReady || !readable || !agentId) return;
    let current = true;
    setLoading(true); setBinding(null); setError(''); setNotice(''); setResults(null); setConflict(false);
    Promise.all([api.get('/knowledge_bases'), api.get(`/agents/${agentId}/knowledge_bases`)])
      .then(([baseResponse, bindingResponse]) => {
        if (!current) return;
        const list = baseResponse.data.data as Base[];
        const saved = bindingResponse.data.data as Binding;
        setBases(Array.isArray(list) ? list : []);
        setBinding(saved); setSelected(saved.base_ids);
      })
      .catch(() => { if (current) setError('Não foi possível carregar os vínculos. Verifique suas permissões e tente novamente.'); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [isReady, readable, agentId, reload]);

  useEffect(() => {
    if (!open || !dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [open, dirty]);

  const close = () => {
    if (saving || testing) return;
    if (dirty && !window.confirm('Descartar alterações de acesso não salvas?')) return;
    setOpen(false); setFilter(''); setQuery(''); setResults(null);
  };
  const toggle = (id: string) => {
    setSelected(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]);
    setNotice(''); setResults(null);
  };
  const save = async () => {
    if (!binding || !dirty || !editable || saving || conflict || selected.length > 100) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await api.put(`/agents/${agentId}/knowledge_bases`, {
        base_ids: selected, expected_revision: binding.revision,
      });
      setBinding({ revision: response.data.data.revision, base_ids: selected });
      setNotice('Acesso às bases salvo.'); setResults(null);
    } catch (failure: unknown) {
      const status = (failure as { response?: { status?: number } }).response?.status;
      if (status === 409) setConflict(true);
      setError(status === 409
        ? 'Os vínculos foram alterados por outra pessoa. Recarregue antes de salvar.'
        : status === 403 ? 'Você não tem permissão para alterar estes vínculos.'
        : status === 422 ? 'Uma ou mais bases não estão disponíveis. Recarregue para conferir a seleção.'
        : status === 503 ? 'A verificação do agente está indisponível. Tente novamente mais tarde.'
        : 'Não foi possível salvar o acesso às bases.');
    } finally { setSaving(false); }
  };
  const test = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!query.trim() || dirty || testing || !binding) return;
    setTesting(true); setError(''); setResults(null);
    try {
      const response = await api.post(`/agents/${agentId}/knowledge_bases/test_retrieval`, { query: query.trim() });
      setResults(response.data.data.results);
    } catch { setError('Não foi possível testar a busca deste agente.'); }
    finally { setTesting(false); }
  };
  const visible = bases.filter(base => base.status === 'active' &&
    `${base.name} ${base.description || ''}`.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()));

  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">Defina quais bases este agente pode consultar. É possível vincular várias bases.</p>
    {!isReady ? <p role="status" className="text-sm text-muted-foreground">Verificando permissões…</p>
      : !readable ? <p className="text-sm text-muted-foreground">Você não tem permissão para consultar as bases deste agente.</p>
      : <>
        {loading && <p role="status" className="text-sm text-muted-foreground">Carregando vínculos…</p>}
        {!loading && binding && <div className="space-y-2">
          <p className="text-sm font-medium">{binding.base_ids.length} {binding.base_ids.length === 1 ? 'base vinculada' : 'bases vinculadas'}</p>
          {binding.base_ids.length > 0 && <div className="flex flex-wrap gap-2">
            {binding.base_ids.map(id => <span key={id} className="rounded-full bg-muted px-3 py-1 text-xs">
              {bases.find(base => base.id === id)?.name || 'Base vinculada'}
            </span>)}
          </div>}
        </div>}
        {!open && error && <div role="alert" className="text-sm text-destructive">{error}
          <button className="ml-2 underline" onClick={() => setReload(value => value + 1)}>Tentar novamente</button>
        </div>}
        <Button variant="outline" onClick={() => { setReload(value => value + 1); setOpen(true); }}>
          <BookOpen className="mr-2 size-4" /> Gerenciar bases vinculadas
        </Button>
      </>}
    <Dialog open={open} onOpenChange={next => { if (!next) close(); }}>
      <DialogContent aria-describedby={undefined} className="w-[calc(100vw-2rem)] max-w-xl max-h-[85dvh] overflow-y-auto space-y-4 p-4 sm:p-6">
        <DialogTitle>Bases de conhecimento do agente</DialogTitle>
        <p className="text-sm text-muted-foreground">Selecione as bases ativas que o agente poderá consultar. O acesso é salvo separadamente das demais configurações.</p>
        {loading && <p role="status">Carregando bases…</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
        {binding && !loading && <>
          <label className="block text-sm font-medium">Buscar bases
            <span className="mt-2 flex items-center gap-2 rounded-lg border border-border px-3">
              <Search className="size-4 text-muted-foreground" />
              <input className="min-h-11 w-full bg-transparent py-2 text-base outline-none sm:text-sm" placeholder="Nome ou descrição da base" value={filter} onChange={event => setFilter(event.target.value)} />
            </span>
          </label>
          <p className="text-xs text-muted-foreground">{selected.length} {selected.length === 1 ? 'base selecionada' : 'bases selecionadas'}</p>
          <div className="max-h-[min(40vh,16rem)] space-y-2 overflow-y-auto pr-1">
            {visible.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma base ativa encontrada.</p>}
            {visible.map(base => <label key={base.id} className="flex min-h-12 items-start gap-3 rounded-lg border border-border p-3">
              <input type="checkbox" className="mt-1 size-4 shrink-0" checked={selected.includes(base.id)} disabled={!editable || saving || testing || (!selected.includes(base.id) && selected.length >= 100)} onChange={() => toggle(base.id)} />
              <span className="min-w-0 break-words"><span className="block font-medium">{base.name}</span><span className="block text-sm text-muted-foreground">{base.description || 'Sem descrição.'}</span></span>
            </label>)}
          </div>
          <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-2 border-t border-border bg-card/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:flex-row sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-0">
            <Button className="min-h-11 w-full sm:w-auto" disabled={!editable || !dirty || saving || testing || conflict} onClick={() => void save()}>{saving ? 'Salvando…' : 'Salvar vínculos'}</Button>
            <Button className="min-h-11 w-full sm:w-auto" variant="outline" disabled={saving || testing} onClick={() => {
              if (!dirty || window.confirm('Descartar alterações de acesso não salvas?')) setReload(value => value + 1);
            }}>Recarregar</Button>
          </div>
          {!editable && <p className="text-sm text-muted-foreground">Seu acesso é somente leitura.</p>}
          <form onSubmit={test} className="space-y-2 border-t border-border pt-4">
            <h3 className="font-semibold">Testar busca nas bases salvas</h3>
            <label className="block text-sm">Pergunta
              <input required maxLength={500} disabled={testing || saving} className="mt-2 block min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm" value={query} onChange={event => { setQuery(event.target.value); setResults(null); }} />
            </label>
            <Button type="submit" variant="outline" disabled={!query.trim() || dirty || testing || saving || !binding.base_ids.length}>{testing ? 'Buscando…' : 'Testar busca'}</Button>
            {dirty && <p className="text-xs text-muted-foreground">Salve os vínculos antes de testar.</p>}
            {results?.length === 0 && <p role="status" className="text-sm text-muted-foreground">Nenhuma evidência encontrada.</p>}
            {results?.map(result => <article key={result.id} className="rounded-lg border border-border p-3 text-sm">
              <h4 className="font-medium">{result.title}</h4><p className="text-muted-foreground">{result.knowledge_base_name}</p><p className="mt-1 whitespace-pre-wrap break-words">{result.excerpt}</p>
            </article>)}
          </form>
        </>}
        {!binding && !loading && error && <Button variant="outline" onClick={() => setReload(value => value + 1)}>Tentar novamente</Button>}
        <a href="/agents/knowledge" target="_blank" rel="noreferrer" className="inline-block text-sm text-primary hover:underline">Abrir bases de conhecimento em nova aba</a>
        <div><Button variant="outline" disabled={saving || testing} onClick={close}>Fechar</Button></div>
      </DialogContent>
    </Dialog>
  </div>;
}
