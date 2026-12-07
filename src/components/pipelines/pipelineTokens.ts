// Shared board dimensions and motion, scoped to the pipeline UI.
export const pipelineTokens = {
  column: 'w-[min(340px,calc(100vw-3rem))] flex-shrink-0',
  addColumn: 'w-[min(340px,calc(100vw-3rem))] flex-shrink-0',
  cardGap: 'pb-3',
  cardEstimate: 180,
  cardOverscan: 5,
  cardAction: 'h-11 w-11 p-0 text-muted-foreground hover:bg-muted md:h-8 md:w-8',
  iconButton: 'h-11 w-11 p-0 text-muted-foreground hover:text-primary sm:h-8 sm:w-8',
} as const;
