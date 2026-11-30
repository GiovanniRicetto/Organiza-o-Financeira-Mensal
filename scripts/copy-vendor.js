import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'node_modules', 'chart.js', 'dist');
const targetDir = path.join(root, 'client', 'vendor');
const targetFile = path.join(targetDir, 'chart.umd.js');

const candidates = ['chart.umd.js', 'chart.umd.min.js'];
let found = null;
for (const name of candidates) {
  const full = path.join(distDir, name);
  if (fs.existsSync(full)) {
    found = full;
    break;
  }
}

if (!found) {
  console.error('Chart.js UMD não encontrado em node_modules/chart.js/dist');
  process.exit(1);
}

fs.mkdirSync(targetDir, { recursive: true });
fs.copyFileSync(found, targetFile);
console.log(`Copiado ${path.basename(found)} -> client/vendor/chart.umd.js`);
