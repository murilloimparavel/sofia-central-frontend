import { useCallback, useEffect, useState } from 'react';
import { FileText, Upload } from 'lucide-react';
import { Button } from '@evoapi/design-system';
import { usePermissions } from '@/contexts/PermissionsContext';
import api from '@/services/core/api';

type SourceRecord = { id: string; name: string; status: string; created_at: string; updated_at: string; source_type: 'docx' | 'pdf' };
type EntryPreview = { id: string; title: string; source: string; status: string };
const panel = 'rounded-xl border border-border bg-card p-5';
const inputClass = 'mt-2 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-primary file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-sm file:font-medium';
const statusLabel = (status: string) => status === 'published' ? 'Publicado' : status === 'archived' ? 'Arquivado' : 'Rascunho';

export default function KnowledgeSources({ baseId, active, onReviewEntry }: { baseId: string; active: boolean; onReviewEntry: (entryId: string) => void }) {
  const { can } = usePermissions();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [uploaded, setUploaded] = useState<EntryPreview | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [sources, setSources] = useState<SourceRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState('');

  const loadSources = useCallback(async (requestedPage: number) => {
    setLoading(true); setListError('');
    try {
      const response = await api.get(`/knowledge_bases/${baseId}/sources`, { params: { page: requestedPage, per_page: 50 } });
      setSources(response.data.data || []);
      setTotalCount(response.data.meta?.total_count ?? response.data.data?.length ?? 0);
      setPage(requestedPage);
    } catch { setListError('Não foi possível carregar as fontes desta base.'); }
    finally { setLoading(false); }
  }, [baseId]);

  useEffect(() => { void loadSources(1); }, [loadSources]);

  const upload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file || busy || !active || !can('ai_knowledge', 'create')) return;
    if (file.size > 5 * 1024 * 1024) { setError('O arquivo excede o limite de 5 MB.'); return; }
    setBusy(true); setError(''); setUploaded(null);
    const formData = new FormData(); formData.append('file', file);
    try {
      const response = await api.post(`/knowledge_bases/${baseId}/ingest_source`, formData);
      setUploaded(response.data.data); setUploadedFileName(file.name); setFile(null);
      const input = document.getElementById('knowledge-source-file') as HTMLInputElement | null;
      if (input) input.value = '';
      await loadSources(page);
    } catch (failure: unknown) {
      const response = (failure as { response?: { status?: number; data?: { code?: string; error?: string } } }).response;
      const status = response?.status; const code = response?.data?.code || response?.data?.error;
      setError(code === 'invalid_pdf' ? 'Este PDF não é válido ou está protegido. Confira o arquivo e tente novamente.' : code === 'empty_document' ? 'Não encontramos texto para extrair neste documento.' : code === 'file_too_large' || status === 413 ? 'O arquivo excede o limite de 5 MB.' : code === 'document_too_large' ? 'O documento excede o limite de páginas ou tempo de processamento.' : code === 'pdf_parser_unavailable' ? 'A leitura de PDF está temporariamente indisponível. Tente novamente mais tarde.' : status === 422 ? 'Não foi possível processar este documento. Confira o arquivo e tente novamente.' : 'Não foi possível importar o documento. Tente novamente.');
    } finally { setBusy(false); }
  };

  return <div className="grid gap-4 lg:grid-cols-2">
    <form onSubmit={upload} className={`${panel} space-y-4`}>
      <div><h3 className="font-semibold">Importar uma fonte</h3><p className="mt-1 text-sm text-muted-foreground">Envie um documento DOCX ou PDF para extrair informações e criar um rascunho nesta base.</p></div>
      <label className="block text-sm font-medium" htmlFor="knowledge-source-file">Documento DOCX ou PDF<input id="knowledge-source-file" type="file" accept=".docx,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf" disabled={busy || !active || !can('ai_knowledge', 'create')} onChange={event => { setFile(event.target.files?.[0] || null); setError(''); setUploaded(null); }} className={inputClass} /></label>
      <p className="text-xs text-muted-foreground">Até 5 MB. O conteúdo extraído fica como rascunho para revisão. PDFs aceitam até 100 páginas com texto selecionável.</p>
      {!active && <p className="text-sm text-muted-foreground">Reative esta base para importar fontes.</p>}{!can('ai_knowledge', 'create') && <p className="text-sm text-muted-foreground">Você não tem permissão para importar fontes.</p>}{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={!file || busy || !active || !can('ai_knowledge', 'create')}><Upload className="mr-2 size-4" />{busy ? 'Importando…' : 'Importar fonte'}</Button>
    </form>
    <div className={panel}>
      <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Fontes importadas</h3><Button size="sm" variant="outline" onClick={() => void loadSources(page)} disabled={loading}>Atualizar</Button></div>
      {uploaded && <div className="mt-3 rounded-lg border border-primary/30 bg-primary/5 p-3"><div className="flex items-center gap-2 text-sm font-medium"><FileText className="size-4 text-primary" />{uploaded.title || 'Conteúdo extraído'}</div><p className="mt-1 text-sm text-muted-foreground">Fonte: {uploadedFileName}. Status: {statusLabel(uploaded.status)}.</p><Button className="mt-3" size="sm" variant="outline" onClick={() => onReviewEntry(uploaded.id)}>Revisar conteúdo</Button></div>}
      {listError && <p role="alert" className="mt-3 text-sm text-destructive">{listError}</p>}
      {loading && <p role="status" className="mt-3 text-sm text-muted-foreground">Carregando fontes…</p>}{sources.length === 0 && !loading ? <p className="mt-3 text-sm text-muted-foreground">Ainda não há fontes importadas nesta base.</p> : sources.length > 0 && <ul className="mt-3 divide-y divide-border">{sources.map(source => <li key={source.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-medium">{source.name}</p><p className="mt-1 text-xs text-muted-foreground">{source.source_type.toUpperCase()} · Importada em {new Date(source.created_at).toLocaleDateString('pt-BR')} · {statusLabel(source.status)}</p></div><Button size="sm" variant="outline" onClick={() => onReviewEntry(source.id)}>Revisar conteúdo</Button></li>)}</ul>}
      {totalCount > 50 && <nav aria-label="Paginação das fontes" className="mt-4 flex items-center justify-between border-t border-border pt-3"><p className="text-xs text-muted-foreground">Página {page} de {Math.ceil(totalCount / 50)} · {totalCount} fontes</p><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => void loadSources(page - 1)} disabled={loading || page <= 1}>Anterior</Button><Button size="sm" variant="outline" onClick={() => void loadSources(page + 1)} disabled={loading || page >= Math.ceil(totalCount / 50)}>Próxima</Button></div></nav>}
    </div>
  </div>;
}
