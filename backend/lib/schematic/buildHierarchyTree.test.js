'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { buildEquipmentTree, annotateTreePath } = require('./buildHierarchyTree');

describe('buildEquipmentTree', () => {
  it('monta SE → alimentadores → trafos', () => {
    const rows = [
      { id: 1, parent_id: null, label: 'SE', type_code: 'substation' },
      { id: 2, parent_id: 1, label: 'Leste', type_code: 'feeder' },
      { id: 3, parent_id: 1, label: 'Oeste', type_code: 'feeder' },
      { id: 4, parent_id: 2, label: 'TR-L', type_code: 'transformer' },
    ];
    const tree = buildEquipmentTree(rows, 1);
    assert.equal(tree.label, 'SE');
    assert.equal(tree.children.length, 2);
    assert.equal(tree.children[0].children[0].label, 'TR-L');
  });
});

describe('annotateTreePath', () => {
  it('marca caminho e galhos', () => {
    const rows = [
      { id: 1, parent_id: null, label: 'SE' },
      { id: 2, parent_id: 1, label: 'Leste' },
      { id: 3, parent_id: 1, label: 'Oeste' },
      { id: 4, parent_id: 2, label: 'TR-L' },
    ];
    const tree = buildEquipmentTree(rows, 1);
    annotateTreePath(tree, [1, 2, 4], 4);
    assert.equal(tree.on_path, true);
    assert.equal(tree.is_source, true);
    const leste = tree.children.find((c) => c.id === 2);
    const oeste = tree.children.find((c) => c.id === 3);
    assert.equal(leste.on_path, true);
    assert.equal(leste.children[0].is_focus, true);
    assert.equal(oeste.is_branch, true);
  });
});
