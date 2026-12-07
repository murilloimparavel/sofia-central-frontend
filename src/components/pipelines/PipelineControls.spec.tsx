import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PipelineSearch from './PipelineSearch';
import PipelineStageHeader from './PipelineStageHeader';
import type { PipelineStage } from '@/types/analytics';

vi.mock('@/hooks/useLanguage', () => ({ useLanguage: () => ({ t: (key: string) => key }) }));

describe('pipeline controls', () => {
  it('exposes search and clears its value through an accessible control', () => {
    const onChange = vi.fn();
    render(<PipelineSearch value="Maria" onChange={onChange} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'kanban.search.placeholder' }), { target: { value: 'Ana' } });
    expect(onChange).toHaveBeenCalledWith('Ana');
    fireEvent.click(screen.getByRole('button', { name: 'kanban.search.clearSearch' }));
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('shows the filtered count and sends the correct stage to the add action', () => {
    const stage = { id: 'stage-1', name: 'Triagem', color: '#123456', position: 1, created_at: 0, updated_at: 0 } as PipelineStage;
    const onAdd = vi.fn();
    render(<PipelineStageHeader stage={stage} visibleCount={2} totalCount={8} filtered formattedTotal="100,00"
      onAdd={onAdd} onEdit={vi.fn()} onDelete={vi.fn()} onCopyId={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Triagem' })).toBeInTheDocument();
    expect(screen.getByText('2/8')).toBeInTheDocument();
    expect(screen.getByText('R$ 100,00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'kanban.stage.actions' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'kanban.header.addItem' }));
    expect(onAdd).toHaveBeenCalledWith(stage);
  });
});
