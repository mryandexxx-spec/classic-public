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
# Lowercase letters use only previously unmapped CP437 positions.
te_ru_glyphs.update({"а":"0 0 14 1 15 17 15","б":"6 8 16 30 17 17 14","в":"0 0 30 17 30 17 30","г":"0 0 31 16 16 16 16","д":"0 0 14 10 10 31 17","е":"0 0 14 17 31 16 14","ж":"0 0 21 21 14 21 21","з":"0 0 30 1 14 1 30","и":"0 0 17 19 21 25 17","й":"10 4 17 19 21 25 17","к":"0 0 18 20 24 20 18","л":"0 0 7 9 9 9 17","м":"0 0 17 27 21 17 17","н":"0 0 17 17 31 17 17","о":"0 0 14 17 17 17 14","п":"0 0 31 17 17 17 17","р":"0 0 30 17 30 16 16","с":"0 0 15 16 16 16 15","т":"0 0 31 4 4 4 4","у":"0 0 17 17 15 1 14","ф":"4 4 14 21 14 4 4","х":"0 0 17 10 4 10 17","ц":"0 0 18 18 18 31 1","ч":"0 0 17 17 15 1 1","ш":"0 0 21 21 21 21 31","щ":"0 0 21 21 21 31 1","ъ":"0 0 24 8 14 9 14","ы":"0 0 17 17 29 21 29","ь":"0 0 16 16 30 17 30","э":"0 0 30 1 15 1 30","ю":"0 0 18 21 29 21 18","я":"0 0 15 17 15 5 9","ё":"10 0 14 17 31 16 14"})
te_ru_alphabet+="абвгдежзийклмнопрстуфхцчшщъыьэюяё"
te_ru_codes=list(range(192,225))+list(range(169,192))+list(range(225,235))
assert len(te_ru_codes)==len(set(te_ru_codes))==len(te_ru_alphabet)==66
# These punctuation characters were unmapped in all original font tables.
# Needed by the actual local corpus. Original-language mode is unchanged.
te_ru_glyphs.update({"<":"1 2 4 8 4 2 1",">":"16 8 4 2 4 8 16","@":"14 17 23 21 23 16 14"})
te_ru_alphabet+="<>@"
te_ru_codes.extend(map(ord,"<>@"))
assert len(te_ru_codes)==len(set(te_ru_codes))==len(te_ru_alphabet)==69
te_ru_alias.update(dict(zip("аерсухо","aepcyxo")))
def te_ru_c_literal(s):
    # Three-digit C octal escape avoids hex-escape continuation ambiguity.
    return '"'+ "".join("\\%03o"%te_ru_codes[te_ru_alphabet.index(c)] if c in te_ru_alphabet else c for c in s)+'"'
te_ru_rows=[]
for c in te_ru_alphabet:
    row=[int(v) for v in te_ru_glyphs[c].split()]
    assert len(row)==7 and all(0<=v<=31 for v in row) and any(row)
    te_ru_rows.append("{"+",".join(map(str,row))+"}")
te_ru_aliases=",".join("'"+te_ru_alias[c]+"'" if c in te_ru_alias else "0" for c in te_ru_alphabet)

replace("src/fonthand.h","extern const Sint8 fontMap[256];","extern Sint16 fontMap[256];",1)
replace("src/fonthand.c","const Sint8 fontMap[256]","Sint16 fontMap[256]",1)
replace("src/sprite.h","#define SPRITES_PER_TABLE_MAX  151","#define SPRITES_PER_TABLE_MAX  220",1)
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

# E1.3: explicitly mapped functional fields, based on their native action
# enums and actual display call sites. Do not alter item names, level names,
# narrative strings, save-slot names, or configuration serialization.
te_ru_fields = {}
def te_ru_row(table,labels,capacity):
    for i,label in enumerate(labels):
        if label is not None:
            te_ru_fields[f"{table}[{i}]"]=(label,capacity)
te_ru_row("menuInt[1]",["АНГАР","КУБЫ","О КОРАБЛЕ","УЛУЧШЕНИЯ","НАСТРОЙКИ","СЛЕД. УРОВЕНЬ","ВЫХОД"],18)
te_ru_row("menuInt[2]",["УЛУЧШЕНИЯ","КОРПУС","ПЕРЕДНЕЕ","ЗАДНЕЕ","ЩИТ","ГЕНЕРАТОР","ЛЕВЫЙ МОДУЛЬ","ПРАВЫЙ МОДУЛЬ","НАЗАД"],18)
te_ru_row("menuInt[3]",["НАСТРОЙКИ","ЗАГРУЗИТЬ","СОХРАНИТЬ","МУЗЫКА","ЗВУКИ","ГЕЙМПАД","КЛАВИАТУРА","НАЗАД"],18)
te_ru_row("menuInt[6]",["КЛАВИАТУРА","ВВЕРХ","ВНИЗ","ВЛЕВО","ВПРАВО","ОГОНЬ","СМЕНА ОГНЯ","ЛЕВ. МОДУЛЬ","ПРАВ. МОДУЛЬ","СБРОС","НАЗАД"],18)
te_ru_row("menuInt[10]",["АРКАДА","ДАЛЬШЕ","ИГРОК 1","ИГРОК 2","НАСТРОЙКИ","ВЫХОД"],18)
te_ru_row("menuInt[11]",["АРКАДА","ДАЛЬШЕ","НАСТРОЙКИ","ВЫХОД"],18)
te_ru_row("menuInt[12]",["НАСТРОЙКИ","ГЕЙМПАД","КЛАВИАТУРА","МУЗЫКА","ЗВУКИ","НАЗАД"],18)
te_ru_row("menuInt[14]",["СУПЕР TYRIAN","ДАЛЬШЕ","О КОРАБЛЕ","НАСТРОЙКИ","ВЫХОД"],18)
te_ru_row("detailLevel",["386","486","ДЕТАЛИ","PENTIUM","VGA","МАКСИМУМ"],13)
te_ru_row("gameSpeedText",["ОЧЕНЬ МЕДЛ.","МЕДЛЕННЕЕ","МЕДЛЕННО","НОРМАЛЬНО","БЫСТРО"],13)
te_ru_row("inputDevices",["КЛАВИАТУРА","МЫШЬ","ГЕЙМПАД"],13)
for i,label in {
    2:"ПУСТО",3:"КУБЫ",4:"НАЖМИТЕ OK",5:"НАЗАД",7:"ВСТАВЬТЕ МОНЕТУ",
    9:"ДА",10:"НЕТ",11:"ПРОЧИТАНО",12:"НАЗАД",13:"ГОТОВО",14:"НЕТ",
    20:"УДАЧИ!",21:"ИГРА ОКОНЧЕНА",22:"ПАУЗА",24:"СТРАНИЦА",25:"СТР.",
    26:"ПРОЙДЕН",27:"КРЕДИТЫ:",28:"ВЫЙТИ ИЗ ИГРЫ?",30:"ВОЗВРАТ В ГЛАВНОЕ МЕНЮ.",33:"В МЕНЮ",
    37:"ОЧКИ:",38:"ЗАГРУЗИТЬ ИГРУ",39:"ЗАГРУЗИТЬ (2 ИГРОКА)",
    44:"ПЕРЕДНЕЕ УСИЛЕНО",45:"ЗАДНЕЕ УСИЛЕНО",
    50:"РЕКОРДЫ",59:"БОНУСНЫЙ УРОВЕНЬ",61:"ВЫХОД ИЗ",63:"ВЗЯТО:",66:"ВРЕМЯ"
}.items():
    te_ru_fields[f"miscText[{i}]"]=(label,42)
# Context-specific short explanations; the original help/story files remain
# unchanged. Only indices backed by the pinned menuHelp action table.
for i,label in {
    0:"ЧИТАТЬ КУБЫ",33:"ОПИСАНИЕ КОРАБЛЯ",1:"МЕНЯТЬ СНАРЯЖЕНИЕ",
    2:"НАСТРОЙКИ ИГРЫ",3:"ВЫБРАТЬ УРОВЕНЬ",4:"ВЫЙТИ ИЗ ИГРЫ",
    5:"ВЫБРАТЬ КОРПУС",6:"ПЕРЕДНЕЕ ОРУЖИЕ",7:"ЗАДНЕЕ ОРУЖИЕ",
    8:"ВЫБРАТЬ ЩИТ",9:"ВЫБРАТЬ ГЕНЕРАТОР",10:"ВЫБРАТЬ МОДУЛЬ",11:"НАЗАД",
    12:"ЗАГРУЗИТЬ ИГРУ",13:"СОХРАНИТЬ ИГРУ",14:"РЕГУЛИРОВАТЬ ГРОМКОСТЬ",
    15:"НАСТРОИТЬ ГЕЙМПАД",16:"НАСТРОИТЬ КЛАВИШИ",
    17:"ВЫБРАТЬ УРОВЕНЬ",18:"ВЫБРАТЬ ПРЕДМЕТ",19:"НАЗНАЧИТЬ КЛАВИШУ",20:"ВЫБРАТЬ СОХРАНЕНИЕ",21:"ВЫБРАТЬ КУБ",22:"ЧИТАТЬ КУБ",
    23:"СТРЕЛКИ: УРОВЕНЬ ОРУЖИЯ",24:"СБРОСИТЬ КЛАВИШИ",
    25:"ПРОДОЛЖИТЬ ИГРУ",26:"ВЫЙТИ ИЗ ИГРЫ",27:"ДЕТАЛИ ГРАФИКИ",28:"СКОРОСТЬ ИГРЫ"
}.items():
    te_ru_fields[f"mainMenuHelp[{i}]"]=(label,66)
for dst,(label,capacity) in te_ru_fields.items():
    assert len(label)<capacity,(dst,label,capacity)
    # C compile-time size check protects native fixed-length arrays.
    literal=te_ru_c_literal(label)
    te_ru_locale+=f'    _Static_assert(sizeof {literal} <= sizeof {dst}, "localized label capacity");\n'
    te_ru_locale+=f"    SDL_strlcpy({dst}, {literal}, sizeof {dst});\n"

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
    static const Uint8 bits[69][7] = {ROWS};
    static const Uint8 codes[69] = {CODES};
    static const unsigned char latin[69] = {ALIASES};
    if (table > TINY_FONT || !te_ru_enabled()) return;
    if (sprite_table[table].count > 151 || !sprite_exists(table, 0)) abort();
    const Sprite *ref = sprite(table, 0); /* native A metrics, no pixel copying */
    /* Measure actual native capital ink, not assumed bitmap height.
     * Decode the same sprite format through the stock renderer. */
    Uint8 reference[64*64];
    SDL_Surface *probe=SDL_CreateRGBSurfaceFrom(reference,64,64,8,64,0,0,0,0);
    if (!probe || !ref->width || ref->width>30) abort();
    SDL_memset(reference,255,sizeof reference);
    blit_sprite(probe,0,0,table,0);
    unsigned int top=64,bottom=0;
    for (unsigned int y=0;y<64;++y) for (unsigned int x=0;x<ref->width;++x)
        if (reference[y*64+x]!=255) { top=MIN(top,y); bottom=MAX(bottom,y+1); }
    if (top>=bottom || bottom>30) abort();
    const unsigned int h=bottom, cap=bottom-top;
    const unsigned int w=MAX(5,ref->width);
    Uint8 shade[64];
    for (unsigned int y=top;y<bottom;++y) {
        unsigned int sum=0,count=0;
        for (unsigned int x=0;x<ref->width;++x)
            if (reference[y*64+x]!=255) { sum+=reference[y*64+x]&15; ++count; }
        shade[y]=count?(Uint8)(sum/count):12;
    }
    for (unsigned int i = 0; i < 69; ++i) {
        if (latin[i] && fontMap[latin[i]] >= 0 && sprite_exists(table, fontMap[latin[i]])) {
            fontMap[codes[i]] = fontMap[latin[i]];
            continue;
        }
        /* Map to identical reserved indices across all three font tables.
         * Aliases must not vary with table, so populate the reserved slot
         * for every letter below instead of changing shared mappings. */
    }
    for (unsigned int i = 0; i < 69; ++i) {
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
                unsigned int by=y>=top?(cap>1?(y-top)*6/(cap-1):3):0;
                unsigned int bx=MIN(4,((2*x+1)*5)/(2*w));
                bool on = y>=top && (bits[i][by] & (16u>>bx)) != 0;
                /* Match native A row brightness and cap alignment. */
                g->data[y*w+x]=on ? shade[y] : 253;
            }
        }
        fontMap[codes[i]]=151+i;
    }
    sprite_table[table].count=220;
    /* Pixel-level regression: actual new sprites, actual native blitters.
     * Every ink pixel stays in the requested hue for all exercised values;
     * transparency remains untouched. Detect overflow even if text draws. */
    Uint8 mask[64*64];
    const int brightness[]={-10,-5,-3,0,1,2,3,4,5,8,12};
    for (unsigned int i=0;i<69;++i) {
        SDL_memset(reference,255,sizeof reference);
        blit_sprite(probe,0,0,table,151+i);
        SDL_memcpy(mask,reference,sizeof mask);
        unsigned int ink=0;
        for (unsigned int p=0;p<sizeof mask;++p) if(mask[p]!=255) ++ink;
        if(!ink) abort();
        for (unsigned int b=0;b<COUNTOF(brightness);++b) {
            SDL_memset(reference,255,sizeof reference);
            blit_sprite_hv_unsafe(probe,0,0,table,151+i,12,brightness[b]);
            for (unsigned int p=0;p<sizeof mask;++p) {
                if (mask[p]==255) { if(reference[p]!=255) abort(); }
                else {
                    int v=(mask[p]&15)+brightness[b];
                    Uint8 expected=192 | (Uint8)MAX(0,MIN(15,v));
                    if(reference[p]!=expected) abort();
                }
            }
        }
    }
    SDL_FreeSurface(probe);
#ifdef __EMSCRIPTEN__
    EM_ASM({ if (Module['teRuFont']) Module['teRuFont']($0,66); if (Module['teRuRaster']) Module['teRuRaster']($0,69,$1); }, table,(int)COUNTOF(brightness));
#endif
}
'''.replace("ROWS",",".join(te_ru_rows)).replace("ALIASES",te_ru_aliases).replace("CODES",",".join(map(str,te_ru_codes)))
# Shared mappings must point to the same reserved slot in every font table.
# Latin lookalikes are copied only in local memory, never packaged.
start=te_ru_sprites.index("    for (unsigned int i = 0; i < 69; ++i) {")
end=te_ru_sprites.index("    for (unsigned int i = 0; i < 69; ++i) {",start+1)
te_ru_sprites=te_ru_sprites[:start]+te_ru_sprites[end:]
replace("src/sprite.c","#include <stdlib.h>","#include <stdlib.h>\n#include \"fonthand.h\"\n#include \"helptext.h\"\n#ifdef __EMSCRIPTEN__\n#include <emscripten.h>\n#endif",1)
replace("src/sprite.c","void load_sprites(unsigned int table, FILE *f)\n{",te_ru_sprites+"\nvoid load_sprites(unsigned int table, FILE *f)\n{",1)
replace("src/sprite.c","assert(sprite_table[table].count <= SPRITES_PER_TABLE_MAX);","assert(sprite_table[table].count <= 151);\n\tif (sprite_table[table].count > 151) abort();",1)
replace("src/sprite.c","\t\tfread_u8_die(cur_sprite->data, cur_sprite->size, f);\n\t}\n}","\t\tfread_u8_die(cur_sprite->data, cur_sprite->size, f);\n\t}\n\tte_ru_install(table);\n}",1)
# Record glyphs within the native menu render cycle, before the existing
# post-draw input-ready hook. JS input readiness can lag the first frame;
# it must never be used to attribute a draw to a screen.
replace("src/font.h","#endif // FONT_H","void te_ru_render_begin(void);\nvoid te_ru_render_end(const char *screen);\nvoid te_ru_render_glyph(int sprite_id);\n\n#endif // FONT_H",1)
replace("src/font.c",'#include "sprite.h"','#include "sprite.h"\n#ifdef __EMSCRIPTEN__\n#include <emscripten.h>\n#endif',1)
p=root/"src/font.c";s=p.read_text()
a=s.index("void drawFontHv(SDL_Surface *surface,");b=s.index("\nvoid drawFontHvAligned",a)
part=s[a:b]
assert part.count("blit_sprite_hv(surface, x, y, font, sprite_id, hue, value);")==1
part=part.replace("blit_sprite_hv(surface, x, y, font, sprite_id, hue, value);","blit_sprite_hv(surface, x, y, font, sprite_id, hue, value);\n\t\t\t\tte_ru_render_glyph(sprite_id);")
scope=r'''
/* Only count real blits between begin/end of one native menu frame. */
static bool te_ru_render_active;
static unsigned int te_ru_render_count;
void te_ru_render_glyph(int sprite_id)
{
    if (te_ru_render_active && sprite_id >= 151 && sprite_id < 220) ++te_ru_render_count;
}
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

import json

# E1.3 display-only translation of setupMenu labels. Keep native picker
# indices, scaling_mode_names and config file keys exactly as before.
te_ru_setup_pairs={
 "Setup":"НАСТРОЙКИ","Graphics":"ГРАФИКА","Sound":"ЗВУК",
 "Graphics...":"ГРАФИКА...","Sound...":"ЗВУК...","Jukebox":"МУЗЫКА","Done":"НАЗАД",
 "Display:":"ЭКРАН:","Scaler:":"ФИЛЬТР:","Scaling Mode:":"МАСШТАБ:",
 "Music Volume":"МУЗЫКА","Sound Volume":"ЭФФЕКТЫ",
 "Change the graphics settings.":"НАСТРОИТЬ ГРАФИКУ",
 "Change the sound settings.":"НАСТРОИТЬ ЗВУК",
 "Listen to the music of Tyrian.":"СЛУШАТЬ МУЗЫКУ",
 "Return to the main menu.":"В ГЛАВНОЕ МЕНЮ",
 "Change the display mode.":"ВЫБОР ЭКРАНА",
 "Change the pixel art scaling algorithm.":"ВЫБОР ФИЛЬТРА",
 "Change the scaling mode.":"ВЫБОР МАСШТАБА",
 "Return to the previous menu.":"НАЗАД",
 "Change volume with the left/right arrow keys.":"СТРЕЛКИ: ГРОМКОСТЬ",
 "Center":"ЦЕНТР","Integer":"ЦЕЛЫЙ","Fit 8:5":"8:5","Fit 4:3":"4:3",
}
te_ru_ui="static const char *te_ru_ui(const char *text)\n{\n    if (!te_ru_enabled()) return text;\n"
for original,label in te_ru_setup_pairs.items():
    te_ru_ui+=f"    if (strcmp(text, {json.dumps(original)}) == 0) return {te_ru_c_literal(label)};\n"
te_ru_ui+="    return text;\n}\n"
# json imported by patch-engine.py? use no extra module assumptions.
replace("src/opentyr.c","static size_t getDisplayPickerItemsCount(void)",te_ru_ui+"\nstatic size_t getDisplayPickerItemsCount(void)",1)
replace("src/opentyr.c","return scaling_mode_names[i];","return te_ru_ui(scaling_mode_names[i]);",1)
replace("src/opentyr.c","yMenuHeader, menu->header, FONT_LARGE","yMenuHeader, te_ru_ui(menu->header), FONT_LARGE",1)
replace("src/opentyr.c","const char *const name = menuItem->name;","const char *const name = te_ru_ui(menuItem->name);",1)
replace("src/opentyr.c","y, scaling_mode_names[scaling_mode], FONT_NORMAL","y, te_ru_ui(scaling_mode_names[scaling_mode]), FONT_NORMAL",1)
replace("src/opentyr.c","190, menuItems[*selectedMenuItemIndex].description, 15","190, te_ru_ui(menuItems[*selectedMenuItemIndex].description), 15",1)
p=root/"src/opentyr.c";s=p.read_text()
a=s.index("void setupMenu(void)\n{");b=s.index("\n}\n",a)+3;part=s[a:b]
begin="\n\t\tsetFrameCount(1);\n"
end="\n\t\tJE_showVGA();\n\t\tJE_mouseReplace();\n"
assert part.count(begin)==1 and part.count(end)==1
part=part.replace(begin,begin+"\t\tte_ru_render_begin();\n").replace(end,end+'\t\tte_ru_render_end(currentMenu == MENU_GRAPHICS ? "settings-graphics" : currentMenu == MENU_SOUND ? "settings-sound" : "settings");\n')
p.write_text(s[:a]+part+s[b:])
# Count native legacy sprite blits (shop, pop-ups, status text); never
# count the text-measurement path as drawing.
p=root/"src/fonthand.c";s=p.read_text()
if '#include "font.h"' not in s:s=s.replace('#include "fonthand.h"','#include "fonthand.h"\n#include "font.h"',1)
for fn in ["void JE_dString(","void JE_outText(","void JE_outTextModify(","void JE_outTextAdjust(","void JE_outTextAndDarken("]:
    a=s.index(fn);b=s.index("\n}\n",a)+3;part=s[a:b]
    import re
    part,count=re.subn(r"(?m)^(\t+)x \+= sprite\((?:font|TINY_FONT), sprite_id\)->width \+ 1;$",r"\1te_ru_render_glyph(sprite_id);\n\1x += sprite("+("TINY_FONT" if fn=="void JE_outText(" else "font")+r", sprite_id)->width + 1;",part)
    assert count==1,(fn,count)
    s=s[:a]+part+s[b:]
p.write_text(s)
# Native shop panels: no new menu actions; observe only the frame already
# being rendered and report its real screen. Use the existing input path.
p=root/"src/game_menu.c";s=p.read_text()
if '#include "font.h"' not in s:s=s.replace('#include "game_menu.h"','#include "game_menu.h"\n#include "font.h"',1)
p.write_text(s)
replace("src/game_menu.c",'snprintf(buf, sizeof buf, "Cost: %d", temp_cost);','snprintf(buf, sizeof buf, "%s %u", te_ru_enabled() ? '+te_ru_c_literal("ЦЕНА:")+' : "Cost:", temp_cost);',1)
replace("src/game_menu.c",'strcpy(menuInt[4][0], "Next Level");','SDL_strlcpy(menuInt[4][0], te_ru_enabled() ? '+te_ru_c_literal("СЛЕД. УРОВЕНЬ")+' : "Next Level", sizeof menuInt[4][0]);',1)
replace("src/game_menu.c",'snprintf(tempStr, sizeof(tempStr), "Custom Ship %d", temp - 90);','snprintf(tempStr, sizeof(tempStr), "%s %d", te_ru_enabled() ? '+te_ru_c_literal("СВОЙ КОРПУС")+' : "Custom Ship", temp - 90);',1)
p=root/"src/game_menu.c";s=p.read_text();a=s.index("void JE_itemScreen(void)\n{");b=s.index("\n}\n",a)+3;part=s[a:b]
begin="\t\tquit = false;\n\n\t\tJE_getShipInfo();"
end="\t\t\t\twaitUntilElapsed();\n\n\t\t\t\tif (curMenu == MENU_DATA_CUBE_SUB)"
assert part.count(begin)==1 and part.count(end)==1
part=part.replace(begin,"\t\tquit = false;\n\t\tif (!constantPlay) te_ru_render_begin();\n\n\t\tJE_getShipInfo();")
part=part.replace(end,'''
                te_ru_render_end(curMenu == MENU_FULL_GAME ? "hangar" :
                    curMenu == MENU_DATA_CUBES ? "cubes" :
                    curMenu == MENU_DATA_CUBE_SUB ? "cube-reader" :
                    curMenu == MENU_UPGRADES ? "upgrades" :
                    curMenu == MENU_UPGRADE_SUB ? "equipment" :
                    curMenu == MENU_OPTIONS ? "shop-options" :
                    curMenu == MENU_PLAY_NEXT_LEVEL ? "navigation" :
                    curMenu == MENU_KEYBOARD_CONFIG ? "keys" :
                    curMenu == MENU_LOAD_SAVE ? "shop-saves" : "shop");
'''+end)
p.write_text(s[:a]+part+s[b:])
# Translate functional game messages, not encrypted level event narratives.
replace("src/mainint.c","JE_outText(VGAScreenSeg, 20, 190, text, 0, 4);",'te_ru_render_begin();\n\tJE_outText(VGAScreenSeg, 20, 190, text, 0, 4);\n\tte_ru_render_end("message");',1)
p=root/"src/mainint.c";s=p.read_text()
a=s.index("void JE_pauseGame(void)\n{");b=s.index("\n}\n",a)+3;part=s[a:b]
start="\t\tJE_dString(VGAScreenSeg, 120, 90, miscText[22], FONT_SHAPES);"
end="\t\tJE_showVGA();"
assert part.count(start)==1
part=part.replace(start,"\t\tte_ru_render_begin();\n"+start,1)
a0=part.index(start);i=part.index(end,a0)+len(end)
part=part[:i]+'\n\t\tte_ru_render_end("pause");'+part[i:]
p.write_text(s[:a]+part+s[b:])
replace("src/mainint.c",'sprintf(tempStr, "%s %d%%", miscText[63-1], temp);','sprintf(tempStr, "%s %d%%", te_ru_enabled() ? '+te_ru_c_literal("УНИЧТОЖЕНО:")+' : miscText[63-1], temp);',1)
# All new translation data is code/functional terminology. No imported
# font, localization pack or modified original archive.
p=root/"src/opentyr.c"
p.write_text("/* Modified by CLASSIC, 2026-12-12. Native localized settings display and render evidence. */\n"+p.read_text())

# E1.3-R1: native legacy renderer has intentional unchecked luminance for
# original sprites. Newly reserved Cyrillic glyphs must never wrap into a
# different hue (the owner's screenshots show missing/dark upper strokes).
p=root/"src/sprite.c";s=p.read_text()
a=s.index("void blit_sprite_hv_unsafe(");b=s.index("\n}\n",a)+3;part=s[a:b]
anchor="*pixels = hue | ((*data & 0x0f) + value);"
assert part.count(anchor)==1
part=part.replace(anchor,'''{
                int luminance=(*data & 0x0f)+value;
                if (table<=TINY_FONT && index>=151 && index<220)
                    luminance=MAX(0,MIN(15,luminance));
                *pixels=hue | luminance;
            }''')
p.write_text(s[:a]+part+s[b:])
# Bound text by actual pixel width (not character count). For long item
# labels retain their real identifiers and full original name in data.
te_ru_fit=r'''
static void te_ru_fit(char *text, unsigned int font, int width)
{
    size_t original=strlen(text),n=original;
    if (JE_textWidth(text,font)<=width) return;
    while(n>0) {
        text[--n]='\0';
        if (original-n>=3 && JE_textWidth(text,font)+JE_textWidth("...",font)<=width) {
            memcpy(text+n,"...",4);
            return;
        }
    }
}
'''
replace("src/game_menu.c","void JE_itemScreen(void)\n{",te_ru_fit+"\nvoid JE_itemScreen(void)\n{",1)
replace("src/game_menu.c","190 + i * 18 + 2, 37 + 1","(te_ru_enabled()?202:190) + i * 18 + 2, 37 + 1",1)
replace("src/game_menu.c","190 + i * 18, 37, OPTION_SHAPES, 34","(te_ru_enabled()?202:190) + i * 18, 37, OPTION_SHAPES, 34",1)
replace("src/game_menu.c","blit_sprite2(VGAScreen, 298, tempY+2, shopSpriteSheet, 247);","blit_sprite2(VGAScreen, 298, tempY+(te_ru_enabled()?10:2), shopSpriteSheet, 247);",1)
replace("src/game_menu.c","JE_textShade(VGAScreen, 185, tempY, tempStr, temp2 / 16, temp2 % 16 - 8 - afford_shade, DARKEN);","if (te_ru_enabled()) te_ru_fit(tempStr,TINY_FONT,125);\n\t\t\t\tJE_textShade(VGAScreen, 185, tempY, tempStr, temp2 / 16, temp2 % 16 - 8 - afford_shade, DARKEN);",1)
replace("src/game_menu.c","JE_textShade(VGAScreen, 10, 187, tempStr, 14, 1, DARKEN);","if (te_ru_enabled()) te_ru_fit(tempStr,TINY_FONT,300);\n\tJE_textShade(VGAScreen, 10, 187, tempStr, 14, 1, DARKEN);",1)
# Shop hint and exit dialog title should use the existing native palette,
# with a legible hue for the Russian confirmation question.
replace("src/game_menu.c","JE_textShade(VGAScreen, 70, 66, miscText[28], 0, 5, FULL_SHADE);","JE_textShade(VGAScreen, 70, 66, miscText[28], te_ru_enabled()?12:0, te_ru_enabled()?2:5, FULL_SHADE);",1)
p=root/"src/game_menu.c";s=p.read_text()
a=s.index("JE_boolean JE_quitRequest(bool default_to_quit)\n{");b=s.index("\n}\n",a)+3;part=s[a:b]
anchor="\t\t\tblit_sprite(VGAScreen, 50, 50, OPTION_SHAPES, 35);"
assert part.count(anchor)==1
part=part.replace(anchor,"\t\t\tte_ru_render_begin();\n"+anchor)
anchor="\t\t\tJE_mouseReplace();"
assert part.count(anchor)==1
part=part.replace(anchor,anchor+'\n\t\t\tte_ru_render_end("quit-dialog");')
s=s[:a]+part+s[b:]
# On the ship information screen show original engine facts in Russian,
# rather than distributing a translation of the original flavor narrative.
a=s.index("void JE_drawShipSpecs(");b=s.index("\n}\n",a)+3;part=s[a:b]
old='JE_helpBox(screen, 100, 20, shipInfo[player[0].items.ship-1][0], 40, 9, 12, 1, FULL_SHADE);\n\tJE_helpBox(screen, 100, 100, shipInfo[player[0].items.ship-1][1], 40, 9, 12, 1, FULL_SHADE);'
assert part.count(old)==1
part=part.replace(old,'''if (te_ru_enabled()) {
        char stats[64];
        const unsigned int id=player[0].items.ship;
        JE_outText(screen,100,20,'''+te_ru_c_literal("ПАРАМЕТРЫ КОРПУСА")+''',12,2);
        if (id>0 && id<COUNTOF(ships)) {
            snprintf(stats,sizeof stats,"%s %u",'''+te_ru_c_literal("БРОНЯ:")+''',(unsigned int)ships[id].dmg);
            JE_outText(screen,100,40,stats,12,2);
            snprintf(stats,sizeof stats,"%s %u",'''+te_ru_c_literal("ЦЕНА:")+''',(unsigned int)ships[id].cost);
            JE_outText(screen,100,56,stats,12,2);
        } else {
            JE_outText(screen,100,40,'''+te_ru_c_literal("НЕТ ДАННЫХ")+''',12,2);
        }
    } else {
        '''+old+'''
    }''')
s=s[:a]+part+s[b:]
a=s.index("void JE_doShipSpecs(void)\n{");b=s.index("\n}\n",a)+3;part=s[a:b]
anchor="\tJE_drawShipSpecs(game_screen, VGAScreen2);"
assert part.count(anchor)==1
part=part.replace(anchor,"\tte_ru_render_begin();\n"+anchor)
anchor="\tJE_scaleInPicture(VGAScreen, game_screen);"
assert part.count(anchor)==1
part=part.replace(anchor,anchor+'\n\tte_ru_render_end("ship-info");')
p.write_text(s[:a]+part+s[b:])


# E-L10N: native text replacement from one separately supplied local pack.
# No story, original resource or third-party translation bytes in the build.
te_l10n_bridge=r'''
bool te_l10n_apply(char *text, size_t capacity, const char *kind)
{
    if (!te_ru_enabled() || !text || !text[0] || capacity<2) return false;
#ifdef __EMSCRIPTEN__
    size_t n=strnlen(text,capacity);
    if(n>=capacity) return false;
    return EM_ASM_INT({
        if (!Module['teTranslate']) return 0;
        var translated=Module['teTranslate'](UTF8ToString($0),HEAPU8.slice($1,$1+$2),$3);
        if (!(translated instanceof Uint8Array)||!translated.length||translated.length>=$3||translated.includes(0)) return 0;
        HEAPU8.set(translated,$1); HEAPU8[$1+translated.length]=0; return 1;
    },kind,text,n,capacity)!=0;
#else
    return false;
#endif
}
const char *te_l10n_display(const char *text, const char *kind)
{
    static char buffer[4][256];
    static unsigned int slot;
    char *out=buffer[(slot++)%4];
    if (!text || strlen(text)>=sizeof buffer[0] || !te_ru_enabled()) return text;
    SDL_strlcpy(out,text,sizeof buffer[0]);
    size_t cap=strcmp(kind,"item")==0 ? 31 : strcmp(kind,"level")==0 ? 10 : sizeof buffer[0];
    if(strlen(out)<cap) te_l10n_apply(out,cap,kind);
    return out;
}
static bool te_l10n_has_cyrillic(const char *text)
{
    for (;*text;++text) {
        unsigned char c=(unsigned char)*text;
        if(c>=169 && c<=234) return true;
    }
    return false;
}
static void te_l10n_read(char *text,size_t size,FILE *f)
{
    read_encrypted_pascal_string(text,size,f);
    te_l10n_apply(text,size,"hdt");
}
'''
replace("src/helptext.h","bool te_ru_enabled(void);","bool te_ru_enabled(void);\nbool te_l10n_apply(char *text,size_t capacity,const char *kind);\nconst char *te_l10n_display(const char *text,const char *kind);",1)
replace("src/helptext.c","static void te_ru_labels(void)\n{",te_l10n_bridge+"\nstatic void te_ru_labels(void)\n{",1)
p=root/"src/helptext.c";s=p.read_text()
a=s.index("void JE_loadHelpText(void)\n{");b=s.index("\n}\n",a)+3;part=s[a:b]
assert part.count("read_encrypted_pascal_string(")==34,part.count("read_encrypted_pascal_string(")
part=part.replace("read_encrypted_pascal_string(","te_l10n_read(")
# specialName contains actual secret keyboard sequences, not display labels.
anchor="te_l10n_read(specialName[i], sizeof(specialName[i]), f);"
assert part.count(anchor)==1
part=part.replace(anchor,"read_encrypted_pascal_string(specialName[i], sizeof(specialName[i]), f);")
s=s[:a]+part+s[b:]
a=s.index("static void te_ru_labels(void)\n{");b=s.index("\n}\n",a)+3;part=s[a:b]
import re
part,count=re.subn(r"(?m)^    SDL_strlcpy\(([^,]+), (.+), sizeof ([^)]+)\);$",r"    if (!te_l10n_has_cyrillic(\1)) SDL_strlcpy(\1, \2, sizeof \3);",part)
assert count>40,count
p.write_text(s[:a]+part+s[b:])
# Cubes: translate title/header/body only after framing records have been read.
# Keep original dimensions and reject overflow rather than dropping a story.
replace("src/game_menu.c","read_encrypted_pascal_string(cube[cube_slot].title, sizeof(cube[cube_slot].title), f);","read_encrypted_pascal_string(cube[cube_slot].title, sizeof(cube[cube_slot].title), f);\n\tte_l10n_apply(cube[cube_slot].title,sizeof(cube[cube_slot].title),\"cube\");",1)
replace("src/game_menu.c","read_encrypted_pascal_string(cube[cube_slot].header, sizeof(cube[cube_slot].header), f);","read_encrypted_pascal_string(cube[cube_slot].header, sizeof(cube[cube_slot].header), f);\n\tte_l10n_apply(cube[cube_slot].header,sizeof(cube[cube_slot].header),\"cube\");",1)
replace("src/game_menu.c","\t\tif (buf[0] == '*')\n\t\t\tbreak;\n\n\t\t// new paragraph","\t\tif (buf[0] == '*')\n\t\t\tbreak;\n\t\tif (buf[0]) te_l10n_apply(buf,sizeof buf,\"cube\");\n\n\t\t// new paragraph",1)
# Long native cube text: bounded 240-line capacity, no skipped word due to
# width. Keep the existing scrolling protocol and original marker semantics.
replace("src/game_menu.c","char text[90][36];","char text[240][36];",1)
p=root/"src/game_menu.c";s=p.read_text()
a=s.index("bool load_cube(int cube_slot, int cube_index)\n{");b=s.index("\n}\n",a)+3;part=s[a:b]
# The original path remains available as a lossless fallback if translated
# text does not fit the expanded cube buffer or contains an oversized title.
part=part.replace("FILE *f = dir_fopen_die(data_dir(), cube_file, \"rb\");",'''const int original_index=cube_index;
    const bool localize=te_ru_enabled()&&!te_cube_fallback;
    cube[cube_slot].last_line=0;
    memset(cube[cube_slot].text,0,sizeof cube[cube_slot].text);
    FILE *f = dir_fopen_die(data_dir(), cube_file, "rb");''',1)
part=part.replace('te_l10n_apply(cube[cube_slot].title,sizeof(cube[cube_slot].title),"cube");','if(localize) te_l10n_apply(cube[cube_slot].title,sizeof(cube[cube_slot].title),"cube");')
part=part.replace('te_l10n_apply(cube[cube_slot].header,sizeof(cube[cube_slot].header),"cube");','if(localize) te_l10n_apply(cube[cube_slot].header,sizeof(cube[cube_slot].header),"cube");')
part=part.replace('if (buf[0]) te_l10n_apply(buf,sizeof buf,"cube");','if (localize && buf[0]) te_l10n_apply(buf,sizeof buf,"cube");')
anchor="\t\tuint word_start = 0;"
assert part.count(anchor)==1
part=part.replace(anchor,r'''        if (localize) {
            /* Preserve words where they fit; split a long word by glyph width.
             * The line count and native scrollbar share the same bounds. */
            const char *word=buf;
            while(*word) {
                while(*word==' ') ++word;
                if(!*word) break;
                size_t len=strcspn(word," ");
                while(len) {
                    if(line>=COUNTOF(cube->text)) goto local_overflow;
                    char chunk[36];
                    size_t fit=0;
                    while(fit<len && fit<cube_line_chars) {
                        chunk[fit]=word[fit];chunk[fit+1]='\0';
                        if(JE_textWidth(chunk,TINY_FONT)>cube_line_width)break;
                        ++fit;
                    }
                    if(!fit) goto local_overflow;
                    chunk[fit]='\0';
                    unsigned int w=JE_textWidth(chunk,TINY_FONT);
                    unsigned int space=line_chars?1:0;
                    if(line_chars+space+fit>cube_line_chars || line_width+space*6+w>cube_line_width) {
                        ++line;line_chars=line_width=0;continue;
                    }
                    if(space)strcat(cube[cube_slot].text[line]," ");
                    strcat(cube[cube_slot].text[line],chunk);
                    line_chars+=space+fit;line_width+=space*6+w;
                    cube[cube_slot].last_line=line+1;
                    word+=fit;len-=fit;
                    if(len){++line;line_chars=line_width=0;}
                }
            }
            continue;
        }

'''+anchor,1)
part=part.replace("\treturn true;\n}",r'''    return true;
local_overflow:
    fclose(f);
#ifdef __EMSCRIPTEN__
    EM_ASM({if(Module['teL10nReject'])Module['teL10nReject']("cube-overflow");});
#endif
    te_cube_fallback=true;
    bool ok=load_cube(cube_slot,original_index);
    te_cube_fallback=false;
    return ok;
}''',1)
p.write_text(s[:a]+"static bool te_cube_fallback;\n"+part+s[b:])
# Mission/story lines: only display copies, not the command buffer. The
# original glow routine has a 60-character limit; width also checked.
p=root/"src/tyrian2.c";s=p.read_text()
anchor="strcpy(levelWarningText[levelWarningLines], s);"
assert s.count(anchor)==2
s=s.replace(anchor,r'''if (s[0]!='#') {
                    char translated[sizeof(*levelWarningText)];
                    SDL_strlcpy(translated,s,sizeof translated);
                    te_l10n_apply(translated,sizeof translated,"story");
                    if (JE_textWidth(translated,TINY_FONT)>300) {
                        SDL_strlcpy(translated,s,sizeof translated);
#ifdef __EMSCRIPTEN__
                        EM_ASM({if(Module['teL10nReject'])Module['teL10nReject']("story-width");});
#endif
                    }
                    SDL_strlcpy(levelWarningText[levelWarningLines],translated,sizeof(*levelWarningText));
                } else levelWarningText[levelWarningLines][0]='\0';''')
s=s.replace("twoPlayerMode ? 76 : 118, levelName, 12, 4","twoPlayerMode ? 76 : 118, te_l10n_display(levelName,\"level\"), 12, 4")
p.write_text(s)
# Native item/level display labels, never write localized names to a save.
p=root/"src/game_menu.c";s=p.read_text()
for table in ["ships","weaponPort","shields","powerSys","options"]:
    anchor=f"strcpy(tempStr, {table}[temp].name);"
    assert s.count(anchor)==2,(table,s.count(anchor))
    s=s.replace(anchor,f'SDL_strlcpy(tempStr, te_l10n_display({table}[temp].name,"item"), sizeof tempStr);')
s=s.replace("strcpy(tempStr, saveFiles[x-2].levelName);",'SDL_strlcpy(tempStr,te_l10n_display(saveFiles[x-2].levelName,"level"),sizeof tempStr);')
s=s.replace("weaponPort[player[0].items.weapon[FRONT_WEAPON].id].name, 22, 7","te_l10n_display(weaponPort[player[0].items.weapon[FRONT_WEAPON].id].name,\"item\"), 22, 7")
s=s.replace("special[player[0].items.special].name, 22, 7","te_l10n_display(special[player[0].items.special].name,\"item\"), 22, 7")
# Restore both original ship paragraphs, with pixel-width wrapping and a
# separate stats area. The drawing is native, after ship compositing.
a=s.index("void JE_drawShipSpecs(");b=s.index("\n}\n",a)+3;part=s[a:b]
a0=part.index("\tif (te_ru_enabled()) {\n        char stats[64];")
b0=part.index("\n\tJE_outText(screen, JE_fontCenter(miscText[4]",a0)
part=part[:a0]+'''    if (!te_ru_enabled()) {
        JE_helpBox(screen,100,20,shipInfo[player[0].items.ship-1][0],40,9,12,1,FULL_SHADE);
        JE_helpBox(screen,100,100,shipInfo[player[0].items.ship-1][1],40,9,12,1,FULL_SHADE);
    }
'''+part[b0:]
part=part.replace("ships[player[0].items.ship].name, 12, 3",'te_l10n_display(ships[player[0].items.ship].name,"item"), 12, 3',1)
part=part[:-2]+'''
    if (te_ru_enabled()) te_ship_description(screen);
}
'''
ship_helpers=r'''
static unsigned int te_ship_page,te_ship_pages=1;
static void te_ship_description(SDL_Surface *screen)
{
    const unsigned int id=player[0].items.ship;
    const unsigned int per_page=17;
    unsigned int lines=0,paragraphs=0,drawn=0,localized=0;
    fill_rectangle_xy(screen,102,17,316,185,0);
    if (id>0 && id<=HELPTEXT_SHIPINFO_COUNT) {
        for (unsigned int paragraph=0;paragraph<2;++paragraph) {
            const char *text=shipInfo[id-1][paragraph];
            if (!*text) continue;
            ++paragraphs;
            for(const unsigned char *p=(const unsigned char *)text;*p;++p) if(*p>=169&&*p<=234){++localized;break;}
            if(lines) ++lines;
            while(*text) {
                while(*text==' ')++text;
                if(!*text)break;
                char row[256];
                size_t n=0,last_space=0;
                for(;text[n] && n<sizeof row-1;++n) {
                    row[n]=text[n];row[n+1]='\0';
                    if(JE_textWidth(row,TINY_FONT)>207) break;
                    if(text[n]==' ')last_space=n+1;
                }
                size_t consumed=n;
                if(text[n] && last_space) consumed=last_space;
                if(!consumed) consumed=1;
                memcpy(row,text,consumed);row[consumed]='\0';
                if(lines/per_page==te_ship_page) {
                    JE_outText(screen,106,22+(lines%per_page)*9,row,12,2);
                    ++drawn;
                }
                ++lines;text+=consumed;
            }
        }
    }
    te_ship_pages=MAX(1,(lines+per_page-1)/per_page);
    fill_rectangle_xy(screen,4,147,100,184,0);
    char stat[64];
    if (id>0 && id<COUNTOF(ships)) {
        snprintf(stat,sizeof stat,"%s %u",ARMOR,(unsigned int)ships[id].dmg);
        JE_outText(screen,7,150,stat,12,2);
        snprintf(stat,sizeof stat,"%s %u",PRICE,(unsigned int)ships[id].cost);
        JE_outText(screen,7,166,stat,12,2);
    }
    if(te_ship_pages>1) {
        snprintf(stat,sizeof stat,"%u/%u",te_ship_page+1,te_ship_pages);
        JE_outText(screen,270,190,stat,12,2);
    }
#ifdef __EMSCRIPTEN__
    EM_ASM({if(Module['teShipDescription'])Module['teShipDescription']($0,$1,$2,$3,$4,$5);},
        paragraphs,lines,te_ship_pages,drawn,id>0&&id<COUNTOF(ships),localized);
#endif
}
'''.replace("ARMOR",te_ru_c_literal("БРОНЯ:")).replace("PRICE",te_ru_c_literal("ЦЕНА:"))
s=s[:a]+part+s[b:]
a=s.index("void JE_doShipSpecs(void)\n{");b=s.index("\n}\n",a)+3;part=s[a:b]
part=part.replace("\tte_ru_render_begin();","\tte_ship_page=0;\n\tte_ship_pages=1;\n\tte_ru_render_begin();",1)
anchor="\twaitUntilGetInput();"
assert part.count(anchor)==1
part=part.replace(anchor,'''    for (;;) {
        waitUntilHasInput(INPUT_NO_MOTION);
        KeyboardInput key;
        if (keyboardGetInput(&key)) {
            if (key.scancode==SDL_SCANCODE_ESCAPE) break;
        } else mouseGetInput(INPUT_NO_MOTION,NULL);
        if (!te_ru_enabled() || te_ship_page+1>=te_ship_pages) break;
        ++te_ship_page;
        te_ru_render_begin();
        JE_drawShipSpecs(game_screen,VGAScreen2);
        JE_loadPic(VGAScreen2,1,false);
        SDL_BlitSurface(game_screen,NULL,VGAScreen,NULL);
        JE_showVGA();
        te_ru_render_end("ship-info");
    }''')
p.write_text(s[:a]+ship_helpers+"\n"+part+s[b:])
# Remaining direct item and level labels used in status messages, not the
# original item tables. Leave name serialization and demo content untouched.
p=root/"src/mainint.c";s=p.read_text()
for line in s.splitlines():
    if "sprintf(" not in line and "snprintf(" not in line and "JE_textShade(" not in line: continue
    updated=re.sub(r'((?:special|options|weaponPort)\[[^\]]+\]\.name)',r'te_l10n_display(\1,"item")',line)
    updated=updated.replace(", levelName);",', te_l10n_display(levelName,"level"));')
    updated=updated.replace(", levelName, 11, 4",', te_l10n_display(levelName,"level"), 11, 4')
    updated=updated.replace(", saveFile->levelName);",', te_l10n_display(saveFile->levelName,"level"));')
    if updated!=line: s=s.replace(line,updated)
p.write_text(s)

# Credits: the first byte selects the original color. "." is a blank marker.
# Keep the original marker even if the JS pack parser were bypassed.
replace("src/mainint.c",
    'read_encrypted_pascal_string(credstr[lines], sizeof(credstr[lines]), f);',
    r'''read_encrypted_pascal_string(credstr[lines], sizeof(credstr[lines]), f);
        if(credstr[lines][0] && strcmp(credstr[lines],".")!=0) {
            char localized[sizeof *credstr];
            SDL_strlcpy(localized,credstr[lines],sizeof localized);
            if(te_l10n_apply(localized,sizeof localized,"credits") &&
                localized[0]==credstr[lines][0] &&
                JE_textWidth(localized+1,TINY_FONT)<=214)
                SDL_strlcpy(credstr[lines],localized,sizeof *credstr);
        }''',1)

p=root/"src/mainint.c";s=p.read_text()
a=s.index("void JE_playCredits(void)\n{");b=s.index("\n}\n",a)+3;part=s[a:b]
anchor="const int x = 110 - JE_textWidth(text, SMALL_FONT_SHAPES) / 2;"
assert part.count(anchor)==1
part=part.replace(anchor,'''const unsigned int credit_font=te_ru_enabled()&&JE_textWidth(text,SMALL_FONT_SHAPES)>214 ? TINY_FONT : SMALL_FONT_SHAPES;
                    const int x = 110 - JE_textWidth(text, credit_font) / 2;''')
assert part.count("text, color, -8, SMALL_FONT_SHAPES, false)")==1
assert part.count("text, color, -2, SMALL_FONT_SHAPES, false)")==1
part=part.replace("text, color, -8, SMALL_FONT_SHAPES, false)","text, color, -8, credit_font, false)").replace("text, color, -2, SMALL_FONT_SHAPES, false)","text, color, -2, credit_font, false)")
p.write_text(s[:a]+part+s[b:])
