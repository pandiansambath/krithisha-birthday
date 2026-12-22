#!/usr/bin/env node
// Byte size of every media file in public/, so the front page can show an honest progress bar while it
// downloads everything her phone will need. Runs before every build (npm run build / build:check).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url'; // (a plain URL pathname breaks on Windows: /C:/…)

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const out = {};
for (const dir of ['photos', 'video', 'bg', 'audio', 'film']) {
  const base = path.join(PUB, dir);
  if (!fs.existsSync(base)) continue;
  const walk = (d) => {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else if (!f.startsWith('.')) out[path.relative(PUB, p).split(path.sep).join('/')] = st.size;
    }
  };
  walk(base);
}
fs.writeFileSync(path.join(ROOT, 'src', 'data', 'media-sizes.generated.json'), JSON.stringify(out));
console.log(`media sizes: ${Object.keys(out).length} files, ${(Object.values(out).reduce((a, b) => a + b, 0) / 1e6).toFixed(0)} MB`);
