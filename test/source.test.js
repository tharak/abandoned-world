// The graphics never load in Node, so at least make sure that every file
// parses and every relative import points at something real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = readdirSync(join(root, 'src'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => join(root, 'src', f));

for (const f of files) test(`${f.slice(root.length + 1)} parses and its imports exist`, () => {
  execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  for (const [, path] of readFileSync(f, 'utf8').matchAll(/from '([^']+)'/g)) {
    const to = path.startsWith('three/addons/') ? join(root, 'vendor/three/addons', path.slice(13)) : path === 'three' ? join(root, 'vendor/three/three.module.js') : join(dirname(f), path);
    assert.ok(existsSync(to), `${path} is missing`);
  }
});
