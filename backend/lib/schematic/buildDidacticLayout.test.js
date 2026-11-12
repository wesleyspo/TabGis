'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  resolveNodeLane,
  buildDidacticLayout,
  validateAndComputeSwitchTransition,
  computeIsolationAndRestorationPlan,
} = require('./buildDidacticLayout');

test('resolveNodeLane classifica corretamente raiz, ramal leste, ramal oeste e chave NA de socorro', () => {
  assert.equal(
    resolveNodeLane({ symbol_code: 'substation', props: { branch: 'root' } }),
    'source'
  );
  assert.equal(
    resolveNodeLane({ symbol_code: 'recloser', props: { branch: 'east' } }),
    'east'
  );
  assert.equal(
    resolveNodeLane({ symbol_code: 'switch_nc', props: { branch: 'west' } }),
    'west'
  );
  assert.equal(
    resolveNodeLane({ symbol_code: 'tie_switch_no', props: { branch: 'tie_east_west' } }),
    'tie'
  );
});

test('buildDidacticLayout organiza em raias ortogonais e propaga fase aberta a jusante sem cruzar chave NA aberta', () => {
  const nodes = [
    {
      id: 1,
      seq_no: 1,
      label: 'SE Centro 13,8 kV',
      symbol_code: 'substation',
      status_0: 1, status_1: 1, status_2: 1, status_3: 1,
      normal_status_0: 1, normal_status_1: 1, normal_status_2: 1, normal_status_3: 1,
      monitoring_status_id: 1,
      props: { branch: 'root' },
    },
    {
      id: 2,
      seq_no: 2,
      label: 'RL Leste 201 (NF)',
      symbol_code: 'recloser',
      status_0: 1, status_1: 1, status_2: 1, status_3: 1,
      normal_status_0: 1, normal_status_1: 1, normal_status_2: 1, normal_status_3: 1,
      monitoring_status_id: 1,
      props: { branch: 'east' },
    },
    {
      id: 3,
      seq_no: 3,
      label: 'TR Leste 101',
      symbol_code: 'transformer',
      status_0: 1, status_1: 1, status_2: 1, status_3: 1,
      normal_status_0: 1, normal_status_1: 1, normal_status_2: 1, normal_status_3: 1,
      monitoring_status_id: 1,
      props: { branch: 'east' },
    },
    {
      id: 4,
      seq_no: 4,
      label: 'CH Oeste 305 (Anormal Aberta B)',
      symbol_code: 'switch_nc',
      status_0: 2, status_1: 1, status_2: 2, status_3: 1,
      normal_status_0: 1, normal_status_1: 1, normal_status_2: 1, normal_status_3: 1,
      monitoring_status_id: 3,
      props: { branch: 'west' },
    },
    {
      id: 5,
      seq_no: 5,
      label: 'TR Oeste 202',
      symbol_code: 'transformer',
      status_0: 1, status_1: 1, status_2: 1, status_3: 1,
      normal_status_0: 1, normal_status_1: 1, normal_status_2: 1, normal_status_3: 1,
      monitoring_status_id: 1,
      props: { branch: 'west' },
    },
    {
      id: 6,
      seq_no: 6,
      label: 'CH NA Socorro 01',
      symbol_code: 'tie_switch_no',
      status_0: 2, status_1: 2, status_2: 2, status_3: 2,
      normal_status_0: 2, normal_status_1: 2, normal_status_2: 2, normal_status_3: 2,
      monitoring_status_id: 1,
      props: { branch: 'tie_east_west' },
    },
  ];

  const edges = [
    { id: 10, from_node_id: 1, to_node_id: 2, edge_kind: 'line', active_power_kw: 410 },
    { id: 11, from_node_id: 2, to_node_id: 3, edge_kind: 'line', active_power_kw: 395 },
    { id: 12, from_node_id: 1, to_node_id: 4, edge_kind: 'line', active_power_kw: 260 },
    { id: 13, from_node_id: 4, to_node_id: 5, edge_kind: 'line', active_power_kw: 245 },
    { id: 14, from_node_id: 3, to_node_id: 6, edge_kind: 'tie_open', active_power_kw: 0 },
    { id: 15, from_node_id: 6, to_node_id: 5, edge_kind: 'tie_open', active_power_kw: 0 },
  ];

  const layout = buildDidacticLayout(nodes, edges);
  assert.equal(layout.layout_kind, 'orthogonal_branches');
  assert.equal(layout.has_branches, true);
  assert.equal(layout.lanes.source.length, 1);
  assert.equal(layout.lanes.east.length, 2);
  assert.equal(layout.lanes.west.length, 2);
  assert.equal(layout.lanes.tie.length, 1);

  const trOeste = layout.nodes.find((n) => n.id === 5);
  assert.equal(trOeste.upstream_effect.deenergized_by_upstream, true);
  assert.deepEqual(trOeste.upstream_effect.upstream_open_phases, ['B']);
  assert.ok(trOeste.didactic_badges.some((b) => b.code === 'DOWNSTREAM_AFFECTED'));

  const trLeste = layout.nodes.find((n) => n.id === 3);
  assert.equal(trLeste.upstream_effect.deenergized_by_upstream, false);
});

test('validateAndComputeSwitchTransition bloqueia manobra em equipamento com Hold Tag (LOTO) ativo', () => {
  const lockedSwitch = {
    id: 409,
    type_code: 'switch_nc',
    status_0: 2,
    status_1: 1,
    status_2: 2,
    status_3: 1,
    normal_status_0: 1,
    normal_status_1: 1,
    normal_status_2: 1,
    normal_status_3: 1,
    monitoring_status_id: 3, // HOLD TAG
  };

  const blocked = validateAndComputeSwitchTransition(lockedSwitch, { action: 'close' });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.status, 409);
  assert.equal(blocked.code, 'HOLD_TAG_LOCKED');

  // Retirar o Hold Tag e restaurar o estado normal deve funcionar
  const unlocked = validateAndComputeSwitchTransition(lockedSwitch, {
    hold_tag: false,
    action: 'restore_normal',
  });
  assert.equal(unlocked.ok, true);
  assert.equal(unlocked.nextState.monitoring_status_id, 1);
  assert.equal(unlocked.nextState.status_2, 1);
  assert.equal(unlocked.nextState.operational_state.is_abnormal_state, false);
});

test('computeIsolationAndRestorationPlan sugere chave a montante para isolamento e chave NA para socorro', () => {
  const nodes = [
    { id: 1, label: 'SE Centro', symbol_code: 'substation', props: { branch: 'root' } },
    {
      id: 4,
      label: 'CH Oeste 305',
      symbol_code: 'switch_nc',
      equipment_id: 409,
      monitoring_status_id: 3,
      props: { branch: 'west' },
    },
    {
      id: 5,
      label: 'TR Oeste 202',
      symbol_code: 'transformer',
      equipment_id: 405,
      props: { branch: 'west' },
    },
    {
      id: 6,
      label: 'CH NA Socorro 01',
      symbol_code: 'tie_switch_no',
      equipment_id: 410,
      status_1: 2, status_2: 2, status_3: 2,
      normal_status_1: 2, normal_status_2: 2, normal_status_3: 2,
      props: { branch: 'tie_east_west' },
    },
  ];
  const edges = [
    { id: 1, from_node_id: 1, to_node_id: 4, edge_kind: 'line' },
    { id: 2, from_node_id: 4, to_node_id: 5, edge_kind: 'line' },
    { id: 3, from_node_id: 5, to_node_id: 6, edge_kind: 'tie_open' },
  ];

  const plan = computeIsolationAndRestorationPlan(5, nodes, edges);
  assert.equal(plan.found, true);
  assert.equal(plan.isolating_switch.label, 'CH Oeste 305');
  assert.equal(plan.isolating_switch.has_hold_tag, true);
  assert.equal(plan.restoration_tie_switch.label, 'CH NA Socorro 01');
  assert.match(plan.recommendation_pt, /CH Oeste 305/);
  assert.match(plan.recommendation_pt, /CH NA Socorro 01/);
});

