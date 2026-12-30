// Copies the files that the page needs into dist/. Nothing is bundled or changed,
// so the page in dist/ is the page that you test locally.
import { cpSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const PAGE = ['index.html', 'css', 'js'];

export function build(out = join(root, 'dist')) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const name of PAGE) cpSync(join(root, name), join(out, name), { recursive: true });
  writeFileSync(join(out, '.nojekyll'), '');     // GitHub Pages should serve the files as they are
  return out;
}

if (process.argv[1] === import.meta.filename) console.log(`Built ${build()}`);
