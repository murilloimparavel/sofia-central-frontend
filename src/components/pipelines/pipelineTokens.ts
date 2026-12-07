// Shared board dimensions and motion, scoped to the pipeline UI.
export const pipelineTokens = {
  column: 'w-[min(340px,calc(100vw-3rem))] flex-shrink-0',
  addColumn: 'w-[min(340px,calc(100vw-3rem))] flex-shrink-0',
  cardGap: 'pb-3',
  cardEstimate: 180,
  cardOverscan: 5,
} as const;
