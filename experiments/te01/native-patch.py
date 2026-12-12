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
