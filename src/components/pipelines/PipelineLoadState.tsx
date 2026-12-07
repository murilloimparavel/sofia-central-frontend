import { Button } from '@evoapi/design-system';
import { useLanguage } from '@/hooks/useLanguage';

interface PipelineLoadStateProps {
  loading: boolean;
  onRetry: () => void;
}

export default function PipelineLoadState({ loading, onRetry }: PipelineLoadStateProps) {
  const { t } = useLanguage('pipelines');

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center" role="status" aria-label={t('loading.pipelines')}>
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent motion-reduce:animate-none" />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center" role="alert">
      <p className="text-sm text-muted-foreground">{t('kanban.messages.loadDataError')}</p>
      <Button variant="outline" onClick={onRetry}>{t('kanban.messages.retry')}</Button>
    </div>
  );
}
