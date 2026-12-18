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
import type { ViewerKind } from '../../shared/contract.ts';
/** The globals {@link isDesktopShell} probes. */
interface HostGlobals {
    __DSH_HOST_PATHS__?: unknown;
    dshDesktop?: unknown;
    dshDesktopBoot?: unknown;
    location?: {
        protocol?: string;
    };
}
/**
 * Whether this page is the desktop app's window.
 * @param globals - the global object to probe; the real one by default.
 * @returns true inside the desktop renderer.
 */
export declare function isDesktopShell(globals?: HostGlobals): boolean;
/** The desktop renderer's transport facts (`__DSH_TRANSPORT__`), as far as media needs them. */
interface TransportGlobals extends HostGlobals {
    __DSH_TRANSPORT__?: {
        streamBaseUrl?: unknown;
    } | undefined;
}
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
export declare function mediaSourceFor(assetUrl: string, globals?: TransportGlobals): string;
/**
 * Whether opening this file via the harness's `openFile` right-sidebar preview
 * is useful for the user.
 * @param kind - classified viewer kind.
 * @returns true when the right sidebar can preview this kind meaningfully.
 */
export declare function sidebarPreviewSupported(kind: ViewerKind): boolean;
/**
 * Format a resolved path for compact header display, matching 0.3.0 `ToolRow`:
 * relativize under the active workspace `cwd`, else abbreviate POSIX `home` as
 * `~`, else return the original path unchanged.
 * @param filePath - the full display path.
 * @param cwd - optional active session workspace root.
 * @param home - optional host account home directory.
 * @returns compact path label for the header; full path stays in `title`.
 */
export declare function formatDisplayPath(filePath: string, cwd?: string, home?: string): string;
export {};
