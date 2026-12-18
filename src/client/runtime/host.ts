/**
 * What the page the card lives in can do, decided by capability — never by the
 * user agent.
 *
 * The desktop app runs the same web consumer as `dsh web`, so nothing in the
 * plugin contract tells the two apart. Three runtime capabilities do:
 * - the desktop renderer loads the app from its own `dsh-app:` scheme,
 * - its preload publishes `__DSH_HOST_PATHS__` (dropped-file path bridge), and
 * - from 0.3.0 its preload publishes `dshDesktop` / `dshDesktopBoot` (the same
 *   capability probe upstream `ui-chat` uses).
 *
 * Any of those means the page is the desktop window, and with it the desktop's
 * rules that matter to a card: `target=_blank` links to app URLs are silently
 * denied (only http(s) leaves the window), and media loaded through the app's
 * protocol forwarder strips `Content-Length` so first-load seeking fails (see
 * {@link mediaSourceFor}).
 * @module @crosery/dsh-viewer/client/runtime/host
 */

import type { ViewerKind } from '../../shared/contract.ts'

/** The globals {@link isDesktopShell} probes. */
interface HostGlobals {
  __DSH_HOST_PATHS__?: unknown
  dshDesktop?: unknown
  dshDesktopBoot?: unknown
  location?: { protocol?: string }
}

/**
 * Whether this page is the desktop app's window.
 * @param globals - the global object to probe; the real one by default.
 * @returns true inside the desktop renderer.
 */
export function isDesktopShell(globals: HostGlobals = globalThis as HostGlobals): boolean {
  return globals.dshDesktop !== undefined
    || globals.dshDesktopBoot !== undefined
    || globals.__DSH_HOST_PATHS__ !== undefined
    || globals.location?.protocol === 'dsh-app:'
}

/** The desktop renderer's transport facts (`__DSH_TRANSPORT__`), as far as media needs them. */
interface TransportGlobals extends HostGlobals {
  __DSH_TRANSPORT__?: { streamBaseUrl?: unknown } | undefined
}

/** Hosts a stream base URL may name: the Host only ever listens on loopback. */
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]'])

/**
 * The URL a `<video>` or `<audio>` element should load an asset from.
 *
 * On the web this is the signed same-origin path unchanged. In the desktop
 * window a same-origin path travels through the app's `dsh-app:` protocol
 * forwarder (`forwardWebRequest`), which strips `Content-Length`; Chromium then
 * treats the FIRST load of a media URL as an unseekable stream even though
 * every response is a valid 206 with `Content-Range`. The desktop publishes the
 * Host's loopback origin as `__DSH_TRANSPORT__.streamBaseUrl`, and a media
 * element pointed there issues ordinary HTTP range requests and seeks from the
 * start. The asset route authorizes by HMAC signature (`auth: 'anonymous'`), so
 * it works without the Electron-private `dsh-desktop-session` cookie. Anything
 * other than an http(s) loopback base is ignored.
 * @param assetUrl - the signed same-origin asset path.
 * @param globals - the global object to probe; the real one by default.
 * @returns the URL to hand the media element.
 */
export function mediaSourceFor(assetUrl: string, globals: TransportGlobals = globalThis as TransportGlobals): string {
  if (!assetUrl.startsWith('/') || !isDesktopShell(globals)) return assetUrl
  const base = globals.__DSH_TRANSPORT__?.streamBaseUrl
  if (typeof base !== 'string') return assetUrl
  try {
    const url = new URL(base)
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !LOOPBACK.has(url.hostname)) return assetUrl
    return new URL(assetUrl, url).href
  } catch {
    return assetUrl
  }
}

/**
 * Kinds that the harness right-sidebar document preview renders usefully
 * (`ui-sidebar-documentpreview` covers images, PDF, Office/Excel, HTML, and
 * text/code). Video and audio have no built-in sidebar player and play inline.
 */
const SIDEBAR_PREVIEW_KINDS: ReadonlySet<ViewerKind> = new Set(['image', 'pdf', 'document', 'html', 'file'])

/**
 * Whether opening this file via the harness's `openFile` right-sidebar preview
 * is useful for the user.
 * @param kind - classified viewer kind.
 * @returns true when the right sidebar can preview this kind meaningfully.
 */
export function sidebarPreviewSupported(kind: ViewerKind): boolean {
  return SIDEBAR_PREVIEW_KINDS.has(kind)
}

/** Whether a path uses a Windows drive or UNC prefix. */
function isWindowsPath(path: string): boolean {
  return /^[A-Za-z]:[/\\]/.test(path) || path.startsWith('\\\\')
}

/**
 * Format a resolved path for compact header display, matching 0.3.0 `ToolRow`:
 * relativize under the active workspace `cwd`, else abbreviate POSIX `home` as
 * `~`, else return the original path unchanged.
 * @param filePath - the full display path.
 * @param cwd - optional active session workspace root.
 * @param home - optional host account home directory.
 * @returns compact path label for the header; full path stays in `title`.
 */
export function formatDisplayPath(filePath: string, cwd?: string, home?: string): string {
  if (filePath.length === 0) return ''
  const norm = filePath.replace(/\\/g, '/')
  if (cwd !== undefined && cwd.length > 0) {
    const base = cwd.replace(/\\/g, '/').replace(/\/+$/, '')
    if (base.length > 0) {
      const prefix = `${base}/`
      const caseless = isWindowsPath(base)
      const head = norm.slice(0, prefix.length)
      if (caseless ? head.toLowerCase() === prefix.toLowerCase() : head === prefix) {
        const relative = norm.slice(prefix.length)
        if (relative.length > 0) return relative
      }
    }
  }
  if (home !== undefined && home.length > 0 && !isWindowsPath(filePath) && !isWindowsPath(home)) {
    const root = home.replace(/\/+$/, '')
    if (root.length > 0 && root !== '/') {
      if (filePath === root) return '~'
      if (filePath.startsWith(`${root}/`)) return `~${filePath.slice(root.length)}`
    }
  }
  return filePath
}
