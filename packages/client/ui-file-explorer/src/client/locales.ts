/**
 * Dictionary namespace owned by the file-explorer plugin: the sidebar foot
 * trigger, the dialog chrome, and the tree/viewer states.
 * @module @deepseek-ai/dsh-client-ui-file-explorer/client
 */

/** Locale namespace key for this plugin's dictionaries. */
export const NS = 'fileExplorer'

export const zh = {
  'footer.label': '文件',
  'footer.tooltip': '浏览工作区文件',
  'dialog.title': '文件浏览器',
  'dialog.maximize': '最大化',
  'dialog.restore': '还原',
  'dialog.empty': '在左侧选择一个文件查看内容',
  'dialog.loading': '加载中…',
  'dialog.truncated': '条目过多，仅显示开头部分。',
  'dialog.showHidden': '显示隐藏文件',
  'dialog.wrap': '自动换行',
  'dialog.cancel': '关闭',
  'dialog.prev': '上一页',
  'dialog.next': '下一页',
  'dialog.window': '第 {from}–{to} 行 / 共 {total} 行',
  'dialog.error.directory-unreadable': '无法读取该目录',
  'dialog.error.file-unreadable': '无法读取该文件',
  'dialog.error.file-is-directory': '这是一个目录，请从左侧展开',
  'dialog.error.binary-file': '二进制文件无法预览',
  'dialog.error.not-fully-qualified': '路径无效',
  'dialog.error.transport': '连接失败，请重试',
} as const

export const en = {
  'footer.label': 'Files',
  'footer.tooltip': 'Browse workspace files',
  'dialog.title': 'File Explorer',
  'dialog.maximize': 'Maximize',
  'dialog.restore': 'Restore',
  'dialog.empty': 'Select a file on the left to view its content',
  'dialog.loading': 'Loading…',
  'dialog.truncated': 'Too many entries to list; only the beginning is shown.',
  'dialog.showHidden': 'Show hidden files',
  'dialog.wrap': 'Wrap lines',
  'dialog.cancel': 'Close',
  'dialog.prev': 'Previous',
  'dialog.next': 'Next',
  'dialog.window': 'Lines {from}–{to} of {total}',
  'dialog.error.directory-unreadable': 'Cannot read this directory',
  'dialog.error.file-unreadable': 'Cannot read this file',
  'dialog.error.file-is-directory': 'This is a directory — expand it on the left',
  'dialog.error.binary-file': 'Binary files cannot be previewed',
  'dialog.error.not-fully-qualified': 'Invalid path',
  'dialog.error.transport': 'Connection failed, please retry',
} as const

export type FileExplorerKey = keyof typeof zh

/** Render a template key replacing `{name}` placeholders with the given values. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values ? String(values[name]) : whole)
}
