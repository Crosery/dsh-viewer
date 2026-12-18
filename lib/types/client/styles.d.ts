/**
 * The card's own stylesheet, injected for exactly this plugin's lifetime.
 *
 * Plain prefixed class names rather than CSS Modules: the repository's module
 * pipeline is not published, so an out-of-tree package keeps its styles
 * self-contained. Colors and radii consume `--dsw-alias-*` and `--dsw-radius-*`
 * tokens with safe fallbacks so cards look native across both the 0.3.0 Web /
 * Desktop design system and earlier 0.1.x–0.2.x themes.
 */
import type { Context } from '@deepseek-ai/cordis';
/**
 * Mount the card stylesheet for the owning plugin lifetime.
 * @param ctx - owning plugin context.
 */
export declare function installViewerStyles(ctx: Context): void;
