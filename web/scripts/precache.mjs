// Fills the app-shell file list into dist/sw.js. The model, tokenizer and WASM
// runtime are cached by the inference worker instead, which reports progress.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const dist = resolve(import.meta.dirname, '../dist');
const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => `${entry.parentPath}/${entry.name}`.slice(dist.length + 1))
  .filter((file) => file !== 'sw.js' && !file.startsWith('model/') && !file.endsWith('.wasm'))
  .sort();

const hash = createHash('sha256');
for (const file of files) hash.update(file).update(readFileSync(`${dist}/${file}`));

const source = readFileSync(`${dist}/sw.js`, 'utf8');
const output = source
  .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
  .replace("['__FILES__']", JSON.stringify(files));
if (output.includes('__VERSION__') || output.includes('__FILES__')) throw new Error('sw.js placeholders not filled');
writeFileSync(`${dist}/sw.js`, output);
console.log(`precache: ${files.join(', ')}`);
