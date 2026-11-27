'use strict';

/**
 * TabGis — Etapa 1 (E1.2): Classificação de Estado Operacional e Rollup a Jusante
 * para o Framework Didático de Diagramas de Rede e Unifilares.
 *
 * Responsáveis: carlos-web-diagramas, pedro-postgis, ana-funcional
 */

/**
 * Classifica o estado operacional de um equipamento GIS comparando o estado atual
 * (`status_0..3`) com o estado normal de projeto (`normal_status_0..3`), tipo de chave
 * e bloqueio de segurança SCADA (`monitoring_status_id` / `props`).
 *
 * Convenção `ref.connection_state`:
 *   1 = connected (Fechado / Energizado)
 *   2 = disconnected (Aberto / Seccionado)
 *   3 = predicted (Previsto / Simulado)
 *
 * Convenção `ref.monitoring_status`:
 *   1 = telemetered (SCADA OK)
 *   2 = no_comm (Sem comunicação)
 *   3 = hold_tag (Bloqueio de Segurança / Tag SCADA / LOTO)
 *   4 = manual_local (Operação Manual)
 *
 * @param {Record<string, unknown>} eq
 * @returns {Record<string, unknown>}
 */
function classifyEquipmentOperationalState(eq) {
  if (!eq || typeof eq !== 'object') {
    return {
      state_kind: 'unknown',
      badge_code: 'DESCONHECIDO',
      is_abnormal_state: false,
      is_tie_switch: false,
      has_hold_tag: false,
      monitoring_code: null,
      phases: {
        a: null,
        b: null,
        c: null,
        normal_a: null,
        normal_b: null,
        normal_c: null,
        open_phases: [],
      },
    };
  }

  const s0 = eq.status_0 != null ? Number(eq.status_0) : null;
  const s1 = eq.status_1 != null ? Number(eq.status_1) : null;
  const s2 = eq.status_2 != null ? Number(eq.status_2) : null;
  const s3 = eq.status_3 != null ? Number(eq.status_3) : null;

  const n0 = eq.normal_status_0 != null ? Number(eq.normal_status_0) : 1;
  const n1 = eq.normal_status_1 != null ? Number(eq.normal_status_1) : n0;
  const n2 = eq.normal_status_2 != null ? Number(eq.normal_status_2) : n0;
  const n3 = eq.normal_status_3 != null ? Number(eq.normal_status_3) : n0;

  const typeCode = eq.type_code ? String(eq.type_code).toLowerCase() : '';
  const monId = eq.monitoring_status_id != null ? Number(eq.monitoring_status_id) : null;
  const monCode = eq.monitoring_status_code
    ? String(eq.monitoring_status_code).toLowerCase()
    : monId === 3
      ? 'hold_tag'
      : monId === 2
        ? 'no_comm'
        : monId === 4
          ? 'manual_local'
          : monId === 1
            ? 'telemetered'
            : null;

  const props = eq.props && typeof eq.props === 'object' ? eq.props : {};
  const hasHoldTag = Boolean(monId === 3 || monCode === 'hold_tag' || props.hold_tag === true);
  const isTieSwitch = Boolean(
    typeCode === 'tie_switch_no' || n0 === 2 || props.is_tie === true
  );

  const openPhases = [];
  if (s1 === 2) openPhases.push('A');
  if (s2 === 2) openPhases.push('B');
  if (s3 === 2) openPhases.push('C');

  const phaseStatuses = [s1, s2, s3].filter((v) => v != null);
  const hasPhaseDivergence =
    phaseStatuses.length > 1 && new Set(phaseStatuses).size > 1;
  const hasPhaseMismatchFromNormal =
    (s1 != null && s1 !== n1) ||
    (s2 != null && s2 !== n2) ||
    (s3 != null && s3 !== n3);

  let stateKind = 'unknown';
  let badgeCode = 'DESCONHECIDO';

  if (s0 == null) {
    stateKind = 'unknown';
    badgeCode = 'SEM_ESTADO';
  } else if (isTieSwitch && s0 === 2 && n0 === 2) {
    stateKind = 'open_normal_tie';
    badgeCode = 'NA_SOCORRO';
  } else if (isTieSwitch && s0 === 1 && n0 === 2) {
    stateKind = 'abnormal_closed_tie';
    badgeCode = 'NA_FECHADA_SOCORRO';
  } else if (hasPhaseDivergence) {
    stateKind = 'phase_imbalance';
    badgeCode = `FASE_ABERTA_${openPhases.join('') || 'PARCIAL'}`;
  } else if (s0 === 2 && n0 === 1) {
    stateKind = 'abnormal_open';
    badgeCode = 'ANORMAL_ABERTA';
  } else if (s0 === 1 && n0 === 1 && hasPhaseMismatchFromNormal) {
    stateKind = 'phase_imbalance';
    badgeCode = `FASE_ABERTA_${openPhases.join('') || 'PARCIAL'}`;
  } else if (s0 === 1 && n0 === 1) {
    stateKind = 'energized_normal';
    badgeCode = 'NF_OK';
  } else if (s0 === 2 && n0 === 2) {
    stateKind = 'open_normal_tie';
    badgeCode = 'NA_SOCORRO';
  } else {
    stateKind = s0 === 1 ? 'energized_normal' : 'abnormal_open';
    badgeCode = s0 === 1 ? 'NF_OK' : 'ANORMAL_ABERTA';
  }

  const isAbnormalState =
    stateKind === 'abnormal_open' ||
    stateKind === 'abnormal_closed_tie' ||
    stateKind === 'phase_imbalance';

  const isFullyOpen =
    openPhases.length === 3 ||
    (s0 === 2 && openPhases.length === 0);

  return {
    state_kind: stateKind,
    badge_code: badgeCode,
    is_abnormal_state: isAbnormalState,
    is_tie_switch: isTieSwitch,
    is_fully_open: isFullyOpen,
    open_phases: openPhases,
    has_hold_tag: hasHoldTag,
    monitoring_status_id: monId,
    monitoring_code: monCode,
    phases: {
      a: s1,
      b: s2,
      c: s3,
      normal_a: n1,
      normal_b: n2,
      normal_c: n3,
      open_phases: openPhases,
    },
  };
}

/**
 * Calcula o rollup recursivo a jusante (consumidores diretos + acumulados,
 * ordens OMS abertas diretas + acumuladas, e propagação de desenergização)
 * para uma coleção de equipamentos com `id` e `parent_id` (ou `parent_equipment_id`).
 *
 * @param {Array<Record<string, unknown>>} equipmentRows
 * @param {Map<number, number>|Record<string, number>} [consumerCountsByEqId]
 * @param {Map<number, number>|Record<string, number>} [orderCountsByEqId]
 * @param {Map<number, number>|Record<string, number>} [criticalCountsByEqId]
 * @param {Map<number, string[]>|Record<string, string[]>} [criticalSamplesByEqId]
 * @returns {Map<number, Record<string, unknown>>}
 */
function computeDownstreamRollup(
  equipmentRows,
  consumerCountsByEqId = new Map(),
  orderCountsByEqId = new Map(),
  criticalCountsByEqId = new Map(),
  criticalSamplesByEqId = new Map()
) {
  const getCount = (store, id) => {
    if (!store) return 0;
    if (store instanceof Map) return Number(store.get(id) || 0);
    return Number(store[id] || store[String(id)] || 0);
  };
  const getSamples = (store, id) => {
    if (!store) return [];
    const raw = store instanceof Map ? store.get(id) : store[id] || store[String(id)];
    if (!Array.isArray(raw)) return [];
    return raw.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 3);
  };
  const mergeSamples = (base, extra, limit = 2) => {
    const out = [...(base || [])];
    for (const s of extra || []) {
      if (out.length >= limit) break;
      if (s && !out.includes(s)) out.push(s);
    }
    return out;
  };

  const byId = new Map();
  const childrenById = new Map();

  for (const r of equipmentRows || []) {
    const id = Number(r.id != null ? r.id : r.equipment_id);
    if (!Number.isInteger(id) || id < 1) continue;
    const rawParent =
      r.parent_id !== undefined ? r.parent_id : r.parent_equipment_id;
    const parentId =
      rawParent != null && Number.isInteger(Number(rawParent)) && Number(rawParent) > 0
        ? Number(rawParent)
        : null;
    byId.set(id, { ...r, id, parent_id: parentId });
    if (!childrenById.has(id)) childrenById.set(id, []);
  }

  for (const node of byId.values()) {
    if (node.parent_id != null && byId.has(node.parent_id)) {
      childrenById.get(node.parent_id).push(node.id);
    }
  }

  // 1. Propagação top-down de desenergização (se um ancestral está aberto status_0 === 2, jusante fica desenergizado)
  const deenergizedById = new Map();
  function isNodeOpen(node) {
    const s0 = node.status_0 != null ? Number(node.status_0) : 1;
    return s0 === 2;
  }

  function resolveDeenergized(id, visited = new Set()) {
    if (deenergizedById.has(id)) return deenergizedById.get(id);
    if (visited.has(id)) return false;
    visited.add(id);
    const node = byId.get(id);
    if (!node) return false;
    if (isNodeOpen(node)) {
      deenergizedById.set(id, true);
      return true;
    }
    if (node.parent_id != null && byId.has(node.parent_id)) {
      const parentDeenergized = resolveDeenergized(node.parent_id, visited);
      deenergizedById.set(id, parentDeenergized);
      return parentDeenergized;
    }
    deenergizedById.set(id, false);
    return false;
  }

  for (const id of byId.keys()) {
    resolveDeenergized(id);
  }

  // 2. Soma recursiva bottom-up de consumidores e ordens a jusante
  const memo = new Map();
  function rollupNode(id, stack = new Set()) {
    if (memo.has(id)) return memo.get(id);
    const directConsumers = getCount(consumerCountsByEqId, id);
    const directOrders = getCount(orderCountsByEqId, id);
    const directCritical = getCount(criticalCountsByEqId, id);
    const directSamples = getSamples(criticalSamplesByEqId, id);
    if (stack.has(id)) {
      return {
        direct_consumers: directConsumers,
        total_consumers_downstream: directConsumers,
        direct_open_orders: directOrders,
        total_open_orders_downstream: directOrders,
        direct_critical_consumers: directCritical,
        total_critical_consumers_downstream: directCritical,
        critical_sample_names: directSamples.slice(0, 2),
        downstream_equipment_count: 0,
        is_deenergized_downstream: Boolean(deenergizedById.get(id)),
      };
    }
    stack.add(id);
    let totalConsumers = directConsumers;
    let totalOrders = directOrders;
    let totalCritical = directCritical;
    let sampleNames = directSamples.slice(0, 2);
    let downstreamEqCount = 0;

    const children = childrenById.get(id) || [];
    for (const childId of children) {
      const childNode = byId.get(childId);
      // Chaves NA abertas (tie_switch_no abertas) não somam carga permanente ao alimentador de origem
      const childState = classifyEquipmentOperationalState(childNode);
      if (childState.state_kind === 'open_normal_tie') {
        continue;
      }
      const cRoll = rollupNode(childId, stack);
      totalConsumers += cRoll.total_consumers_downstream;
      totalOrders += cRoll.total_open_orders_downstream;
      totalCritical += cRoll.total_critical_consumers_downstream || 0;
      sampleNames = mergeSamples(sampleNames, cRoll.critical_sample_names, 2);
      downstreamEqCount += 1 + cRoll.downstream_equipment_count;
    }
    stack.delete(id);

    const res = {
      direct_consumers: directConsumers,
      total_consumers_downstream: totalConsumers,
      direct_open_orders: directOrders,
      total_open_orders_downstream: totalOrders,
      direct_critical_consumers: directCritical,
      total_critical_consumers_downstream: totalCritical,
      critical_sample_names: sampleNames,
      downstream_equipment_count: downstreamEqCount,
      is_deenergized_downstream: Boolean(deenergizedById.get(id)),
    };
    memo.set(id, res);
    return res;
  }

  const result = new Map();
  for (const id of byId.keys()) {
    result.set(id, rollupNode(id));
  }
  return result;
}

module.exports = {
  classifyEquipmentOperationalState,
  computeDownstreamRollup,
};
