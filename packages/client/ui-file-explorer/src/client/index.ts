/**
 * File-explorer dialog surface, browser half: registers the sidebar-foot
 * "Files" action that opens the in-app file browser (tree + viewer), and owns
 * the dialog's dictionaries. The listing and reading primitives are the
 * `fileExplorer` Remote from `@deepseek-ai/dsh-host-file-explorer`, called
 * over the shared /api channel.
 * @module @deepseek-ai/dsh-client-ui-file-explorer/client
 */
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
// Type-only: pulls the locale plugin's Context merge (ctx.locale).
import type {} from '@deepseek-ai/dsh-client-locale/client'
// Type-only: pulls the SlotMap merge declaring the sidebar.footer.action hole.
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { FileExplorerFooterAction } from './FileExplorer.tsx'
import { NS, en, zh, type FileExplorerKey } from './locales.ts'

export type { FileExplorerEntry, FileExplorerListing, FileExplorerListResult, FileExplorerReadResult, FileWindow } from './contract.ts'
export { NS, zh, en, fill } from './locales.ts'
export type { FileExplorerKey } from './locales.ts'
export { FileExplorerDialog, FileExplorerFooterAction } from './FileExplorer.tsx'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** The file-browser trigger and dialog copy. */
    fileExplorer: FileExplorerKey
  }
}

/**
 * Required services (cordis fiber inject): the slot registry (for the footer
 * action hole declared by ui-sidebar) and locale (for the dictionaries).
 */
export const inject = ['slots', 'locale']

/**
 * Client plugin body: register the dictionaries and the footer action through
 * `slots.inject()` because the ui-sidebar entry may activate later or replace
 * its declaration. The `locale:` seat supplies the component's typed `t`;
 * the `id` satisfies the list slot's cell identity.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ui-file-explorer: dictionaries')
  ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register(
    {
      name: 'sidebar.footer.action',
      id: 'file-explorer',
      locale: NS,
    },
    FileExplorerFooterAction,
  ))
}
