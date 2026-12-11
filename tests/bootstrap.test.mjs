import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkBootstrap } from '../scripts/check-bootstrap.mjs';

const paths = ['.gitignore','.github/workflows/ci.yml','README.md','AGENTS.md','docs/CI.md','packages/README.md','packages/registry.json','scripts/check-bootstrap.mjs','tests/bootstrap.test.mjs'];
const empty = () => ({schema:1, phase:'bootstrap', packages:[]});
test('accepts empty registry and exact bootstrap inventory', () => assert.equal(checkBootstrap(empty(), paths),true));
test('rejects admitted packages', () => assert.throws(() => checkBootstrap({...empty(),packages:[{id:'game'}]},paths), /no admitted packages/));
test('rejects malformed or extended registry', () => {
  for (const r of [null, {}, {...empty(),schema:2}, {...empty(),phase:'release'}, {...empty(),packages:null}, {...empty(),extra:true}]) {
    assert.throws(() => checkBootstrap(r,paths), /no admitted packages/);
  }
});
test('rejects unapproved payload path', () => assert.throws(() => checkBootstrap(empty(), [...paths,'packages/game/data.bin']), /Unexpected tracked path/));
test('rejects missing boundary file', () => assert.throws(() => checkBootstrap(empty(), paths.filter(p=>p!=='packages/registry.json')), /Missing expected path/));
