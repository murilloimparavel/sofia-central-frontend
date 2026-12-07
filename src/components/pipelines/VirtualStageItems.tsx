import { useCallback, useRef, type DragEventHandler, type ReactNode } from 'react';
import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual';
import type { PipelineItem } from '@/types/analytics';
import { pipelineTokens } from './pipelineTokens';

interface VirtualStageItemsProps {
  items: PipelineItem[];
  draggedItemId?: string;
  label: string;
  onDragOver: DragEventHandler<HTMLDivElement>;
  onDrop: DragEventHandler<HTMLDivElement>;
  renderItem: (item: PipelineItem) => ReactNode;
  children: ReactNode;
}

export default function VirtualStageItems({ items, draggedItemId, label, onDragOver, onDrop, renderItem, children }: VirtualStageItemsProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const draggedIndex = draggedItemId ? items.findIndex(item => item.id === draggedItemId) : -1;
  const rangeExtractor = useCallback((range: Range) => {
    const visible = defaultRangeExtractor(range);
    // Keep the native drag source mounted when scrolling away from it.
    if (draggedIndex < 0 || visible.includes(draggedIndex)) return visible;
    return [...visible, draggedIndex].sort((a, b) => a - b);
  }, [draggedIndex]);
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    getItemKey: index => items[index]?.id ?? index,
    estimateSize: () => pipelineTokens.cardEstimate,
    overscan: pipelineTokens.cardOverscan,
    rangeExtractor,
  });

  return (
    <div ref={scrollRef} role="region" aria-label={label} tabIndex={0}
      className="min-h-0 flex-1 overflow-y-auto p-3 focus-visible:outline-2 focus-visible:outline-ring"
      onDragOver={onDragOver} onDrop={onDrop}>
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map(row => (
          <div key={row.key} data-index={row.index} ref={virtualizer.measureElement}
            className={`absolute left-0 top-0 w-full ${pipelineTokens.cardGap}`} style={{ transform: `translateY(${row.start}px)` }}>
            {renderItem(items[row.index])}
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}
