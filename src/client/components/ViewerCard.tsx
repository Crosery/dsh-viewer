/**
 * The tool card: one row plus whatever element actually plays the file.
 *
 * Registered for both `display_file` and the shipped `read_image`, so an image
 * the model pulled in through the shipped tool is shown as a picture rather
 * than as a bare text row on the trains whose `read_image` has no view of its
 * own (see `client/index.ts` for how the two coexist where it does).
 *
 * Two byte sources, in priority order. A signed asset URL streams straight from
 * the Host and is the only one that can carry video, audio, PDF or HTML — and
 * the only one that supports range requests, which is what makes a `<video>`
 * seekable. A durable attachment is the fallback: it is images-only, but it
 * works when the filesystem backend exposes no local path, and it is the only
 * source a shipped `read_image` result has at all. From 0.1.7 the chat hands
 * every tool view its own session-authorized image loader, and the card uses
 * it; on older trains the plugin's own attachment reader stands in.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots'
import {
  READ_IMAGE_TOOL, classifyPath, formatBytes,
  type DisplayValue, type ViewerKind,
} from '../../shared/contract.ts'
import { cardModel, type CardState } from '../model/card-model.ts'
import { formatDisplayPath, isDesktopShell, mediaSourceFor, sidebarPreviewSupported } from '../runtime/host.ts'
import type { ViewerKey } from '../locales.ts'
import { imageLoaderFor, type OwnerImageLoader, type ViewerSources } from '../runtime/sources.ts'


/** Class-name prefix; see `styles.ts` for the injected sheet. */
const CSS = 'dshview'

/** Business face the plugin injects into every card occurrence. */
export interface ViewerCardInjected {
  /**
   * Resolve one durable attachment into a browser URL scoped to this session.
   * The fallback for trains whose tool-view owner carries no `loadImage`.
   * @param attachmentId - the opaque durable id.
   * @returns a URL valid until the plugin unloads.
   */
  loadAttachment: (attachmentId: string) => Promise<string>
}

/** The runtime share this card actually reads off the toolview slot. */
export interface ViewerCardOwner {
  /** Wire tool name this entry was dispatched for. */
  toolName: string
  /** 0.3.0+: preparing, start, or result lifecycle phase. */
  phase?: 'preparing' | 'start' | 'result' | undefined
  /** Frozen preparing, running call, or settled result node. */
  block: Parameters<typeof cardModel>[0]
  /** 0.3.0+: active session workspace root, for compact relative header paths. */
  cwd?: string | undefined
  /** 0.3.0+: host account home, for `~` abbreviation in header paths. */
  home?: string | undefined
  /**
   * Open a path through the Host: the right-Sidebar document preview on both
   * the Web UI and Desktop app (0.1.7+ / 0.3.0+), or the OS default opener on
   * earlier trains. Optional so a card rendered outside a tool row or by a test
   * can omit it.
   */
  openFile?: ((path: string, options?: { readonly line?: number }) => unknown) | undefined
  /** 0.1.7+: the chat's session-authorized loader for durable images. */
  loadImage?: OwnerImageLoader | undefined
  /** 0.3.0+: inspect this call in the trajectory view when available. */
  inspect?: (() => void) | undefined
}

/** Full card props: owner share, injected face, and the locale seat. */
export type ViewerCardProps = ViewerCardOwner & ViewerCardInjected & {
  t: TranslateNS<'tool.viewer'>
}

/** Locale key naming one viewer kind. */
const KIND_TITLE: Readonly<Record<ViewerKind, ViewerKey>> = {
  image: 'title.image',
  video: 'title.video',
  audio: 'title.audio',
  pdf: 'title.pdf',
  document: 'title.document',
  html: 'title.html',
  file: 'title.file',
}

/**
 * A path rendered right-to-left so the filename survives truncation.
 *
 * `direction: rtl` moves the ellipsis to the front but also moves any leading
 * punctuation to the end, so the string is wrapped in an isolate to keep its own
 * characters in logical order.
 */
function PathLabel({ path, displayPath }: { path: string; displayPath?: string }) {
  const shown = displayPath && displayPath.length > 0 ? displayPath : path
  return <span className={`${CSS}-path`} title={path}>&#8296;{shown}&#8297;</span>
}

/** The card's leading glyph — inline so the bundle needs no icon dependency. */
function KindIcon({ kind }: { kind: ViewerKind }) {
  const paths: Readonly<Record<ViewerKind, string>> = {
    image: 'M3 4.5h10v7H3zM3 10l2.5-2.5 2 2L10.5 6l2.5 3v2.5H3z',
    video: 'M2.5 4h7.5v8H2.5zM10.5 6.8l3-1.8v6l-3-1.8z',
    audio: 'M6 3.5v6.2a2 2 0 1 0 1.2 1.8V6h4V3.5z',
    pdf: 'M4 2h5l3 3v9H4zM9 2v3h3',
    document: 'M4 2h5l3 3v9H4zM9 2v3h3M5.5 8h5M5.5 10.5h5',
    html: 'M2.5 8 6 4.6l.9.9L4.3 8l2.6 2.5-.9.9zM13.5 8 10 11.4l-.9-.9L11.7 8 9.1 5.5l.9-.9z',
    file: 'M4 2h5l3 3v9H4zM9 2v3h3',
  }
  return (
    <span className={`${CSS}-icon`} aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d={paths[kind]} /></svg>
    </span>
  )
}

/**
 * Resolve the URL a media element loads, and keep it in sync with its source.
 *
 * A signed asset URL is usable immediately; a durable attachment has to be
 * fetched, so the hook carries the loading and failure states that fetch needs.
 * `attempt` re-arms the effect, which puts a retry through the same liveness
 * guard and the same reset as the first load. The loader is read through a ref:
 * an owner that hands a fresh function identity on every render must not
 * restart the fetch on every render.
 */
function useMediaSource(value: DisplayValue, load: ViewerSources['loadImage']): {
  src: string | undefined
  failed: boolean
  pending: boolean
  retry: () => void
} {
  const [resolved, setResolved] = useState<string | undefined>(undefined)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => { setAttempt(a => a + 1) }, [])
  const loader = useRef(load)
  loader.current = load
  const image = value.image
  const attachmentId = image?.attachmentId
  const direct = value.assetUrl

  useEffect(() => {
    if (direct !== undefined || image === undefined) {
      setResolved(undefined)
      setFailed(false)
      return
    }
    let live = true
    setResolved(undefined)
    setFailed(false)
    void loader.current(image).then(
      (url) => { if (live) setResolved(url) },
      () => { if (live) setFailed(true) },
    )
    return () => { live = false }
    // `image` is re-derived per render from immutable metadata; its id is the identity.
  }, [direct, attachmentId, attempt])

  if (direct !== undefined) return { src: direct, failed: false, pending: false, retry }
  if (attachmentId === undefined) return { src: undefined, failed: false, pending: false, retry }
  return { src: resolved, failed, pending: resolved === undefined && !failed, retry }
}

/**
 * Selector for the dialog's tab stops. Mirrors what a browser makes focusable,
 * minus the disabled controls, so Tab containment keeps working if the preview
 * ever grows a second control.
 */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Full-viewport preview of one image; click the backdrop, the close button, or
 * press Escape to close.
 *
 * Portalled to `body` because a card inside a transformed or `contain`ed scroll
 * container would otherwise clip a `position: fixed` overlay to that container.
 * The theme tokens are defined on `body`, so the portal still inherits them.
 */
function Lightbox({ src, alt, onClose, closeLabel }: {
  src: string
  alt: string
  onClose: () => void
  closeLabel: string
}) {
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  // Where focus was before the dialog opened. The overlay is portalled to
  // `body`, so the card underneath is not an ancestor the browser could
  // restore to on its own — the return trip has to be made explicitly.
  const origin = useRef<HTMLElement | null>(null)

  useEffect(() => {
    origin.current = document.activeElement as HTMLElement | null
    close.current?.focus()
    return () => {
      const back = origin.current
      if (back?.isConnected) back.focus()
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        // Captured on `window` and stopped there: Escape also closes the
        // harness's own panels and cancels a running turn, and one key press
        // must close only the topmost thing on screen.
        event.preventDefault()
        event.stopPropagation()
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      // `aria-modal` alone does not hold Tab: the rest of the page is still in
      // the document behind the overlay, so focus would walk out of sight.
      const items = panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE)
      if (items === undefined || items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (first === undefined || last === undefined) return
      const active = document.activeElement
      const outside = active === null || panel.current?.contains(active) !== true
      const atEdge = event.shiftKey ? active === first : active === last
      if (!outside && !atEdge) return
      event.preventDefault()
      if (event.shiftKey) last.focus()
      else first.focus()
    }
    window.addEventListener('keydown', onKey, true)
    return () => { window.removeEventListener('keydown', onKey, true) }
  }, [onClose])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div ref={panel} className={`${CSS}-lightbox`} role="dialog" aria-modal="true" aria-label={alt} onClick={onClose}>
      <img
        className={`${CSS}-lightboxImage`}
        src={src}
        alt={alt}
        onClick={(event) => event.stopPropagation()}
      />
      <button
        ref={close}
        type="button"
        className={`${CSS}-lightboxClose`}
        aria-label={closeLabel}
        title={closeLabel}
        onClick={(event) => {
          // The backdrop would close too; one close per click.
          event.stopPropagation()
          onClose()
        }}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.75.75 0 1 1 1.06 1.06L9.06 8l3.22 3.22a.75.75 0 1 1-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 0 1-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06z" />
        </svg>
      </button>
    </div>,
    document.body,
  )
}

/**
 * Actions below the inline preview.
 *
 * - Whenever `openFile` is supplied and the right-sidebar document preview
 *   supports this kind (`image`, `pdf`, `document`, `html`, `file`), offer
 *   "Preview in sidebar" on BOTH the new Web UI and Desktop app.
 * - On plain Web (never inside the Desktop Electron window, which silently
 *   denies `target="_blank"` navigations to app URLs), also offer "Open in a
 *   new tab" for streamable asset URLs so readers can pop a PDF, HTML page, or
 *   downloadable file into its own browser tab.
 */
function OpenAction({ src, path, kind, openFile, allowNewTab, t }: {
  src: string
  path: string
  kind: ViewerKind
  openFile: ViewerSources['openFile']
  allowNewTab?: boolean
  t: TranslateNS<'tool.viewer'>
}) {
  const canSidebar = openFile !== undefined && sidebarPreviewSupported(kind)
  const canNewTab = allowNewTab !== false && !isDesktopShell() && src.startsWith('/')
  if (!canSidebar && !canNewTab) return null
  return (
    <div className={`${CSS}-actions`}>
      {canSidebar && (
        <button type="button" className={`${CSS}-action`} onClick={() => { openFile(path) }}>
          {t('action.openSidebar')}
        </button>
      )}
      {canNewTab && (
        <a className={`${CSS}-link`} href={src} target="_blank" rel="noreferrer">{t('action.openNew')}</a>
      )}
    </div>
  )
}

/** The element that plays one file, or the reason there is none. */
export function Viewer({ value, sources, t }: { value: DisplayValue; sources: ViewerSources; t: TranslateNS<'tool.viewer'> }) {
  const { src, failed, pending, retry } = useMediaSource(value, sources.loadImage)
  const [zoomed, setZoomed] = useState(false)
  const closeZoom = useCallback(() => { setZoomed(false) }, [])
  const label = value.image?.name ?? value.path

  if (failed) {
    return <button type="button" className={`${CSS}-retry`} onClick={retry}>{t('state.loadFailed')}</button>
  }
  if (pending) return <div className={`${CSS}-note`}>{t('state.loading')}</div>
  if (src === undefined) {
    // The Host explains a document it could not convert; everything else falls
    // back to the generic reason.
    if (value.unavailable !== undefined) return <div className={`${CSS}-note`}>{value.unavailable}</div>
    return <div className={`${CSS}-note`}>{t(value.kind === 'image' ? 'state.unsupported' : 'state.unavailable')}</div>
  }

  switch (value.kind) {
    case 'image':
      return (
        <>
          <button type="button" className={`${CSS}-imageButton`} title={t('action.open')} aria-label={t('action.open')} onClick={() => { setZoomed(true) }}>
            <img className={`${CSS}-image`} src={src} alt={label} loading="lazy" />
          </button>
          <OpenAction src={src} path={value.path} kind={value.kind} openFile={sources.openFile} allowNewTab={false} t={t} />
          {zoomed && <Lightbox src={src} alt={label} onClose={closeZoom} closeLabel={t('action.close')} />}
        </>
      )
    case 'video':
      // `preload="metadata"` so the scrub bar and duration appear without
      // pulling a whole film down the moment the card scrolls into view.
      // `mediaSourceFor` keeps the desktop's first load seekable; see host.ts.
      return <video className={`${CSS}-video`} src={mediaSourceFor(src)} controls preload="metadata">{t('media.noVideo')}</video>
    case 'audio':
      return <audio className={`${CSS}-audio`} src={mediaSourceFor(src)} controls preload="metadata">{t('media.noAudio')}</audio>
    case 'pdf':
    case 'document':
      // The desktop window renders a PDF frame too: its webPreferences leave
      // Chromium's PDF viewer enabled, so only the action bar adapts between
      // web and desktop.
      return (
        <>
          {/*
            No sandbox on a PDF, and that is not an oversight. `sandbox` without
            `allow-same-origin` gives the frame an opaque origin, and Chrome's
            built-in PDF viewer refuses to run there — the frame renders "This
            page has been blocked by Chrome" instead of the document. A PDF
            needs no sandbox anyway: it is served as `application/pdf` under
            `nosniff`, so the browser hands it to its own isolated viewer rather
            than executing anything in this origin.
          */}
          <iframe className={`${CSS}-frame`} src={src} title={label} />
          <OpenAction src={src} path={value.path} kind={value.kind} openFile={sources.openFile} t={t} />
        </>
      )
    case 'html':
      return (
        <>
          {/*
            Local HTML is arbitrary script the agent may have just written, so
            it keeps an opaque origin, backed by the `sandbox` CSP the Host
            sends with the response. `data-html-preview` lets the 0.3.0 Desktop
            preload forward window shortcuts cleanly when focus is inside the
            embedded page.
          */}
          <iframe
            className={`${CSS}-frame`}
            src={src}
            title={label}
            sandbox="allow-scripts allow-forms allow-popups"
            data-html-preview=""
          />
          <OpenAction src={src} path={value.path} kind={value.kind} openFile={sources.openFile} t={t} />
        </>
      )
    default:
      return <OpenAction src={src} path={value.path} kind={value.kind} openFile={sources.openFile} t={t} />
  }
}

/** The header row shared by every phase. */
function Head({ kind, label, path, displayPath, detail, badge, onToggle, expanded, t }: {
  kind: ViewerKind
  label: ViewerKey
  path: string
  displayPath?: string
  detail: string
  badge?: string
  onToggle?: () => void
  expanded: boolean
  t: TranslateNS<'tool.viewer'>
}): ReactNode {
  return (
    <button
      type="button"
      className={`${CSS}-head`}
      onClick={onToggle}
      aria-expanded={onToggle === undefined ? undefined : expanded}
      title={onToggle === undefined ? undefined : t(expanded ? 'action.collapse' : 'action.expand')}
    >
      <KindIcon kind={kind} />
      <span className={`${CSS}-kind`}>{t(label)}</span>
      {path.length > 0 && <PathLabel path={path} displayPath={displayPath} />}
      {detail.length > 0 && <span className={`${CSS}-meta`}>{detail}</span>}
      {badge !== undefined && <span className={`${CSS}-badge`}>{badge}</span>}
    </button>
  )
}

/** Header detail line for a settled display. */
function detailOf(value: DisplayValue): string {
  const size = formatBytes(value.bytes)
  const dimensions = value.image === undefined ? '' : `${value.image.width}×${value.image.height}`
  return [dimensions, size].filter(part => part.length > 0).join(' · ')
}

/**
 * One settled, displayable file: the header and its player.
 *
 * Shared by the tool row and by the turn tail, so a file shown after a turn
 * completes looks exactly like the one shown while it ran.
 * @param props - the display, how to reach its bytes, the tool it came from, and `t`.
 * @returns the card.
 */
export function DisplayedFile({ value, toolName, sources, cwd, home, t }: {
  value: DisplayValue
  toolName: string
  sources: ViewerSources
  cwd?: string | undefined
  home?: string | undefined
  t: TranslateNS<'tool.viewer'>
}) {
  // Every kind opens expanded. A viewer whose whole purpose is showing the file
  // must not hide it behind a disclosure the reader has to find — collapsing is
  // available on the header for a reader who wants the room back.
  const [open, setOpen] = useState(true)
  const toggle = useCallback(() => { setOpen(previous => !previous) }, [])
  const displayPath = formatDisplayPath(value.path, cwd, home)
  return (
    <div className={`${CSS}-card`}>
      <Head
        kind={value.kind}
        label={headLabel(toolName, value.kind)}
        path={value.path}
        displayPath={displayPath}
        detail={detailOf(value)}
        badge={t(value.inContext ? 'badge.inContext' : 'badge.screenOnly')}
        expanded={open}
        onToggle={toggle}
        t={t}
      />
      {open && <div className={`${CSS}-body`}><Viewer value={value} sources={sources} t={t} /></div>}
    </div>
  )
}

/**
 * One `display_file` (or `read_image`) call, as a row plus its player.
 * @param props - the toolview owner share, the injected loader, and `t`.
 * @returns the card.
 */
export function ViewerCard({ toolName, block, cwd, home, t, openFile, loadImage, loadAttachment }: ViewerCardProps) {
  const state: CardState = cardModel(block, toolName)

  if (state.phase === 'ready') {
    const sources: ViewerSources = { loadImage: imageLoaderFor(loadImage, loadAttachment), openFile }
    return <DisplayedFile value={state.value} toolName={toolName} sources={sources} cwd={cwd} home={home} t={t} />
  }
  return <UnsettledCard state={state} toolName={toolName} cwd={cwd} home={home} t={t} />
}

/** A card with nothing to play yet, or nothing to play at all. */
function UnsettledCard({ state, toolName, cwd, home, t }: {
  state: Exclude<CardState, { phase: 'ready' }>
  toolName: string
  cwd?: string | undefined
  home?: string | undefined
  t: TranslateNS<'tool.viewer'>
}) {
  const [open, setOpen] = useState(true)
  const toggle = useCallback(() => { setOpen(previous => !previous) }, [])
  const kind = classifyKind(state.path)
  const label = headLabel(toolName, kind)
  const path = state.path ?? ''
  const displayPath = formatDisplayPath(path, cwd, home)

  if (state.phase === 'running') {
    return (
      <div className={`${CSS}-card`}>
        <Head
          kind={kind}
          label={label}
          path={path}
          displayPath={displayPath}
          detail={t(state.preparing ? 'state.preparing' : 'state.running')}
          expanded={false}
          t={t}
        />
      </div>
    )
  }
  if (state.phase === 'failed') {
    return (
      <div className={`${CSS}-card`}>
        <Head kind={kind} label={label} path={path} displayPath={displayPath} detail="" expanded={open} onToggle={toggle} t={t} />
        {open && <div className={`${CSS}-body`}><div className={`${CSS}-note ${CSS}-error`}>{state.message}</div></div>}
      </div>
    )
  }
  return (
    <div className={`${CSS}-card`}>
      <Head kind={kind} label={label} path={path} displayPath={displayPath} detail={state.message} expanded={false} t={t} />
    </div>
  )
}

/**
 * The header word.
 *
 * Naming the MEDIUM alone is ambiguous once two tools can produce an image
 * card: a `read_image` result and a `display_file` result both read "图片", and
 * a transcript containing one of each looks like the same thing rendered twice.
 * The shipped reader therefore names the action it performed instead.
 * @param toolName - the wire tool this entry was dispatched for.
 * @param kind - the medium the card is showing.
 * @returns the locale key for the header word.
 */
function headLabel(toolName: string, kind: ViewerKind): ViewerKey {
  return toolName === READ_IMAGE_TOOL ? 'title.readImage' : KIND_TITLE[kind]
}

/**
 * Best-effort kind for a phase with no settled metadata yet, so the running row
 * already shows the glyph and label the settled row will keep.
 */
function classifyKind(path: string | undefined): ViewerKind {
  return path === undefined ? 'file' : classifyPath(path).kind
}
