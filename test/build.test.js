import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { build } from '../scripts/build.js';

const out = build(mkdtempSync(join(tmpdir(), 'crankwright-')));
const files = dir => readdirSync(dir, { withFileTypes: true, recursive: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name));

test('the build holds the page and nothing else', () => {
  const names = readdirSync(out).sort();
  assert.deepEqual(names, ['.nojekyll', 'css', 'index.html', 'js']);
});

test('every local file that the page names is in the build', () => {
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  const local = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(m => m[1]).filter(u => !/^(https?:|#|data:)/.test(u));
  assert.ok(local.length >= 2);
  for (const u of local) {
    assert.ok(!u.startsWith('/'), `${u} starts with a slash, so it breaks on a project page`);
    assert.ok(existsSync(join(out, u)), u);
  }
});

test('every import in the built scripts is in the build', () => {
  for (const file of files(join(out, 'js'))) {
    const code = readFileSync(file, 'utf8');
    for (const [, from] of code.matchAll(/from\s+'(\.[^']+)'/g)) assert.ok(existsSync(resolve(dirname(file), from)), `${file} imports ${from}`);
  }
});
