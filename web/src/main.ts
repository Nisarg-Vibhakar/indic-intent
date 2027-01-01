import './style.css';
import assets from './generated/assets.json';
import { examples } from './examples';
import { intent } from './intents';
import type { FromWorker, ToWorker } from './protocol';
import { renderResults } from './results';

const DEBOUNCE_MS = 120;
const ANNOUNCE_MS = 700;
const CONFIDENT = 0.5;

type Phase =
  | { name: 'checking' }
  | { name: 'downloading'; loaded: number; total: number }
  | { name: 'starting' }
  | { name: 'ready'; saved: boolean }
  | { name: 'failed'; stage: 'download' | 'start'; message: string }
  | { name: 'unsupported' };

type Result = Extract<FromWorker, { type: 'result' }>;

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

const input = el<HTMLTextAreaElement>('command');
const statusText = el('status-text');
const statusDetail = el('status-detail');
const progress = el<HTMLProgressElement>('progress');
const retry = el<HTMLButtonElement>('retry');
const network = el('network');
const announcer = el('announcer');
const empty = el('empty');
const output = el('output');

let phase: Phase = { name: 'checking' };
let shellSaved = false;
let latest = 0;
let debounce = 0;
let announceTimer = 0;
let worker: Worker | undefined;

const post = (message: ToWorker) => worker?.postMessage(message);
const mb = (bytes: number) => (bytes / 1e6).toFixed(1);

function announce(message: string, delay = 0) {
  clearTimeout(announceTimer);
  announceTimer = window.setTimeout(() => (announcer.textContent = message), delay);
}

function statusCopy(): [title: string, detail: string] {
  switch (phase.name) {
    case 'checking':
      return ['Getting ready', 'Looking for a saved copy of the model.'];
    case 'downloading':
      return [
        `Downloading ${mb(phase.loaded)} of ${mb(phase.total)} MB`,
        'Once only. After this, the page needs no network.',
      ];
    case 'starting':
      return ['Starting the model', 'This takes a moment.'];
    case 'ready':
      if (!navigator.onLine) return ['Ready, and offline', 'Everything you type is processed on this device.'];
      if (phase.saved && shellSaved) return ['Ready. Turn on flight mode.', 'It keeps working, even after a reload.'];
      if (phase.saved && 'serviceWorker' in navigator && import.meta.env.PROD)
        return ['Ready', 'Saving the page for offline use.'];
      return ['Ready. Turn on flight mode.', 'This browser could not save a copy, so keep this tab open.'];
    case 'failed':
      return phase.stage === 'download'
        ? [
            navigator.onLine ? 'The download did not finish' : 'You are offline, and the model is not saved yet',
            navigator.onLine
              ? `Files that finished are kept. Reason: ${phase.message}`
              : 'Reconnect to download it once.',
          ]
        : ['The model could not start', phase.message];
    case 'unsupported':
      return [
        'This browser cannot run the model',
        'It needs WebAssembly SIMD. A current version of Chrome, Edge, Firefox or Safari has it.',
      ];
  }
}

function renderStatus() {
  const [title, detail] = statusCopy();
  statusText.textContent = title;
  statusDetail.textContent = detail;
  el('status').dataset.phase = phase.name;

  progress.hidden = phase.name !== 'checking' && phase.name !== 'downloading' && phase.name !== 'starting';
  if (phase.name === 'downloading') progress.value = phase.loaded / phase.total;
  else progress.removeAttribute('value');
  retry.hidden = phase.name !== 'failed';

  network.textContent = navigator.onLine ? 'Online' : 'Offline';
  network.dataset.online = String(navigator.onLine);
}

function setPhase(next: Phase) {
  const changed = next.name !== phase.name;
  phase = next;
  renderStatus();
  renderEmpty();
  if (changed) announce(phase.name === 'downloading' ? 'Downloading the model' : statusCopy().join('. '));
}

function renderEmpty() {
  const waiting = input.value.trim() !== '' && phase.name !== 'ready';
  if (phase.name === 'unsupported') empty.textContent = 'No result: the model cannot run here.';
  else if (waiting) empty.textContent = 'Your text will be classified as soon as the model is ready.';
  else empty.textContent = 'Type a command, or tap an example. The intent appears here.';
}

function clearResult() {
  output.hidden = true;
  empty.hidden = false;
  renderEmpty();
}

function percent(probability: number) {
  const value = probability * 100;
  if (value > 99.9) return '>99.9%';
  return `${value.toFixed(1)}%`;
}

function renderResult({ top, ms }: Result) {
  const [best] = top;
  if (!best) return;
  const sure = best.probability >= CONFIDENT;
  const { name, label } = intent(best.index);
  const time = ms < 10 ? ms.toFixed(1) : ms.toFixed(0);

  el('intent').textContent = sure ? name : 'Not sure';
  el('label').textContent = sure ? label : 'Nothing reached 50%';
  el('label').classList.toggle('raw', sure);
  el('time').textContent = `${time} ms`;
  el('top').replaceChildren(
    ...top.map(({ index, probability }) => {
      const row = document.createElement('li');
      const text = document.createElement('span');
      const raw = document.createElement('small');
      const value = document.createElement('span');
      const bar = document.createElement('i');
      text.textContent = intent(index).name;
      raw.textContent = intent(index).label;
      raw.className = 'raw';
      value.textContent = percent(probability);
      value.className = 'value';
      bar.style.setProperty('--share', String(probability));
      bar.setAttribute('aria-hidden', 'true');
      text.append(' ', raw);
      row.append(text, value, bar);
      return row;
    }),
  );
  empty.hidden = true;
  output.hidden = false;
  announce(
    sure
      ? `${name}, ${percent(best.probability)}, ${time} milliseconds`
      : `Not sure. Closest: ${name}, ${percent(best.probability)}`,
    ANNOUNCE_MS,
  );
}

function classify() {
  clearTimeout(debounce);
  const text = input.value.trim();
  latest += 1; // Also discards any result still on its way for older text.
  if (text === '') {
    clearTimeout(announceTimer);
    clearResult();
  } else if (phase.name === 'ready') post({ type: 'classify', id: latest, text });
  else renderEmpty();
}

function receive({ data }: MessageEvent<FromWorker>) {
  switch (data.type) {
    case 'progress':
      setPhase({ name: 'downloading', loaded: data.loaded, total: data.total });
      break;
    case 'starting':
      setPhase({ name: 'starting' });
      break;
    case 'ready':
      setPhase({ name: 'ready', saved: data.saved });
      classify();
      break;
    case 'failed':
      setPhase({ name: 'failed', stage: data.stage, message: data.message });
      break;
    case 'result':
      if (data.id === latest) renderResult(data);
      break;
    case 'classify-failed':
      if (data.id !== latest) break;
      clearResult();
      empty.textContent = `That text could not be classified. ${data.message}`;
      announce(empty.textContent);
      break;
  }
}

function supported() {
  // The smallest module that uses a SIMD instruction.
  const simd = new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
  ]);
  return typeof Worker === 'function' && typeof WebAssembly === 'object' && WebAssembly.validate(simd);
}

function load() {
  worker?.terminate();
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('message', receive);
  worker.addEventListener('error', (event) => {
    event.preventDefault();
    const stage = navigator.onLine ? 'start' : 'download';
    setPhase({ name: 'failed', stage, message: event.message || 'The page did not load completely.' });
  });
  setPhase({ name: 'checking' });
  post({ type: 'load' });
}

function renderExamples() {
  el('examples').replaceChildren(
    ...examples.map((example) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      const phrase = document.createElement('span');
      const caption = document.createElement('small');
      button.type = 'button';
      phrase.lang = example.lang;
      phrase.dir = example.rtl ? 'rtl' : 'ltr';
      phrase.textContent = example.text;
      caption.textContent = `${example.language}${example.untrained ? ', not trained on' : ''}: ${example.meaning}`;
      button.append(phrase, caption);
      button.addEventListener('click', () => {
        input.value = example.text;
        input.lang = example.lang;
        classify();
      });
      item.append(button);
      return item;
    }),
  );
}

function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').catch(() => undefined);
  void navigator.serviceWorker.ready.then(() => {
    shellSaved = true;
    renderStatus();
  });
}

input.addEventListener('input', () => {
  input.removeAttribute('lang');
  clearTimeout(debounce);
  if (input.value.trim() === '') classify();
  else debounce = window.setTimeout(classify, DEBOUNCE_MS);
});
retry.addEventListener('click', load);
window.addEventListener('online', () => {
  renderStatus();
  if (phase.name === 'failed' && phase.stage === 'download') load();
});
window.addEventListener('offline', () => {
  renderStatus();
  announce(statusCopy().join('. '));
});

el('placeholder').hidden = !assets.placeholder;
renderExamples();
renderEmpty();
registerServiceWorker();
void renderResults(el('facts'), el('accuracy'), el('results-note'));
if (supported()) load();
else setPhase({ name: 'unsupported' });
