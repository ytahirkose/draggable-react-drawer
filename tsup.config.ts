import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  // Published bundles ship without source maps (src/ is not published, so maps could not show
  // original code). `npm run build:dev` (`--sourcemap`) builds them for local debugging.
  sourcemap: false,
  clean: true,
  minify: true,
  treeshake: true,
  splitting: false,
  outExtension({ format }) {
    return {
      js: format === 'cjs' ? '.cjs' : '.js'
    };
  },
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  async onSuccess() {
    // Rollup tree-shaking drops esbuild's "use client" banner, so prepend it after the build.
    // Prepending a line shifts the generated code down by one, so a dev build's source map gets
    // an empty first line (a leading ';' in `mappings`).
    const { readFile, writeFile } = await import('node:fs/promises');
    for (const file of ['dist/index.js', 'dist/index.cjs']) {
      const content = await readFile(file, 'utf8');
      if (content.startsWith('"use client"')) {
        continue;
      }
      await writeFile(file, `"use client";\n${content}`, 'utf8');
      const mapFile = `${file}.map`;
      try {
        const map = JSON.parse(await readFile(mapFile, 'utf8'));
        map.mappings = `;${map.mappings}`;
        await writeFile(mapFile, JSON.stringify(map), 'utf8');
      } catch {
        // No source map (e.g. sourcemap disabled): nothing to adjust
      }
    }
  }
});
