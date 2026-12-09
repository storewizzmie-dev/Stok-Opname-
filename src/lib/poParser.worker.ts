import { parsePoExcelBuffer, type PoFileIngestResult } from './poEngine';

interface WorkerParseRequest {
  id: string;
  fileName: string;
  buffer: ArrayBuffer;
}

type WorkerParseResponse =
  | { id: string; type: 'progress'; pct: number; stage: string }
  | { id: string; type: 'result'; result: PoFileIngestResult }
  | { id: string; type: 'error'; message: string };

self.onmessage = (event: MessageEvent<WorkerParseRequest>) => {
  const { id, fileName, buffer } = event.data;
  try {
    const result = parsePoExcelBuffer(buffer, fileName, (pct, stage) => {
      const msg: WorkerParseResponse = { id, type: 'progress', pct, stage };
      self.postMessage(msg);
    });
    const doneMsg: WorkerParseResponse = { id, type: 'result', result };
    self.postMessage(doneMsg);
  } catch (err) {
    const errMsg: WorkerParseResponse = {
      id,
      type: 'error',
      message: err instanceof Error ? err.message : 'Gagal membaca file Excel.',
    };
    self.postMessage(errMsg);
  }
};
