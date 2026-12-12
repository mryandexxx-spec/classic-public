import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const allowed = new Set([
  '.gitignore', '.github/workflows/ci.yml', 'README.md', 'AGENTS.md',
  'docs/CI.md', 'packages/README.md', 'packages/registry.json',
  'scripts/check-bootstrap.mjs', 'tests/bootstrap.test.mjs',
  "docs/.nojekyll", "docs/index.html", "docs/lab/index.html", "docs/lab/style.css", "docs/lab/core.mjs", "docs/lab/app.mjs", "docs/lab/worker.mjs", "docs/lab/sw.js", "docs/lab/manifest.webmanifest", "docs/lab/icon.svg", "tests/lab.test.mjs", "scripts/browser-smoke.mjs",
  "experiments/t01/README.md", "experiments/t01/build.sh", "experiments/t01/probe.c", "experiments/t01/index.html", "experiments/t01/probe.mjs", "experiments/t01/smoke.mjs",
  "experiments/t01/import.mjs", "experiments/t01/patch-engine.py", "experiments/t01/play.html", "experiments/t01/play.mjs", "experiments/t01/real-smoke.mjs", "tests/t01-import.test.mjs",
  "experiments/t01/save.mjs", "experiments/t01/input.mjs", "experiments/t01/offline.mjs", "experiments/t01/game.webmanifest", "experiments/t01/game-icon.svg", "experiments/t01/game-sw.template.js", "experiments/t01/package.py", "tests/t01-mobile.test.mjs",
  "experiments/t01/licenses/LGPL-2.1.txt", "experiments/t01/NOTICES.md", "experiments/t01/compile.sh", "experiments/t01/rebuild.sh", "experiments/t01/source-kit.py",
  "experiments/t01/release-policy.json", "experiments/t01/sources.html", "experiments/t01/release.py", "tests/t01-release.test.py", ".github/workflows/publish-t01.yml", "experiments/t01/mobile-ui.mjs", "experiments/t01/mobile.css", "experiments/te01/enhanced.mjs", "experiments/te01/enhanced.css", "experiments/te01/native-patch.py", "experiments/te01/prepare.py", "experiments/te01/verify-tail.py", "experiments/te01/README.md", "experiments/te01/browser-smoke.mjs", "tests/te01.test.mjs", "experiments/te01/delivery.py", "experiments/te01/delivery-policy.json", "experiments/te01/fetch-qualified.sh", "experiments/te01/admission.py", "experiments/te01/archive-release.sh", "tests/te01-delivery.test.py", ".github/workflows/publish-te01.yml", "experiments/te01/offline.mjs", "experiments/te01/game-sw.template.js", "experiments/te01/localization.mjs"
]);

export function checkBootstrap(registry, paths) {
  if (!registry || registry.schema !== 1 || registry.phase !== 'bootstrap' ||
      !Array.isArray(registry.packages) || registry.packages.length !== 0 ||
      Object.keys(registry).sort().join(',') !== 'packages,phase,schema') {
    throw new Error('Bootstrap registry must contain no admitted packages');
  }
  if (!Array.isArray(paths)) throw new Error('Missing tracked inventory');
  const actual = new Set(paths);
  for (const p of actual) if (!allowed.has(p)) throw new Error('Unexpected tracked path: ' + p);
  for (const p of allowed) if (!actual.has(p)) throw new Error('Missing expected path: ' + p);
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const registry = JSON.parse(readFileSync(new URL('../packages/registry.json', import.meta.url), 'utf8'));
  const paths = execFileSync('git', ['ls-files', '-z'], {encoding:'utf8'}).split('\0').filter(Boolean);
  checkBootstrap(registry, paths);
  console.log('Lab inventory PASS; no game packages admitted (not a license audit).');
}
