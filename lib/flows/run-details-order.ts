/**
 * Where each run details section sits in the phone's single scroll column.
 * On a desktop the sections sit in two columns; below 1024px they dissolve
 * into one, in this order. Every section needs its own place, or two sections
 * that both render would fall back to source order between them.
 */
export const RUN_DETAILS_ORDER = {
  summary: 1,
  actions: 2,
  nodes: 3,
  reason: 4,
  overview: 5,
  cancellation: 6,
  waits: 7,
  edits: 8,
  findings: 9,
  dispatch: 10,
  aiCalls: 11,
  technical: 12,
} as const;
