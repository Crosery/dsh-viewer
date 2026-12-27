/**
 * Repo invariants and architecture boundaries.
 *
 * Runs on source + committed artifacts so CI and local checks catch:
 * - README format counts / tables drifting from `MEDIA_TABLE`
 * - zh/en locale key mismatches
 * - ViewerKind missing icons or title keys
 * - `engines.dsh` / `peerDependencies` / `devDependencies` compatibility drift
 * - architecture layer violations (`shared` / `host` / `client` isolation)
 * - client bundle purity (only `react`, `react/jsx-runtime`, `react-dom.createPortal`)
 * - plugin manifest, icon budget (<=256 KiB), screenshots, and git-installability
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative, resolve } from 'node:path'
import semver from 'semver'
import { MEDIA_TABLE, MODEL_IMAGE_EXTENSIONS } from '../../src/shared/contract.ts'
import { en, zh } from '../../src/client/locales.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const read = (p) => readFileSync(join(root, p), 'utf8')
const pkg = JSON.parse(read('package.json'))

const problems = []
const notes = []
const fail = (what, detail) => problems.push(`**${what}** — ${detail}`)

function listSourceFiles(dir) {
  const results = []
  const walk = (current) => {
    for (const entry of readdirSync(current)) {
      const full = join(current, entry)
      if (statSync(full).isDirectory()) walk(full)
      else if (/\.(ts|tsx)$/.test(entry)) results.push(full)
    }
  }
  walk(dir)
  return results.sort()
}

// 1. README format counts and tables must match MEDIA_TABLE.
const kinds = new Set(Object.values(MEDIA_TABLE).map((s) => s.kind))
const extensions = Object.keys(MEDIA_TABLE).length
for (const file of ['README.md', 'README.zh.md']) {
  const text = read(file)
  if (!text.includes(String(extensions))) {
    fail(file, `does not state the real extension count (${extensions}); update the format table and headline number`)
  }
  if (!text.includes(String(kinds.size))) {
    fail(file, `does not state the real kind count (${kinds.size})`)
  }
  const missing = Object.keys(MEDIA_TABLE)
    .map((e) => e.slice(1))
    .filter((e) => !new RegExp(`\`${e}\``).test(text))
  if (missing.length > 0) fail(file, `format table omits: ${missing.join(' ')}`)
}
notes.push(`formats: ${extensions} extensions across ${kinds.size} kinds`)

// 2. Locale dictionaries must share identical key sets.
const enKeys = Object.keys(en).sort()
const zhKeys = Object.keys(zh).sort()
const onlyEn = enKeys.filter((k) => !zhKeys.includes(k))
const onlyZh = zhKeys.filter((k) => !enKeys.includes(k))
if (onlyEn.length > 0) fail('locales', `missing from zh: ${onlyEn.join(', ')}`)
if (onlyZh.length > 0) fail('locales', `missing from en: ${onlyZh.join(', ')}`)

// 3. Every ViewerKind must have a title key and icon entry in ViewerCard.tsx.
const card = read('src/client/components/ViewerCard.tsx')
for (const kind of kinds) {
  if (!new RegExp(`^\\s*${kind}:`, 'm').test(card)) {
    fail('ViewerCard', `kind "${kind}" has no entry in KIND_TITLE/KindIcon`)
  }
  const titleKey = `title.${kind}`
  if (!(titleKey in en)) fail('locales', `kind "${kind}" has no ${titleKey}`)
}

// 4. Harness compatibility contract (`engines.dsh`, `peerDependencies`, `devDependencies`).
//    dsh >= 0.2.2 / 0.3.0 evaluates `engines.dsh` alone with `{ includePrerelease: true }`.
//    Earlier 0.1.7–0.2.1 checks `@deepseek-ai/dsh*` peerDependencies with `{ includePrerelease: true }`.
//    `npm`/`pnpm` checks peerDependencies with default semver against the pinned train.
const SUPPORTED_TRAINS = ['0.1.1-rc.2', '0.1.7-rc.2', '0.2.2-rc.5', '0.2.3-alpha.4', '0.3.0-alpha.1', '0.3.0-rc.4', '0.3.0-rc.5', '0.3.0', '0.4.0-alpha.1', '0.4.0-rc.1', '0.4.0']
const UNVERIFIED_TRAINS = ['0.0.0', '0.5.0-alpha.1', '0.5.0', '1.0.0']

const engineRange = pkg.engines?.dsh
if (typeof engineRange !== 'string' || !semver.validRange(engineRange)) {
  fail('engines', 'engines.dsh must be a valid semver range')
} else {
  for (const train of SUPPORTED_TRAINS) {
    if (!semver.satisfies(train, engineRange, { includePrerelease: true })) {
      fail('engines', `engines.dsh \`${engineRange}\` rejects supported train ${train} under dsh includePrerelease matching`)
    }
  }
  for (const train of UNVERIFIED_TRAINS) {
    if (semver.satisfies(train, engineRange, { includePrerelease: true })) {
      fail('engines', `engines.dsh \`${engineRange}\` admits unverified train ${train}`)
    }
  }
}

const harnessDevPins = new Set()
for (const [name, version] of Object.entries(pkg.devDependencies ?? {})) {
  if (!name.startsWith('@deepseek-ai/dsh-')) continue
  if (!semver.valid(version)) fail('devDependencies', `${name} must pin one exact tested version, not \`${version}\``)
  else harnessDevPins.add(version)
}
if (harnessDevPins.size !== 1) {
  fail('devDependencies', `all @deepseek-ai/dsh-* devDependencies must pin one exact train; found ${[...harnessDevPins].join(', ') || 'none'}`)
}
const pinnedTrain = [...harnessDevPins][0]

const harnessPeerEntries = Object.entries(pkg.peerDependencies ?? {})
  .filter(([name]) => name === '@deepseek-ai/dsh' || name.startsWith('@deepseek-ai/dsh-'))
const distinctPeerRanges = new Set(harnessPeerEntries.map(([, range]) => range))
if (distinctPeerRanges.size !== 1) {
  fail('peerDependencies', `all @deepseek-ai/dsh* peer ranges must agree; found ${distinctPeerRanges.size} distinct ranges`)
}
for (const [name, range] of harnessPeerEntries) {
  if (!semver.validRange(range)) {
    fail('peerDependencies', `${name} has an invalid semver range: \`${range}\``)
    continue
  }
  if (pinnedTrain !== undefined) {
    if (!semver.satisfies(pinnedTrain, range)) {
      fail('peerDependencies', `${name} \`${range}\` rejects pinned train ${pinnedTrain} under default semver (npm/pnpm)`)
    }
    if (!semver.satisfies(pinnedTrain, range, { includePrerelease: true })) {
      fail('peerDependencies', `${name} \`${range}\` rejects pinned train ${pinnedTrain} under includePrerelease`)
    }
  }
  for (const train of SUPPORTED_TRAINS) {
    if (!semver.satisfies(train, range, { includePrerelease: true })) {
      fail('peerDependencies', `${name} \`${range}\` rejects supported train ${train} under includePrerelease`)
    }
  }
  for (const train of UNVERIFIED_TRAINS) {
    if (semver.satisfies(train, range, { includePrerelease: true })) {
      fail('peerDependencies', `${name} \`${range}\` admits unverified train ${train}`)
    }
  }
}
notes.push(`compatibility: engines.dsh="${engineRange}", pinned=${pinnedTrain ?? 'none'}, ${harnessPeerEntries.length} harness peers aligned`)

// 5. Architecture layer isolation: shared (pure) / host (Node) / client (browser).
const importPattern = /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g
for (const file of listSourceFiles(join(root, 'src/shared'))) {
  const text = readFileSync(file, 'utf8')
  const rel = relative(root, file)
  for (const [, spec] of text.matchAll(importPattern)) {
    if (spec.startsWith('node:') || spec === 'react' || spec === 'react-dom' || spec === '@deepseek-ai/schemastery') {
      fail('architecture', `${rel} must stay runtime-agnostic, but imports "${spec}"`)
    }
    if (spec.includes('/host/') || spec.includes('/client/')) {
      fail('architecture', `${rel} must not depend on host or client layers ("${spec}")`)
    }
  }
}
for (const file of listSourceFiles(join(root, 'src/host'))) {
  const text = readFileSync(file, 'utf8')
  const rel = relative(root, file)
  for (const [, spec] of text.matchAll(importPattern)) {
    if (spec.includes('/client/') || spec === 'react' || spec === 'react-dom') {
      fail('architecture', `${rel} (host) must not import browser layer "${spec}"`)
    }
  }
}
for (const file of listSourceFiles(join(root, 'src/client'))) {
  const text = readFileSync(file, 'utf8')
  const rel = relative(root, file)
  for (const [, spec] of text.matchAll(importPattern)) {
    if (spec.startsWith('node:') || spec.includes('/host/') || spec === '@deepseek-ai/schemastery') {
      fail('architecture', `${rel} (client) must not import host/node module "${spec}"`)
    }
  }
}
notes.push('architecture: src/shared, src/host, and src/client boundaries clean')

// 6. Storefront screenshots & native installed-plugin icon (<= 256 KiB).
if (existsSync(join(root, 'screenshots.json'))) {
  const declared = JSON.parse(read('screenshots.json'))
  const shots = Array.isArray(declared) ? declared : declared.screenshots
  for (const rel of shots) {
    if (rel.startsWith('/') || rel.includes('..')) fail('screenshots.json', `path escapes the package: ${rel}`)
    else if (!existsSync(join(root, rel))) fail('screenshots.json', `missing file: ${rel}`)
  }
  if (shots.length < 1 || shots.length > 8) fail('screenshots.json', `declares ${shots.length} images (allowed: 1-8)`)
  notes.push(`screenshots: ${shots.length}`)
}

if (typeof pkg.icon !== 'string' || !/^assets\/[^/]+\.(svg|png|jpe?g|webp)$/i.test(pkg.icon)) {
  fail('package.json', 'declare a package-local icon under assets/ for the native installed-plugin list')
} else if (!existsSync(join(root, pkg.icon))) {
  fail('package.json', `the declared icon is missing: ${pkg.icon}`)
} else {
  const icon = statSync(join(root, pkg.icon))
  if (!icon.isFile() || icon.size > 256 * 1024) fail('package.json', 'the native plugin icon must be a regular image file of at most 256 KiB')
  else notes.push(`native plugin icon: ${pkg.icon}, ${icon.size} bytes`)
}

// 7. Cordis bundle patch & model-image contract alignment.
const patch = read('cordis.patch.yml')
if (!patch.includes(pkg.name)) fail('cordis.patch.yml', `does not name "${pkg.name}"`)
if (pkg.dsh?.bundle?.patch === undefined) fail('package.json', 'declares no dsh.bundle.patch')

for (const ext of Object.keys(MODEL_IMAGE_EXTENSIONS)) {
  if (MEDIA_TABLE[ext]?.kind !== 'image') fail('contract', `${ext} is model-image admissible but not classified as image`)
}

// 8. Install path & client bundle purity.
if (pkg.scripts?.prepare !== undefined) {
  fail('package.json', 'declares a prepare script — a git install then requires the user to approve a build step in allowBuilds')
}
const entry = pkg.exports?.['.']?.default ?? pkg.main
if (typeof entry !== 'string') fail('package.json', 'declares no main/exports["."].default for the host half')
else if (!existsSync(join(root, entry))) fail('distribution', `the declared entry ${entry} is not in the repository — a git install would load nothing`)
const clientEntry = pkg.exports?.['./client']?.default
if (typeof clientEntry === 'string' && !existsSync(join(root, clientEntry))) {
  fail('distribution', `the declared client entry ${clientEntry} is not in the repository`)
} else if (typeof clientEntry === 'string') {
  const bundle = read(clientEntry)
  const allowed = new Set(['react', 'react/jsx-runtime', 'react-dom'])
  const required = [...new Set([...bundle.matchAll(/require\("([^"]+)"\)/g)].map((m) => m[1]))]
  const foreign = required.filter((s) => !allowed.has(s))
  if (foreign.length > 0) fail('client-purity', `client bundle requires specifiers outside react/react-dom baseline: ${foreign.join(', ')}`)
  const fromDom = new Set([...bundle.matchAll(/\bimport_react_dom\d*\.([A-Za-z_$][\w$]*)/g)].map((m) => m[1]))
  const beyondPortal = [...fromDom].filter((name) => name !== 'createPortal')
  if (beyondPortal.length > 0) fail('client-purity', `client bundle reads more than createPortal from react-dom: ${beyondPortal.join(', ')}`)
  if (/\bnode:/.test(bundle)) fail('client-purity', 'client bundle references a node: builtin')
  notes.push(`client bundle purity: requires ${required.join(', ')}`)
}
if (existsSync(join(root, '.gitignore')) && /^\s*lib\/?\s*$/m.test(read('.gitignore'))) {
  fail('.gitignore', 'ignores lib/ — the built halves must be committed for the git channel to install without a build')
}

const summary = [
  problems.length === 0 ? '## Invariants OK' : `## ${problems.length} invariant(s) need changes`,
  '',
  ...problems.map((p) => `- ${p}`),
  '',
  ...notes.map((n) => `- ${n}`),
].join('\n')

console.log(summary)
if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFileSync } = await import('node:fs')
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n')
}
process.exit(problems.length === 0 ? 0 : 1)
