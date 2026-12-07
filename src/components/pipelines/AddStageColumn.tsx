import { Plus } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import { pipelineTokens } from './pipelineTokens';

export default function AddStageColumn({ onAdd }: { onAdd: () => void }) {
  const { t } = useLanguage('pipelines');
  return (
    <div className={pipelineTokens.addColumn}>
      <button type="button" onClick={onAdd} className="flex h-full min-h-40 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-muted/50 p-6 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10"><Plus className="h-6 w-6 text-primary" /></span>
        <span className="mb-1 text-sm font-medium">{t('kanban.stage.addStage')}</span>
        <span className="text-center text-xs">{t('kanban.stage.addStageDescription')}</span>
      </button>
    </div>
  );
}
