# Harness compatibility

> **English** · [中文](harness-compatibility.zh.md) · [Docs index](README.md)

## What this plugin supports

**Web:** `0.1.0-rc.2` through `0.4.x` (`engines.dsh: ">=0.1.0-0 <0.5.0-0"`), including `0.4.0-rc.1` (`latest` / `next`), `0.4.0-alpha.1`, `0.3.0-rc.5` (`stable` desktop), `0.3.0-rc.4` (pinned), `0.2.2-rc.5`, `0.1.7-rc.2`, and the `0.1.1-rc.2` floor. **Desktop app:** the current `stable` feed distributes `0.3.0-rc.5` (released 2026-12-23). Strict nine-stage boot smokes (with headless Chrome) and representative `0.1.x`–`0.4.x` sweeps are verified.

| Train | Versions | Types + tests | Boot smoke | Live / Desktop |
| --- | --- | --- | --- | --- |
| 0.1.x | `0.1.0-rc.2` – `0.1.7-rc.2` (floor `0.1.1-rc.2`) | yes (`0.1.1-rc.2`, `0.1.7-rc.2`) | `0.1.1-rc.2`, `0.1.7-rc.2` | `0.1.1-rc.2`, `0.1.5-rc.2`, `0.1.7-rc.2` |
| 0.2.x | `0.2.0-rc.1` – `0.2.3-alpha.x` | yes (`0.2.2-rc.5`) | `0.2.2-rc.5` | `0.2.1-alpha.1` |
| 0.3.x | `0.3.0-rc.4` (pinned), `0.3.0-rc.5` (`stable` desktop), and `0.3.x` | yes (`0.3.0-rc.4`, `0.3.0-rc.5`) | `0.3.0-rc.4`, `0.3.0-rc.5` (strict 9-stage, headless Chrome) | `0.3.0-rc.4` (`desktop-bytes` release gate) |
| 0.4.x | `0.4.0-rc.1` (`latest` / `next`), `0.4.0-alpha.1`, and `0.4.x` | yes (`0.4.0-alpha.1`, `0.4.0-rc.1`) | `0.4.0-alpha.1` (strict 9-stage, headless Chrome), `0.4.0-rc.1` (daily `harness@latest`/`harness@next` CI boot smoke) | verified via Web boot smoke |

"Types + tests" means both typechecks (`tsconfig.json` and `tsconfig.client.json`) and the whole test suite pass with every `@deepseek-ai/dsh-*` devDependency repointed at that version (`node scripts/compat/sweep-trains.mjs --versions <v>`). The boot smoke runs `node scripts/compat/smoke-boot.mjs --dsh <v>` strictly (no `--accept-risk` exemption) including headless Chrome `client-boot`. Historical per-version logs live in [acceptance.md](acceptance.md).

### Key 0.3.0 adaptations (Desktop & Web)

- **Clean `engines.dsh` range (`>=0.1.0-0 <0.5.0-0`):** `dsh >= 0.2.2` / `0.3.0` / `0.4.0` evaluates `engines.dsh` alone with `{ includePrerelease: true }`. Declaring `>=0.1.0-0 <0.5.0-0` covers all `0.1.x`–`0.4.x` builds without enumerating every alpha/rc or running bot version-bump commits. `peerDependencies` keeps `>=0.1.0-0 <0.5.0-0 || >=0.3.0-0 <0.5.0-0 || >=0.4.0-0 <0.5.0-0` so strict npm/pnpm peer resolution passes on the pinned `0.3.0-rc.4` train and `0.4.0-alpha.1`, with optional host services marked in `peerDependenciesMeta`.
- **Desktop 0.3.0 media streaming (`auth: 'anonymous'`):** `WebRoute.auth` defaults to `'required'` in `0.3.0`, and Desktop keeps session cookies in Electron's main process rather than the renderer. Because `<video>`/`<audio>` load directly from `__DSH_TRANSPORT__.streamBaseUrl`, the HMAC-signed `/crosery/dsh-viewer/asset` route declares `auth: 'anonymous'` and `Cross-Origin-Resource-Policy: cross-origin`, authorizing requests by its own HMAC signature.
- **`ctx.officeKit` rename:** `0.3.0` renamed `@deepseek-ai/dsh-office-to-pdf` (`ctx.officeToPdf`) to `@deepseek-ai/dsh-office-kit` (`ctx.officeKit`). The host converter probes `officeKit` first and falls back to `officeToPdf`, then LibreOffice.
- **Modular client shell & React 19:** `0.3.0`'s web shell seeds `@deepseek-ai/cordis`, `zod`, `@deepseek-ai/dsh-client-store` and loads React 19 via `immediately: true` module `@deepseek-ai/dsh-client-ui-react`. Because `lib/client.js` only requires `react`, `react/jsx-runtime`, and `react-dom` (`createPortal`), it activates cleanly on both React 18 (`0.1.x`–`0.2.x`) and React 19 (`0.3.x`).
- **New 0.3.0 UI & Desktop interactions:** streaming `file_path` during `phase === 'preparing'` via `PartialArguments`, `formatDisplayPath` using `cwd`/`home`, unified Web + Desktop right-sidebar `openFile` preview, `data-html-preview=""` for Desktop iframe shortcut forwarding, `reason === 'interrupted'` in `turnStaysOpen()`, `dshDesktop` / `dshDesktopBoot` capability detection, and `0.3.0` theme tokens (`--dsw-alias-border-l2`, `--dsw-alias-bg-module-platform`, `--dsw-radius-*`).

### Compatibility declaration

```jsonc
{
  "engines": { "dsh": ">=0.1.0-0 <0.5.0-0" },
  "peerDependencies": {
    "@deepseek-ai/dsh-*": ">=0.1.0-0 <0.5.0-0 || >=0.3.0-0 <0.5.0-0 || >=0.4.0-0 <0.5.0-0"
  }
}
```

`npm run check` (`scripts/verify/check-invariants.mjs`) verifies that `engines.dsh` and every harness peer admit `0.1.x`–`0.4.x` under `includePrerelease: true`, admit the pinned train under strict npm/pnpm semver, and refuse `0.0.x` and unverified `0.5.x+`.

### Trains whose own peer graph does not resolve

`0.1.0-rc.2` – `rc.7`, `0.1.1-rc.1`, `0.1.2-alpha.2` – `alpha.5`, `0.1.5-alpha.1` – `rc.2`, `0.1.6-alpha.1` and `0.1.7-alpha.1` publish harness packages with caret peers (`^0.1.1-rc.1`). npm's automatic peer install then drags in a later prerelease of the same tuple whose own peers conflict with the pinned one, and `npm install` stops with `ERESOLVE`. Earlier versions of this page therefore called several of them incoherent.

The harness never runs that graph. `@deepseek-ai/dsh` pins every package it composes to one exact version. So when the peer graph fails (`ERESOLVE`, a peer npm cannot find, or no answer within 5 minutes), the sweep and the CI install the repointed copy through that version's own `@deepseek-ai/dsh` instead, and every one of these versions passes there.

A version counts as **incomplete upstream** when `@deepseek-ai/dsh@<version>` does not install on its own, with nothing of ours involved: npm answers `E404` or `ETARGET` for the train's own graph (checked in legacy peer mode, as the smoke installs it, which takes seconds instead of the peer graph's minutes). The sweep and every CI cell check that first. Today that is `0.0.1-rc.1` and `0.0.1-rc.2`: `npm error 404 Not Found - GET https://registry.npmjs.org/@deepseek-ai%2fdsh-agent-tool-mode`. A version whose repointed copy fails and whose bare install then fails on the graph (`ERESOLVE` included) is incomplete too. A bare install that times out or cannot reach the registry proves nothing, so it fails the cell instead.

## The 0.1.7 version gate

From 0.1.7 the harness itself checks every `@deepseek-ai/dsh*` peer range of a plugin against its own version, with prereleases included (`semver.satisfies(version, range, { includePrerelease: true })` in dsh-app-boot's `evaluatePluginCompatibility`):

- **At install**, `dsh plugin add` and the desktop app's **Plugins → Add plugin** refuse the package and roll the profile back: `dsh: installation rejected: Plugin @crosery/dsh-viewer@0.1.1 is incompatible with dsh 0.1.7-rc.2: peerDependencies …`.
- **At boot**, an already-installed plugin that fails the check is skipped with one stderr line (`dsh: skipping profile bundle "@crosery/dsh-viewer": …`). The UI comes up normally and the plugin is simply absent.

That is why v0.1.1 showed nothing in the 0.1.7 desktop app: its ranges stopped below `0.1.6`. Typecheck and tests could not see it, because npm never checks a root project's peer ranges against its own devDependencies. The `admission` and `smoke` stages below exist for this.

Two consequences:

- **The peer range is the list of verified trains.** Widening it is a release. A range that admits an unverified train is a promise the gate will enforce.
- **Only an exact-version exemption bypasses the gate** (`dsh plugin --profile <p> allow-version <pkg>@<v> --dsh-version <dsh> --accept-risk`). `smoke-boot.mjs --accept-risk` uses it for diagnosis only: it separates "the range is too narrow" from "the code is broken". It never counts as a pass.

## The prerelease trap

node-semver lets a prerelease version satisfy a range **only if some comparator in that range shares its exact `major.minor.patch` tuple and itself carries a prerelease tag.** A range that looks generous does not help:

```jsonc
// looks broad, matches NO 0.1.x prerelease under npm's rule
">=0.0.1-rc.1 <0.2.0"

// one prerelease-carrying comparator per tuple — what this plugin uses
">=0.1.1-rc.0 <0.1.2-0 || >=0.1.2-alpha.0 <0.1.3-0"
```

The broad range does admit those prereleases under dsh's own `includePrerelease` rule. So it would install through the harness and fail every npm or pnpm peer check. That is why every claim is checked under both rules.

## What CI checks, and when

`.github/workflows/harness-compat.yml` resolves each **cell** to one exact version with `scripts/compat/harness-target.mjs` and runs four stages against it:

| Stage | What it proves |
| --- | --- |
| `types` | both typechecks pass against that version's published `.d.ts` |
| `tests` | the plugin's own tests pass against that version's packages |
| `admission` | `engines.dsh` and every harness peer range admit the version (plus strict npm/pnpm semver on `pinned`) |
| `smoke` | `scripts/compat/smoke-boot.mjs`: the packed plugin installs through `dsh plugin add` with no exemption, activates, a real `dsh --profile web` serves its browser half, and headless Chrome runs it: the app mounts and nothing on the page reports an error naming the plugin. The stages are harness → pnpm → install → boot → host-activation → client-graph → client-load → client-exports → client-boot |

| Cell | Resolves to | Pull request | Schedule | Release |
| --- | --- | --- | --- | --- |
| `pinned` | the `devDependencies` pin, `0.3.0-rc.4` | required | weekly | gate |
| `floor` | `0.1.1-rc.2` | required | weekly | gate |
| `desktop` | the version both desktop `stable` update feeds announce, required to agree and to exist as `@deepseek-ai/dsh` on npm | runs, not required | daily, weekly | gate |
| `latest` / `next` / `alpha` | npm dist-tags of `@deepseek-ai/dsh` | — | daily, weekly | — |
| `0.2.2-rc.5` (and `0.1.7-rc.2`) | representative earlier release lines | — | weekly | gate (`0.2.2-rc.5`) |
| `sweep` | every published `@deepseek-ai/dsh` version from `0.1.0-0` up | — | manual (`workflow_dispatch`) | — |
| `desktop-bytes` | the macOS zip from the `mac-arm64` `stable` feed: sha512-verified, cross-checked against its `desktop-runtime.json`, smoked with the app's own Electron Node and bundled pnpm | — | daily, weekly | gate |

Details that matter when reading a run:

- **Desktop feeds use `stable`.** `DESKTOP_FEEDS` reads `stable-mac.yml` (`mac-arm64`) and `stable.yml` (`win-x64`). A disagreement between the two feeds fails the `desktop` cell; a version the feeds announce before npm has it is **incomplete**.
- **Incomplete is neutral.** A version that is not on npm yet, or whose own `@deepseek-ai/dsh` does not install, neither opens nor closes an issue. The smoke stands down on it. `admission` still runs, because it reads no package, so a version the ranges refuse is drift even before npm has all of it. Types and tests still run when the train published every package they compile against (`compiles=true`).
- **A package the train never published is not a reason to skip it.** It keeps this repository's pin, for types only, and the resolve step lists it (`kept=`): `dsh-client-ui-renderer` on versions before `0.1.0-rc.8`. Where the train publishes `dsh-client-runtime` (up to `0.1.1-rc.2`) the cell pins it to the train.
- **Only npm saying "not there" is incomplete.** A registry that does not answer (a refused connection, a timeout, a 5xx) fails the cell, and so does npm listing no `@deepseek-ai/dsh` version at all. `pinned` and `floor` are never incomplete.
- **Only the harness moves.** A cell on any version but the pin installs without the lockfile, since that version's graph has to resolve fresh. Every devDependency outside `@deepseek-ai/` stays at the exact version `package-lock.json` resolved.
- **No automated bot commits.** New `0.3.x` and `0.4.x` builds stay admitted by `engines.dsh: ">=0.1.0-0 <0.5.0-0"` and are verified daily; a breaking change or a future `0.5.x` train opens an `upstream-drift` issue for intentional code review and release.
- **The smoke installs a train as it was released.** `smoke-boot.mjs --dsh <v>` passes `npm install --before <one second after that version's own @deepseek-ai/dsh was published>`. Not the next release's publication: `@deepseek-ai/dsh` lists its packages with caret ranges, which accept the next prerelease of the same tuple, and a train's packages go out minutes before its own `@deepseek-ai/dsh`. Cut at the next release, `0.1.6-alpha.1` took `0.1.6-alpha.2`'s `dsh-app-boot`, and its CLI could not start (`does not provide an export named 'watchUserPatches'`); `0.1.0-rc.7` ran `0.1.0-rc.8`'s front end. The cutoff moves later only when npm refuses one of the train's own packages as not yet published: `0.1.5-rc.3`'s `dsh-client-ui-sidebar-documentpreview` went out almost seven hours after its `@deepseek-ai/dsh`, and `0.0.1-rc.5`'s `dsh-shell` 96 s after it, as that package's first version (npm answers `No versions available`, not `No matching version`). The installed tree must then hold no harness package at a later train's version, or the `harness` stage fails rather than vouch for a graph that is not the train. The cordis family floats under every train, and its 2026-09-22 releases broke a fresh `npm i @deepseek-ai/dsh@0.1.1-rc.2`, which no longer boots even with no plugin installed (`user patch-layer watching requires the Cordis HMR service`). Pass `--graph today` to see what a fresh install gets. If npm's peer graph answers `ERESOLVE` or has not settled within 120 s (`--install-timeout-ms`; `0.1.1-rc.2` makes npm 11 burn minutes of CPU on it, and one CI floor cell took 653 s), the smoke installs in legacy peer mode and then adds every peer left unmet at its declared range, which is the same harness. When a boot fails, the smoke boots the same harness again without the plugin and reports which of the two it was.
- **The smoke runs the browser half in a real browser (`client-boot`).** `client-load` and `client-exports` evaluate the bundle in a `vm` against inert modules, which never runs `apply`: a plugin can pass both and still break once a shell runs it. So headless Google Chrome — the one GitHub's `ubuntu-latest` and `macos-latest` images ship, or `CHROME_PATH` / `--browser` — opens the tokenized URL with a fresh profile inside the smoke's temp directory. Every shell, the early one included, shows "Loading plugins…" until every entry of its boot graph is active, mounts the app only then, and shows "Failed to load plugins" with the entry ids when one is not. The stage gives the app 2 minutes to mount, requires the page to have loaded this plugin's bundle, and then watches 5 more seconds. It fails on the failure page, on an app that never mounts (from `0.1.0-rc.8` a composition without a renderer waits without any error), and on any uncaught error, console error, failed request or HTTP error whose text, stack or URL names this plugin or its bundle. It fails too on this plugin's own warning that the train refused one of its slot registrations, which would leave the plugin active without that card. Anything naming someone else is printed as a note.
- **The browser stage does not render a card.** A `display_file` card needs a real tool call — a model, a workspace and a session — set up through a provider config, a workspace store and a UI flow that each differ across the three front ends. The cards are checked live by hand instead, per the table above.
- **Not covered by any stage:** a card rendered from a real tool call, the Electron renderer, the desktop preload bridge and native drag-and-drop. Those are verified by hand ([acceptance.md](acceptance.md)).

Run any of it locally:

```sh
node scripts/compat/harness-target.mjs desktop --admits          # resolve a cell, check admission
node scripts/compat/harness-target.mjs --plan pinned,floor,desktop # the matrix CI would run
node scripts/compat/smoke-boot.mjs --dsh 0.3.0-rc.4              # boot smoke from npm (needs network and Google Chrome)
ELECTRON_RUN_AS_NODE=1 "/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness" \
  scripts/compat/smoke-boot.mjs --harness-dir "/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh"
node scripts/compat/sweep-trains.mjs --versions 0.1.1-rc.2,0.2.2-rc.5,0.3.0-rc.4
```

The smoke refuses any `DSH_HOME` outside the OS temp directory, so it cannot touch a real profile, and Chrome runs headless with a fresh profile in that same directory, never a real one. It is the installed Google Chrome unless `CHROME_PATH` or `--browser <path>` names another Chromium build; `playwright-core` (a devDependency, so `npm ci` first) drives it and downloads nothing. With `--harness-dir` pointing at the desktop app, put a `pnpm` on `PATH` that runs the app's `Contents/Resources/runtime/pnpm/bin/pnpm.mjs`, as the `desktop-bytes` job does. pnpm 10 fails `dsh plugin add` with `ERR_PNPM_ADDING_TO_ROOT`; otherwise the smoke installs pnpm 11.7.0 itself.

## When a drift issue opens

Scheduled runs file one `upstream-drift` issue per failing cell, titled `Harness compatibility broken against @<cell>`, and comment on it on every further failure. The first run where every stage of that cell passes comments on the issue and closes it.

Nothing a scheduled run does ends silently:

- **Every stage has a time limit** (the install 40 minutes, the smoke 45, and so on), and a stage cancelled by its limit counts as failed. Only a run someone cancelled is not judged.
- **`setup`** (checkout, Node, `npm ci`) is a stage too, so a runner or registry problem before the first real stage still reports.
- **The `unreported` job** runs after every cell. A cell that failed or ran out of time before its own verdict could report (a failed checkout, the job's own time limit) is filed in the same issue, naming the step that stopped it. A `plan` job that failed opens `Harness compatibility run could not plan its cells`, which closes on the next run that plans.

Work it in this order:

1. **Read which stage failed.** The step summary names it, and for the smoke also the sub-stage.
2. **`types` or `tests`:** a renamed or removed export names itself in the output. Adapt with structural types and feature detection. Never value-import a symbol one supported train lacks: a missing named export is an ESM link failure that takes the whole entry down.
3. **`admission` on a new minor train (e.g. `0.5.x`):** run `node scripts/compat/sweep-trains.mjs --versions <v>`, then `node scripts/compat/smoke-boot.mjs --dsh <v> --accept-risk`. When both pass, widen `engines.dsh`, `peerDependencies`, `devDependencies`, and `scripts/verify/check-invariants.mjs` together, update this page, and cut a release.
4. **`smoke`:** the summary says whether the harness boots without the plugin. If it does not, it is upstream's, and the drift is in its floating dependencies.
5. **Ship it as a release.** The peer range is part of the package contract.

Never widen the range to silence the job. The harness enforces the range, so a wrong one fails for real users.

## The 0.1.2 API rename

0.1.2 moved the settings mount from a package export to a service method:

```ts
// up to 0.1.1
import { installSettingsSection, settingsNamespace } from '@deepseek-ai/dsh-settings'
installSettingsSection(ctx, settingsNamespace('crosery-viewer'), schema, entry, hooks)

// 0.1.2 – 0.1.6
ctx.settings.installSection(ctx, 'crosery-viewer', schema, entry, hooks)
```

0.1.7 removed both. `ctx.settings` became a forms service with neither method, and its forms show only the fields a plugin marks volatile — none of this plugin's, so 0.1.7 has no settings form for it. The entry's own `Config` (entry id `viewer`) is the only source, set in the profile's `cordis.patch.yml`; see [Configuration](../README.md#configuration). `mountSettingsSection` in `src/host/settings.ts` drives whichever surface the running harness publishes and does nothing on 0.1.7+. `tests/host/settings-mount.test.ts` pins every arm.

A **static import** of a removed export is what actually broke users once: ESM resolves named exports before any code runs, so on 0.1.2 the whole host entry failed to load with `does not provide an export named 'installSettingsSection'`. It did not degrade; it did not start.

Two more things moved in 0.1.2, and this plugin is deliberately pinned to neither:

- The client `sessions` service lived in `@deepseek-ai/dsh-client-runtime` up to 0.1.1 and in `@deepseek-ai/dsh-api-session-controller` from 0.1.2. The plugin declares the slice it reads structurally instead of importing either package's type, so one build typechecks on both.
- `dsh-client-runtime` stopped publishing after `0.1.1-rc.2`, which is why it is not a devDependency. A sweep row or CI cell on a train that has it pins it there (`TRAIN_ONLY` in `scripts/compat/harness-lib.mjs`).
