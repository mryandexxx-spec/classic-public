# T01A — OpenTyrian engine-only experiment

Build and synthetic integration experiment, not a playable release. Original
Tyrian 2.1 data is not fetched, included or published. No Tyrian 2000.
Compile the complete C engine from the pinned browser fork
[soltune/opentyrian-web@6f4b60c4d62652a826e78d003e1b69fdf55e2f4a](https://github.com/soltune/opentyrian-web/tree/6f4b60c4d62652a826e78d003e1b69fdf55e2f4a).
Current upstream comparison: OpenTyrian v2.1.20260913, commit
5a9d8daa2811347bec3a0c42f8da87682378f3cb. The chosen fork is an older web
baseline, not that upstream revision. The separately published Grab3D web
patch remains an alternative, not an input to this build.

The upstream GPL-2.0-or-later engine includes separately licensed components
(e.g. LGPL-2.1-or-later OPL and BSD-style Mersenne Twister). Preserve applicable
notices and corresponding source, including local changes and required
build/installation scripts, before binary distribution. SDK 6.0.0 is
pinned, SDL2 2.32.10 is the SDK's checksum-verified port. The fork's shader
assets, HTML, data, icons and deploy scripts are not included. Complete
binary-release dependency and corresponding-source gate remains separate.
The first-party test adapter is GPL-2.0-or-later.

Run `bash experiments/t01/build.sh /absolute/path/to/empty/output` (git,
Python 3, Bash, internet to the pinned source/official SDK required; free
toolchain; no local machine assumption), then
`node experiments/t01/smoke.mjs /absolute/path/to/empty/output/site`
(Node 22+ and Chrome required; CHROME_BIN override). Output stays outside
the tracked release tree. No artifacts or deployment are produced by T01A.

The browser test executes actual engine drawing primitives over a synthetic
320×200 indexed framebuffer, verifies every pixel, exercises the fork's SDL
virtual-pad event path and actual episode presence detection against empty
synthetic fixtures, checks deterministic RNG, and invokes the real engine
help entry point. None proves actual levels, game audio, frame rate,
long sessions, save compatibility, device performance, or original asset rights.
The test records source/compiler revision and output size. Never serve the
synthetic fixture as a playable Tyrian release. Next: legal local acquisition,
data importer, actual gameplay, save/restore, mobile controls and release gate.
