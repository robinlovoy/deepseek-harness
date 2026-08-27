# @deepseek-ai/dsh-client-ui-file-explorer

English | [中文](README.zh.md)

In-app workspace file browser: a floating dialog with a lazy file tree on the left and a windowed text viewer on the right, opened from a sidebar-foot **Files** action (`sidebar.footer.action`). The tree roots at the Host home directory and expands directories on demand; selecting a file opens a line-numbered, syntax-highlighted `ReadBlock` window with Prev/Next paging while more content remains. Hidden entries stay hidden until the footer toggle reveals them (client-side only).

The listing and reading primitives are the `fileExplorer` Remote from [`dsh-host-file-explorer`](../../host/file-explorer/README.md), called over the shared `/api` channel through a minimal in-package RPC caller — no generated remote client, no core transport changes. Mounting the host and client rows together composes the surface from one patch; the node half is an empty apply, so the plugin appears in the host cordis.yml / Loader while the browser half ships through `exports["./client"]`.

## Model Experience

None, as the file browser is browser chrome; nothing here reaches a model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

- **Read-only viewer** — no editing, renaming, or deleting from the dialog; the model's file tools and the local editor remain the write paths.
- **No search, no open-in-native-editor, no image preview** — a file is either text (windowed) or refused as binary; images and other media have no renderer yet.
- **Tree state is per-dialog-session** — every open starts again at the Host home with nothing expanded.
- **Viewer pages through the host's 2000-line windows** — an extremely long file pages in fixed chunks; there is no jump-to-line yet.
