// Copies the model files into public/ and records their exact sizes, so the
// page can show real download progress even when the host compresses responses.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

// The one place that names the model; its tokenizer.json and intents.json sit beside it.
const MODEL = 'final/model_int8.onnx';

const web = resolve(import.meta.dirname, '..');
const inputs = resolve(web, '..');

mkdirSync(`${web}/public/model`, { recursive: true });
mkdirSync(`${web}/src/generated`, { recursive: true });

function publish(source, name) {
  const bytes = readFileSync(source);
  const version = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
  copyFileSync(source, `${web}/public/model/${name}`);
  return { url: `model/${name}?v=${version}`, bytes: bytes.length };
}

const assets = {
  placeholder: basename(MODEL).startsWith('placeholder'),
  model: publish(`${inputs}/${MODEL}`, 'model.onnx'),
  tokenizer: publish(`${inputs}/final/tokenizer.json`, 'tokenizer.json'),
  wasmBytes: statSync(`${web}/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm`).size,
  labels: JSON.parse(readFileSync(`${inputs}/final/intents.json`, 'utf8')),
};
writeFileSync(`${web}/src/generated/assets.json`, JSON.stringify(assets, null, 2) + '\n');
console.log(`assets: ${MODEL}, ${(assets.model.bytes / 1e6).toFixed(1)} MB`);
