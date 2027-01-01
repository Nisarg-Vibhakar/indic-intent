export type ToWorker = { type: 'load' } | { type: 'classify'; id: number; text: string };

export type Prediction = { index: number; probability: number };

export type FromWorker =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'starting' }
  | { type: 'ready'; saved: boolean }
  | { type: 'failed'; stage: 'download' | 'start'; message: string }
  | { type: 'result'; id: number; top: Prediction[]; ms: number }
  | { type: 'classify-failed'; id: number; message: string };
