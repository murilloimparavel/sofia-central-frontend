import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@evoapi/design-system';
import { Copy, Edit, MoreVertical, Plus, Trash2 } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import type { PipelineStage } from '@/types/analytics';
import { pipelineTokens } from './pipelineTokens';

interface PipelineStageHeaderProps {
  stage: PipelineStage;
  visibleCount: number;
  totalCount: number;
  filtered: boolean;
  formattedTotal?: string;
  onAdd: (stage: PipelineStage) => void;
  onEdit: (stage: PipelineStage) => void;
  onDelete: (stage: PipelineStage) => void;
  onCopyId: (stage: PipelineStage) => void;
}

export default function PipelineStageHeader({ stage, visibleCount, totalCount, filtered, formattedTotal, onAdd, onEdit, onDelete, onCopyId }: PipelineStageHeaderProps) {
  const { t } = useLanguage('pipelines');
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-t-[3px] border-border px-3 py-2" style={{ borderTopColor: stage.color }}>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: stage.color }} />
          <h3 className="min-w-0 truncate text-sm font-bold text-foreground" title={stage.name}>{stage.name}</h3>
          <span className="shrink-0 text-xs text-muted-foreground">{filtered ? `${visibleCount}/${totalCount}` : totalCount}</span>
        </div>
        {formattedTotal && <div className="ml-[18px] mt-1 text-xs font-semibold text-primary">R$ {formattedTotal}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button variant="ghost" size="sm" className={pipelineTokens.iconButton} onClick={() => onAdd(stage)} aria-label={t('kanban.header.addItem')}><Plus className="h-4 w-4" /></Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className={pipelineTokens.iconButton} aria-label={t('kanban.stage.actions')}><MoreVertical className="h-4 w-4" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onEdit(stage)}><Edit className="mr-2 h-4 w-4" />{t('kanban.stage.editStage')}</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onCopyId(stage)}><Copy className="mr-2 h-4 w-4" />{t('kanban.copyId')}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onClick={() => onDelete(stage)}><Trash2 className="mr-2 h-4 w-4" />{t('kanban.stage.deleteStage')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
