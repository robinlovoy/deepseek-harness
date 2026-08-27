/**
 * The in-app file-browser dialog (figma Harness file-browser family): a
 * floating modal with a lazy file tree on the left and a windowed text viewer
 * on the right. The tree roots at the Host home directory and expands
 * directories on demand through `fileExplorer/list`; selecting a file opens a
 * line-windowed `ReadBlock` view through `fileExplorer/read`, with Prev/Next
 * paging while more content remains. Hidden entries stay hidden until the
 * footer toggle reveals them (client-side only). Every listing is re-read on
 * demand — no tree state is held beyond the current dialog session.
 */

import { useEffect, useState } from 'react'
import clsx from 'clsx'
import {
  Button, IconCloseOutline16, IconFolderClose16, IconFolderOpen16, IconFullscreenOutline16,
  Modal, ReadBlock, Tooltip,
  type ReadBlockLine,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionListState } from '@deepseek-ai/dsh-client-runtime/client'
import type {
  FileExplorerEntry,
  FileExplorerListing,
  FileExplorerListResult,
  FileExplorerReadResult,
  FileWindow,
} from './contract.ts'
import { callRemote } from './rpc.ts'
import { fill, type FileExplorerKey } from './locales.ts'
import css from './FileExplorer.module.css'

/** Lines per read window (matches the host default). */
const WINDOW_LINES = 2000

/** ReadBlock never collapses inside the viewer: it is the whole pane, not a chat card. */
const NO_COLLAPSE = 1_000_000

/** Small extension → shiki language map for the viewer's highlighting. */
const LANG_BY_EXTENSION: Record<string, string> = {
  '.ts': 'typescript', '.tsx': 'typescript', '.js': 'javascript', '.jsx': 'javascript', '.mjs': 'javascript',
  '.cjs': 'javascript', '.json': 'json', '.jsonc': 'json', '.md': 'markdown', '.mdx': 'markdown',
  '.yaml': 'yaml', '.yml': 'yaml', '.css': 'css', '.html': 'html', '.htm': 'html', '.xml': 'xml',
  '.py': 'python', '.rs': 'rust', '.go': 'go', '.java': 'java', '.c': 'c', '.h': 'c', '.cpp': 'cpp',
  '.cc': 'cpp', '.hpp': 'cpp', '.cs': 'csharp', '.sh': 'bash', '.bash': 'bash', '.zsh': 'bash',
  '.ps1': 'powershell', '.sql': 'sql', '.toml': 'ini', '.ini': 'ini', '.dockerfile': 'docker',
  '.vue': 'vue', '.svelte': 'svelte', '.rb': 'ruby', '.php': 'php', '.swift': 'swift', '.kt': 'kotlin',
}

/** Derive a shiki language id from a file path's extension. */
function langOf(path: string): string | undefined {
  const lower = path.toLowerCase()
  const slash = Math.max(lower.lastIndexOf('/'), lower.lastIndexOf('\\'))
  const base = lower.slice(slash + 1)
  if (base === 'dockerfile') return 'docker'
  const dot = base.lastIndexOf('.')
  if (dot <= 0) return undefined
  return LANG_BY_EXTENSION[base.slice(dot)]
}

/** Human-readable byte size. */
function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Error copy key for one host failure code (falls back to the transport key). */
function errorKey(code: string): FileExplorerKey {
  switch (code) {
    case 'directory-unreadable': return 'dialog.error.directory-unreadable'
    case 'file-unreadable': return 'dialog.error.file-unreadable'
    case 'file-is-directory': return 'dialog.error.file-is-directory'
    case 'binary-file': return 'dialog.error.binary-file'
    case 'not-fully-qualified': return 'dialog.error.not-fully-qualified'
    default: return 'dialog.error.transport'
  }
}

/** One expandable directory node: its loaded listing, a load failure, or nothing yet. */
type BranchState = FileExplorerListing | 'error'

/** The bound translate seat of this plugin's dictionary namespace. */
export type ExplorerT = (key: FileExplorerKey) => string

/**
 * Render the tree row list for one level, recursing into expanded
 * directories. Rows are keyboard-accessible buttons; directory rows toggle
 * expansion, file rows select.
 */
function TreeRows({
  entries, depth, selected, showHidden, branches, loading, onToggle, onSelect, t,
}: {
  entries: readonly FileExplorerEntry[]
  depth: number
  selected: string | null
  showHidden: boolean
  branches: Record<string, BranchState>
  loading: Record<string, boolean>
  onToggle: (path: string) => void
  onSelect: (path: string) => void
  t: ExplorerT
}) {
  const visible = showHidden ? entries : entries.filter(entry => !entry.hidden)
  return visible.map((entry) => {
    const indent = { paddingLeft: `${8 + depth * 14}px` }
    if (entry.kind === 'directory') {
      const branch = branches[entry.path]
      const expanded = branch !== undefined && branch !== 'error'
      return (
        <div key={entry.path}>
          <button
            type="button"
            className={css.row}
            style={indent}
            aria-expanded={branch !== undefined}
            onClick={() => { onToggle(entry.path) }}
          >
            <span className={css.chevron} aria-hidden>{expanded ? '▾' : '▸'}</span>
            {expanded
              ? <IconFolderOpen16 size={14} className={css.icon} />
              : <IconFolderClose16 size={14} className={css.icon} />}
            <span className={css.rowName}>{entry.name}</span>
          </button>
          {loading[entry.path] === true && (
            <div className={css.treeNote} style={{ paddingLeft: `${22 + depth * 14}px` }}>{t('dialog.loading')}</div>
          )}
          {branch === 'error' && (
            <div className={css.treeNote} style={{ paddingLeft: `${22 + depth * 14}px` }}>{t('dialog.error.directory-unreadable')}</div>
          )}
          {expanded && (
            <TreeRows
              entries={(branch as FileExplorerListing).entries}
              depth={depth + 1}
              selected={selected}
              showHidden={showHidden}
              branches={branches}
              loading={loading}
              onToggle={onToggle}
              onSelect={onSelect}
              t={t}
            />
          )}
        </div>
      )
    }
    return (
      <button
        key={entry.path}
        type="button"
        className={clsx(css.row, selected === entry.path && css.selected)}
        style={indent}
        onClick={() => { onSelect(entry.path) }}
      >
        <span className={css.fileGlyph} aria-hidden>·</span>
        <span className={css.rowName}>{entry.name}</span>
        {entry.size !== null && <span className={css.size}>{formatSize(entry.size)}</span>}
      </button>
    )
  })
}

/**
 * The right-hand viewer: one line-windowed ReadBlock per selected file with
 * Prev/Next paging while the host reports more content. The wrap flag switches
 * the code surface from horizontal scrolling (`white-space: pre`) to soft
 * wrapping — the override is keyed off the ReadBlock root's stable `data-read`
 * attribute, so it never depends on its hashed CSS-module class names.
 */
function Viewer({
  path, onError, t, wrap,
}: {
  path: string
  onError: (message: string) => void
  t: ExplorerT
  wrap: boolean
}) {
  const [window, setWindow] = useState<FileWindow | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  const load = (file: string, offset: number): void => {
    setLoading(true)
    setFailed(false)
    void callRemote<FileExplorerReadResult>('fileExplorer/read', { path: file, offset, limit: WINDOW_LINES })
      .then((carried) => {
        if (!carried.ok) {
          setFailed(true)
          onError(t('dialog.error.transport'))
          return
        }
        const result = carried.value
        if (result.ok) setWindow(result.value)
        else {
          setFailed(true)
          onError(t(errorKey(result.error.code)))
        }
      })
      .catch(() => {
        setFailed(true)
        onError(t('dialog.error.transport'))
      })
      .finally(() => { setLoading(false) })
  }

  useEffect(() => {
    setWindow(null)
    setFailed(false)
    load(path, 1)
    // load() is a fresh closure per selection; the file path is the only trigger.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [path])

  if (failed) return null
  if (window === null) {
    return <div className={css.viewerEmpty}>{loading ? t('dialog.loading') : t('dialog.empty')}</div>
  }
  const lines: ReadBlockLine[] = window.content === ''
    ? []
    : window.content.split('\n').map((text, index) => ({ number: window.startLine + index, text }))
  const from = window.startLine
  const to = window.startLine + lines.length - 1
  const hasNext = window.truncated
  const hasPrev = window.startLine > 1
  return (
    <div className={css.viewer} data-wrap={wrap ? 'on' : 'off'}>
      <ReadBlock
        label={window.path}
        lines={lines}
        totalLines={window.totalLines}
        lang={langOf(window.path)}
        maxLines={NO_COLLAPSE}
        className={css.readBlock}
      />
      {(hasNext || hasPrev) && (
        <div className={css.pager}>
          <Button disabled={!hasPrev} onClick={() => { load(path, Math.max(1, from - WINDOW_LINES)) }}>
            {t('dialog.prev')}
          </Button>
          <span className={css.pagerNote}>
            {fill(t('dialog.window'), { from, to, total: window.totalLines })}
          </span>
          <Button disabled={!hasNext} onClick={() => { load(path, to + 1) }}>
            {t('dialog.next')}
          </Button>
        </div>
      )}
    </div>
  )
}

/**
 * The sidebar-foot trigger that opens the file-browser dialog. Renders a wide
 * label row in the expanded sidebar and an icon-only control in the 56px rail.
 * The browser roots at the CURRENT session's workspace directory (its cwd)
 * when one is selected, falling back to the Host home otherwise.
 */
export function FileExplorerFooterAction({
  wide, t, useSessions,
}: {
  wide: boolean
  t: ExplorerT
  useSessions: SnapshotSelectorHook<SessionListState>
}) {
  const [open, setOpen] = useState(false)
  const list = useSessions(s => s)
  const current = list.current !== undefined ? list.byId[list.current] : undefined
  const initialPath = current?.cwd
  return (
    <>
      <Tooltip label={t('footer.tooltip')} delayMs={500} disabled={wide}>
        <button
          type="button"
          className={css.trigger}
          aria-label={t('footer.tooltip')}
          onClick={() => { setOpen(true) }}
        >
          <IconFolderOpen16 size={wide ? 14 : 18} />
          {wide && <span className={css.triggerLabel}>{t('footer.label')}</span>}
        </button>
      </Tooltip>
      <FileExplorerDialog
        open={open}
        onClose={() => { setOpen(false) }}
        t={t}
        initialPath={initialPath}
      />
    </>
  )
}

/**
 * The file-browser dialog: tree left, viewer right, hidden toggle in the
 * footer. The tree roots at `initialPath` (the current session's workspace
 * directory) when provided, otherwise at the Host home; every level is listed
 * on demand.
 */
export function FileExplorerDialog({
  open, onClose, t, initialPath,
}: {
  open: boolean
  onClose: () => void
  t: ExplorerT
  initialPath?: string | undefined
}) {
  const [root, setRoot] = useState<FileExplorerListing | null>(null)
  const [rootError, setRootError] = useState<string | null>(null)
  const [branches, setBranches] = useState<Record<string, BranchState>>({})
  const [loading, setLoading] = useState<Record<string, boolean>>({})
  const [showHidden, setShowHidden] = useState(false)
  const [wrap, setWrap] = useState(false)
  const [maximized, setMaximized] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [viewerError, setViewerError] = useState<string | null>(null)

  // Fresh session per open: root at the current workspace (or Host home), no
  // retained expansion.
  useEffect(() => {
    if (!open) return
    let cancelled = false
    setRoot(null)
    setRootError(null)
    setBranches({})
    setLoading({})
    setSelected(null)
    setViewerError(null)
    const start = initialPath !== undefined && initialPath !== '' ? { path: initialPath } : {}
    void callRemote<FileExplorerListResult>('fileExplorer/list', start)
      .then((carried) => {
        if (cancelled) return
        if (!carried.ok) { setRootError(t('dialog.error.transport')); return }
        const result = carried.value
        if (result.ok) setRoot(result.value)
        else setRootError(t(errorKey(result.error.code)))
      })
      .catch(() => { if (!cancelled) setRootError(t('dialog.error.transport')) })
    return () => { cancelled = true }
  }, [open, initialPath])

  const toggle = (path: string): void => {
    const branch = branches[path]
    if (branch !== undefined) {
      setBranches((prev) => {
        const { [path]: _, ...rest } = prev
        return rest
      })
      return
    }
    setLoading(prev => ({ ...prev, [path]: true }))
    void callRemote<FileExplorerListResult>('fileExplorer/list', { path })
      .then((carried) => {
        setBranches(prev => ({
          ...prev,
          [path]: carried.ok && carried.value.ok ? carried.value.value : 'error',
        }))
      })
      .catch(() => {
        setBranches(prev => ({ ...prev, [path]: 'error' }))
      })
      .finally(() => {
        setLoading((prev) => {
          const { [path]: _, ...rest } = prev
          return rest
        })
      })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('dialog.title')}
      closeLabel={t('footer.tooltip')}
      className={clsx(css.dialog, maximized && css.maximized)}
      headless
    >
      <div className={css.dialogHeader}>
        <h2 className={css.dialogTitle}>{t('dialog.title')}</h2>
        <div className={css.headerActions}>
          <Tooltip label={maximized ? t('dialog.restore') : t('dialog.maximize')} delayMs={500}>
            <button
              type="button"
              className={css.closeButton}
              aria-label={maximized ? t('dialog.restore') : t('dialog.maximize')}
              onClick={() => { setMaximized(value => !value) }}
            >
              <IconFullscreenOutline16 size={14} />
            </button>
          </Tooltip>
          <button type="button" className={css.closeButton} aria-label={t('footer.tooltip')} onClick={onClose}>
            <IconCloseOutline16 size={14} />
          </button>
        </div>
      </div>
      {rootError !== null && <div className={css.rootError}>{rootError}</div>}
      {root === null && rootError === null && <div className={css.rootError}>{t('dialog.loading')}</div>}
      {root !== null && (
        <div className={css.panes}>
          <div className={css.tree}>
            <div className={css.treeHeader} title={root.path}>{root.path}</div>
            {root.truncated && <div className={css.treeNote}>{t('dialog.truncated')}</div>}
            <TreeRows
              entries={root.entries}
              depth={0}
              selected={selected}
              showHidden={showHidden}
              branches={branches}
              loading={loading}
              onToggle={toggle}
              onSelect={(path) => { setViewerError(null); setSelected(path) }}
              t={t}
            />
          </div>
          <div className={css.paneDivider} />
          <div className={css.viewerPane}>
            {viewerError !== null && <div className={css.viewerError}>{viewerError}</div>}
            {selected === null
              ? <div className={css.viewerEmpty}>{t('dialog.empty')}</div>
              : (
                <Viewer
                  key={selected}
                  path={selected}
                  onError={(message) => { setViewerError(message) }}
                  t={t}
                  wrap={wrap}
                />
              )}
          </div>
        </div>
      )}
      <div className={css.footer}>
        <div className={css.footerLeft}>
          <label className={css.checkbox}>
            <input
              type="checkbox"
              checked={wrap}
              onChange={(event) => { setWrap(event.target.checked) }}
            />
            {t('dialog.wrap')}
          </label>
          <button
            type="button"
            className={clsx(css.hiddenToggle, showHidden && css.hiddenToggleOn)}
            aria-pressed={showHidden}
            onClick={() => { setShowHidden(value => !value) }}
          >
            {t('dialog.showHidden')}
          </button>
        </div>
        <Button onClick={onClose}>{t('dialog.cancel')}</Button>
      </div>
    </Modal>
  )
}
