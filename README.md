# CLASSIC Mobile — public engineering lab

Independent mobile ports of legally available classic games. Current scope: L4.0 bootstrap; no game engine, original game files, playable port or deployment is included.

See [engineering rules](AGENTS.md), [CI contract](docs/CI.md), [package boundary](packages/README.md).

Checks: Node.js 20+ (built-in modules only), `node --test tests/bootstrap.test.mjs`, `node scripts/check-bootstrap.mjs`. No dependency install needed. Third-party games retain their respective licenses; this repository does not grant rights to them.
