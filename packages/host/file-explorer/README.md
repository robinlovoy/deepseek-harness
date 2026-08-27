# @deepseek-ai/dsh-host-file-explorer

English | [中文](README.zh.md)

Remote file-explorer backend: lists one directory level (directories **and** files) and reads text windows of files over the host filesystem through Node's stdlib. It registers `ctx.fileExplorer` as a Typert Remote, so the Web client calls it over the shared `/api` channel exactly like `pluginInventory` or `goals` — a freshly mounted row registers its endpoints live through the typert-loader, with no core transport changes.

Nothing renders on the host display, so the backend serves local and remote browsers alike. Policy mirrors the directory-picker seam: the whole filesystem is in scope (the operator's own machine, gated by the `/api` trust fence), hidden entries are flagged but returned (the client filters), symlinks are followed to directories and files, and every listing/read is bounded so an oversized level or file stays memory-safe. The browser half of the surface is [`dsh-client-ui-file-explorer`](../../client/ui-file-explorer/README.md); mounting both rows composes the floating file-browser dialog from the profile patch.

## Model Experience

None, as the file explorer is browser chrome; nothing here reaches a model request.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

- **No search, no rename, no delete, no write** — the explorer lists and reads; editing stays with the model's file tools or the local editor.
- **Whole-filesystem scope with no confinement** — any loopback client can list/read any path the host process can; a deployment wanting confinement must gate the rows or the bind.
- **Read cap hides the tail of huge files** — files beyond 4 MiB are read from the head only, and `totalLines` counts only the read head, so the "N of M" note understates the true length.
- **Line semantics are text-only** — CRLF is normalized to LF, and binary detection probes only the first 8 KiB (a NUL later in a huge file renders as replacement characters).
- **Hidden detection is POSIX-only** — Windows' hidden attribute is not exposed by `opendir` dirents; only dot-led names are flagged.
