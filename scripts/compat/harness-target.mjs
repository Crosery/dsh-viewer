/**
 * Resolve one harness cell to an exact dsh version, and put this checkout on
 * it.
 *
 *   node scripts/compat/harness-target.mjs <cell> [--repoint] [--install] [--admits]
 *   node scripts/compat/harness-target.mjs --plan <cell,cell,…> [--smoke heads|all|none]
 *   node scripts/compat/harness-target.mjs --feed <mac-arm64|win-x64>
 *
 * Cells:
 *   pinned              what devDependencies pin — the pull-request baseline
 *   floor               0.1.1-rc.2, the train the owner runs every day
 *   desktop             what the official desktop app's update feed ships today
 *   latest|next|alpha   an npm dist-tag of @deepseek-ai/dsh
 *   <exact version>     one published @deepseek-ai/dsh version (sweep rows)
 *   sweep               (--plan only) every published version the peer ranges
 *                       start admitting at, read from npm at run time
 *
 * `desktop` reads both platform feeds the app publishes (`stable` channel:
 * `mac-arm64` + `win-x64`), refuses a disagreement, then requires
 * `@deepseek-ai/dsh` at that exact version on npm: that package is the Web app
 * the desktop boots, so its version is the Web version that matches the desktop.
 *
 * --repoint  rewrites every `@deepseek-ai/dsh-*` devDependency the train
 *            published to the exact version — one it never published keeps
 *            this repository's pin, for types (`kept`) — adds
 *            `dsh-client-runtime` where the train has it, takes cordis and
 *            schemastery from what that train ships, pins every other
 *            devDependency to what package-lock.json resolved, and writes the
 *            exact versions to the step summary. It also checks that
 *            `@deepseek-ai/dsh` at that version installs on its own.
 * --install  installs the result from scratch (`npm ci` for `pinned`), through
 *            the train's own `@deepseek-ai/dsh` graph if its peers do not
 *            resolve on their own — see `installTrain`.
 * --admits   applies the rule dsh ≥0.1.7 applies before installing or loading
 *            a plugin (every `@deepseek-ai/dsh*` peer, prerelease-inclusive)
 *            and node-semver's default rule; both must admit the version.
 * --plan     prints the matrix (`matrix=` in $GITHUB_OUTPUT) for a cell list.
 * --feed     prints version / path / sha512 / size of one desktop feed.
 *
 * Writes its answers to $GITHUB_OUTPUT when set.
 * Exit 0 ok, 1 hard failure, 3 the train is not (yet) published in full:
 * incomplete, which CI reports as neutral — neither drift nor green.
 *
 * Incomplete means npm answered, and answered "not there": the version does
 * not exist (E404, or the version list lacks it), or `@deepseek-ai/dsh` at
 * that version does not install on its own (0.0.1-rc.1 and rc.2 depend on a
 * `dsh-agent-tool-mode` that was never published), or the repointed copy and
 * the bare harness both fail (see `installTrain`). An incomplete train whose
 * every compiled-against package exists still gets types and tests
 * (`compiles=true`); smoke stands down. A registry that did not answer is a
 * hard failure, never incomplete. `pinned` and `floor` are never incomplete
 * either: they name versions this plugin claims, so a failure there is one.
 */

import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import semver from 'semver'
import {
  DESKTOP_FEEDS, DIST_TAGS, FLOOR, HARNESS, RegistryError,
  describeRefusals, harnessInstallable, harnessPeers, harnessVersions, installTrain, parseFeed, planCells, refusals, repointManifest, run, sweepStart, tail, view,
} from './harness-lib.mjs'

const INCOMPLETE = 3
const root = fileURLToPath(new URL('../..', import.meta.url))
const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    repoint: { type: 'boolean', default: false },
    install: { type: 'boolean', default: false },
    admits: { type: 'boolean', default: false },
    'strict-installer': { type: 'boolean', default: false },
    plan: { type: 'string' },
    smoke: { type: 'string', default: 'heads' },
    feed: { type: 'string' },
  },
})

const pkgPath = join(root, 'package.json')
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
const peers = harnessPeers(pkg)

function out(key, value) {
  console.log(`${key}=${value}`)
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`)
}
function summary(text) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`)
}
class Incomplete extends Error {
  /** @param {string} message @param {{ compiles?: boolean }} [facts] - whether types and tests can still run there */
  constructor(message, { compiles = false } = {}) {
    super(message)
    this.compiles = compiles
  }
}

async function feed(platform) {
  const url = DESKTOP_FEEDS[platform]
  if (url === undefined) throw new Error(`no desktop feed for ${JSON.stringify(platform)}; known: ${Object.keys(DESKTOP_FEEDS).join(', ')}`)
  const res = await fetch(url, { headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(60_000) })
  if (!res.ok) throw new Error(`desktop feed ${url} answered ${res.status}`)
  const parsed = parseFeed(await res.text())
  if (!semver.valid(parsed.version)) throw new Error(`desktop feed ${url} carries no valid version`)
  // These values reach a shell and a download in CI; accept only what the feed is supposed to hold.
  if (!/^https:\/\/download\.deepseek\.com\/[\w./-]+$/.test(parsed.path ?? '')) throw new Error(`desktop feed ${url} names an unexpected download: ${parsed.path}`)
  if (!/^[A-Za-z0-9+/]{86}==$/.test(parsed.sha512 ?? '')) throw new Error(`desktop feed ${url} carries no sha512 digest`)
  return { platform, url, ...parsed }
}

async function desktopVersion() {
  const seen = await Promise.all(Object.keys(DESKTOP_FEEDS).map(feed))
  if (new Set(seen.map((s) => s.version)).size !== 1) {
    throw new Error(`desktop platforms disagree: ${seen.map((s) => `${s.platform} → ${s.version}`).join('; ')}`)
  }
  summary(`- desktop feeds: ${seen.map((s) => `${s.platform} ${s.version} (released ${s.releaseDate})`).join(', ')}`)
  return seen[0].version
}

/** The one exact version every harness devDependency pins. */
function pinnedVersion() {
  const pins = [...new Set(Object.entries(pkg.devDependencies).filter(([n]) => n.startsWith('@deepseek-ai/dsh-')).map(([, v]) => v))]
  if (pins.length !== 1 || !semver.valid(pins[0])) throw new Error(`harness devDependencies must pin one exact version; found ${pins.join(', ')}`)
  return pins[0]
}

async function resolveCell(cell) {
  if (cell === 'pinned') return { version: pinnedVersion(), source: 'package.json devDependencies' }
  if (cell === 'floor') return { version: FLOOR, source: 'documented floor' }
  if (cell === 'desktop') return { version: await desktopVersion(), source: 'desktop update feeds (stable, mac-arm64 + win-x64)' }
  if (DIST_TAGS.includes(cell)) {
    const version = view(`${HARNESS}@${cell}`, 'version')
    if (!semver.valid(version)) throw new Error(`npm dist-tag ${cell} of ${HARNESS} resolves to nothing`)
    return { version, source: `npm dist-tag ${cell}` }
  }
  if (semver.valid(cell)) return { version: cell, source: 'exact version' }
  throw new Error(`unknown cell ${JSON.stringify(cell)}`)
}

async function plan(list) {
  const cells = list.split(',').map((s) => s.trim()).filter(Boolean)
  const resolved = {}
  const named = cells.filter((c) => c !== 'sweep' && !semver.valid(c))
  if (cells.includes('sweep')) {
    // Only to recognise which sweep rows a named cell already covers and which
    // deserve a boot smoke; a cell that fails to resolve here fails in its own row.
    // A registry that does not answer fails the plan: every row would too.
    for (const cell of new Set([...named, 'desktop', ...DIST_TAGS])) {
      try { resolved[cell] = (await resolveCell(cell)).version } catch (error) { if (error instanceof RegistryError) throw error }
    }
  }
  const rows = planCells(cells, {
    published: cells.includes('sweep') ? harnessVersions() : [],
    sweepFrom: sweepStart(peers),
    pinned: pinnedVersion(),
    resolved,
  }, flags.smoke)
  if (cells.includes('sweep') && !rows.some((r) => semver.valid(r.cell))) {
    // An empty sweep means npm answered nothing, not that nothing is published.
    throw new Error(`the sweep found no published ${HARNESS} version at or above ${sweepStart(peers)}`)
  }
  out('matrix', JSON.stringify({ include: rows }))
  summary(`### Harness plan\n\n${rows.length} cells: ${rows.map((r) => `\`${r.cell}\`${r.smoke ? '' : ' (no smoke)'}`).join(', ')}`)
}

async function target(cell) {
  const { version, source } = await resolveCell(cell)
  out('version', version)
  out('source', source)
  summary(`### harness@${cell} → ${version} (${source})`)

  // What this plugin claims cannot be incomplete: absent there is broken. The
  // install step names the floor by its version, as it does every other cell.
  const claimed = cell === 'pinned' || cell === 'floor' || version === FLOOR
  const incomplete = (message, facts) => (claimed
    ? new Error(`${message} — and ${version} is a version this plugin claims (${cell === 'pinned' ? 'pinned' : 'the floor'}), so that is a failure, not an incomplete train`)
    : new Incomplete(message, facts))

  // The Web app at the same version must exist, or there is nothing to test.
  if (cell !== 'pinned' && !harnessVersions().includes(version)) {
    throw incomplete(`${HARNESS}@${version} is not on npm yet`)
  }

  let manifest = pkg
  if ((flags.repoint || flags.install) && cell !== 'pinned') {
    // The toolchain versions a repointed cell keeps. Read here, not at load:
    // a failed install may have removed the lockfile before a later step runs.
    const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'))
    const repointed = repointManifest(pkg, version, lock)
    if (repointed.kept.length > 0) {
      const kept = repointed.kept.map((k) => `${k.name}@${k.pin} (${k.why} at ${version})`).join(', ')
      out('kept', kept)
      summary(`- kept at this repository's pin, for types: ${kept}`)
    }
    manifest = repointed.manifest
    writeFileSync(pkgPath, JSON.stringify(manifest, null, 2) + '\n')
    // The train itself, with nothing of ours: a train nobody can install is
    // incomplete, whatever this plugin does. Asked once, when the cell
    // resolves — the install step of a train that `compiles` must go ahead.
    if (flags.repoint) {
      const own = harnessInstallable(version)
      if (!own.ok) {
        throw incomplete(`${HARNESS}@${version} does not install on its own:\n${own.evidence}`, { compiles: repointed.kept.length === 0 })
      }
    }
  }
  if (flags.repoint || flags.install) {
    const exact = Object.entries(manifest.devDependencies).filter(([n]) => n.startsWith('@deepseek-ai/'))
    console.log(`harness devDependencies:\n${exact.map(([n, v]) => `  ${n}@${v}`).join('\n')}`)
    if (!flags.install) summary(['', '| devDependency | pinned to |', '| --- | --- |', ...exact.map(([n, v]) => `| \`${n}\` | \`${v}\` |`), ''].join('\n'))
  }

  if (flags.install) {
    if (cell === 'pinned') {
      const result = run(root, 'npm', ['ci', '--no-audit', '--no-fund'])
      if (!result.ok) throw new Error(`npm ci failed:\n${tail(result.output, 40)}`)
      out('via', 'lockfile')
    } else {
      const result = installTrain(root, manifest, version)
      out('via', result.via)
      if (result.via !== 'peer graph') summary(`- installed via ${result.via}`)
      if (!result.ok) {
        if (result.incomplete) throw incomplete(`${HARNESS}@${version} does not install even on its own:\n${tail(result.output, 20)}`)
        throw new Error(`install failed:\n${tail(result.output, 40)}`)
      }
    }
    // What actually landed, not what was asked for: cordis and schemastery are ranges.
    const installed = Object.keys(manifest.devDependencies).filter((n) => n.startsWith('@deepseek-ai/')).map((name) => {
      try { return [name, JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')).version] } catch { return [name, 'not installed'] }
    })
    console.log(`installed:\n${installed.map(([n, v]) => `  ${n}@${v}`).join('\n')}`)
    summary(['', '| installed | version |', '| --- | --- |', ...installed.map(([n, v]) => `| \`${n}\` | \`${v}\` |`), ''].join('\n'))
  }

  if (flags.admits) {
    // Only enforce default (non-includePrerelease) npm/pnpm peer resolution on
    // the pinned cell (`pinned` or explicit `--strict-installer`). Earlier
    // repointed cells already rewrote `package.json`'s devDependencies to
    // `version`, so comparing `version === pinnedVersion()` would falsely
    // enable strictInstaller on every repointed train.
    const strictInstaller = cell === 'pinned' || flags['strict-installer']
    const refused = refusals(version, peers, { enginesDsh: pkg.engines?.dsh, strictInstaller })
    summary(`- peer admission of ${version}: ${refused.length === 0 ? 'admitted by engines.dsh and every harness peer' : describeRefusals(refused).join(', ')}`)
    if (refused.length > 0) {
      throw new Error(
        `the compatibility ranges do not admit dsh ${version} — ${refused.length} requirement(s) refuse it:\n  ` +
          describeRefusals(refused).join('\n  ') +
          '\nWiden a range only after types, tests and `scripts/compat/smoke-boot.mjs --accept-risk` pass on this version (docs/harness-compatibility.md).',
      )
    }
    console.log(`peer admission: ${version} is admitted by engines.dsh and all ${peers.length} harness peers`)
  }
}

try {
  if (flags.plan !== undefined) await plan(flags.plan)
  else if (flags.feed !== undefined) {
    const f = await feed(flags.feed)
    for (const key of ['version', 'path', 'sha512', 'size', 'releaseDate']) out(key, f[key])
  } else {
    if (positionals.length !== 1) throw new Error('usage: harness-target.mjs <cell> [--repoint] [--install] [--admits] | --plan <cells> | --feed <platform>')
    await target(positionals[0])
  }
} catch (error) {
  const message = String(error?.message ?? error)
  if (error instanceof Incomplete) {
    out('incomplete', 'true')
    if (error.compiles) out('compiles', 'true')
    summary(`- incomplete, not drift: ${message.split('\n')[0]}`)
    console.log(`::notice title=incomplete harness train::${message.split('\n')[0]}`)
    if (message.includes('\n')) console.log(message)
    process.exit(INCOMPLETE)
  }
  const title = error instanceof RegistryError ? 'npm registry did not answer' : 'harness cell failed'
  console.error(`::error title=${title}::${message.split('\n')[0]}`)
  if (message.includes('\n')) console.error(message)
  process.exit(1)
}
