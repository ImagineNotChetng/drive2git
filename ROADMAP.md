# drive2git roadmap

<!-- status:start -->
## Current status

Last reviewed: 2026-12-17. This section lists the open issues and pull requests on that date, so you can see what is known, what is being worked on and where help is welcome. The issue tracker is always more current: [open issues](https://github.com/javadzareei/drive2git/issues), [good first issues](https://github.com/javadzareei/drive2git/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22), [help wanted](https://github.com/javadzareei/drive2git/issues?q=is%3Aopen+is%3Aissue+label%3A%22help+wanted%22).

### In progress

Pull requests under review or being revised:

- [#4](https://github.com/javadzareei/drive2git/pull/4) Ignore common local files
- [#16](https://github.com/javadzareei/drive2git/pull/16) Reconcile missing Drive IDs behind the sync cursor

### Known problems

Confirmed bugs. A fix is welcome for any of them; comment on the issue first so two people do not do the same work.

- [#6](https://github.com/javadzareei/drive2git/issues/6) withScriptLock_ loses the original error's stack and fields (good first issue)
- [#8](https://github.com/javadzareei/drive2git/issues/8) Not-found detection misses wrapped messages; 403 and 429 are untested (good first issue)
- [#14](https://github.com/javadzareei/drive2git/issues/14) Files that enter the folder with an older modifiedDate are never copied (help wanted) - pull request #16 open
- [#15](https://github.com/javadzareei/drive2git/issues/15) Rendered chat Markdown can load remote images (help wanted, good first issue)

### Good first issues

Small, self-contained tasks with acceptance criteria, suitable for a first contribution.

- [#1](https://github.com/javadzareei/drive2git/issues/1) Preview what will be exported before setup
- [#2](https://github.com/javadzareei/drive2git/issues/2) Document and test retention and rename semantics (documentation)
- [#3](https://github.com/javadzareei/drive2git/issues/3) Add a .gitignore - pull request #4 open
- [#5](https://github.com/javadzareei/drive2git/issues/5) Add ESLint to CI
- [#11](https://github.com/javadzareei/drive2git/issues/11) Compare validateBranch_ with git check-ref-format rules
- [#20](https://github.com/javadzareei/drive2git/issues/20) Move CI off GitHub Actions that target the deprecated Node.js 20 (help wanted)

### Other planned improvements

Accepted ideas and maintenance work that is not scheduled yet.

- [#7](https://github.com/javadzareei/drive2git/issues/7) ensureBranch_ makes 2-3 GitHub calls on every run
- [#10](https://github.com/javadzareei/drive2git/issues/10) gh_ gives each request the whole remaining time budget as its timeout

<!-- status:end -->

## Good first issues

### Preview what will be exported before setup

Show destination visibility, output prefix, source counts, and export types without writing.
Explain whether the configuration starts a fresh backfill and allow explicit approval for public destinations.

### Document and test retention and rename semantics

Extend the offline tests to verify that existing GitHub copies and history survive a Drive trash, move, or delete.
Keep the README retention guarantees in sync with those tests and the existing atomic rename coverage.
