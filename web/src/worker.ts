import { Tokenizer } from '@huggingface/tokenizers';
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import assets from './generated/assets.json';
import type { FromWorker, Prediction, ToWorker } from './protocol';

const CACHE = 'indic-intent-model';
const PREFIX = 'query: ';
const MAX_TOKENS = 64;
const END_TOKEN = 2;
const STALL_MS = 20_000;

type Asset = { url: string; bytes: number };

// This file is served from assets/, one level below the page.
const page = import.meta.env.DEV ? new URL('/', self.location.href) : new URL('../', self.location.href);
const model: Asset = { ...assets.model, url: new URL(assets.model.url, page).href };
const vocabulary: Asset = { ...assets.tokenizer, url: new URL(assets.tokenizer.url, page).href };
const runtime: Asset = { url: new URL(wasmUrl, self.location.href).href, bytes: assets.wasmBytes };
const files = [vocabulary, runtime, model];
const total = files.reduce((sum, file) => sum + file.bytes, 0);

const downloaded = new Map<string, Uint8Array<ArrayBuffer>>();
let tokenizer: Tokenizer | undefined;
let session: ort.InferenceSession | undefined;
let pending: { id: number; text: string } | undefined;
let running = false;

const send = (message: FromWorker) => self.postMessage(message);
const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function openCache(): Promise<Cache | undefined> {
  try {
    return await caches.open(CACHE);
  } catch {
    return undefined; // Private browsing or an insecure origin: still usable, just not saved.
  }
}

async function download(file: Asset, onBytes: (count: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const controller = new AbortController();
  let timer = 0;
  const restartTimer = () => {
    clearTimeout(timer);
    timer = self.setTimeout(() => controller.abort(new Error('The connection stalled.')), STALL_MS);
  };
  restartTimer();
  try {
    const response = await fetch(file.url, { signal: controller.signal });
    if (!response.ok || !response.body) throw new Error(`The server answered ${response.status}.`);
    const bytes = new Uint8Array(file.bytes);
    const reader = response.body.getReader();
    let offset = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > file.bytes) throw new Error('A file was larger than expected.');
      bytes.set(value, offset);
      offset += value.length;
      onBytes(offset);
      restartTimer();
    }
    if (offset !== file.bytes) throw new Error('The connection closed early.');
    return bytes;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAll(): Promise<boolean> {
  const cache = await openCache();
  let finished = 0;
  let saved = cache !== undefined;
  let lastReport = 0;

  for (const file of files) {
    const hit = downloaded.has(file.url) ? undefined : await cache?.match(file.url, { ignoreVary: true });
    if (hit) {
      const bytes = new Uint8Array(await hit.arrayBuffer());
      if (bytes.length === file.bytes) downloaded.set(file.url, bytes);
    }
    if (!downloaded.has(file.url)) {
      const bytes = await download(file, (count) => {
        const now = performance.now();
        if (now - lastReport < 80) return;
        lastReport = now;
        send({ type: 'progress', loaded: finished + count, total });
      });
      downloaded.set(file.url, bytes);
    }
    if (!hit && cache) {
      try {
        await cache.put(file.url, new Response(downloaded.get(file.url)));
      } catch {
        saved = false; // Out of storage quota.
      }
    }
    finished += file.bytes;
  }

  if (cache && saved) {
    const current = new Set(files.map((file) => file.url));
    for (const request of await cache.keys()) if (!current.has(request.url)) await cache.delete(request);
  }
  return saved;
}

function take(file: Asset): Uint8Array<ArrayBuffer> {
  const bytes = downloaded.get(file.url);
  if (!bytes) throw new Error('A model file is missing.');
  return bytes;
}

async function start() {
  tokenizer = new Tokenizer(JSON.parse(new TextDecoder().decode(take(vocabulary))), {});
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = take(runtime);
  session = await ort.InferenceSession.create(take(model), { executionProviders: ['wasm'] });
  await classify('hello'); // Compiles the hot paths, so the first real timing is representative.
  downloaded.clear();
}

async function load() {
  let saved: boolean;
  try {
    saved = await fetchAll();
  } catch (error) {
    send({ type: 'failed', stage: 'download', message: describe(error) });
    return;
  }
  send({ type: 'starting' });
  try {
    await start();
  } catch (error) {
    send({ type: 'failed', stage: 'start', message: describe(error) });
    return;
  }
  send({ type: 'ready', saved });
}

function encode(text: string): number[] {
  if (!tokenizer) throw new Error('The tokenizer is not loaded.');
  const { ids } = tokenizer.encode(PREFIX + text.toLowerCase());
  return ids.length > MAX_TOKENS ? [...ids.slice(0, MAX_TOKENS - 1), END_TOKEN] : ids;
}

async function classify(text: string): Promise<{ top: Prediction[]; ms: number }> {
  if (!session) throw new Error('The model is not loaded.');
  const started = performance.now();
  const ids = encode(text);
  const shape = [1, ids.length];
  const output = await session.run({
    input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), shape),
    attention_mask: new ort.Tensor('int64', new BigInt64Array(ids.length).fill(1n), shape),
  });
  const logits = Array.from(output.logits!.data as Float32Array);
  const ms = performance.now() - started;

  const highest = Math.max(...logits);
  const weights = logits.map((logit) => Math.exp(logit - highest));
  const sum = weights.reduce((a, b) => a + b, 0);
  const top = weights
    .map((weight, index) => ({ index, probability: weight / sum }))
    .sort((a, b) => b.probability - a.probability)
    .slice(0, 3);
  return { top, ms };
}

// Only the newest text matters, so anything typed during a run replaces the queue.
async function drain() {
  if (running) return;
  running = true;
  while (pending) {
    const { id, text } = pending;
    pending = undefined;
    try {
      send({ type: 'result', id, ...(await classify(text)) });
    } catch (error) {
      send({ type: 'classify-failed', id, message: describe(error) });
    }
  }
  running = false;
}

self.addEventListener('message', ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'load') void load();
  else {
    pending = { id: data.id, text: data.text };
    void drain();
  }
});
