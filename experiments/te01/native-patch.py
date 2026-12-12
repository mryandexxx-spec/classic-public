# SPDX-License-Identifier: GPL-2.0-or-later
# Appended to the exact qualified R4 patch before its dated notices.
# Preserve original normal-weapon energy, cooldown, projectile and damage path.
p=root/"src/mainint.c"
s=p.read_text()
a=s.index("/*Normal Main Weapons*/",s.index("void JE_playerMovement("))
b=s.index("/*Super Charge Weapons*/",a)
part=s[a:b]
anchor="\t\t\t\t\tfor (temp = min - 1; temp < max; temp++)"
assert part.count(anchor)==1
part=part.replace(anchor,'''					bool te_auto=false;
#ifdef __EMSCRIPTEN__
					if (!play_demo && !record_demo && !twoPlayerMode && !isNetworkGame && !galagaMode && !superTyrian && superArcadeMode==SA_NONE && playerNum_==1 && !endLevel && this_player->is_alive)
						te_auto=EM_ASM_INT({ return Module['teAuto'] && Module['teAuto']() ? 1 : 0; });
#endif
'''+anchor)
assert part.count("else if (button[1-1])")==1
part=part.replace("else if (button[1-1])","else if (button[1-1] || te_auto)")
anchor='if (!play_demo && b >= 0 && b < MAX_PWEAPON) EM_ASM({ if (Module["t01Shot"]) Module["t01Shot"]($0); }, playerNum_);'
assert part.count(anchor)==1
part=part.replace(anchor,anchor+'\n\t\t\t\t\t\t\t\tif (te_auto && !button[0] && b >= 0 && b < MAX_PWEAPON) EM_ASM({ if (Module["teAutoShot"]) Module["teAutoShot"](); });')
p.write_text(s[:a]+part+s[b:])
p=root/"src/tyrian2.c"
s=p.read_text()
a=s.index("level_loop:\n")
b=s.index("\n#endif",a)
# Native telemetry sampled by JS; source values never shipped as a static
# asset table. Unknown or encoded attack patterns are not scored as DPS.
s=s[:b]+'''
	{
		bool te_solo=!play_demo && !record_demo && !twoPlayerMode && !isNetworkGame;
		bool te_active=te_solo && player[0].is_alive && !endLevel;
		int te_detail=EM_ASM_INT({
			return Module['teFrame'] ? Module['teFrame']($0,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10) : 0;
		}, te_active, episodeNum, mainLevel, onePlayerAction, player[0].shield, player[0].shield_max, player[0].armor, player[0].initial_armor, power, player[0].cash, enemyKilled);
		if (te_detail && te_solo) {
			int sid=player[0].items.ship, gid=player[0].items.generator;
			const char *sn=(sid>0 && sid<=SHIP_NUM)?ships[sid].name:"";
			int sc=(sid>0 && sid<=SHIP_NUM)?ships[sid].cost:-1;
			int gen=(gid>0 && gid<=POWER_NUM)?powerSys[gid].power:-1;
			EM_ASM({if(Module['teShip'])Module['teShip']($0,UTF8ToString($1,31),$2,$3,$4,$5);},sid,sn,player[0].initial_armor,sc,player[0].shield_max,gen);
			for (int bay=0;bay<2;bay++) {
				int id=player[0].items.weapon[bay].id;
				int lev=player[0].items.weapon[bay].power;
				int mode=bay==REAR_WEAPON?player[0].weapon_mode:1;
				if(id<=0 || id>PORT_NUM || lev<1 || lev>11 || mode<1 || mode>2 || (bay==REAR_WEAPON && mode>weaponPort[id].opnum)) {
					EM_ASM({if(Module['teWeapon'])Module['teWeapon']($0,0,"",0,0,-1,-1,-1,-1,-1,-1,1,0);},bay);
					continue;
				}
				int wp=weaponPort[id].op[mode-1][lev-1];
				int multi=-1,repeat=-1,lo=-1,hi=-1,complex=1,guided=0;
				if(wp>0 && wp<=WEAP_NUM) {
					const JE_WeaponType *w=&weapons[wp];
					multi=w->multi;repeat=w->shotrepeat;guided=w->aim>5;
					if(w->max>=1 && w->max<=8 && w->multi>=1) {
						lo=255;hi=0;complex=0;
						for(int j=0;j<w->max;j++){
							int dmg=w->attack[j];
							if(dmg>=100 || !w->sg[j] || !w->del[j])complex=1;
							if(dmg<lo)lo=dmg;if(dmg>hi)hi=dmg;
						}
					}
				}
				EM_ASM({if(Module['teWeapon'])Module['teWeapon']($0,$1,UTF8ToString($2,31),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12);},bay,id,weaponPort[id].name,lev,mode,weaponPort[id].cost,weaponPort[id].poweruse,multi,repeat,lo,hi,complex,guided);
			}
		}
	}
'''+s[b:]
anchor="\tenemyKilled = 0;"
assert s.count(anchor)==1
s=s.replace(anchor,anchor+'''
#ifdef __EMSCRIPTEN__
	if (!play_demo && !record_demo && !twoPlayerMode && !isNetworkGame)
		EM_ASM({if(Module['teLevelStart'])Module['teLevelStart']();});
#endif
''')
anchor="\t\t\tmainLevel = nextLevel;\n\t\t\tJE_endLevelAni();"
assert s.count(anchor)==1
s=s.replace(anchor,'''#ifdef __EMSCRIPTEN__
			if (!record_demo && !twoPlayerMode && !isNetworkGame)
				EM_ASM({if(Module['teAdvance'])Module['teAdvance']($0,$1);},enemyKilled,player[0].cash);
#endif
'''+anchor)
p.write_text(s)

# E1.1: original 8-bit font sprite pipeline, private one-byte Cyrillic
# alphabet (C0..DF plus E0 for Ё). No changes to the original archive.
# Independently drawn 5x7 pixel shapes. Native Latin counterparts share their
# original sprites; the remaining glyphs use native font metrics/palette.
te_ru_glyphs = {
 "А": "14 17 17 31 17 17 17",
 "Б": "31 16 16 30 17 17 30",
 "В": "30 17 17 30 17 17 30",
 "Г": "31 16 16 16 16 16 16",
 "Д": "14 10 10 10 10 31 17",
 "Е": "31 16 16 30 16 16 31",
 "Ж": "21 21 21 14 21 21 21",
 "З": "14 17 1 6 1 17 14",
 "И": "17 19 21 21 25 17 17",
 "Й": "10 4 17 19 21 25 17",
 "К": "17 18 20 24 20 18 17",
 "Л": "7 9 9 9 9 9 17",
 "М": "17 27 21 21 17 17 17",
 "Н": "17 17 17 31 17 17 17",
 "О": "14 17 17 17 17 17 14",
 "П": "31 17 17 17 17 17 17",
 "Р": "30 17 17 30 16 16 16",
 "С": "14 17 16 16 16 17 14",
 "Т": "31 4 4 4 4 4 4",
 "У": "17 17 10 4 4 8 16",
 "Ф": "4 14 21 21 21 14 4",
 "Х": "17 17 10 4 10 17 17",
 "Ц": "18 18 18 18 18 31 1",
 "Ч": "17 17 17 15 1 1 1",
 "Ш": "21 21 21 21 21 21 31",
 "Щ": "21 21 21 21 21 31 1",
 "Ъ": "24 8 8 14 9 9 14",
 "Ы": "17 17 17 29 21 21 29",
 "Ь": "16 16 16 30 17 17 30",
 "Э": "14 17 1 7 1 17 14",
 "Ю": "18 21 21 29 21 21 18",
 "Я": "15 17 17 15 5 9 17",
 "Ё": "10 0 31 16 30 16 31",
}
te_ru_alphabet="АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯЁ"
assert "".join(te_ru_glyphs)==te_ru_alphabet
te_ru_alias=dict(zip("АВЕКМНОРСТХ","ABEKMHOPCTX"))
assert len(te_ru_alias)==11
def te_ru_c_literal(s):
    # Three-digit C octal escape avoids hex-escape continuation ambiguity.
    assert s==s.upper()
    return '"'+"".join("\\%03o"%(192+te_ru_alphabet.index(c)) if c in te_ru_alphabet else c for c in s)+'"'
te_ru_rows=[]
for c in te_ru_alphabet:
    row=[int(v) for v in te_ru_glyphs[c].split()]
    assert len(row)==7 and all(0<=v<=31 for v in row) and any(row)
    te_ru_rows.append("{"+",".join(map(str,row))+"}")
te_ru_aliases=",".join("'"+te_ru_alias[c]+"'" if c in te_ru_alias else "0" for c in te_ru_alphabet)

replace("src/fonthand.h","extern const Sint8 fontMap[256];","extern Sint16 fontMap[256];",1)
replace("src/fonthand.c","const Sint8 fontMap[256]","Sint16 fontMap[256]",1)
replace("src/sprite.h","#define SPRITES_PER_TABLE_MAX  151","#define SPRITES_PER_TABLE_MAX  184",1)
replace("src/helptext.h","void JE_loadHelpText(void);","void JE_loadHelpText(void);\nbool te_ru_enabled(void);",1)
replace("src/helptext.c","#include <string.h>","#include <string.h>\n#include <stdbool.h>\n#ifdef __EMSCRIPTEN__\n#include <emscripten.h>\n#endif",1)
replace("src/helptext.h",'#include <stdio.h>','#include <stdio.h>\n#include <stdbool.h>',1)
te_ru_locale=r'''
/* Language is fixed for the lifetime of the running engine. Original data
 * strings are read normally; only independently authored UI labels are
 * copied over the selected in-memory fields. */
bool te_ru_enabled(void)
{
    static int enabled = -1;
    if (enabled < 0) {
#ifdef __EMSCRIPTEN__
        enabled = EM_ASM_INT({ return Module['teLanguage'] && Module['teLanguage']() ? 1 : 0; });
#else
        enabled = 0;
#endif
    }
    return enabled != 0;
}
static void te_ru_labels(void)
{
#ifdef __EMSCRIPTEN__
    EM_ASM({ if (Module['teRuLocale']) Module['teRuLocale']($0); }, te_ru_enabled());
#endif
    if (!te_ru_enabled()) return;
'''
te_ru_tables={
 "menuText":["НОВАЯ ИГРА","ЗАГРУЗИТЬ","РЕКОРДЫ","КАК ИГРАТЬ","НАСТРОЙКИ","ДЕМО","ВЫХОД"],
 "gameplay_name":["РЕЖИМ ИГРЫ","КАМПАНИЯ","АРКАДА","ДВА ИГРОКА","ПО СЕТИ"],
 "episode_name":["ВЫБОР ЭПИЗОДА","ЭПИЗОД 1","ЭПИЗОД 2","ЭПИЗОД 3","ЭПИЗОД 4"],
 "difficulty_name":["СЛОЖНОСТЬ","ЛЕГКО","НОРМАЛЬНО","СЛОЖНО"],
 "inGameText":["МУЗЫКА","ЗВУКИ","ГРАФИКА","СКОРОСТЬ","ПРОДОЛЖИТЬ","ВЫХОД"],
}
for table,labels in te_ru_tables.items():
    for i,label in enumerate(labels):
        assert len(label)<17
        dst=f"{table}[{i}]"
        te_ru_locale+=f"    SDL_strlcpy({dst}, {te_ru_c_literal(label)}, sizeof {dst});\n"
te_ru_locale+="}\n"
replace("src/helptext.c","void JE_loadHelpText(void)\n{",te_ru_locale+"\nvoid JE_loadHelpText(void)\n{",1)
p=root/"src/helptext.c";s=p.read_text()
a=s.index("void JE_loadHelpText(void)\n{")
b=s.index("\n\tfclose(f);\n}",a)
p.write_text(s[:b]+s[b:].replace("\n\tfclose(f);\n}","\n\tfclose(f);\n\tte_ru_labels();\n}",1))
replace("src/tyrian2.c",'SDL_strlcpy(menuText[4], "Setup", sizeof menuText[4]);','if (!te_ru_enabled()) SDL_strlcpy(menuText[4], "Setup", sizeof menuText[4]);',1)

te_ru_sprites=r'''
/* First 151 indices are original. Extend the font tables only after the
 * original loader has completed; other sprite tables remain unchanged.
 * Pixel values are encoded in the existing one-byte sprite format, so
 * stock draw, width, darken, highlight and hitbox paths all work unchanged.
 * These allocations follow the original free_sprites ownership protocol. */
static void te_ru_install(unsigned int table)
{
    static const Uint8 bits[33][7] = {ROWS};
    static const unsigned char latin[33] = {ALIASES};
    if (table > TINY_FONT || !te_ru_enabled()) return;
    if (sprite_table[table].count > 151 || !sprite_exists(table, 0)) abort();
    const Sprite *ref = sprite(table, 0); /* native A metrics, no pixel copying */
    const unsigned int h = MAX(7, MIN(16, ref->height));
    const unsigned int w = MAX(5, MIN(12, ref->width));
    for (unsigned int i = 0; i < 33; ++i) {
        if (latin[i] && fontMap[latin[i]] >= 0 && sprite_exists(table, fontMap[latin[i]])) {
            fontMap[192+i] = fontMap[latin[i]];
            continue;
        }
        /* Map to identical reserved indices across all three font tables.
         * Aliases must not vary with table, so populate the reserved slot
         * for every letter below instead of changing shared mappings. */
    }
    for (unsigned int i = 0; i < 33; ++i) {
        Sprite *g = sprite(table, 151+i);
        const int alias = latin[i] ? fontMap[latin[i]] : -1;
        if (alias >= 0 && sprite_exists(table, alias)) {
            const Sprite *orig = sprite(table, alias);
            g->width=orig->width; g->height=orig->height; g->size=orig->size;
            g->data=malloc(g->size);
            if (!g->data) abort();
            SDL_memcpy(g->data,orig->data,g->size);
        } else {
            g->width=w; g->height=h; g->size=w*h;
            g->data=malloc(g->size);
            if (!g->data) abort();
            for (unsigned int y=0;y<h;++y) for (unsigned int x=0;x<w;++x) {
                unsigned int by=y*7/h, bx=x*5/w;
                bool on = (bits[i][by] & (16u>>bx)) != 0;
                /* Palette low nibble; native blitters apply hue/value/shadows. */
                g->data[y*w+x]=on ? (Uint8)(14-(y*3/h)) : 253;
            }
        }
        fontMap[192+i]=151+i;
    }
    sprite_table[table].count=184;
#ifdef __EMSCRIPTEN__
    EM_ASM({ if (Module['teRuFont']) Module['teRuFont']($0,33); }, table);
#endif
}
'''.replace("ROWS",",".join(te_ru_rows)).replace("ALIASES",te_ru_aliases)
# Shared mappings must point to the same reserved slot in every font table.
# Latin lookalikes are copied only in local memory, never packaged.
start=te_ru_sprites.index("    for (unsigned int i = 0; i < 33; ++i) {")
end=te_ru_sprites.index("    for (unsigned int i = 0; i < 33; ++i) {",start+1)
te_ru_sprites=te_ru_sprites[:start]+te_ru_sprites[end:]
replace("src/sprite.c","#include <stdlib.h>","#include <stdlib.h>\n#include \"fonthand.h\"\n#include \"helptext.h\"\n#ifdef __EMSCRIPTEN__\n#include <emscripten.h>\n#endif",1)
replace("src/sprite.c","void load_sprites(unsigned int table, FILE *f)\n{",te_ru_sprites+"\nvoid load_sprites(unsigned int table, FILE *f)\n{",1)
replace("src/sprite.c","assert(sprite_table[table].count <= SPRITES_PER_TABLE_MAX);","assert(sprite_table[table].count <= 151);\n\tif (sprite_table[table].count > 151) abort();",1)
replace("src/sprite.c","\t\tfread_u8_die(cur_sprite->data, cur_sprite->size, f);\n\t}\n}","\t\tfread_u8_die(cur_sprite->data, cur_sprite->size, f);\n\t}\n\tte_ru_install(table);\n}",1)
# Record glyphs within the native menu render cycle, before the existing
# post-draw input-ready hook. JS input readiness can lag the first frame;
# it must never be used to attribute a draw to a screen.
replace("src/font.h","#endif // FONT_H","void te_ru_render_begin(void);\nvoid te_ru_render_end(const char *screen);\n\n#endif // FONT_H",1)
replace("src/font.c",'#include "sprite.h"','#include "sprite.h"\n#ifdef __EMSCRIPTEN__\n#include <emscripten.h>\n#endif',1)
p=root/"src/font.c";s=p.read_text()
a=s.index("void drawFontHv(SDL_Surface *surface,");b=s.index("\nvoid drawFontHvAligned",a)
part=s[a:b]
assert part.count("blit_sprite_hv(surface, x, y, font, sprite_id, hue, value);")==1
part=part.replace("blit_sprite_hv(surface, x, y, font, sprite_id, hue, value);","blit_sprite_hv(surface, x, y, font, sprite_id, hue, value);\n\t\t\t\tif (te_ru_render_active && sprite_id >= 151 && sprite_id < 184) ++te_ru_render_count;")
scope=r'''
/* Only count real blits between begin/end of one native menu frame. */
static bool te_ru_render_active;
static unsigned int te_ru_render_count;
void te_ru_render_begin(void)
{
    te_ru_render_count=0;
    te_ru_render_active=true;
}
void te_ru_render_end(const char *screen)
{
    unsigned int count=te_ru_render_count;
    te_ru_render_active=false;
    te_ru_render_count=0;
#ifdef __EMSCRIPTEN__
    if (count) EM_ASM({ if (Module['teRuDraw']) Module['teRuDraw'](UTF8ToString($0),$1); }, screen,count);
#endif
}
'''
p.write_text(s[:a]+scope+"\n"+part+s[b:])
for path,fn,label in [
    ("src/tyrian2.c","bool titleScreen(void)","title"),
    ("src/menus.c","bool gameplaySelect(void)","gameplay"),
    ("src/menus.c","bool episodeSelect(void)","episode"),
    ("src/menus.c","bool difficultySelect(void)","difficulty"),
    ("src/mainint.c","JE_boolean JE_inGameSetup(void)","setup"),
]:
    p=root/path;s=p.read_text()
    a=s.index(fn+"\n{");b=s.index("\n}\n",a)+3
    part=s[a:b]
    start="\n\t\tsetFrameCount(1);\n"
    end="\n\t\tJE_showVGA();\n\t\tJE_mouseReplace();\n"
    assert part.count(start)==1 and part.count(end)==1,(fn,part.count(start),part.count(end))
    part=part.replace(start,start+"\t\tte_ru_render_begin();\n").replace(end,end+'\t\tte_ru_render_end("'+label+'");\n')
    p.write_text(s[:a]+part+s[b:])
for name in ["font.c","font.h","fonthand.c","fonthand.h","helptext.c","helptext.h","sprite.c","sprite.h"]:
    p=root/"src"/name
    p.write_text("/* Modified by CLASSIC, 2026-12-12. Native Cyrillic pixel glyphs and local UI label adaptation. */\n"+p.read_text())
