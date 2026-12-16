import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ContactFormPage from './ContactFormPage';

vi.mock('@/hooks/useLanguage', () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock('@evoapi/design-system', () => ({ Button: (props: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...props} /> }));
vi.mock('./ContactDetailsCard', () => ({ default: () => <input aria-label="form field" /> }));

describe('duplicate contact notice', () => {
  it('scrolls and focuses the notice when a duplicate response arrives', () => {
    const scrollIntoView = vi.fn();
    const previous = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
    try {
      const props = { onSubmit: vi.fn(), onClose: vi.fn() };
      const { rerender } = render(<ContactFormPage {...props} duplicateContacts={null} />);
      rerender(<ContactFormPage {...props} duplicateContacts={[{ id: '1', name: 'Ana', field: 'email' }]} />);
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
      expect(document.activeElement).toBe(screen.getByRole('alert'));
    } finally {
      if (previous) Object.defineProperty(Element.prototype, 'scrollIntoView', previous);
      else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  it('stays visible, offers each distinct contact and can be dismissed without clearing the form', () => {
    const dismiss = vi.fn();
    const open = vi.fn();
    const props = {
      onSubmit: vi.fn(), onClose: vi.fn(), onDismissDuplicate: dismiss, onOpenDuplicate: open,
      duplicateContacts: [
        { id: '1', name: 'Ana', field: 'email' },
        { id: '1', name: 'Ana', field: 'phone_number' },
        { id: '2', name: 'Bia', field: 'tax_id' },
      ],
    };
    const { rerender } = render(<ContactFormPage {...props} />);
    fireEvent.change(screen.getByLabelText('form field'), { target: { value: 'texto preservado' } });
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('alert'));
    expect(screen.getAllByText(/duplicate.open/)).toHaveLength(2);
    fireEvent.click(screen.getByText('duplicate.open: Bia'));
    expect(open).toHaveBeenCalledWith('2');
    fireEvent.click(screen.getByLabelText('duplicate.dismiss'));
    expect(dismiss).toHaveBeenCalledOnce();
    rerender(<ContactFormPage {...props} duplicateContacts={null} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect((screen.getByLabelText('form field') as HTMLInputElement).value).toBe('texto preservado');
  });
});
