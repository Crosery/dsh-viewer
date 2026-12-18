/**
 * Public host entrypoint of `@crosery/dsh-viewer`.
 *
 * Keeps the published package surface (`lib/index.js`, `lib/types/index.d.ts`)
 * stable while host implementation modules live under `src/host/` and the
 * zero-Node shared wire contract lives under `src/shared/`.
 * @module @crosery/dsh-viewer
 */
export * from './host/index.ts';
