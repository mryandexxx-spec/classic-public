#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Generate isolated Enhanced source from the exact tested Classic R4 tree.
No in-place changes, no original data, no runtime/query edition switch."""
import json,shutil,subprocess,sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
REPO=HERE.parent.parent
CLASSIC=HERE.parent/"t01"
DEST=Path(sys.argv[1]).resolve()
assert not DEST.exists() and not DEST.is_relative_to(REPO)
assert subprocess.check_output(["git","rev-parse","HEAD:experiments/t01"],cwd=REPO,text=True).strip()=="abafa561de0c3859b942906a6f70aa94e0c48c10","Classic tree changed; requalification required"
assert not subprocess.check_output(["git","status","--porcelain","--untracked-files=all","--","experiments/t01"],cwd=REPO,text=True).strip(),"Classic working tree changed"
assert not any(p.is_symlink() for p in CLASSIC.rglob("*"))
shutil.copytree(CLASSIC,DEST)
def rep(n,a,b,count=1):
    p=DEST/n;s=p.read_text()
    assert s.count(a)==count,(n,a,s.count(a),count)
    p.write_text(s.replace(a,b))
for name in ["enhanced.mjs","enhanced.css","offline.mjs","game-sw.template.js","localization.mjs"]:
    shutil.copy2(HERE/name,DEST/name)
rep("import.mjs","classic-tyrian21-original-v1","classic-tyrian21-enhanced-original-v1")
rep("save.mjs","/classic-tyrian21-classic-v1","/classic-tyrian21-enhanced-v1")
rep("save.mjs","classic-tyrian21-classic-checkpoints-v1","classic-tyrian21-enhanced-checkpoints-v1")
rep("save.mjs","edition:'classic'","edition:'enhanced'")
rep("save.mjs","x.edition==='classic'","x.edition==='enhanced'")
rep("mobile-ui.mjs","classic-tyrian21-mobile-v1","classic-tyrian21-enhanced-mobile-v1")
rep("package.py",'"edition":"classic"','"edition":"enhanced"')
rep("game.webmanifest",'"name":"CLASSIC · Tyrian 2.1 (Lab)","short_name":"Tyrian Lab"','"name":"CLASSIC · Tyrian Enhanced","short_name":"Tyrian L10N"')
edition={"schema":1,"id":"tyrian21","edition":"enhanced","release":"te01-l10n","scope":"./","nativeSave":"/classic-tyrian21-enhanced-v1","checkpointDB":"classic-tyrian21-enhanced-checkpoints-v1","archiveDB":"classic-tyrian21-enhanced-original-v1","prefs":"classic-tyrian21-enhanced-mobile-v1","cachePrefix":"classic-tyrian21-enhanced-engine-","backupEdition":"enhanced","classicTree":"abafa561de0c3859b942906a6f70aa94e0c48c10"}
(DEST/"edition.json").write_text(json.dumps(edition,indent=2)+"\n")
rep("patch-engine.py","/classic-tyrian21-classic-v1","/classic-tyrian21-enhanced-v1",2)
p=DEST/"patch-engine.py";s=p.read_text();i=s.index("# GPL v2 section 2(a):");p.write_text(s[:i]+(HERE/"native-patch.py").read_text()+"\n"+s[i:])
rep("patch-engine.py","Original load/menu/shot evidence and bounded relative touch input.","Original input and bounded relative touch; optional native normal-weapon autofire.")
rep("patch-engine.py","Title/menu/level input evidence and explicit mobile pause request.","Title/menu/level input, mobile pause, Enhanced native telemetry and level events.")
rep("patch-engine.py","Independent save namespace, managed storage and action-key mapping.","Independent Enhanced save namespace, managed storage and action-key mapping.")
rep("play.mjs","import {setupOffline} from './offline.mjs';","import {setupOffline} from './offline.mjs';\nimport {createCockpit} from './enhanced.mjs';\nimport {createLocalizer} from './localization.mjs';")
rep("play.mjs","build:'T01C-r4'","build:'TE01-l10n'")
rep("play.mjs","tyrian21-classic-save.json","tyrian21-enhanced-save.json")
rep("play.mjs","valid=data;prepared=true;","await localizer.setOriginal(data);valid=data;prepared=true;")
rep("play.html",'<button id="optionsBefore">Управление и экран</button>','<details open><summary>Русский текстовый пакет</summary><small id="localeStatus" role="status"></small><label>Импорт локального перевода <input id="localeInput" type="file" accept=".json,application/json"></label><button id="localeExport" disabled>Экспорт текстов для перевода</button><button id="localeReset">Оригинальные тексты</button></details><button id="optionsBefore">Управление и экран</button>')
rep("play.mjs","void setupOffline(report,s=>$('offline').textContent=s).catch(e=>{report.offline='not-ready';$('offline').textContent=e.message});",'''const canApplyUpdate=()=>!started&&!busy&&!saveBlocked&&['ready','needs-data'].includes(report.phase);
void setupOffline(report,s=>$('offline').textContent=s,{
  button:$('updateAction'),onUpdate:s=>$('updateStatus').textContent=s,canApply:canApplyUpdate,
  lock:()=>{if(!canApplyUpdate())return false;busy=true;start.disabled=true;input.disabled=true;return true},
  flush:async()=>{await saveQueue;return !saveBlocked},
  unlock:()=>{busy=false;input.disabled=false;start.disabled=!prepared;backupButtons()}
}).catch(e=>{$('updateStatus').textContent='Ошибка проверки обновления: '+e.message});''')
rep("play.html",'<div id="offline" role="status">Проверка офлайн-пакета…</div>','<div id="offline" role="status">Проверка офлайн-пакета…</div><small id="updateStatus" role="status">Проверка обновлений…</small><button id="updateAction">Проверить обновления</button>')
rep("play.mjs","t01TouchControls:true,t01LogicalCanvas:true","teAuto:cockpit.auto,teFrame:cockpit.frame,teShip:cockpit.ship,teWeapon:cockpit.weapon,teLevelStart:cockpit.levelStart,teAdvance:cockpit.advance,teAutoShot:cockpit.assisted,teLanguage:cockpit.nativeLanguage,teRuLocale:cockpit.nativeLocale,teRuFont:cockpit.nativeFont,teRuRaster:cockpit.nativeRaster,teRuDraw:cockpit.nativeDraw,teTranslate:localizer.translate,teL10nReject:localizer.reject,teShipDescription:cockpit.nativeShipDescription,\n      t01TouchControls:true,t01LogicalCanvas:true")
rep("play.mjs","document.body.classList.remove('live');if(name==='pause')","document.body.classList.remove('live');cockpit.menu(name);if(name==='pause')")
rep("play.mjs","function openOptions(){reset();","function openOptions(){reset();cockpit.flush();cockpit.cards();")
rep("play.mjs","applyPrefs();refreshActions();\ntry{busy=true;","const localizer=createLocalizer({report,storage:localStorage,canEdit:canApplyUpdate,lock:()=>{if(!canApplyUpdate())return false;busy=true;start.disabled=true;input.disabled=true;return true},unlock:()=>{busy=false;input.disabled=false;start.disabled=!prepared;backupButtons()}});\nconst cockpit=createCockpit({report,storage:localStorage,isSettings:()=>!$('settingsPanel').hidden,translateName:name=>report.enhanced?.preferences.language==='original'?name:localizer.translateName(name)});\napplyPrefs();refreshActions();\ntry{busy=true;")
rep("play.html","<title>CLASSIC / Tyrian T01C-R4</title>","<title>CLASSIC / Tyrian Enhanced L10N</title>")
rep("play.html",'<link rel="stylesheet" href="./mobile.css">','<link rel="stylesheet" href="./mobile.css"><link rel="stylesheet" href="./enhanced.css">')
rep("play.html","CLASSIC MOBILE · TYRIAN 2.1 / R4","CLASSIC MOBILE · ENHANCED / L10N")
rep("play.html","<h1>Tyrian 2.1</h1>","<h1>Tyrian Enhanced</h1>")
rep("play.html","Оригинальная классика. Ресурсы импортируются на этом устройстве, без отправки на сервер.","Отдельная улучшенная редакция. Прогресс Classic не переносится. Выбери тот же оригинальный ZIP локально.")
rep("play.html",'<div id="pad"><div id="joy"', '''<div id="pad"><div id="teHud" hidden><div class="hudline">Щит <strong id="teShield"></strong></div><progress id="teShieldBar"></progress><div class="hudline">Броня <strong id="teArmor"></strong></div><progress id="teArmorBar"></progress><div class="hudline">Энергия <strong id="tePower"></strong></div><progress id="tePowerBar"></progress><div id="teCash"></div><div id="teAutoState"></div></div><div id="joy"''')
rep("play.html",'<p class="hint">Оригинальные правила Tyrian не меняются.</p>', '''<p class="hint">Enhanced · автострельба использует штатный расход энергии и задержку оружия.</p>
<div class="te-options"><label><input id="teAutofire" type="checkbox">Автоматический обычный огонь</label><label>Меню <select id="teLanguage"><option value="ru">Русский</option><option value="original">Оригинал</option></select></label><small>Язык оригинальных меню применяется при следующем запуске игры.</small></div>
<details id="teEquipmentDetails"><summary>Характеристики снаряжения</summary><div id="teEquipment"></div><small>Параметры из локального оригинала. Особые эффекты не сводятся к фиктивному DPS. Интервал — игровые такты, не секунды. Полный каталог и сравнение — E2.</small></details>
<details><summary>Статистика полётов</summary><div id="teSession"></div><div id="teRecords"></div></details><small>Нативный русский интерфейс: меню, ангар, настройки и основные игровые сообщения. Сюжет и описания переводятся локальным текстовым пакетом; без него доступен оригинальный текст.</small>''')
rep("build.sh",'"$ROOT/mobile.css" "$OUT/site/"','"$ROOT/mobile.css" "$ROOT/enhanced.mjs" "$ROOT/enhanced.css" "$ROOT/edition.json" "$ROOT/localization.mjs" "$OUT/site/"')
rep("rebuild.sh","mobile-ui.mjs mobile.css THIRD-PARTY-NOTICES.txt","mobile-ui.mjs mobile.css enhanced.mjs enhanced.css edition.json localization.mjs THIRD-PARTY-NOTICES.txt")
rep("source-kit.py",'"sources.html","mobile-ui.mjs","mobile.css"]','"sources.html","mobile-ui.mjs","mobile.css","enhanced.mjs","enhanced.css","edition.json","localization.mjs"]')
rep("source-kit.py","CLASSIC / T01C-R3: retained notices.","CLASSIC / TE01-L10N: retained notices.")
rep("package.py",'"sources.html","mobile-ui.mjs","mobile.css"]','"sources.html","mobile-ui.mjs","mobile.css","enhanced.mjs","enhanced.css","edition.json","localization.mjs"]')
p=DEST/"release-policy.json";pol=json.loads(p.read_text());pol["release"]="te01-l10n";pol["edition"]="enhanced";pol.pop("previous");pol["runtimeFiles"]+=["enhanced.mjs","enhanced.css","edition.json","localization.mjs"];pol["modifiedEngineFiles"]=sorted(pol["modifiedEngineFiles"]+["font.c","font.h","fonthand.c","fonthand.h","helptext.c","helptext.h","opentyr.c","sprite.c","sprite.h"]);p.write_text(json.dumps(pol,indent=2)+"\n")
p=DEST/"NOTICES.md";s=p.read_text();p.write_text(s.split("## T01C-R4 corresponding-source delivery")[0]+"""## TE01-L10N
Independent Enhanced adaptation; original archive not included. Russian functional menu labels and new Cyrillic glyph shapes are independently authored. Original glyph lookalikes are reused only in local memory; no original font or resource files are distributed. Original story/resource translations are not included. Optional autofire uses native normal weapon path, not special actions. Original licenses, exact source and runtime source are beside the candidate, including the native patches and build/relink recipes. No warranty. Candidate only, not a deployed release.
""")
(DEST/"sources.html").write_text('''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TE01-L10N исходники</title><body><h1>Tyrian Enhanced L10N: исходники</h1><p>Неофициальная адаптация. Оригинальные данные не включены.</p><p><a href="./source/te01-l10n/engine-source.tar.gz">Исходники движка и оболочки</a></p><p><a href="./source/te01-l10n/runtime-source.tar.gz">Исходники зависимостей</a></p><p><a href="./release.json">Состав и SHA-256</a></p><p><a href="./COPYING">GPL</a> · <a href="./LGPL-2.1.txt">LGPL</a> · <a href="./THIRD-PARTY-NOTICES.txt">Уведомления</a> · <a href="./NOTICES.md">Авторы</a></p></body></html>''')
# Reuse the qualified source-archive checks, not the Classic release/deploy path.
p=DEST/"release.py";prefix=p.read_text().split("def verify_game(game):",1)[0];assert "def verify_sources(folder):" in prefix
p.write_text(prefix+(HERE/"verify-tail.py").read_text())
print("TE01 isolated source prepared",DEST)
