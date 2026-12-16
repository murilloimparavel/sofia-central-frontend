import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@evoapi/design-system';
import { getAccessibleAgents } from '@/services/agents';
import api from '@/services/core/api';
import type { Agent } from '@/types/agents';

type GraphPath = { subject: string; predicate: string; object: string; evidence: string };
type Evidence = { id: string; title: string; excerpt: string; source: string | null; knowledge_base_name?: string; graph_paths?: GraphPath[] };
const panel = 'rounded-xl border border-border bg-card p-5';
const inputClass = 'mt-2 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-primary';
const predicateLabels: Record<string, string> = {
  is_a: 'é um(a)',
  has_property: 'tem a propriedade',
  located_in: 'está localizado em',
  has_feature: 'tem a característica',
  requires: 'requer',
  offers: 'oferece',
  available_at: 'está disponível em',
  starts_at: 'começa em',
  ends_at: 'termina em',
  has_rule: 'tem a regra',
  has_contact: 'tem contato',
};
const relationLabel = (predicate: string) => predicateLabels[predicate] || predicate.replace(/_/g, ' ');

export default function KnowledgeRetrievalTester({ baseId, active, canReadAgents }: { baseId: string; active: boolean; canReadAgents: boolean }) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'base' | 'agent'>('base');
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentId, setAgentId] = useState('');
  const [agentsError, setAgentsError] = useState('');
  const [results, setResults] = useState<Evidence[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    if (!canReadAgents || mode !== 'agent') return;
    let current = true;
    getAccessibleAgents(1, 100).then(result => { if (current) setAgents(Array.isArray(result.data) ? result.data : []); })
      .catch(() => { if (current) setAgentsError('Não foi possível carregar os agentes para o teste.'); });
    return () => { current = false; };
  }, [canReadAgents, mode]);
  useEffect(() => () => { requestId.current += 1; }, []);

  const changeQuery = (value: string) => { requestId.current += 1; setBusy(false); setError(''); setResults(null); setQuery(value); };
  const changeMode = (value: 'base' | 'agent') => { requestId.current += 1; setBusy(false); setError(''); setResults(null); setMode(value); };
  const testSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!query.trim() || busy || !active || (mode === 'agent' && (!agentId || !canReadAgents))) return;
    const currentRequest = ++requestId.current;
    setBusy(true); setResults(null); setError('');
    try {
      const response = mode === 'agent'
        ? await api.post(`/agents/${agentId}/knowledge_bases/test_retrieval`, { query: query.trim() })
        : await api.post(`/knowledge_bases/${baseId}/test_retrieval`, { query: query.trim() });
      if (requestId.current === currentRequest) setResults(response.data.data.results || response.data.data);
    } catch {
      if (requestId.current === currentRequest) setError('Não foi possível testar a busca. Tente novamente.');
    } finally {
      if (requestId.current === currentRequest) setBusy(false);
    }
  };

  return <div className="grid gap-4 lg:grid-cols-2">
    <form onSubmit={testSearch} className={`${panel} space-y-4`}>
      <label className="block text-sm font-medium">Testar como<select className={inputClass} value={mode} onChange={event => changeMode(event.target.value as 'base' | 'agent')}><option value="base">Esta base</option><option value="agent" disabled={!canReadAgents}>Um agente</option></select></label>
      {mode === 'agent' && <>{canReadAgents ? <label className="block text-sm font-medium">Agente<select className={inputClass} value={agentId} onChange={event => { requestId.current += 1; setBusy(false); setAgentId(event.target.value); setResults(null); setError(''); }}><option value="">Selecione um agente</option>{agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label> : <p className="text-sm text-muted-foreground">Você não tem permissão para testar como agente.</p>}{agentsError && <p role="alert" className="text-sm text-destructive">{agentsError}</p>}</>}
      <label className="block text-sm font-medium">Pergunta<textarea required maxLength={500} rows={4} value={query} onChange={event => changeQuery(event.target.value)} className={inputClass} placeholder="Ex.: Qual é o horário de check-in?" /></label>
      <p className="text-xs text-muted-foreground">{mode === 'agent' ? 'Consulta todas as bases publicadas às quais este agente tem acesso. Não gera resposta com IA.' : 'Busca em conteúdos publicados desta base. Não gera resposta com IA.'}</p>
      <Button type="submit" disabled={busy || !active || (mode === 'agent' && !agentId)}><Search className="mr-2 size-4" /> Testar busca</Button>
    </form>
    <div className={panel}><h3 className="font-semibold">Resultados</h3>{error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}{busy && <p role="status" className="mt-3 text-sm text-muted-foreground">Buscando evidências…</p>}{results === null && !busy ? <p className="mt-3 text-sm text-muted-foreground">Faça uma pergunta para ver as evidências encontradas.</p> : results?.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Nenhuma informação encontrada. Tente outras palavras.</p> : results && <div className="mt-4 space-y-3">{results.map(result => <article key={result.id} className="rounded-lg border border-border p-4"><h4 className="font-medium">{result.title}</h4>{result.knowledge_base_name && <p className="mt-1 text-xs text-muted-foreground">Base: {result.knowledge_base_name}</p>}<p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{result.excerpt}</p><p className="mt-3 text-xs text-muted-foreground">Fonte: {result.source || 'Cadastro manual'}</p>{mode === 'agent' && result.graph_paths && result.graph_paths.length > 0 && <details className="mt-4 rounded-lg border border-border px-3 py-2"><summary className="cursor-pointer text-sm font-medium">Relações do grafo ({result.graph_paths.length})</summary><div className="mt-3 space-y-3">{result.graph_paths.map((path, index) => <dl key={`${path.subject}-${path.predicate}-${path.object}-${index}`} className="rounded-md bg-muted/50 p-3 text-sm"><div><dt className="text-xs text-muted-foreground">Entidade</dt><dd className="font-medium">{path.subject}</dd></div><div className="mt-2"><dt className="text-xs text-muted-foreground">Relação</dt><dd>{relationLabel(path.predicate)}</dd></div><div className="mt-2"><dt className="text-xs text-muted-foreground">Outra entidade</dt><dd className="font-medium">{path.object}</dd></div><div className="mt-2"><dt className="text-xs text-muted-foreground">Trecho de evidência</dt><dd className="whitespace-pre-line text-muted-foreground">{path.evidence}</dd></div></dl>)}</div></details>}</article>)}</div>}</div>
  </div>;
}
