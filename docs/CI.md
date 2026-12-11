# CI-LEAN v0.1 — bootstrap

One pull_request workflow, one short Ubuntu job, no package install, browser download, matrix, artifacts, deployment or duplicate push workflow. Markdown-only PRs may be excluded; changes to workflows/scripts/tests/registry or any non-Markdown tracked files trigger checks. The bootstrap check is a narrow repository-boundary assertion, not a license audit or mobile qualification. Do not claim game CI or Pages PASS.

Run unit checks, then check the actual tracked inventory. The branch must have no third-party packages; registry is empty. Expanding this scope requires an explicit reviewed policy/contract change. Future tests must map affected engine and shared contracts, preserve coverage and fail closed for unknown scope; do not activate Smart CI without independent review. Verify actual CI run/attempt/jobs, expected merge tree and base/head before guarded merge. Markdown-only edits still require review for rights, secrets and misleading claims.
