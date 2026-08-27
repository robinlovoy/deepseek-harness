/**
 * File-explorer backend: lists one directory level (directories AND files)
 * and reads text windows of files over the host filesystem via Node's stdlib.
 * It registers `ctx.fileExplorer` as a Typert Remote, so the Web client calls
 * it over the shared /api channel exactly like plugin-inventory or goals —
 * no core transport changes, and a freshly mounted row registers its
 * endpoints live through the typert-loader.
 *
 * Nothing renders on the host display, so the backend serves local and remote
 * browsers alike. Policy decisions mirror the directory-picker seam: the
 * whole filesystem is in scope (the operator's own machine, loopback-gated),
 * hidden entries are flagged but returned (the client filters), symlinks are
 * followed to directories and files, and every listing/read is bounded so an
 * oversized level or file stays memory-safe.
 * @module @deepseek-ai/dsh-host-file-explorer
 */

import { open, opendir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, posix, resolve, win32 } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import type {
  FileExplorerEntry,
  FileExplorerFailure,
  FileExplorerListRequest,
  FileExplorerListResult,
  FileExplorerReadRequest,
  FileExplorerReadResult,
  FileExplorerListing,
  FileWindow,
} from './types.ts'

/** Complete-result bound of one listing level (GitHub's web UI truncates at 1,000). */
export const DEFAULT_MAX_ENTRIES = 1000

/** Default lines per read window. */
export const DEFAULT_WINDOW_LINES = 2000

/** Hard cap on lines per read window. */
export const MAX_WINDOW_LINES = 5000

/** Hard cap on bytes read from one file; the viewer sees the head of larger files. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024

/** Head bytes scanned for a NUL byte to refuse binary files. */
export const BINARY_PROBE_BYTES = 8192

/** Cordis plugin name. */
export const name = 'file-explorer'

/** Build one structured failure value. */
function rejected(code: FileExplorerFailure['code'], message: string, path: string): FileExplorerFailure {
  return { code, message, path }
}

/** Message text of an unknown thrown value. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * True when the path names one fixed filesystem location regardless of
 * process state: POSIX-absolute on POSIX; on Windows only drive-qualified
 * (`C:\…`) or complete UNC (`\\server\share…`) forms. Rooted drive-less
 * forms (`\foo`, `/foo`) and incomplete UNC prefixes (`\\`, `\\server`)
 * pass `isAbsolute` yet still resolve against the process's current drive.
 * @param path - candidate path.
 * @param platform - replaces `process.platform` for deterministic tests.
 * @returns whether the path is fully qualified on the platform.
 */
export function fullyQualified(path: string, platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'win32'
    ? win32.isAbsolute(path) && /^(?:[A-Za-z]:[\\/]|[\\/]{2}[^\\/]+[\\/]+[^\\/]+)/.test(path)
    : posix.isAbsolute(path)
}

/** One streamed listing candidate: the dirent facts a row needs, nothing else retained. */
interface ListingCandidate {
  name: string
  isDirectory: boolean
  isSymbolicLink: boolean
}

/**
 * Insert a streamed candidate into the name-sorted bounded window, evicting
 * the name-largest candidate when the window exceeds `keep`. Memory over an
 * arbitrarily large level therefore stays O(keep).
 * @param window - the name-ascending window, mutated in place.
 * @param candidate - the streamed candidate to place.
 * @param keep - the window bound.
 * @returns true when an eviction happened (the level has candidates beyond the window).
 */
export function boundedInsert(window: ListingCandidate[], candidate: ListingCandidate, keep: number): boolean {
  if (window.length === keep && candidate.name.localeCompare(window[window.length - 1]!.name) >= 0) return true
  let lo = 0
  let hi = window.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (candidate.name.localeCompare(window[mid]!.name) < 0) hi = mid
    else lo = mid + 1
  }
  window.splice(lo, 0, candidate)
  if (window.length <= keep) return false
  window.pop()
  return true
}

/** One file row with its resolved kind and size. */
interface EntryRow {
  name: string
  path: string
  kind: 'directory' | 'file'
  size: number | null
  hidden: boolean
}

/**
 * Resolve one candidate row: directories and symlinks-to-directories stay
 * enterable, symlinks-to-files and regular files report their size. Broken or
 * cyclic symlinks are skipped silently — the tree shows what can be entered
 * or read, and a broken link cannot.
 * @param parent - the listed level's path.
 * @param candidate - the streamed candidate.
 * @returns the entry row, or null when the candidate is not representable.
 */
async function entryRow(parent: string, candidate: ListingCandidate): Promise<EntryRow | null> {
  const path = join(parent, candidate.name)
  if (candidate.isDirectory) {
    return { name: candidate.name, path, kind: 'directory', size: null, hidden: candidate.name.startsWith('.') }
  }
  let fileSize: number | null = null
  if (candidate.isSymbolicLink) {
    try {
      const info = await stat(path)
      if (info.isDirectory()) {
        return { name: candidate.name, path, kind: 'directory', size: null, hidden: candidate.name.startsWith('.') }
      }
      if (info.isFile()) fileSize = info.size
    } catch {
      return null // broken or cyclic symlink
    }
  } else {
    try {
      const info = await stat(path)
      if (info.isFile()) fileSize = info.size
    } catch {
      fileSize = null // vanished between readdir and stat
    }
  }
  if (fileSize === null) return null // a special file (fifo, socket, device) — not viewable
  return { name: candidate.name, path, kind: 'file', size: fileSize, hidden: candidate.name.startsWith('.') }
}

/**
 * The `ctx.fileExplorer` Remote implementation: whole-filesystem listing and
 * text-window reading over Node's stdlib (which already carries the per-OS
 * path adaptation). Both methods return structured business results instead of
 * throwing, so the client can tell an unreadable directory from a binary file.
 */
export default class FileExplorerGateway extends TypertRemoteService {
  /** Bound window of one listing level. */
  private readonly maxEntries: number

  constructor(ctx: Context) {
    super(ctx, 'fileExplorer')
    this.maxEntries = DEFAULT_MAX_ENTRIES
  }

  /**
   * List one directory level, name-sorted with directories first, bounded to
   * {@link DEFAULT_MAX_ENTRIES}. An absent path lists the host home directory.
   * @param request - optional fully qualified directory path.
   * @returns the level with its ancestry crumbs, or a structured failure.
   */
  @Remote('list')
  async list(request: FileExplorerListRequest = {}): Promise<FileExplorerListResult> {
    const path = request.path
    if (path !== undefined && !fullyQualified(path)) {
      return { ok: false, error: rejected('not-fully-qualified', `cannot list "${path}": not a fully qualified path`, path) }
    }
    const target = resolve(path ?? homedir())
    const keep = this.maxEntries + 1
    const window: ListingCandidate[] = []
    let evicted = false
    let level
    try {
      level = await opendir(target)
    } catch (error) {
      return { ok: false, error: rejected('directory-unreadable', `cannot list ${target}: ${messageOf(error)}`, target) }
    }
    try {
      for (;;) {
        const dirent = await level.read()
        if (dirent === null) break
        const candidate: ListingCandidate = {
          name: dirent.name,
          isDirectory: dirent.isDirectory(),
          isSymbolicLink: dirent.isSymbolicLink(),
        }
        if (boundedInsert(window, candidate, keep)) evicted = true
      }
    } catch (error) {
      return { ok: false, error: rejected('directory-unreadable', `cannot list ${target}: ${messageOf(error)}`, target) }
    } finally {
      await level.close().catch(() => {
        // A close failure of an already-consumed handle has no consumer.
      })
    }
    const rows: EntryRow[] = []
    for (const candidate of window) {
      const row = await entryRow(target, candidate)
      if (row === null) continue
      rows.push(row)
      if (rows.length === this.maxEntries) {
        evicted = true
        break
      }
    }
    // Directories first, then files; each group name-ascending.
    rows.sort((a, b) =>
      a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'directory' ? -1 : 1,
    )
    const value: FileExplorerListing = {
      path: target,
      home: homedir(),
      crumbs: ancestryCrumbs(target),
      entries: rows,
      truncated: evicted,
    }
    return { ok: true, value }
  }

  /**
   * Read one text window of a file. The window is line-based: `offset` is the
   * 1-based first line, `limit` the maximum lines returned. Files larger than
   * {@link MAX_FILE_BYTES} are read from their head only and reported
   * `truncated`; NUL-containing files are refused as `binary-file`.
   * @param request - fully qualified file path plus optional window bounds.
   * @returns the text window, or a structured failure.
   */
  @Remote('read')
  async read(request: FileExplorerReadRequest): Promise<FileExplorerReadResult> {
    const path = request.path
    if (!fullyQualified(path)) {
      return { ok: false, error: rejected('not-fully-qualified', `cannot read "${path}": not a fully qualified path`, path) }
    }
    let info
    try {
      info = await stat(path)
    } catch (error) {
      return { ok: false, error: rejected('file-unreadable', `cannot read ${path}: ${messageOf(error)}`, path) }
    }
    if (info.isDirectory()) {
      return { ok: false, error: rejected('file-is-directory', `${path} is a directory`, path) }
    }
    if (!info.isFile()) {
      return { ok: false, error: rejected('file-unreadable', `${path} is not a regular file`, path) }
    }
    let buffer: Buffer
    let overflow = false
    let handle
    try {
      handle = await open(path, 'r')
      const size = info.size
      const readLength = Math.min(size, MAX_FILE_BYTES)
      const chunk = Buffer.alloc(readLength)
      const { bytesRead } = await handle.read(chunk, 0, readLength, 0)
      buffer = chunk.subarray(0, bytesRead)
      overflow = size > MAX_FILE_BYTES
    } catch (error) {
      return { ok: false, error: rejected('file-unreadable', `cannot read ${path}: ${messageOf(error)}`, path) }
    } finally {
      if (handle !== undefined) {
        await handle.close().catch(() => {
          // A close failure of an already-consumed handle has no consumer.
        })
      }
    }
    if (buffer.subarray(0, BINARY_PROBE_BYTES).includes(0)) {
      return { ok: false, error: rejected('binary-file', `${path} is a binary file and cannot be previewed`, path) }
    }
    // CRLF normalization keeps the line numbers honest for Windows sources.
    const text = buffer.toString('utf8').replace(/\r\n/g, '\n')
    const split = text.split('\n')
    if (split.at(-1) === '') split.pop()
    const totalLines = split.length
    const startLine = Math.max(1, Math.floor(request.offset ?? 1))
    const limit = Math.min(MAX_WINDOW_LINES, Math.max(1, Math.floor(request.limit ?? DEFAULT_WINDOW_LINES)))
    const end = Math.min(totalLines, startLine - 1 + limit)
    const window = split.slice(startLine - 1, end)
    const value: FileWindow = {
      path,
      content: window.join('\n'),
      startLine,
      totalLines,
      truncated: overflow || end < totalLines,
    }
    return { ok: true, value }
  }
}

/**
 * Ancestor chain from the filesystem root to `target` inclusive — the
 * breadcrumb rows of a listing, every one a jump target.
 * @param target - the listed level's path.
 * @returns the crumb chain, root first.
 */
function ancestryCrumbs(target: string): FileExplorerEntry[] {
  const crumbs: FileExplorerEntry[] = []
  let current = target
  for (;;) {
    const parent = dirname(current)
    crumbs.unshift({
      name: parent === current ? current : basename(current),
      path: current,
      kind: 'directory',
      size: null,
      hidden: false,
    })
    if (parent === current) return crumbs
    current = parent
  }
}
