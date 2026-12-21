import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@evoapi/design-system';
import { getAccessibleAgents } from '@/services/agents';
import { usePermissions } from '@/contexts/PermissionsContext';
import api from '@/services/core/api';
import type { Agent } from '@/types/agents';

type Binding = { revision: number; base_ids: string[] };
const hasBase = (binding: Binding, baseId: string) => binding.base_ids.includes(baseId);
const withBase = (binding: Binding, baseId: string, enabled: boolean) => ({
  ...binding,
  base_ids: enabled
    ? Array.from(new Set([...binding.base_ids, baseId])).sort()
    : binding.base_ids.filter(id => id !== baseId),
});

export default function KnowledgeAgentBindings({ baseId, active = true, onDirtyChange }: { baseId: string; active?: boolean; onDirtyChange?: (dirty: boolean) => void }) {
  const { can } = usePermissions();
  const editable = active && can('ai_agents', 'update') && can('ai_knowledge', 'update');
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bindings, setBindings] = useState<Record<string, Binding>>({});
  const [draftAccess, setDraftAccess] = useState<Record<string, boolean>>({});
  const [loadingIds, setLoadingIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const inFlight = useRef(new Set<string>());
  const generation = useRef(0);

  useEffect(() => {
    let current = true;
    getAccessibleAgents(1, 100).then(result => {
      if (current) setAgents(Array.isArray(result.data) ? result.data : []);
    }).catch(() => {
      if (current) setError('Não foi possível carregar os agentes.');
    }).finally(() => { if (current) setAgentsLoading(false); });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    const missingIds = selectedIds.filter(id => !bindings[id] && !inFlight.current.has(id));
    if (missingIds.length === 0) return;
    const currentGeneration = generation.current;
    missingIds.forEach(id => inFlight.current.add(id));
    setLoadingIds(ids => [...new Set([...ids, ...missingIds])]);
    setError('');
    Promise.allSettled(missingIds.map(async id => {
      const { data } = await api.get(`/agents/${id}/knowledge_bases`);
      return [id, data.data as Binding] as const;
    })).then(results => {
      if (generation.current !== currentGeneration) return;
      const succeeded = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
      if (succeeded.length > 0) {
        setBindings(previous => ({ ...previous, ...Object.fromEntries(succeeded) }));
        setDraftAccess(previous => ({
          ...previous,
          ...Object.fromEntries(succeeded.map(([id, binding]) => [id, hasBase(binding, baseId)])),
        }));
      }
      if (results.some(result => result.status === 'rejected')) {
        results.forEach((result, index) => { if (result.status === 'rejected') inFlight.current.delete(missingIds[index]); });
        setError('Não foi possível carregar os vínculos de um ou mais agentes. Tente novamente.');
      }
    }).finally(() => {
      setLoadingIds(ids => ids.filter(id => !missingIds.includes(id)));
    });
  }, [selectedIds, bindings, loadingIds, baseId, reload]);

  const dirtyIds = useMemo(() => selectedIds.filter(id =>
    bindings[id] && draftAccess[id] !== hasBase(bindings[id], baseId)), [selectedIds, bindings, draftAccess, baseId]);
  const dirty = dirtyIds.length > 0;
  const selectedReady = selectedIds.every(id => Boolean(bindings[id])) && loadingIds.length === 0;

  useEffect(() => {
    onDirtyChange?.(dirty);
    const preventLoss = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    window.addEventListener('beforeunload', preventLoss);
    return () => window.removeEventListener('beforeunload', preventLoss);
  }, [dirty, onDirtyChange]);

  const toggleAgent = (id: string, checked: boolean) => {
    if (!checked && dirtyIds.includes(id) && !window.confirm('Descartar alteração não salva deste agente?')) return;
    setError(''); setNotice('');
    setSelectedIds(ids => checked ? [...ids, id] : ids.filter(item => item !== id));
    if (!checked) {
      inFlight.current.delete(id);
      setBindings(current => { const next = { ...current }; delete next[id]; return next; });
      setDraftAccess(current => { const next = { ...current }; delete next[id]; return next; });
    }
  };

  const setSelectedAccess = (enabled: boolean) => {
    if (!editable || !selectedReady) return;
    setDraftAccess(current => ({
      ...current,
      ...Object.fromEntries(selectedIds.map(id => [id, enabled])),
    }));
    setError(''); setNotice('');
  };

  const reloadBindings = () => {
    if (dirty && !window.confirm('Descartar todas as alterações não salvas?')) return;
    generation.current += 1;
    inFlight.current.clear();
    setBindings({}); setDraftAccess({}); setLoadingIds([]); setError(''); setNotice('');
    setReload(value => value + 1);
  };

  const save = async () => {
    if (!editable || saving || dirtyIds.length === 0) return;
    setSaving(true); setError(''); setNotice('');
    const results = await Promise.all(dirtyIds.map(async id => {
      const binding = bindings[id];
      const baseIds = withBase(binding, baseId, draftAccess[id]).base_ids;
      try {
        const { data } = await api.put(`/agents/${id}/knowledge_bases`, {
          base_ids: baseIds, expected_revision: binding.revision,
        });
        return { id, ok: true as const, binding: { base_ids: baseIds, revision: data.data.revision } };
      } catch (failure: unknown) {
        return { id, ok: false as const, status: (failure as { response?: { status?: number } }).response?.status };
      }
    }));
    const succeeded = results.filter((result): result is Extract<typeof result, { ok: true }> => result.ok);
    const failed = results.filter(result => !result.ok);
    if (succeeded.length > 0) {
      setBindings(previous => ({ ...previous, ...Object.fromEntries(succeeded.map(item => [item.id, item.binding])) }));
      setNotice(`Acesso salvo para ${succeeded.length} ${succeeded.length === 1 ? 'agente' : 'agentes'}.`);
    }
    if (failed.length > 0) {
      const conflict = failed.some(item => item.status === 409);
      setError(conflict
        ? 'Alguns vínculos mudaram em outra sessão. Recarregue os agentes com falha antes de tentar novamente.'
        : `Não foi possível salvar o acesso de ${failed.length} agente(s). Os demais vínculos salvos foram mantidos.`);
    }
    setSaving(false);
  };

  const visibleAgents = agents.filter(agent => agent.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));

  return <section className="space-y-4 rounded-xl border border-border bg-card p-5">
    <div>
      <h3 className="font-semibold">Acesso dos agentes</h3>
      <p className="mt-1 text-sm text-muted-foreground">Marque os agentes que quer configurar. Depois, permita a consulta individualmente ou aplique a mesma permissão a todos os selecionados. Salve as alterações ao final.</p>
    </div>
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <label className="block text-sm">Buscar agentes
        <input className="mt-2 block min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm" value={search} onChange={event => setSearch(event.target.value)} placeholder="Digite o nome do agente" />
      </label>
      <p className="pb-1 text-xs text-muted-foreground">{selectedIds.length} {selectedIds.length === 1 ? 'agente selecionado' : 'agentes selecionados'} · {visibleAgents.length} {visibleAgents.length === 1 ? 'exibido' : 'exibidos'}</p>
    </div>
    {agentsLoading && <p role="status" className="text-sm text-muted-foreground">Carregando agentes…</p>}
    {!agentsLoading && agents.length === 0 && !error && <p className="text-sm text-muted-foreground">Nenhum agente acessível foi encontrado.</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    {!agentsLoading && visibleAgents.length === 0 && agents.length > 0 && <p className="text-sm text-muted-foreground">Nenhum agente corresponde à busca.</p>}
    {selectedIds.length > 1 && <div role="group" aria-label="Ações para agentes selecionados" className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center">
      <p className="flex-1 text-sm">Aplicar aos {selectedIds.length} agentes selecionados</p>
      <Button className="min-h-11 w-full sm:w-auto" variant="outline" disabled={!editable || saving || !selectedReady} onClick={() => setSelectedAccess(true)}>Permitir para todos</Button>
      <Button className="min-h-11 w-full sm:w-auto" variant="outline" disabled={!editable || saving || !selectedReady} onClick={() => setSelectedAccess(false)}>Remover de todos</Button>
    </div>}
    <div className="max-h-[min(55vh,24rem)] space-y-2 overflow-y-auto pr-1">
      {visibleAgents.map(agent => {
        const binding = bindings[agent.id];
        const checked = draftAccess[agent.id] ?? (binding ? hasBase(binding, baseId) : false);
        const selected = selectedIds.includes(agent.id);
        return <article key={agent.id} className="rounded-lg border border-border p-3 sm:p-4">
          <div className="flex items-start gap-3">
            <label className="flex min-h-11 min-w-0 flex-1 items-start gap-3">
            <input className="mt-1 size-4 shrink-0" type="checkbox" checked={selected} disabled={saving} onChange={event => toggleAgent(agent.id, event.target.checked)} />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{agent.name}</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                {!selected ? 'Selecione para configurar o acesso' : loadingIds.includes(agent.id) ? 'Carregando acesso…' : checked ? 'Pode consultar esta base' : 'Sem acesso a esta base'}
              </span>
            </span>
            </label>
          </div>
          {selected && binding && <label className="mt-3 flex min-h-11 items-start gap-3 border-t border-border pt-3 text-sm sm:ml-7">
            <input className="mt-0.5 size-4 shrink-0" type="checkbox" checked={checked} disabled={!editable || saving} onChange={event => {
              setDraftAccess(current => ({ ...current, [agent.id]: event.target.checked }));
              setNotice('');
            }} />
            <span><span className="font-medium">Permitir consulta desta base</span></span>
          </label>}
        </article>;
      })}
    </div>
    {selectedIds.length > 0 && <div className="sticky bottom-0 z-10 -mx-5 -mb-5 flex flex-col gap-2 border-t border-border bg-card/95 px-5 py-4 backdrop-blur sm:static sm:mx-0 sm:mb-0 sm:flex-row sm:items-center sm:border-0 sm:bg-transparent sm:p-0 sm:pt-4 sm:backdrop-blur-0">
      <Button className="min-h-11 w-full sm:w-auto" disabled={!editable || saving || !dirty} onClick={() => void save()}>{saving ? 'Salvando…' : dirty ? `Salvar ${dirtyIds.length} ${dirtyIds.length === 1 ? 'alteração' : 'alterações'}` : 'Tudo salvo'}</Button>
      <Button className="min-h-11 w-full sm:w-auto" variant="outline" disabled={saving} onClick={reloadBindings}>Recarregar vínculos</Button>
      {!editable && <p className="text-sm text-muted-foreground">Seu acesso é somente leitura.</p>}
    </div>}
  </section>;
}
