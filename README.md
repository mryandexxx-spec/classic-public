# CLASSIC Mobile — public engineering lab

L4.1 synthetic device diagnostics. No game engine, original game files or playable port. No third-party game packages admitted.

[Device lab](docs/lab/index.html) · [engineering rules](AGENTS.md) · [CI contract](docs/CI.md) · [package boundary](packages/README.md).

Node 20+ unit checks: `node --test tests/bootstrap.test.mjs tests/lab.test.mjs`; inventory: `node scripts/check-bootstrap.mjs`. Real Chromium smoke: Node 22+ with native WebSocket and installed Chrome, `node scripts/browser-smoke.mjs`. No dependency installation. Static publication source: main /docs; configure Pages separately. Physical Safari and standalone PWA tests are separate from CI.
