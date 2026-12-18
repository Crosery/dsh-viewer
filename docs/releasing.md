# Releasing

> **English** · [中文](releasing.zh.md) · [Docs index](README.md)

## Cut a release

1. Bump `version` in `package.json` (and `package-lock.json`, `npm install --package-lock-only`), and update the counts in both READMEs if anything changed.
2. If the harness minor version or API moved, verify with `node scripts/compat/sweep-trains.mjs --versions <v>` and `node scripts/compat/smoke-boot.mjs --dsh <v>`, update `engines.dsh` / `peerDependencies` / `devDependencies` and [harness-compatibility.md](harness-compatibility.md) as needed, and run `npm run check`.
3. Merge to `main` with CI green.
4. Tag and push:

```sh
git tag v0.5.0 && git push origin v0.5.0
```

`.github/workflows/release.yml` takes it from there, in three jobs, around **one tarball packed once**.

**`pack`** **refuses a tag that disagrees with `package.json`**, runs typecheck, tests and invariants, runs `npm run check:dist` before `npm run build` and requires the build to leave `lib/` unchanged, then packs `dsh-viewer.tgz` and records its sha256.

**`gate`** calls `harness-compat.yml` on the tag's own tree, and every boot smoke in it installs that packed tarball, not a fresh pack. Nothing is attached until every part passes:

- the four stages (types, tests, compatibility admission, boot smoke) on the `pinned` train (`0.3.0-rc.4`), the `0.1.1-rc.2` floor, the `0.2.2-rc.5` release line, and the version the desktop app ships that day (`stable` feed);
- the boot smoke on the desktop zip itself (`desktop-bytes`, macOS).

**`release`** checks that the tarball it attaches has the sha256 `pack` recorded, then attaches it. A new release's notes start with a table of the exact harness versions the gate smoked and name that sha256; `scripts/compat/release-notes.mjs` fails the release if any smoke recorded different bytes. After npm Trusted Publishing is bootstrapped, the release gate publishes the same tarball through GitHub OIDC and records provenance (see [npm](#npm)). A release never depends on npm being reachable.

The built halves are **committed**, so the tag itself is installable by the official git command. `npm run build` writes what `src/` currently means; `npm run check:dist` refuses a commit whose `lib/` disagrees with it. CI runs `check:dist` first, because `npm run build` rewrites `lib/` in place and a stale commit would compare equal afterwards, and then fails if the build changed `lib/`.

## Why the asset name carries no version

The attached asset is `dsh-viewer.tgz`, not `dsh-viewer-0.2.0.tgz`, because the install URL people paste is:

```
https://github.com/Crosery/dsh-viewer/releases/latest/download/dsh-viewer.tgz
```

`latest/download/` resolves **`latest` at request time but takes the filename literally**. A versioned asset name makes that URL work the day it is published and 404 the moment the next release lands — a quiet rot nobody notices, least of all the author. Keep the name version-free, or pin the tag in the URL instead.

## Why the built halves are committed, and why a tarball still exists

pnpm refuses to run a git-hosted package's build scripts unless the user has pre-approved them in `allowBuilds`, and it decides "this package needs a build" from the `prepare` script alone. A repository that builds on install therefore hands every user `ERR_PNPM_GIT_DEP_PREPARE_NOT_ALLOWED` on the official install command — and the harness's own installer reports that as a plugin-side packaging problem.

So this repository's rule is: **no build script at install time, committed output**. `scripts/verify/check-dist.mjs` is what keeps that honest.

The release tarball carries the same files for two other reasons: a pinned, versioned install URL, and the plugin market's `tarball:` field — storefronts offer it ahead of the build-from-source command.

## Release cadence (no bot commits)

Compatibility with new `0.3.x` harness builds is declared cleanly via `engines.dsh: ">=0.1.0-0 <0.4.0-0"` instead of enumerating every individual alpha/rc version. Daily `harness-compat.yml` runs verify real compatibility against `desktop`, `latest`, `next`, `alpha` and `desktop-bytes`, opening an `upstream-drift` issue only when something actually breaks. Releases are cut intentionally when plugin code or supported major/minor ranges actually change — no automated bot pushes version-bump commits to `main`.

## npm

The release gate publishes the exact tarball it smoke-tested through npm Trusted Publishing. GitHub OIDC supplies a short-lived credential and npm records provenance; no long-lived token or OTP is stored in this repository.

The one-time npm bootstrap is outside GitHub: create the `@crosery` scope or grant the publishing account access, then ask the release workflow to pack and gate the existing tag without publishing. In the Actions UI, run `Release` with `tag=vX.Y.Z` and `publish=false`; or use:

```sh
gh workflow run release.yml -f tag=vX.Y.Z -f publish=false
```

Download the `release-tarball` artifact from that successful run. It is the exact `dsh-viewer.tgz` that passed the gate. A local terminal cannot provide the GitHub OIDC provenance assertion, so publish this first tarball through npm's web login without forcing `--provenance`:

```sh
npm login --auth-type=web
npm publish ./dsh-viewer.tgz --access public --auth-type=web
```

After the package exists, register Trusted Publishers for `release.yml`:

```sh
npm trust github @crosery/dsh-viewer --repo Crosery/dsh-viewer --file release.yml --allow-publish --auth-type=web
npm trust list @crosery/dsh-viewer
```

A package that has not yet been created cannot be bound to a Trusted Publisher, which is why the first publish is a one-time authenticated bootstrap. After the binding, tag pushes publish automatically; `workflow_dispatch` defaults `publish` to `true`. Setting `publish=false` skips only npm: packing, the compatibility gate and the GitHub release still run. Do not re-publish the bootstrap version: npm versions are immutable; use a new version for the next OIDC release.

`files` in `package.json` already limits the package to `lib/`, the manifests, the docs and `assets/` — CI asserts the packed tarball contains `cordis.patch.yml`, without which dsh installs the package and activates nothing.

## Plugin market

Listing is a PR to [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin), which is a curated list, not this repo's concern day to day. One file, `data/plugins/Crosery__dsh-viewer.yml`, and nothing else — a PR that edits another entry gets flagged.

Their [contribution guide](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md) describes the checks and review:

- **`dsh.bundle` in `package.json`.** Declaring only `dsh.client` fails; that alone is not installable.
- **Repo age ≥ 1 day.** There is no commit-count requirement. This is checked automatically; a repository just under the age limit can be submitted again once it qualifies.
- **The description is read as a claim and checked against the code.** If it says 36 extensions, there must be 36. `npm run check` keeps the READMEs honest for exactly this reason.

npm publishing is optional for listing. The market discovers the npm mapping from the registry, and the published package's `repository` must point back to `https://github.com/Crosery/dsh-viewer`. Do not add an `npm:` key to the market YAML: the schema rejects it. Once the mapping is found, storefronts can show npm downloads and npm installs. The format-1 market index reads the support range from the published package's `engines.dsh`, and `npm run check` validates alignment between `engines.dsh`, `peerDependencies`, and `devDependencies`. The market refreshes its probes daily; immediate builds after an entry merge use cached probe data.

An optional `icon:` in the market entry points to one GitHub-hosted HTTPS raster (`png`, `jpg`, `jpeg` or `webp`); a square image works best at the approximately 96px tile size. SVG and third-party image hosts are refused. Without an icon, storefronts fall back to the owner's GitHub avatar.

DSH's native installed-plugin list reads the installed package's top-level `package.json.icon` independently of the market YAML and README. The path must stay inside the package and name an SVG, PNG, JPEG or WebP of at most 256 KiB. This repository declares `assets/icon.png`, a 256×256 version of the same logo; the README's `assets/logo.png` exceeds that limit. `npm run check` checks the declaration, file and size, and `files` includes `assets/**` in the published package. Older installations need a package update; the host owns metadata refresh for running instances.

Screenshots are declared in **this** repo (`screenshots.json`), not over there — so updating them is a push here rather than another PR.
