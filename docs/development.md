# Development

> **English** · [中文](development.zh.md) · [Docs index](README.md)

The three always-on constraints live in [AGENTS.md](../AGENTS.md). This page is the recipes and invariants for changing code.

## Architecture & directory layout

```text
src/
  index.ts                   # Public Host entry (re-exports src/host/index.ts)
  shared/
    contract.ts              # Pure wire contract (zero Node, zero DOM, zero schemastery)
  host/
    index.ts                 # Cordis plugin composition & lifecycle
    settings.ts              # Schemastery config & legacy settings.yaml bridge
    tool/                    # display_file tool, read redirect, read_image supersede
    media/                   # Signed asset HTTP route, HMAC tokens, PDF cache & officeKit/LibreOffice conversion
  client/
    index.ts                 # Browser Cordis entry (slots, locales, CSS tokens)
    locales.ts               # zh / en dictionaries
    styles.ts                # Theme-token CSS (0.1.x–0.3.x light & dark)
    runtime/                 # Desktop/Web capability detection, slot registration, attachment loaders
    model/                   # Card state machine & turn-tail Conversation Definitions
    components/              # ViewerCard (media/PDF/HTML/lightbox/sidebar) & ViewerTail
scripts/
  build.mjs                  # Dual esbuild + tsc build into lib/
  verify/                    # check-dist.mjs, check-invariants.mjs
  compat/                    # harness-lib/target/verdict, smoke-boot/lib, sweep-trains, release-notes
tests/
  shared/  host/  client/  compat/
```

## What each half may do

| | Host (`src/host/`) | Browser (`src/client/`) |
| --- | --- | --- |
| Has | `ctx.fs` `ctx.tools` `ctx.attachments` `ctx.webServer` `ctx.llm` `ctx.officeKit` / `ctx.officeToPdf` (last five optional), `node:` builtins | `ctx.slots` `ctx.locale`, the DOM; optionally `ctx.sessions`, `ctx.uiConversation`, `ctx.configForms`, and the owner's `loadImage` / `openFile` / `cwd` / `home` |
| Owns | resolving paths, signing URLs, converting documents, committing attachments, deciding `inContext` | rendering preparing/running/settled tool blocks into cards and turn tails |
| Never | imports a UI or transport type | value-imports anything but react, react/jsx-runtime, react-dom (createPortal only) ([purity gate](../AGENTS.md)) |

`src/shared/contract.ts` is the only module both halves share, which is why it imports **neither `@deepseek-ai/schemastery` nor any `node:` builtin** — either would be inlined into the client bundle or break it outright. The host schema is built on top of it in `src/host/settings.ts`. `npm run check` enforces these three layer boundaries mechanically.

## Adding a format

1. Add a row to `MEDIA_TABLE` in `src/shared/contract.ts`: extension → `{ kind, mediaType }`. **Only add what a browser genuinely plays** — a row here is a promise that the card renders something. A codec the browser refuses belongs on the `file` fallback.
2. Add a `ViewerKind` only when the format needs a new element. Reuse where you can: `svg` and `png` are both `image` because both go in an `<img>`.
3. A new kind also means touching `KIND_TITLE`, the `KindIcon` path and the `Viewer` switch in `src/client/components/ViewerCard.tsx`, plus **both** dictionaries in `src/client/locales.ts` — the locale service fails a namespace whose dictionaries disagree on keys.
4. Formats whose bytes are meaningless as text go in `OPAQUE_KINDS`, so a `read` aimed at one gets corrected. `html` is deliberately excluded: reading HTML source is a legitimate text read.
5. Extend `tests/shared/contract.test.ts`, and update the format table **and the counts** in both READMEs — the market review checks the numbers in a description against the code.

## Adding a setting

The field-name constant and the interface go in `src/shared/contract.ts`, the schema in `src/host/settings.ts`. Then decide whether it is a **registration-time fact** or a **run-time read**:

- Registration-time (e.g. `tool`): it changes the schema list the model sees, so it must be **re-registered** in `onChange`. Turning it off means the tool disappears from the list, not that it sits there refusing calls.
- Run-time (e.g. `feedModel`): the listener reads a thunk on each execution; nothing needs remounting.

`reconcile()` in `src/host/index.ts` is the template for the former: idempotent, and called once directly because a composition with no settings provider never reaches `onChange` and would otherwise never establish the entry-config state.

## Three sources a card rebuilds from

`src/client/model/card-model.ts` tries them in order. Each exists for a reason; removing any one turns a real scenario into a bare header:

1. **`block.meta`** — `display_file`'s `presentationMeta`. The normal path for a top-level call, and replay-safe.
2. **The result envelope** — the registry projects `presentationMeta` **only for top-level calls** (`exec.parent === undefined`). When the model calls `tools.display_file` from inside `run_code` there is no metadata at all, so the card recovers from the `<media>`, `<bytes>` and `<asset>` elements of the model-facing envelope. This is the card parsing **its own** structured envelope, and the recovered value goes through exactly the same narrowing as the replay path.
3. **An image block in `content`** — the shipped `read_image` writes no metadata; its picture exists only in the content blocks.

Any of the three can receive a shape this build never wrote (an old log, a truncated window, fields written by a newer version), so every read narrows defensively and **returns `undefined` to degrade the card rather than throwing** — a throwing entry is removed from its slot, taking every viewer card in the conversation with it.

## Living beside the harness's own views

- **Every slot registration is isolated** (`contribute` in `src/client/runtime/registration.ts`). A registration that throws inside `slots.inject` while its slot is declared rethrows into `apply`, and cordis then unloads the whole client half — that is how v0.1.1's `read_image` collision on 0.1.7 took the `display_file` card down with it.
- **`read_image` is registered at priority 1.** The slot core refuses a second entry for a key at an occupied priority and renders the lowest one, so the harness's own `read_image` view (0.1.3+) wins and this card fills in only where there is none. `tests/client/client-registration.test.ts` checks this against the real `SlotCore` of whichever train is installed (including 0.3.0's lazy-CJS `@deepseek-ai/dsh-client-ui-slots/client` bundle).
- **The turn tail** (`src/client/model/turn-tail.ts`, `src/client/components/ViewerTail.tsx`) is the supported way out of the completed-turn fold: a Conversation Definition publishes the turn's `display_file` results as Turn data, and a `conversation.chat.turnTail` list entry renders them. Events that carry no turn number — `run_code`'s `tool/ptc-dispatch`, `user/message` — cannot be routed to that turn-keyed Definition; they start contexts of their own, chained with `reader.previous`, which a `turn/end` context reads back through its turn using the engine's own placement. It is joined only where both surfaces exist in that shape (0.1.6+), and renders nothing where the rows are visible anyway, including steered turns and 0.3.0's `interrupted` turns.
- **Desktop & Web capabilities** (`src/client/runtime/host.ts`): Desktop is detected by capability (`dsh-app:`, `__DSH_HOST_PATHS__`, `dshDesktop`, or `dshDesktopBoot`), never by user agent. Video and audio on Desktop load from `__DSH_TRANSPORT__.streamBaseUrl` (`mediaSourceFor`) because the `dsh-app:` forwarder strips `Content-Length`, and the signed asset route declares `auth: 'anonymous'` + `Cross-Origin-Resource-Policy: cross-origin` so Desktop 0.3.0's session-authenticated loopback server streams media without renderer cookies. On both Web and Desktop 0.3.0+, cards offer **Preview in sidebar** via `openFile` whenever the owner provides it for sidebar-supported kinds (image, PDF, document, HTML, file) while keeping Web's new-tab link alongside it. HTML iframes carry `data-html-preview=""` so Desktop 0.3.0 routes shortcut forwarding cleanly.

## Two counter-intuitive rendering facts

**A PDF iframe must not carry `sandbox`.** Without `allow-same-origin` the frame gets an opaque origin, and Chrome's built-in PDF viewer refuses to run there — the frame shows "This page has been blocked by Chrome". A PDF needs no sandbox anyway: served as `application/pdf` under `nosniff`, the browser hands it to its own isolated viewer. Local HTML is the opposite case — arbitrary script an agent may have just written — so it keeps the sandbox, backed by the CSP the host sends with the response.

**`read` on binary media is not an error.** The shipped `dsh-fs-local` samples the file head and throws `FS_NOT_TEXT` on a NUL byte, so that red failure row appears with or without this plugin. A `tools/pre-execute` denial materializes its own `isError`; `tools/post-execute` cannot help either, because replacing a value is refused on a failed result and replacing content keeps `isError`. The correction therefore runs in the `tools/execute` around-dispatch waterfall and **never calls `next()`**: the doomed read performs no I/O at all, and the authored success is re-projected by `normalizeDispatchResult` through the owning tool's own `render` and `presentationMeta`, which replaces the persisted read metadata too.

## Testing

`npm test` runs `tests/{shared,host,client,compat}/*.test.ts`. The bar for new behaviour is not "is there a test" but **can this test falsify a real failure**:

- **Pure functions** (classification, narrowing, envelope parsing) are tested directly, including malformed input — they really do receive it when replaying old logs.
- **HTTP behaviour is tested against a real server.** Range correctness cannot be proven by unit-testing the parser; you have to see which bytes and headers the response actually carried (`tests/host/asset-route.test.ts` issues real requests over `node:http`).
- **External toolchains are tested on real artifacts.** `tests/host/convert.test.ts` builds a DOCX with LibreOffice, converts it back, and asserts the first four bytes are `%PDF-`. It skips where LibreOffice is absent, and separately asserts that the absent-tool error names the fix.
- **When you change rendering, take a real session screenshot.** The `sandbox` bug passed every unit test; only a screenshot showed "blocked by Chrome".
