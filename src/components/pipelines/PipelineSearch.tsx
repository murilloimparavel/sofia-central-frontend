import { Input } from '@evoapi/design-system';
import { Search, X } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';

export default function PipelineSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useLanguage('pipelines');
  return (
    <div className="relative min-w-0 flex-1 sm:w-[300px] sm:max-w-[300px] sm:flex-none">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input aria-label={t('kanban.search.placeholder')} placeholder={t('kanban.search.placeholder')} value={value}
        onChange={event => onChange(event.target.value)} className="h-11 pl-9 pr-10 text-sm sm:h-9" />
      {value && <button type="button" aria-label={t('kanban.search.clearSearch')} onClick={() => onChange('')}
        className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"><X aria-hidden="true" className="h-4 w-4" /></button>}
    </div>
  );
}
