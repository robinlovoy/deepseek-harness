/**
 * Wire types for the host file-explorer Remote: one directory level (files
 * and directories) and one text window of a file.
 * @module @deepseek-ai/dsh-host-file-explorer/types
 */

/** One row of a listed directory level. */
export interface FileExplorerEntry {
  /** Base name within the listed level. */
  name: string
  /** Fully qualified path of the entry. */
  path: string
  /** Directory rows expand; file rows open in the viewer. */
  kind: 'directory' | 'file'
  /** File size in bytes; null for directories. */
  size: number | null
  /** POSIX hidden convention (dot-led names); the client decides whether to show them. */
  hidden: boolean
}

/** One listed level plus its ancestry breadcrumbs. */
export interface FileExplorerListing {
  /** The listed level's own path. */
  path: string
  /** The host home directory (the browser's default root). */
  home: string
  /** Ancestor chain from the filesystem root to `path` inclusive, every one a jump target. */
  crumbs: readonly FileExplorerEntry[]
  /** Name-sorted entries of the level (the bounded head when truncated). */
  entries: readonly FileExplorerEntry[]
  /** True when the level held more entries than the host returns. */
  truncated: boolean
}

/** List one directory level; an absent path lists the host home directory. */
export interface FileExplorerListRequest {
  /** Fully qualified directory path; absent lists the host home. */
  path?: string
}

/** Read one text window of a file. */
export interface FileExplorerReadRequest {
  /** Fully qualified regular-file path. */
  path: string
  /** 1-based first line to return; default 1, clamped to >= 1. */
  offset?: number
  /** Maximum lines in the window; default 2000, clamped to [1, 5000]. */
  limit?: number
}

/** One text window of a file. */
export interface FileWindow {
  /** The file's fully qualified path. */
  path: string
  /** The window's lines joined with '\n' (no trailing newline; empty for an empty window). */
  content: string
  /** 1-based line number of the first returned line. */
  startLine: number
  /** Total lines in the file as read by the host (capped at the host read cap). */
  totalLines: number
  /** More content remains beyond this window, or the file exceeded the host read cap. */
  truncated: boolean
}

/** Domain failure codes the file explorer surfaces to the client. */
export type FileExplorerFailureCode =
  | 'directory-unreadable'
  | 'file-unreadable'
  | 'file-is-directory'
  | 'binary-file'
  | 'not-fully-qualified'

/** One structured business failure. */
export interface FileExplorerFailure {
  code: FileExplorerFailureCode
  message: string
  /** The path the failure names. */
  path: string
}

/** Business result of one list call. */
export type FileExplorerListResult =
  | { readonly ok: true; readonly value: FileExplorerListing }
  | { readonly ok: false; readonly error: FileExplorerFailure }

/** Business result of one read call. */
export type FileExplorerReadResult =
  | { readonly ok: true; readonly value: FileWindow }
  | { readonly ok: false; readonly error: FileExplorerFailure }
