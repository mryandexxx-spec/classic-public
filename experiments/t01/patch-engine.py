# SPDX-License-Identifier: GPL-2.0-or-later
# Apply only to the pinned source tree. No gameplay modifications.
from pathlib import Path
import sys
root=Path(sys.argv[1])
def replace(path,old,new,count):
    p=root/path
    s=p.read_text()
    if s.count(old)!=count:
        raise SystemExit(f"unexpected patch anchor: {path} {s.count(old)} != {count}")
    p.write_text(s.replace(old,new))
# IDBFS database name is its mount path. Keep Tyrian Classic separate
# from future games and editions; game-data archive is stored separately.
replace("src/config.c",'return "/userdata";','return "/classic-tyrian21-classic-v1";',1)
p=root/"src/platform_emscripten.c"
s=p.read_text()
assert s.count("'/userdata'")==2
p.write_text(s.replace("'/userdata'","'/classic-tyrian21-classic-v1'"))
# Evidence hooks: real title selection loop and actual level loop. No bypass
# of menus, intro, timer, level loading, demo logic, or normal rules.
p=root/"src/tyrian2.c"
s=p.read_text()
anchor="bool titleScreen(void)"
assert s.count(anchor)==1
s=s.replace(anchor,"#ifdef __EMSCRIPTEN__\n#include <emscripten.h>\n#endif\n\n"+anchor)
# Include must precede the earlier game loop as well.
s=s.replace("#ifdef __EMSCRIPTEN__\n#include <emscripten.h>\n#endif\n\n"+anchor,anchor)
s="#ifdef __EMSCRIPTEN__\n#include <emscripten.h>\n#endif\n"+s
anchor="\t\tconst Uint32 idleStartTick = SDL_GetTicks();"
assert s.count(anchor)==1
s=s.replace(anchor,"\t\t#ifdef __EMSCRIPTEN__\n\t\tEM_ASM({ if (Module['t01TitleReady']) Module['t01TitleReady'](); });\n\t\t#endif\n"+anchor)
anchor="level_loop:\n"
assert s.count(anchor)==1
s=s.replace(anchor,anchor+"\n#ifdef __EMSCRIPTEN__\n\tEM_ASM({ if (Module['t01LevelTick']) Module['t01LevelTick'](); });\n#endif\n")
p.write_text(s)

# T01C storage bridge. Mark the shell-owned directory ready before main;
# the engine continues to use its original files and checkpoint calls.
replace("src/platform_emscripten.c","void em_init_filesystem(void)\n{","void em_init_filesystem(void)\n{\n\tif (EM_ASM_INT({ return Module['t01ManagedStorage'] ? 1 : 0; })) return;",1)
replace("src/platform_emscripten.c","void em_persist_filesystem(void)\n{","void em_persist_filesystem(void)\n{\n\tif (EM_ASM_INT({ if (Module['t01Persist']) { Module['t01Persist'](); return 1; } return 0; })) return;",1)
# Validate native saves before they enter the legacy loader; no change to
# encryption/checksum algorithm. Guard a short read in the original loader.
replace("src/config.c","invalid = !decryptSaveData(data);","invalid = size != sizeof(data) || !decryptSaveData(data);",1)
p=root/"src/config.c"
s=p.read_text()
s+="\n#ifdef __EMSCRIPTEN__\nint t01_save_valid(const unsigned char *src, unsigned int size)\n{\n\tUint8 data[SAVE_FILE_SIZE + 4];\n\tif (size != sizeof(data)) return 0;\n\tmemcpy(data, src, sizeof(data));\n\treturn decryptSaveData(data);\n}\n#endif\n"
p.write_text(s)
# Report actual live-vs-demo state and ship coordinates without changing rules.
replace("src/tyrian2.c","EM_ASM({ if (Module['t01LevelTick']) Module['t01LevelTick'](); });","EM_ASM({ if (Module['t01LevelTick']) Module['t01LevelTick']($0,$1,$2); }, play_demo, player[0].x, player[0].y);",1)
