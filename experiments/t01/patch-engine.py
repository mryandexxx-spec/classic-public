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

# R2: mark all actual menus at their existing input wait point. No bypasses.
def add_em_include(path):
    p=root/path
    s=p.read_text()
    if "#include <emscripten.h>" not in s:
        p.write_text("#ifdef __EMSCRIPTEN__\n#include <emscripten.h>\n#endif\n"+s)
for path in ["src/menus.c","src/mainint.c","src/config.c","src/game_menu.c"]:
    add_em_include(path)
def menu_hook(path,fn,label):
    p=root/path
    s=p.read_text()
    start=s.index(fn)
    end=s.index("\n}\n",start)+3
    part=s[start:end]
    anchor="\t\twaitUntilHasInput(INPUT_ANY);"
    assert part.count(anchor)==1,(fn,part.count(anchor))
    hook='\t\t#ifdef __EMSCRIPTEN__\n\t\tEM_ASM({ if (Module["t01Menu"]) Module["t01Menu"]("'+label+'",$0); }, selectedIndex);\n\t\t#endif\n'
    p.write_text(s[:start]+part.replace(anchor,hook+anchor)+s[end:])
menu_hook("src/menus.c","bool gameplaySelect(void)","gameplay")
menu_hook("src/menus.c","bool episodeSelect(void)","episode")
menu_hook("src/menus.c","bool difficultySelect(void)","difficulty")
menu_hook("src/mainint.c","bool JE_loadScreen(void)","load")
# Reset live controls for original intermissions, pause and setup. The next
# genuine level tick restores the joystick. Keep menu navigation available.
for path,fn,label in [
    ("src/tyrian2.c","void JE_loadMap(void)","intermission"),
    ("src/mainint.c","void JE_pauseGame(void)","pause"),
    ("src/mainint.c","JE_boolean JE_inGameSetup(void)","setup"),
    ("src/game_menu.c","void JE_itemScreen(void)","shop"),
]:
    anchor=fn+"\n{"
    replace(path,anchor,anchor+'\n#ifdef __EMSCRIPTEN__\n\tEM_ASM({ if (Module["t01Menu"]) Module["t01Menu"]("'+label+'",-1); });\n#endif',1)
# Report successful player weapon allocation from the actual normal fire branch.
p=root/"src/mainint.c"
s=p.read_text()
anchor="b = player_shot_create(item, temp, this_player->x, this_player->y, *mouseX_, *mouseY_, weaponPort[item].op[item_mode][item_power], playerNum_);"
assert s.count(anchor)==1
s=s.replace(anchor,anchor+'\n#ifdef __EMSCRIPTEN__\n\t\t\t\t\t\t\t\tif (!play_demo && b >= 0 && b < MAX_PWEAPON) EM_ASM({ if (Module["t01Shot"]) Module["t01Shot"]($0); }, playerNum_);\n#endif')
p.write_text(s)
# Report actual engine key state, not just DOM pointer state.
replace("src/tyrian2.c","EM_ASM({ if (Module['t01LevelTick']) Module['t01LevelTick']($0,$1,$2); }, play_demo, player[0].x, player[0].y);",
"EM_ASM({ if (Module['t01LevelTick']) Module['t01LevelTick']($0,$1,$2,$3); }, play_demo, player[0].x, player[0].y, (keysactive[SDL_SCANCODE_UP]?1:0)|(keysactive[SDL_SCANCODE_DOWN]?2:0)|(keysactive[SDL_SCANCODE_LEFT]?4:0)|(keysactive[SDL_SCANCODE_RIGHT]?8:0)|(keysactive[SDL_SCANCODE_SPACE]?16:0));",1)
# Native save proof: metadata emitted by the original save/load routines.
# The save callback is after saveSaves, but CI separately checks transaction
# completion and bytes, so it cannot stand in for persisted success.
p=root/"src/config.c"
s=p.read_text()
a=s.index("void JE_saveGame(JE_byte slot, const char *name)")
b=s.index("\n}\n",a)
part=s[a:b]
assert part.count("\tsaveSaves();")==1
part=part.replace("\tsaveSaves();",'\tsaveSaves();\n#ifdef __EMSCRIPTEN__\n\tEM_ASM({ if (Module["t01NativeSaved"]) Module["t01NativeSaved"]($0,$1,$2,$3); }, slot, saveFiles[slot-1].episode, saveFiles[slot-1].level, saveFiles[slot-1].score);\n#endif')
s=s[:a]+part+s[b:]
a=s.index("void JE_loadGame(JE_byte slot)")
b=s.index("\n}\n",a)
s=s[:b]+'\n#ifdef __EMSCRIPTEN__\n\tEM_ASM({ if (Module["t01NativeLoaded"]) Module["t01NativeLoaded"]($0,$1,$2,$3); }, slot, episodeNum, mainLevel, player[0].cash);\n#endif'+s[b:]
p.write_text(s)
# Atomic native file replacement before managed IDB snapshot. Preserve the
# previous native file on short write or rename failure and signal the UI.
p=root/"src/config.c"
s=p.read_text()
a=s.index('\tFILE *f = dir_fopen_warn(get_user_directory(), "tyrian.sav", "wb");',s.index("void saveSaves(void)"))
b=s.index("\n}\n",a)
old=s[a:b]
assert 'em_persist_filesystem();' in old
web='''#ifdef __EMSCRIPTEN__
	char tmp[128], dest[128];
	snprintf(tmp,sizeof(tmp),"%s/tyrian.sav.tmp",get_user_directory());
	snprintf(dest,sizeof(dest),"%s/tyrian.sav",get_user_directory());
	FILE *f = fopen(tmp,"wb");
	bool ok = false;
	if (f != NULL)
	{
		ok = fwrite(data,1,sizeof(data),f)==sizeof(data);
		if (fclose(f)!=0) ok=false;
		if (ok) ok=rename(tmp,dest)==0;
	}
	if (!ok)
	{
		remove(tmp);
		EM_ASM({ if (Module["t01SaveFailure"]) Module["t01SaveFailure"]("Native save write failed"); });
		return;
	}
	em_persist_filesystem();
#else
'''+old+'''
#endif'''
s=s[:a]+web+s[b:]
p.write_text(s)

# Touch shell owns absolute pointer coordinates. Native relative mouse mode
# attempts browser pointer lock in live gameplay and can interfere with the
# virtual pad. Keep upstream relative-mouse behavior in other callers.
replace("src/keyboard.c","void mouseSetRelative(bool enable)\n{","void mouseSetRelative(bool enable)\n{\n#ifdef __EMSCRIPTEN__\n\tif (EM_ASM_INT({ return Module['t01TouchControls'] ? 1 : 0; })) enable=false;\n#endif",1)


# R4 keeps the native logical framebuffer and mouse mapping 320x200;
# CSS owns physical viewport/aspect. Suppress native fullscreen for this shell.
replace("src/video.c","int w = EM_ASM_INT({ return window.innerWidth | 0; });","int w = EM_ASM_INT({ return Module['t01LogicalCanvas'] ? 320 : window.innerWidth | 0; });",1)
replace("src/video.c","int h = EM_ASM_INT({ return window.innerHeight | 0; });","int h = EM_ASM_INT({ return Module['t01LogicalCanvas'] ? 200 : window.innerHeight | 0; });",1)
replace("src/video.c","void reinit_fullscreen(int new_display)\n{","void reinit_fullscreen(int new_display)\n{\n#ifdef __EMSCRIPTEN__\n\tif (EM_ASM_INT({ return Module['t01LogicalCanvas'] ? 1 : 0; })) { fullscreen_display=-1; SDL_SetWindowSize(main_window,320,200); return; }\n#endif",1)
replace("src/video.c","static void calc_dst_render_rect(SDL_Surface *const src_surface, SDL_Rect *const dst_rect)\n{","static void calc_dst_render_rect(SDL_Surface *const src_surface, SDL_Rect *const dst_rect)\n{\n#ifdef __EMSCRIPTEN__\n\tif (EM_ASM_INT({ return Module['t01LogicalCanvas'] ? 1 : 0; })) { *dst_rect=(SDL_Rect){0,0,320,200}; return; }\n#endif",1)
# Use original menu mouse event path and actual configured native action keys.
p=root/"src/keyboard.c"
p.write_text(p.read_text()+"""
#ifdef __EMSCRIPTEN__
void t01_menu_tap(int x, int y)
{
	if(x<0 || x>=320 || y<0 || y>=200) return;
	Sint32 wx=x, wy=y;
	mapScreenPointToWindow(&wx,&wy);
	SDL_Event ev;
	SDL_zero(ev);
	ev.type=SDL_MOUSEBUTTONDOWN;
	ev.button.button=SDL_BUTTON_LEFT;
	ev.button.state=SDL_PRESSED;
	ev.button.x=wx; ev.button.y=wy;
	SDL_PushEvent(&ev);
	ev.type=SDL_MOUSEBUTTONUP;
	ev.button.state=SDL_RELEASED;
	SDL_PushEvent(&ev);
}
#endif
""")
p=root/"src/platform_emscripten.c"
p.write_text(p.read_text()+"""
#ifdef __EMSCRIPTEN__
int t01_action_scancode(int action)
{
	return (action>=0 && action<8) ? keySettings[action] : SDL_SCANCODE_UNKNOWN;
}
#endif
""")
# Native movement limits and physics remain unchanged. Consume relative touch
# delta only in live solo play (not original demos or demo recording).
replace("src/mainint.c","\t\t\t\t/* keyboard input */","\t\t\t\t#ifdef __EMSCRIPTEN__\n\t\t\t\tif (!play_demo && !record_demo && !twoPlayerMode && playerNum_ == 1) {\n\t\t\t\t\tint touch=EM_ASM_INT({ return Module['t01TakeDrag'] ? Module['t01TakeDrag']() : 0; });\n\t\t\t\t\tmouseXC += (Sint8)(touch & 255); mouseYC += (Sint8)((touch >> 8) & 255);\n\t\t\t\t}\n\t\t\t\t#endif\n\t\t\t\t/* keyboard input */",1)
replace("src/tyrian2.c","Module['t01TitleReady'](); });","Module['t01TitleReady']($0); }, selectedIndex);",1)
replace("src/tyrian2.c","if (pause_pressed || !windowHasFocus)","if (pause_pressed || !windowHasFocus\n#ifdef __EMSCRIPTEN__\n\t\t    || (!play_demo && EM_ASM_INT({ return Module['t01ShouldPause'] && Module['t01ShouldPause']() ? 1 : 0; }))\n#endif\n\t\t    )",1)
# GPL v2 section 2(a): prominent file-level modification notices, with date.
changes={
  "config.c": "Native checkpoint validation, atomic native save write and save/load evidence.",
  "platform_emscripten.c": "Independent save namespace, managed storage and action-key mapping.",
  "tyrian2.c": "Title/menu/level input evidence and explicit mobile pause request.",
  "menus.c": "Original menu input-wait evidence hooks.",
  "mainint.c": "Original load/menu/shot evidence and bounded relative touch input.",
  "game_menu.c": "Original shop menu transition evidence hook.",
  "keyboard.c": "Keep absolute coordinates for the mobile touch adapter; native menu taps.",
  "video.c": "Fixed logical framebuffer and viewport-independent touch rendering."
}
for name,description in changes.items():
    p=root/'src'/name
    p.write_text('/* Modified by CLASSIC, 2026-12-12. '+description+' */\n'+p.read_text())
