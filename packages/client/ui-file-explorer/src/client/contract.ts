/**
 * Client-side wire contract for the file-explorer Remote. The host package is
 * node-only (the client bundle purity gate forbids importing it), so the
 * shapes are declared here, mirroring the host's `types.ts` exactly.
 * @module @deepseek-ai/dsh-client-ui-file-explorer/client
 */

/** One row of a listed directory level. */
export interface FileExplorerEntry {
  name: string
  path: string
  kind: 'directory' | 'file'
  size: number | null
  hidden: boolean
}

/** One listed level plus its ancestry breadcrumbs. */
export interface FileExplorerListing {
  path: string
  home: string
  crumbs: readonly FileExplorerEntry[]
  entries: readonly FileExplorerEntry[]
  truncated: boolean
}

/** One text window of a file. */
export interface FileWindow {
  path: string
  content: string
  startLine: number
  totalLines: number
  truncated: boolean
}

/** Structured failure returned by the host. */
export interface FileExplorerFailure {
  code: string
  message: string
  path: string
}

export type FileExplorerListResult =
  | { readonly ok: true; readonly value: FileExplorerListing }
  | { readonly ok: false; readonly error: FileExplorerFailure }

export type FileExplorerReadResult =
  | { readonly ok: true; readonly value: FileWindow }
  | { readonly ok: false; readonly error: FileExplorerFailure }
