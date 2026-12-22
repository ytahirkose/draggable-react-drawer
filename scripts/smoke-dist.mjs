// Smoke-tests the built bundles: both entry points load, export the public API,
// start with the "use client" directive, and report their gzip size.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const failures = [];
const check = (ok, message) => {
  if (!ok) failures.push(message);
};

const esm = await import('../dist/index.js');
const cjs = require('../dist/index.cjs');

for (const [label, mod] of [
  ['esm', esm],
  ['cjs', cjs]
]) {
  check(typeof mod.Drawer === 'object' || typeof mod.Drawer === 'function', `${label}: Drawer export missing`);
  check(mod.default === mod.Drawer, `${label}: default export should equal Drawer`);
  check(mod.NestedDrawerContext !== undefined, `${label}: NestedDrawerContext export missing`);
}

for (const file of ['dist/index.js', 'dist/index.cjs']) {
  const source = readFileSync(new URL(`../${file}`, import.meta.url));
  check(source.toString('utf8').startsWith('"use client";'), `${file}: missing "use client" banner`);
  console.log(`${file}: ${source.length} B, ${gzipSync(source, { level: 9 }).length} B gzip`);

  // The banner occupies line 1, so the source map's first line must be empty (mappings start with
  // ';') and the minified code on line 2 must be mapped. sourcesContent is not shipped.
  const map = JSON.parse(readFileSync(new URL(`../${file}.map`, import.meta.url), 'utf8'));
  const lines = map.mappings.split(';');
  check(lines[0] === '' && lines[1] !== '', `${file}.map: mappings not offset for the "use client" banner`);
  check(map.sourcesContent === undefined, `${file}.map: sourcesContent should not be published`);
}

const dts = readFileSync(new URL('../dist/index.d.ts', import.meta.url), 'utf8');
for (const name of [
  'DrawerProps',
  'DrawerRef',
  'DrawerDragEndInfo',
  'DrawerFastSwipeDismiss',
  'SnapPointValue',
  'onOpenChange',
  'onOpenChangeComplete',
  'dismissible',
  'handleOnly',
  'fastSwipeDismiss',
  'unstyled'
]) {
  check(dts.includes(name), `dist/index.d.ts: missing ${name}`);
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('dist smoke test passed');
