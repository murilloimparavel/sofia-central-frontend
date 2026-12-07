import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PipelineItem } from '@/types/analytics';
import VirtualStageItems from './VirtualStageItems';

const virtual = vi.hoisted(() => ({ options: null as null | { rangeExtractor: (range: unknown) => number[] } }));
vi.mock('@tanstack/react-virtual', () => ({
  defaultRangeExtractor: () => [0, 1],
  useVirtualizer: (options: typeof virtual.options) => {
    virtual.options = options;
    return {
      getVirtualItems: () => [{ index: 0, key: 'a', start: 0 }, { index: 1, key: 'b', start: 180 }],
      getTotalSize: () => 540,
      measureElement: () => {},
    };
  },
}));

describe('VirtualStageItems', () => {
  const items = ['a', 'b', 'c'].map(id => ({ id } as PipelineItem));

  it('renders the visible rows and retains the dragged item outside the viewport', () => {
    render(<VirtualStageItems items={items} label="Triagem" draggedItemId="c" onDragOver={vi.fn()} onDrop={vi.fn()}
      renderItem={item => <span>{item.id}</span>}><button>Add</button></VirtualStageItems>);

    expect(screen.getByText('a')).toBeInTheDocument();
    expect(screen.getByText('b')).toBeInTheDocument();
    expect(screen.queryByText('c')).not.toBeInTheDocument();
    expect(virtual.options?.rangeExtractor({})).toEqual([0, 1, 2]);
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Triagem' })).toHaveAttribute('tabindex', '0');
  });

  it('keeps the column as a drop target', () => {
    const onDrop = vi.fn();
    const { container } = render(<VirtualStageItems items={items} label="Triagem" onDragOver={vi.fn()} onDrop={onDrop}
      renderItem={item => <span>{item.id}</span>}>footer</VirtualStageItems>);
    fireEvent.drop(container.firstElementChild!);
    expect(onDrop).toHaveBeenCalledOnce();
  });
});
