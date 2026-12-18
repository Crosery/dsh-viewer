/**
 * Two-artifact build.
 *
 * The Node half is an ordinary ESM library (`lib/index.js`). The browser half
 * (`lib/client.js`) is the harness loader's lazy-CJS factory artifact — every
 * module-table specifier stays a `require` answered by the Web/Desktop shell
 * (`0.1.x–0.2.x` static table, `0.3.0+` static modules + `@deepseek-ai/dsh-client-ui-react`).
 * Anything outside the table is inlined so activation never throws on an
 * unknown module specifier.
 */

import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const tscBin = fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url))

/**
 * Output directory, overridable so `scripts/verify/check-dist.mjs` can build
 * beside the committed dist and compare the two without disturbing the tree.
 */
const outIndex = process.argv.indexOf('--outdir')
const outDir = outIndex === -1 ? join(root, 'lib') : resolve(process.argv[outIndex + 1])
const typesDir = join(outDir, 'types')
rmSync(typesDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const id = manifest.name

/**
 * Specifiers left as `require()` for the shell's module table to answer.
 *
 * The client bundle purity gate enforces that this bundle actually requires
 * only the universal React baseline (`react`, `react/jsx-runtime`, `react-dom`
 * for `createPortal`), which every supported shell provides (0.1.x–0.2.x inline
 * table and 0.3.0+ `@deepseek-ai/dsh-client-ui-react`).
 */
const MODULE_TABLE = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
]

/** Node-half externals: everything a real install materializes on disk. */
const NODE_EXTERNAL = [
  ...Object.keys(manifest.dependencies ?? {}),
  ...Object.keys(manifest.peerDependencies ?? {}),
]

/**
 * Declaration emit runs from two configs, not one: both halves augment the same
 * `@deepseek-ai/cordis` Context and disagree about what `sessions` is, so one
 * program that sees both augmentations resolves the wrong one silently.
 */
const TSCONFIGS = ['tsconfig.json', 'tsconfig.client.json']

const shared = {
  absWorkingDir: root,
  bundle: true,
  target: 'es2024',
  logLevel: 'info',
  logOverride: { 'empty-import-meta': 'silent' },
}

// Declarations first: `package.json` points `types` at lib/types, so a build
// that emitted only the bundles would publish a package with no types at all.
// A type error here fails the build rather than shipping a stale .d.ts.
for (const config of TSCONFIGS) {
  const args = [tscBin, '-p', config]
  // `--outDir` on the command line overrides the config's, which is what keeps
  // a dist check from writing over the committed declarations.
  if (outDir !== join(root, 'lib')) args.push('--outDir', typesDir)
  execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit' })
}

await build({
  ...shared,
  entryPoints: ['src/index.ts'],
  outfile: join(outDir, 'index.js'),
  format: 'esm',
  platform: 'node',
  external: NODE_EXTERNAL,
})

await build({
  ...shared,
  entryPoints: ['src/client/index.ts'],
  outfile: join(outDir, 'client.js'),
  format: 'cjs',
  platform: 'browser',
  external: MODULE_TABLE,
  jsx: 'automatic',
  // zustand and friends read these; a CJS bundle carries neither, and an
  // unsubstituted reference is a ReferenceError at factory execution.
  define: { 'process.env.NODE_ENV': '"production"' },
  banner: { js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(id)}, factory: (require) => {\nvar module = { exports: {} }; var exports = module.exports;` },
  footer: { js: 'return module.exports; } });' },
})

console.log(`built ${id}: ${outDir}/index.js + ${outDir}/client.js`)
