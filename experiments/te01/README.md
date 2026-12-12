# TE01-E1 — separate Enhanced experiment

Generate from exact qualified Classic R4 source subtree (no changes to t01):
`python3 experiments/te01/prepare.py /tmp/te01-source`.
Build using the generated source's existing pinned `build.sh`; both normal and modified OPL relink artifacts use the exact same compiler recipe. Generated corresponding source contains all patched engine files, shell, licenses, and rebuild scripts. Original data is imported separately and stays local. The candidate must not replace the published Classic site.

E1: optional normal-weapon autofire (off by default, native energy and cooldown, no special action), live solo HUD, local per-flight snapshots, current equipment cards from actual locally loaded runtime tables, independently authored Russian key-menu labels routed through native mouse handling. English original menu fallback. Original narrative/other screens remain untranslated; E2 comparison/hangar and localization expansion are future deliveries. No invented aggregate power rating or DPS, no speed claim from unused fields. Separate save, backup, archive, preferences, cache, manifest scope and ID. No production selection.

CI must verify real normal/relink engine, same-origin Classic/Enhanced isolation and actual original gameplay, autofire, stats/records, Russian menu path, save and offline restart. Candidate package includes corresponding source, no game data. Publication remains gated on separate durable release/deployment qualification.