import { Button } from '@evoapi/design-system';
import { ArrowLeft, X } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import ContactDetailsCard from './ContactDetailsCard';
import type { ContactFormData } from '@/types/contacts';
import { useEffect, useRef } from 'react';

interface ContactFormPageProps {
  loading?: boolean;
  onSubmit: (data: ContactFormData) => void | Promise<void>;
  onClose: () => void;
  duplicateContacts?: Array<{ id: string; name: string | null; field: string }> | null;
  onDismissDuplicate?: () => void;
  onOpenDuplicate?: (id: string) => void;
}

/** "/contacts/new" — full page hosting just the (empty, editable) Detalhes card, no
 *  Pipeline/Notas/Jornada columns (the prototype's Novo Contato has none of those —
 *  they only make sense once the contact exists). */
export default function ContactFormPage({ loading, onSubmit, onClose, duplicateContacts, onDismissDuplicate, onOpenDuplicate }: ContactFormPageProps) {
  const { t } = useLanguage('contacts');
  const duplicateNoticeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!duplicateContacts) return;
    duplicateNoticeRef.current?.scrollIntoView?.({ block: 'center' });
    duplicateNoticeRef.current?.focus({ preventScroll: true });
  }, [duplicateContacts]);

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-border shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="ghost" size="sm" onClick={onClose} className="shrink-0">
            <ArrowLeft className="h-4 w-4 mr-2" />
            {t('details.page.back')}
          </Button>
          <h1 className="text-base font-semibold truncate">{t('form.title.new')}</h1>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label={t('details.page.close')}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-auto pt-4">
        <div className="max-w-2xl">
          {duplicateContacts && (
            <div ref={duplicateNoticeRef} role="alert" tabIndex={-1} className="mb-4 rounded-md border border-amber-500 bg-amber-50 p-4 text-amber-950 dark:bg-amber-950 dark:text-amber-50">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{t('duplicate.title')}</p>
                  <p>{t('duplicate.description')}</p>
                  {Array.from(new Map(duplicateContacts.map(contact => [contact.id, contact])).values()).map(contact => (
                    <button key={contact.id} type="button" className="mt-2 mr-3 underline font-medium" onClick={() => onOpenDuplicate?.(contact.id)}>
                      {t('duplicate.open')}{contact.name ? `: ${contact.name}` : ''}
                    </button>
                  ))}
                </div>
                <button type="button" aria-label={t('duplicate.dismiss')} onClick={onDismissDuplicate} className="shrink-0 rounded p-1">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
          <ContactDetailsCard isNew loading={loading} onSave={onSubmit} onCancelNew={onClose} />
        </div>
      </div>
    </div>
  );
}
