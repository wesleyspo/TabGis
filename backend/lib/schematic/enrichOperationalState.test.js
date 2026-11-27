'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  classifyEquipmentOperationalState,
  computeDownstreamRollup,
} = require('./enrichOperationalState');

describe('classifyEquipmentOperationalState (Etapa 1 - E1.3)', () => {
  it('identifica equipamento Normalmente Fechado (NF) em operação normal', () => {
    const state = classifyEquipmentOperationalState({
      type_code: 'recloser',
      status_0: 1,
      status_1: 1,
      status_2: 1,
      status_3: 1,
      normal_status_0: 1,
      normal_status_1: 1,
      normal_status_2: 1,
      normal_status_3: 1,
      monitoring_status_id: 1,
    });
    assert.equal(state.state_kind, 'energized_normal');
    assert.equal(state.badge_code, 'NF_OK');
    assert.equal(state.is_abnormal_state, false);
    assert.equal(state.is_tie_switch, false);
    assert.equal(state.has_hold_tag, false);
    assert.deepEqual(state.phases.open_phases, []);
  });

  it('identifica Chave de Socorro Normalmente Aberta (NA) em estado normal de fronteira', () => {
    const state = classifyEquipmentOperationalState({
      type_code: 'tie_switch_no',
      status_0: 2,
      status_1: 2,
      status_2: 2,
      status_3: 2,
      normal_status_0: 2,
      normal_status_1: 2,
      normal_status_2: 2,
      normal_status_3: 2,
      monitoring_status_id: 1,
    });
    assert.equal(state.state_kind, 'open_normal_tie');
    assert.equal(state.badge_code, 'NA_SOCORRO');
    assert.equal(state.is_abnormal_state, false);
    assert.equal(state.is_tie_switch, true);
  });

  it('identifica Chave de Socorro (NA) fechada em manobra de transferência como estado anormal ativo', () => {
    const state = classifyEquipmentOperationalState({
      type_code: 'tie_switch_no',
      status_0: 1,
      status_1: 1,
      status_2: 1,
      status_3: 1,
      normal_status_0: 2,
      monitoring_status_id: 1,
    });
    assert.equal(state.state_kind, 'abnormal_closed_tie');
    assert.equal(state.badge_code, 'NA_FECHADA_SOCORRO');
    assert.equal(state.is_abnormal_state, true);
    assert.equal(state.is_tie_switch, true);
  });

  it('identifica abertura anormal (trip/manobra) e desequilíbrio de fase B com Tag de Bloqueio SCADA', () => {
    const state = classifyEquipmentOperationalState({
      type_code: 'switch_nc',
      status_0: 2,
      status_1: 1,
      status_2: 2,
      status_3: 1,
      normal_status_0: 1,
      normal_status_1: 1,
      normal_status_2: 1,
      normal_status_3: 1,
      monitoring_status_id: 3,
    });
    assert.equal(state.state_kind, 'phase_imbalance');
    assert.equal(state.badge_code, 'FASE_ABERTA_B');
    assert.equal(state.is_abnormal_state, true);
    assert.equal(state.has_hold_tag, true);
    assert.deepEqual(state.phases.open_phases, ['B']);
  });

  it('identifica abertura trifásica fora do normal (ANORMAL_ABERTA)', () => {
    const state = classifyEquipmentOperationalState({
      type_code: 'breaker',
      status_0: 2,
      status_1: 2,
      status_2: 2,
      status_3: 2,
      normal_status_0: 1,
      normal_status_1: 1,
      normal_status_2: 1,
      normal_status_3: 1,
      monitoring_status_id: 1,
    });
    assert.equal(state.state_kind, 'abnormal_open');
    assert.equal(state.badge_code, 'ANORMAL_ABERTA');
    assert.equal(state.is_abnormal_state, true);
    assert.deepEqual(state.phases.open_phases, ['A', 'B', 'C']);
  });
});

describe('computeDownstreamRollup (Etapa 1 - E1.3)', () => {
  it('soma consumidores e ordens a jusante na árvore e propaga desenergização sem somar chave NA aberta', () => {
    // Árvore:
    // 1 (SE) -> 2 (Alim Leste) -> 10 (RL Leste NF) -> 406 (TR Leste)
    //                          -> 99 (CH NA Socorro aberta)
    //        -> 3 (Alim Oeste) -> 20 (CH Oeste Aberta status_0=2) -> 407 (TR Oeste)
    const equipmentRows = [
      { id: 1, parent_id: null, type_code: 'substation', status_0: 1, normal_status_0: 1 },
      { id: 2, parent_id: 1, type_code: 'feeder', status_0: 1, normal_status_0: 1 },
      { id: 10, parent_id: 2, type_code: 'recloser', status_0: 1, normal_status_0: 1 },
      { id: 406, parent_id: 10, type_code: 'transformer', status_0: 1, normal_status_0: 1 },
      { id: 99, parent_id: 10, type_code: 'tie_switch_no', status_0: 2, normal_status_0: 2 },
      { id: 3, parent_id: 1, type_code: 'feeder', status_0: 1, normal_status_0: 1 },
      { id: 20, parent_id: 3, type_code: 'switch_nc', status_0: 2, normal_status_0: 1 },
      { id: 407, parent_id: 20, type_code: 'transformer', status_0: 1, normal_status_0: 1 },
    ];

    const consumers = new Map([
      [2, 5],
      [406, 12],
      [3, 4],
      [407, 18],
    ]);
    const orders = new Map([
      [406, 1],
      [20, 2],
      [407, 1],
    ]);

    const critical = new Map([
      [406, 1],
      [407, 2],
    ]);
    const criticalSamples = new Map([
      [406, ["Hospital Leste"]],
      [407, ["Hospital Oeste", "UTI Oeste"]],
    ]);
    const rollup = computeDownstreamRollup(
      equipmentRows,
      consumers,
      orders,
      critical,
      criticalSamples
    );

    // SE (1) deve somar ramo Leste (5+12=17) + ramo Oeste (4+18=22) = 39 consumidores e 4 ordens
    assert.equal(rollup.get(1).total_consumers_downstream, 39);
    assert.equal(rollup.get(1).total_open_orders_downstream, 4);
    assert.equal(rollup.get(1).total_critical_consumers_downstream, 3);
    assert.deepEqual(rollup.get(1).critical_sample_names, ["Hospital Leste", "Hospital Oeste"]);
    assert.deepEqual(rollup.get(406).critical_sample_names, ["Hospital Leste"]);
    assert.equal(rollup.get(1).is_deenergized_downstream, false);

    // RL Leste (10) soma TR Leste (12) e ignora a chave NA aberta (99) na contagem de equipamentos energizados
    assert.equal(rollup.get(10).total_consumers_downstream, 12);
    assert.equal(rollup.get(10).downstream_equipment_count, 1);
    assert.equal(rollup.get(406).is_deenergized_downstream, false);

    // CH Oeste (20) está aberta (status_0 = 2), logo 20 e 407 (TR Oeste a jusante) estão desenergizados
    assert.equal(rollup.get(20).is_deenergized_downstream, true);
    assert.equal(rollup.get(407).is_deenergized_downstream, true);
    assert.equal(rollup.get(20).total_consumers_downstream, 18);
    assert.equal(rollup.get(20).total_open_orders_downstream, 3);
  });
});
