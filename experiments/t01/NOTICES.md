# CLASSIC / OpenTyrian engine-only candidate

This is an unofficial experimental adaptation, not a distribution of the original
Tyrian game. No original levels, graphics, fonts, sound effects, music, DOS
executables or fifth-episode data are included. Obtain the unmodified original
Tyrian 2.1 freeware ZIP separately, for local use:
https://camanis.net/tyrian/tyrian21.zip
SHA-256: 7790d09a2a3addcd33c66ef063d5900eb81cc9c342f4807eb8356364dd1d9277.
Original freeware terms and engine licenses are distinct; no permission to
rehost or modify original data is claimed. Names are descriptive, no endorsement.

## Software
- OpenTyrian Development Team, GPL-2.0-or-later, browser fork
  https://github.com/soltune/opentyrian-web/tree/6f4b60c4d62652a826e78d003e1b69fdf55e2f4a
  (tree f18842e5b620ed3e3e064b513c96676f7d0d9143). Original notices preserved.
- OPL2/OPL3 emulation library, DOSBox Team (2002–2010), originally based on
  ADLIBEMU.C by Ken Silverman (1998–2001), LGPL-2.1-or-later.
  Full corresponding source includes opl.c and opl.h; license LGPL-2.1.txt.
- Mersenne Twister, Makoto Matsumoto, Takuji Nishimura and Eric Landry,
  BSD-style notice in src/mtrand.c. hqNx, MaxSt; Scale2x/3x, Andrea Mazzoleni;
  original GPL notices in the engine source.
- CLASSIC first-party mobile shell, test adapters, build and source-kit scripts:
  GPL-2.0-or-later. Changes marked in patch-engine.py and source inventory.
- SDL2 2.32.10, Sam Lantinga and SDL contributors, zlib license, tag commit
  5d249570393f7a37e037abf22cd6012a4cc56a71.
- Emscripten 6.0.0, compiler sources afa15e0c56d1292e073c2c91bafc1d5e0cdf0dd3,
  MIT/NCSA, musl MIT and additional runtime notices; LLVM runtime sources
  Apache-2.0 WITH LLVM-exception and component-specific terms as applicable.
  The actual build link map and runtime source inventory must be reviewed.
  Preserve all applicable third-party notices.

The planned distribution route is complete corresponding source alongside the
exact binary, not a link to a moving upstream branch. You may modify and
rebuild the engine and OPL library and reverse engineer the combined program
to debug your modifications under the applicable licenses. There is no DRM,
signature restriction or requirement to use our server. No warranty.

## T01C-R4 corresponding-source delivery

See sources.html for both version-specific archives (not precached).
The exact release.json records SHA-256 for each served file and archive.
The runtime source archive contains the actually linked SDL2 and Emscripten
runtime source paths and original license notices. Generated JS carries the
Emscripten license notice. The seven reviewed linked archives and their
source mapping are recorded in release-policy.json and linked-archives.json.
SDL includes HIDAPI (BSD option chosen; original alternative license texts retained) and yuv2rgb (Adrien Descamps, BSD-style); their notices are included. The Emscripten AUTHORS list is from the exact compiler source revision.
dlmalloc 2.8.6 by Doug Lea was dedicated to the public domain under CC0;
Emscripten changes retain MIT/NCSA terms. LLVM compiler-rt retains Apache
2.0 with LLVM exceptions. All source-specific terms and notices remain in
the corresponding-source archives. No original data is included.
The full source, including modified OPL relink recipe, is supplied together
with the exact executable as the GPL/LGPL source-distribution route. This is
a technical candidate, not an official product or warranty.

R4 mobile-only adaptation: fixed logical framebuffer, direct original menu mouse input, bounded relative touch through original motion path, joystick preferences, native pause and responsive presentation. No original data modified or distributed. R3 exact previous paired package and both versioned source URLs are retained in the R4 release for rollback and continued source access.
