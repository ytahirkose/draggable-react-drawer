import { readFileSync } from 'fs';
import { join } from 'path';

// Fails when the docs drift from the public API: every DrawerProps key must be documented in
// docs/GUIDE.md and llms.txt, and hard-coded version strings must match package.json.
const root = join(__dirname, '..', '..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');

function drawerPropKeys(): string[] {
  const types = read('src/types.ts');
  const start = types.indexOf('export interface DrawerProps {');
  const end = types.indexOf('\n}', start);
  const body = types.slice(start, end);
  const keys = new Set<string>();
  for (const match of body.matchAll(/^ {2}(?:'([^']+)'|([A-Za-z_]\w*))\??:/gm)) {
    keys.add(match[1] ?? match[2]);
  }
  return [...keys];
}

describe('docs drift', () => {
  const pkg = JSON.parse(read('package.json')) as { version: string };
  const deprecated = new Set(['unstable_useFormStatus', 'unstable_useFormState']);
  const keys = drawerPropKeys().filter((k) => !deprecated.has(k));

  it('finds the DrawerProps keys', () => {
    expect(keys).toEqual(expect.arrayContaining(['open', 'snapPoints', 'unstyled', 'onOpenChangeComplete']));
    expect(keys.length).toBeGreaterThan(40);
  });

  it.each(['docs/GUIDE.md', 'llms.txt'])('%s documents every DrawerProps key', (file) => {
    const text = read(file);
    const missing = keys.filter((key) => !text.includes(`\`${key}`));
    expect(missing).toEqual([]);
  });

  it('keeps hard-coded version strings in sync with package.json', () => {
    const [major, minor] = pkg.version.split('.');
    expect(read('llms.txt')).toContain(`Package version: \`${pkg.version}\``);
    const registry = JSON.parse(read('registry/draggable-drawer.json')) as { dependencies: string[] };
    expect(registry.dependencies).toContain(`draggable-react-drawer@^${major}.${minor}.0`);
    expect(read('CHANGELOG.md')).toContain(`## [${pkg.version}]`);
    expect(read('skills/draggable-react-drawer/SKILL.md')).toContain(`v${major}.${minor}+`);
    expect(read('README.md')).toContain(`\`draggable-react-drawer\` v${major}.${minor}`);
  });
});
