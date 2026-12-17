# drive2git changelog

## Unreleased

- The folder check now treats a file whose parents cannot be read as outside the folder.
- Log messages remove more credential shapes (URL-encoded token, URL user info, `key=value` secrets and long opaque strings) before they are written.
- A file that synced is no longer counted as failed when its retry entry cannot be cleared; the entry stays and the next run retries it.
- A failed save of the reordered retry list is logged as a warning instead of stopping the run.

## 0.1.0 (2026-12-06)

- Export raw chat records, Markdown without model thoughts, and plain-text pastes on a timer.
- Sync to a dedicated GitHub branch with content hashing, atomic renames, and large-file support.
- Resume interrupted Drive scans with destination-specific checkpoints and per-file retries.
- Verify the sync locally with a dependency-free demo and synthetic test fixtures.
