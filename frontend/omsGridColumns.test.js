'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
require('./omsGridColumns.js');

const G = globalThis.TabGisOmsGrid;

describe('TabGisOmsGrid', () => {
  it('sempre inclui Mapa e Código', () => {
    const cols = G.resolveVisibleColumns(200, G.defaultPrefs());
    assert.equal(cols[0].id, 'map');
    assert.equal(cols[1].id, 'code');
  });

  it('omite Folha quando a largura é insuficiente', () => {
    const prefs = G.defaultPrefs();
    const narrow = G.resolveVisibleColumns(180, prefs);
    assert.ok(!narrow.some((c) => c.id === 'sheet'));
    const wide = G.resolveVisibleColumns(2000, prefs);
    assert.ok(wide.some((c) => c.id === 'sheet'));
  });

  it('respeita hidden e moveColumn', () => {
    let prefs = G.defaultPrefs();
    prefs = G.setColumnHidden(prefs, 'org', true);
    const cols = G.resolveVisibleColumns(2000, prefs);
    assert.ok(!cols.some((c) => c.id === 'org'));
    prefs = G.moveColumn(prefs, 'priority', 'down');
    assert.notEqual(prefs.order[0], 'priority');
  });
});
