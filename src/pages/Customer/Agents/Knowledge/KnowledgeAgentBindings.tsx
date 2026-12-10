import { useEffect, useState } from 'react';
import { Button } from '@evoapi/design-system';
import { getAccessibleAgents } from '@/services/agents';
import { usePermissions } from '@/contexts/PermissionsContext';
import api from '@/services/core/api';
import type { Agent } from '@/types/agents';

export default function KnowledgeAgentBindings({ baseId, active = true, onDirtyChange }: { baseId: string; active?: boolean; onDirtyChange?: (dirty: boolean) => void }) {
  const { can } = usePermissions();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentId, setAgentId] = useState('');
  const [binding, setBinding] = useState<{ revision: number; base_ids: string[] } | null>(null);
  const [selected, setSelected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let current = true;
    getAccessibleAgents(1, 100).then(result => { if (current) setAgents(Array.isArray(result.data) ? result.data : []); })
      .catch(() => { if (current) setError('Não foi possível carregar os agentes.'); });
    return () => { current = false; };
  }, []);
  useEffect(() => {
    let current = true;
    setBinding(null); setError(''); setNotice('');
    if (agentId) {
      setBusy(true);
      api.get(`/agents/${agentId}/knowledge_bases`).then(({ data }) => {
        if (current) { setBinding(data.data); setSelected(data.data.base_ids.includes(baseId)); }
      }).catch(() => { if (current) setError('Não foi possível carregar os vínculos deste agente. Verifique as permissões e a configuração do serviço.'); })
        .finally(() => { if (current) setBusy(false); });
    } else setBusy(false);
    return () => { current = false; };
  }, [agentId, baseId]);
  const dirty = !!binding && selected !== binding.base_ids.includes(baseId);
  useEffect(() => {
    onDirtyChange?.(dirty);
    const preventLoss = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    window.addEventListener('beforeunload', preventLoss);
    return () => window.removeEventListener('beforeunload', preventLoss);
  }, [dirty, onDirtyChange]);
  const save = async () => {
    if (!binding || busy) return;
    setBusy(true); setError(''); setNotice('');
    const baseIds = selected ? Array.from(new Set([...binding.base_ids, baseId])) : binding.base_ids.filter(id => id !== baseId);
    try {
      const { data } = await api.put(`/agents/${agentId}/knowledge_bases`, { base_ids: baseIds, expected_revision: binding.revision });
      setBinding({ base_ids: baseIds, revision: data.data.revision }); setNotice('Vínculo atualizado.');
    } catch (failure: unknown) {
      const status = (failure as { response?: { status?: number } }).response?.status;
      setError(status === 409 ? 'Os vínculos foram alterados. Selecione o agente novamente para carregar a versão atual.' : 'Não foi possível atualizar o vínculo.');
    } finally { setBusy(false); }
  };
  return <section className="rounded-xl border border-border bg-card p-5 space-y-4">
    <div><h3 className="font-semibold">Acesso dos agentes</h3><p className="mt-1 text-sm text-muted-foreground">Escolha um agente e defina se ele pode consultar esta base. A alteração vale somente para o agente selecionado e também depende da integração do runtime.</p></div>
    <label className="block text-sm">Agente<select disabled={busy} className="mt-2 block w-full rounded-lg border border-border bg-background px-3 py-2 disabled:opacity-60" value={agentId} onChange={e => { if (binding && selected !== binding.base_ids.includes(baseId) && !window.confirm('Descartar alteração não salva?')) return; setAgentId(e.target.value); }}><option value="">Selecione um agente</option>{agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label>
    <p className="text-xs text-muted-foreground">São exibidos até 100 agentes acessíveis.</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}{notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    {binding && <div className="rounded-lg border border-border p-4"><p className="text-sm font-medium">Acesso de {agents.find(agent => agent.id === agentId)?.name || 'agente selecionado'} a esta base</p><label className="mt-3 flex items-start gap-2 text-sm"><input className="mt-0.5" type="checkbox" checked={selected} disabled={!active || busy || !can('ai_agents', 'update') || !can('ai_knowledge', 'update')} onChange={e => setSelected(e.target.checked)} /><span><span className="font-medium">Permitir consulta desta base</span><span className="mt-1 block text-muted-foreground">{selected ? 'Este agente está autorizado a consultar conteúdos publicados.' : 'Este agente não tem acesso a esta base.'}</span></span></label><Button className="mt-4" disabled={!active || busy || selected === binding.base_ids.includes(baseId) || !can('ai_agents', 'update') || !can('ai_knowledge', 'update')} onClick={() => void save()}>{busy ? 'Salvando…' : 'Salvar acesso do agente'}</Button></div>}
  </section>;
}
