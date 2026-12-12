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

## T01B

Local original archive importer and real engine launch experiment. The user selects the exact official Tyrian 2.1 ZIP; SHA-256 pin is independently advertised by the Grab3D source manifest. Strict ZIP bounds, names, CRC, version and selected data only; no executable, episode five, upload, hosted archive, or original data in build. IndexedDB archive separate from the patched game save mount. The real smoke acquires the freeware ZIP in the transient runner, verifies hash, uses the browser file picker and reload, selects Demo through actual input, observes real level loop and changing engine frames. No screenshot or artifact. The playable page is generated only in the temporary build output: public binary/source/notices/relink gate is still required. Basic directional touch controls are provisional, not approved mobile UX. Audio in real smoke disabled; real sound, gameplay controls, saving/export, offline PWA, performance, device acceptance remain separate.

## T01C candidate R1

Data-free, scope-local content-hashed PWA cache; no forced activation or network prerequisite for controlled launches. Original ZIP stays in local IDB. Native checkpoint filenames and format retained; a separate managed IndexedDB record atomically commits active/previous snapshots with revision compare-and-set. Backup envelope contains native progress only, tied to Tyrian Classic and the exact archive SHA; check size, digest and native checksum before starting the game. Previous snapshot restore is pre-start only. Not a savestate or tamper-proof/authenticated backup; use own backups, not untrusted files. Pointer mixer supports multiple pointers, diagonal joystick and explicit release on lifecycle; original demo menu pad preserved. CI checks actual original demo on cold offline reload and synthetic storage/codec/CAS tests; native player save/restore, live touch, sound, physical acceptance, release/source/notices/relink, actual package update and rollback remain separate gates. No runtime or original archive published.

## T01C R2

Actual CDP touch input through normal one-player arcade menus, live engine coordinates, weapon allocation and native release. Original LAST LEVEL checkpoint is atomically written then committed to IndexedDB; download actual native save, reload, reject a checksummed envelope containing corrupt native bytes, reimport and load native slot 11. No altered rules or direct simulation injection. Source-kit preparation uses the exact patched engine and shell, actual compiler link map, separate SDL2/Emscripten source snapshot and notices. Relink a modified OPL translation unit from the extracted engine-source kit and execute the existing engine smoke. Source/binary kits are ephemeral qualification candidates, not published artifacts. Binary gate still requires review of actual linked inventory, unclassified headers, runtime terms and complete source/notices; no original game data included. Physical iPhone, sound, long sessions, package rollback and final release remain separate.

R2 touch repair: mobile shell disables native relative mouse/pointer lock, keeps native keyboard event path, captures joystick geometry for the gesture and resets it on resize. Browser smoke starts at center, adds second finger for fire and drags diagonally. A prior run confirmed live level, native checkpoint and upward fire, but failed required horizontal input. The diagonal assertion remains mandatory.

## T01C-R3 release qualification

Build contains emitted Emscripten JS license, full linked runtime/source map, exact source manifests, source access page, original license notices and source kit rebuild using bundled SDL source. `release.py` fails closed on unexpected game paths, missing source, wrong hashes, binary/unsafe source archive members, unreviewed linked libraries, and >25 MB candidate. PR R3 retains a single source-complete candidate archive only after the actual build, relink, and original game smoke. No original data in candidate or source kits. Manual Pages workflow deploys exact tested bytes after verifying successful run, artifact digest, current main and merged PR preview tree; no rebuild on deployment. Original ZIP stays local. A later release must preserve old versioned source URLs while old binaries remain available. No game production or physical acceptance claim.

## T01C-R4 mobile candidate

Same logical game, archive, save namespace, PWA identity and original rules. Safe-area viewport layout, original 8:5 or optional 4:3 presentation, fixed/floating joystick and bounded relative finger drag, configurable touch sizes/deadzone/opacity, direct original menu mouse events, native pause before settings and on hide, per-session rendering FPS sample (not device benchmark). Existing game and native save checks remain; direct CDP touch menus, both viewport orientations, native drag/fire and pause, settings persistence, exact prior R3 service-worker rollback/update with unchanged checkpoint are required. The exact R3 paired archive and version-specific sources remain available in R4; rollback deploys the original R3 runtime with both source versions retained, using the exact qualified R4 candidate artifact. Original data never uploaded. Physical acceptance and long-duration/audio/OS fullscreen behavior remain separate.
