import { useLanguage } from '@/hooks/useLanguage';

interface PipelineSummaryProps {
  itemCount: number;
  stageCount: number;
  formattedTotal: string;
}

export default function PipelineSummary({ itemCount, stageCount, formattedTotal }: PipelineSummaryProps) {
  const { t } = useLanguage('pipelines');
  return (
    <>
      <div className="min-w-16 text-center">
        <div className="font-semibold text-foreground">{itemCount}</div>
        <div className="text-muted-foreground">{t('kanban.header.conversations')}</div>
      </div>
      <div className="min-w-14 text-center">
        <div className="font-semibold text-foreground">{stageCount}</div>
        <div className="text-muted-foreground">{t('kanban.header.stages')}</div>
      </div>
      <div className="min-w-20 text-center">
        <div className="whitespace-nowrap font-semibold text-primary">R$ {formattedTotal}</div>
        <div className="text-muted-foreground">{t('kanban.header.totalValue')}</div>
      </div>
    </>
  );
}
