'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  buildDependencyPath,
  resolvePathIds,
  ancestorsToRoot,
} = require('./buildDependencyPath');

const DEMO = [
  { id: 1, parent_id: null, label: 'SE Centro', type_code: 'substation' },
  { id: 2, parent_id: 1, label: 'Alim Leste', type_code: 'feeder' },
  { id: 3, parent_id: 1, label: 'Alim Oeste', type_code: 'feeder' },
  { id: 4, parent_id: 2, label: 'TR Leste', type_code: 'transformer' },
  { id: 5, parent_id: 3, label: 'TR Oeste', type_code: 'transformer' },
];

describe('ancestorsToRoot', () => {
  it('sobe TR Leste até SE', () => {
    const byId = new Map(DEMO.map((e) => [e.id, e]));
    assert.deepEqual(ancestorsToRoot(4, byId), [4, 2, 1]);
  });
});

describe('resolvePathIds', () => {
  it('downstream SE → TR Leste', () => {
    const byId = new Map(DEMO.map((e) => [e.id, e]));
    const r = resolvePathIds(1, 4, byId);
    assert.equal(r.reachable, true);
    assert.deepEqual(r.pathIds, [1, 2, 4]);
    assert.equal(r.direction, 'downstream');
  });

  it('cross-branch TR Leste → TR Oeste via LCA', () => {
    const byId = new Map(DEMO.map((e) => [e.id, e]));
    const r = resolvePathIds(4, 5, byId);
    assert.equal(r.reachable, true);
    assert.deepEqual(r.pathIds, [4, 2, 1, 3, 5]);
    assert.equal(r.lcaId, 1);
    assert.equal(r.direction, 'up_then_down');
  });
});

describe('buildDependencyPath', () => {
  it('expõe keys, parent/child e precedência em cada hop', () => {
    const path = buildDependencyPath(1, 4, DEMO);
    assert.equal(path.module, 'trace');
    assert.equal(path.reachable, true);
    assert.deepEqual(path.keys, [1, 2, 4]);
    assert.equal(path.hops.length, 3);
    assert.equal(path.hops[0].role, 'origin');
    assert.equal(path.hops[0].parent_id, null);
    assert.equal(path.hops[0].child_id, 2);
    assert.equal(path.hops[1].parent_id, 1);
    assert.equal(path.hops[1].child_id, 4);
    assert.equal(path.hops[1].precedence, 2);
    assert.equal(path.hops[2].role, 'destination');
    assert.equal(path.hops[2].parent_id, 2);
    assert.equal(path.hops[2].child_id, null);
    assert.equal(path.dependencies.length, 2);
    assert.equal(path.dependencies[0].depends_on_id, 1);
    assert.equal(path.dependencies[0].equipment_id, 2);
  });

  it('marca unreachable entre árvores desligadas', () => {
    const path = buildDependencyPath(1, 99, DEMO);
    assert.equal(path.reachable, false);
    assert.deepEqual(path.keys, []);
  });
});
