import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@evoapi/design-system';
import { usePermissions } from '@/contexts/PermissionsContext';
import api from '@/services/core/api';

type EtlModel = { id: string; label: string };
type EtlProvider = { id: string; label: string; models: EtlModel[] };
type EtlSettings = {
  provider: string | null;
  model: string | null;
  inherited: { provider: string; model: string } | null;
  providers: EtlProvider[];
  catalog_available?: boolean;
  lock_version: number;
};
const panel = 'rounded-xl border border-border bg-card p-5';
const selectClass = 'mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60';

export default function KnowledgeGraphConfig({ baseId, active, onDirtyChange }: { baseId: string; active: boolean; onDirtyChange?: (dirty: boolean) => void }) {
  const { can } = usePermissions();
  const [settings, setSettings] = useState<EtlSettings | null>(null);
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [inherited, setInherited] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [notice, setNotice] = useState('');
  const requestId = useRef(0);
  const canReadSettings = can('ai_knowledge', 'read');

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true); setError('');
    if (!canReadSettings) {
      setSettings(null); setError('É necessária permissão para consultar a configuração e o catálogo de provedores.');
      setLoading(false); return;
    }
    try {
      const response = await api.get(`/knowledge_bases/${baseId}/etl_settings`);
      const data: EtlSettings = response.data.data;
      if (requestId.current === currentRequest) {
        setSettings(data);
        setProvider(data.provider || ''); setModel(data.model || '');
        setInherited(!data.provider && !data.model); setConflict(false);
      }
    } catch {
      if (requestId.current === currentRequest) setError('Não foi possível carregar a configuração do ETL. Tente novamente.');
    } finally { if (requestId.current === currentRequest) setLoading(false); }
  }, [baseId, canReadSettings]);
  useEffect(() => { void load(); return () => { requestId.current += 1; }; }, [load]);

  const dirty = !!settings && (inherited ? !!settings.provider || !!settings.model : provider !== (settings.provider || '') || model !== (settings.model || ''));
  const selectedProvider = useMemo(() => settings?.providers.find(item => item.id === provider), [settings, provider]);
  useEffect(() => {
    onDirtyChange?.(dirty);
    if (!dirty) return;
    const preventLoss = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', preventLoss);
    return () => window.removeEventListener('beforeunload', preventLoss);
  }, [dirty, onDirtyChange]);

  const save = async () => {
    if (!settings || busy || !dirty || !active || !can('ai_knowledge', 'update') || !can('ai_api_keys', 'read')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await api.patch(`/knowledge_bases/${baseId}/etl_settings`, {
        provider: inherited ? null : provider,
        model: inherited ? null : model,
        lock_version: settings.lock_version,
      });
      const data: Partial<EtlSettings> = response.data.data;
      const updated = { ...settings, ...data };
      setSettings(updated); setProvider(updated.provider || ''); setModel(updated.model || '');
      setInherited(!updated.provider && !updated.model); setConflict(false); setNotice('Configuração do ETL salva.');
    } catch (failure: unknown) {
      const status = (failure as { response?: { status?: number } }).response?.status;
      setConflict(status === 409);
      setError(status === 409 ? 'A configuração foi alterada por outra pessoa. Recarregue para ver a versão atual antes de salvar.' : 'Não foi possível salvar a configuração do ETL.');
    } finally { setBusy(false); }
  };

  if (loading) return <p role="status" className="text-sm text-muted-foreground">Carregando configuração do grafo…</p>;
  if (error && !settings) return <div role="alert" className={`${panel} text-sm text-destructive`}>{error} {canReadSettings && <button className="underline" onClick={() => void load()}>Tentar novamente</button>}</div>;
  if (!settings) return null;
  const canUpdate = active && settings.catalog_available !== false && can('ai_knowledge', 'update') && can('ai_api_keys', 'read');
  const inheritedProvider = settings.inherited && settings.providers.find(item => item.id === settings.inherited?.provider);
  const inheritedProviderLabel = inheritedProvider?.label || (settings.inherited?.provider === 'legacy_openai_compatible' ? 'Endpoint da instalação' : settings.inherited?.provider);
  const inheritedModel = inheritedProvider?.models.find(item => item.id === settings.inherited?.model)?.label || settings.inherited?.model;
  const savedOverrideUnavailable = !inherited && !!settings.provider && (!settings.providers.some(item => item.id === settings.provider && item.models.some(candidate => candidate.id === settings.model)));

  return <section className={`${panel} space-y-5`} aria-labelledby="knowledge-graph-config-title">
    <div><h3 id="knowledge-graph-config-title" className="font-semibold">Processamento do grafo</h3><p className="mt-1 text-sm text-muted-foreground">O modelo de linguagem é usado somente ao indexar fontes. Se o ETL estiver habilitado, salvar uma troca de provedor ou modelo reindexará conteúdos publicados e poderá gerar custo; as relações extraídas podem mudar.</p></div>
    {!active && <p role="status" className="rounded-lg border border-border bg-muted/40 p-3 text-sm">Esta base está arquivada. A configuração é somente leitura.</p>}
    {settings.inherited ? <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm" role="status">Padrão herdado: <strong>{inheritedProviderLabel}</strong> · {inheritedModel}</p> : <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground" role="status">Nenhum padrão global herdado foi informado.</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error} {conflict && <button className="underline" onClick={() => void load()}>Recarregar configuração</button>}</p>}{notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    {savedOverrideUnavailable && <p role="status" className="rounded-lg border border-border bg-muted/40 p-3 text-sm">A escolha salva ({settings.provider} · {settings.model}) não está disponível no catálogo atual. Escolha um provedor e modelo disponíveis para substituí-la.</p>}
    <label className="flex items-start gap-2 text-sm"><input className="mt-0.5" type="checkbox" checked={inherited} disabled={!canUpdate || busy} onChange={event => { setInherited(event.target.checked); setError(''); setNotice(''); }} /><span><span className="font-medium">Usar padrão herdado</span><span className="mt-1 block text-muted-foreground">Quando ativo, remove a escolha desta base e usa a configuração global disponível.</span></span></label>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-medium">Provedor<select aria-label="Provedor do ETL" className={selectClass} value={provider} disabled={!canUpdate || inherited || busy} onChange={event => { setProvider(event.target.value); setModel(''); setError(''); setNotice(''); }}><option value="">Selecione um provedor</option>{settings.providers.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      <label className="block text-sm font-medium">Modelo<select aria-label="Modelo do ETL" className={selectClass} value={model} disabled={!canUpdate || inherited || busy || !selectedProvider} onChange={event => { setModel(event.target.value); setError(''); setNotice(''); }}><option value="">{selectedProvider ? 'Selecione um modelo' : 'Selecione um provedor primeiro'}</option>{selectedProvider?.models.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
    </div>
    {settings.catalog_available === false ? <p role="status" className="text-sm text-muted-foreground">O catálogo de provedores não está disponível para sua permissão atual; não é possível escolher um modelo.</p> : !settings.providers.length && <p role="status" className="text-sm text-muted-foreground">Nenhuma combinação de provedor e modelo está disponível para esta conta.</p>}
    {active && settings.catalog_available !== false && (!can('ai_knowledge', 'update') || !can('ai_api_keys', 'read')) && <p className="text-sm text-muted-foreground">Você pode consultar esta configuração, mas não tem permissão para alterá-la.</p>}
    <div className="flex justify-end"><Button onClick={() => void save()} disabled={!dirty || busy || !canUpdate || (!inherited && (!provider || !model))}>{busy ? 'Salvando…' : 'Salvar configuração'}</Button></div>
  </section>;
}
