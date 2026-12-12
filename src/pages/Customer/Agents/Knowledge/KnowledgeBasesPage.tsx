import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BookOpen, ChevronRight, Plus } from 'lucide-react';
import { Button, Dialog, DialogContent, DialogTitle } from '@evoapi/design-system';
import AgentsTabsLayout from '@/components/agents/AgentsTabsLayout';
import { usePermissions } from '@/contexts/PermissionsContext';
import api from '@/services/core/api';
import { KnowledgeEntries } from './KnowledgePage';
import KnowledgeAgentBindings from './KnowledgeAgentBindings';
import KnowledgeSources from './KnowledgeSources';
import KnowledgeRetrievalTester from './KnowledgeRetrievalTester';
import KnowledgeGraphConfig from './KnowledgeGraphConfig';

type Base = { id: string; name: string; description: string | null; status: 'active' | 'archived'; legacy_default: boolean; lock_version: number; entries_count: number; published_count: number; can_archive: boolean; can_publish_entries: boolean };
const inputClass = 'mt-2 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-primary';
const panel = 'rounded-xl border border-border bg-card p-5';
export default function KnowledgeBasesPage() {
  const { baseId } = useParams<{ baseId: string }>();
  return <KnowledgeBasesPageContent key={baseId || 'list'} baseId={baseId} />;
}

function KnowledgeBasesPageContent({ baseId }: { baseId?: string }) {
  const navigate = useNavigate();
  const { can, isReady } = usePermissions();
  const [bases, setBases] = useState<Base[]>([]);
  const [base, setBase] = useState<Base | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState<'create' | 'edit' | null>(null);
  const [editorError, setEditorError] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<'entries' | 'sources' | 'test' | 'agents' | 'graph'>('entries');
  const [sectionDirty, setSectionDirty] = useState(false);
  const changeSection = (next: 'entries' | 'sources' | 'test' | 'agents' | 'graph') => {
    if (next === section) return;
    if (sectionDirty && !window.confirm('Descartar alteração não salva?')) return;
    setSectionDirty(false); setSection(next);
  };
  const [reviewEntryId, setReviewEntryId] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      if (baseId) { const response = await api.get(`/knowledge_bases/${baseId}`); setBase(response.data.data); }
      else { const response = await api.get('/knowledge_bases'); setBases(response.data.data); }
    } catch { setError(baseId ? 'Não foi possível carregar esta base. Verifique o endereço ou tente novamente.' : 'Não foi possível carregar as bases. Tente novamente.'); }
    finally { setLoading(false); }
  }, [baseId]);
  useEffect(() => { if (isReady && can('ai_knowledge', 'read')) void load(); }, [isReady, can, load]);
  useEffect(() => { setSection('entries'); setBase(null); }, [baseId]);
  useEffect(() => {
    if (!editor) { setEditorError(''); return; }
    const dirty = editor === 'create' ? !!(name || description) : name !== base?.name || description !== (base?.description || '');
    if (!dirty) return;
    const preventLoss = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', preventLoss);
    return () => window.removeEventListener('beforeunload', preventLoss);
  }, [editor, name, description, base]);
  const closeEditor = () => { if (!busy && (!(name || description) || (editor === 'edit' && name === base?.name && description === (base?.description || '')) || window.confirm('Descartar alterações não salvas?'))) setEditor(null); };
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); if (!name.trim() || busy) return; setBusy(true); setEditorError('');
    try {
      if (editor === 'create') {
        const response = await api.post('/knowledge_bases', { knowledge_base: { name: name.trim(), description: description.trim() } });
        setEditor(null); navigate(`/agents/knowledge/${response.data.data.id}`);
      } else if (base) {
        const response = await api.patch(`/knowledge_bases/${base.id}`, { knowledge_base: { name: name.trim(), description: description.trim(), lock_version: base.lock_version } });
        setBase(response.data.data); setEditor(null);
      }
    } catch (failure: unknown) {
      const status = (failure as { response?: { status?: number } }).response?.status;
      setEditorError(status === 409 ? 'Esta base foi alterada por outra pessoa. Copie suas alterações, feche o formulário e recarregue antes de salvar.' : 'Não foi possível salvar. Confira os dados e tente novamente.');
    } finally { setBusy(false); }
  };
  return <AgentsTabsLayout tab="knowledge"><div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:px-8">
    {error && <div role="alert" className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive">{error} {!editor && <button className="underline" onClick={() => void load()}>Tentar novamente</button>}</div>}
    {loading ? <p role="status" className="text-sm text-muted-foreground">Carregando bases…</p> : !baseId ? <><div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-xl font-semibold">Suas bases de conhecimento</h2><p className="mt-1 text-sm text-muted-foreground">Organize informações para orientar seus agentes.</p></div>{can('ai_knowledge','create') && <Button onClick={() => { setName(''); setDescription(''); setEditor('create'); }}><Plus className="mr-2 size-4" /> Nova base</Button>}</div>
      {!error && bases.length === 0 ? <div className="rounded-xl border border-dashed border-border p-10 text-center"><BookOpen className="mx-auto mb-3 size-8 text-muted-foreground" /><h3 className="font-medium">Nenhuma base cadastrada</h3><p className="mt-1 text-sm text-muted-foreground">Crie uma base para organizar suas informações.</p></div> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{bases.map(item => <Link key={item.id} to={`/agents/knowledge/${item.id}`} className={`${panel} block transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary`}><div className="flex items-start justify-between gap-2"><span className="rounded-lg bg-primary/10 p-2.5 text-primary"><BookOpen className="size-5" /></span><span className="rounded-full bg-muted px-2 py-1 text-xs">{item.status === 'archived' ? 'Arquivada' : 'Ativa'}</span></div><h3 className="mt-4 font-semibold">{item.name}</h3><p className="mt-2 min-h-10 text-sm text-muted-foreground">{item.description || 'Sem descrição.'}</p><div className="mt-4 flex justify-between border-t border-border pt-3 text-xs text-muted-foreground"><span>{item.entries_count} informações · {item.published_count} publicadas</span><span className="inline-flex items-center text-primary">Abrir <ChevronRight className="size-4" /></span></div></Link>)}</div>}</> : base ? <><Link to="/agents/knowledge" onClick={event => { if (sectionDirty && !window.confirm('Descartar alteração não salva?')) event.preventDefault(); }} className="text-sm text-primary hover:underline">← Todas as bases</Link><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">{base.name}</h2><p className="mt-1 text-sm text-muted-foreground">{base.description || 'Sem descrição.'}</p><span className="mt-2 inline-block rounded-full bg-muted px-2 py-1 text-xs">{base.status === 'archived' ? 'Arquivada' : 'Ativa'}</span></div>{base.status === 'active' && can('ai_knowledge','update') && <Button variant="outline" onClick={() => { setName(base.name); setDescription(base.description || ''); setEditor('edit'); }}>Editar base</Button>}</div>
      {!base.legacy_default && <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground">A consulta pelos agentes depende da configuração de acesso à base e da integração do runtime.</div>}
      <nav aria-label="Seções da base" className="flex flex-wrap gap-2 border-b border-border"><button aria-current={section === 'entries' ? 'page' : undefined} className={`border-b-2 px-3 py-3 text-sm ${section === 'entries' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`} onClick={() => changeSection('entries')}>Conteúdos</button><button aria-current={section === 'sources' ? 'page' : undefined} className={`border-b-2 px-3 py-3 text-sm ${section === 'sources' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`} onClick={() => changeSection('sources')}>Fontes</button><button aria-current={section === 'test' ? 'page' : undefined} className={`border-b-2 px-3 py-3 text-sm ${section === 'test' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`} onClick={() => changeSection('test')}>Testar busca</button><button aria-current={section === 'agents' ? 'page' : undefined} className={`border-b-2 px-3 py-3 text-sm ${section === 'agents' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`} onClick={() => changeSection('agents')}>Agentes</button><button aria-current={section === 'graph' ? 'page' : undefined} className={`border-b-2 px-3 py-3 text-sm ${section === 'graph' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`} onClick={() => changeSection('graph')}>Processamento do grafo</button></nav>
      {section === 'entries' && <KnowledgeEntries key={base.id} baseId={base.id} active={base.status === 'active'} canPublish={base.can_publish_entries} selectedEntryId={reviewEntryId || undefined} onSelectedEntryOpened={() => setReviewEntryId('')} onDirtyChange={setSectionDirty} />}
      {section === 'agents' && <KnowledgeAgentBindings baseId={base.id} active={base.status === 'active'} onDirtyChange={setSectionDirty} />}
      {section === 'sources' && <KnowledgeSources baseId={base.id} active={base.status === 'active'} onReviewEntry={entryId => { setReviewEntryId(entryId); changeSection('entries'); }} />}
      {section === 'test' && <KnowledgeRetrievalTester baseId={base.id} active={base.status === 'active'} canReadAgents={can('ai_agents', 'read')} />}
      {section === 'graph' && <KnowledgeGraphConfig key={base.id} baseId={base.id} active={base.status === 'active'} onDirtyChange={setSectionDirty} />}
    </> : !error && <p className="text-sm text-muted-foreground">Base não encontrada.</p>}
    {editor && <Dialog open onOpenChange={open => { if (!open) closeEditor(); }}><DialogContent aria-describedby={undefined} className="max-w-lg space-y-4"><DialogTitle>{editor === 'create' ? 'Nova base de conhecimento' : 'Editar base'}</DialogTitle><form onSubmit={save} className="space-y-4">{editorError && <p role="alert" className="text-sm text-destructive">{editorError}</p>}<label className="block text-sm">Nome<input autoFocus required maxLength={200} className={inputClass} value={name} onChange={e => setName(e.target.value)} /></label><label className="block text-sm">Descrição<textarea maxLength={1000} rows={3} className={inputClass} value={description} onChange={e => setDescription(e.target.value)} /></label><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={closeEditor} disabled={busy}>Cancelar</Button><Button type="submit" disabled={busy}>Salvar</Button></div></form></DialogContent></Dialog>}
  </div></AgentsTabsLayout>;
}
