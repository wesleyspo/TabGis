'use strict';

const { classifyEquipmentOperationalState } = require('./enrichOperationalState');

/**
 * Determina a raia (lane) didática de um nó esquemático:
 * - 'source'   : Subestação / Barramento / Alimentador tronco raiz
 * - 'east'     : Ramal Leste (ou ramal primário 1)
 * - 'west'     : Ramal Oeste (ou ramal primário 2)
 * - 'tie'      : Chave NA de Socorro / Fronteira entre alimentadores
 * - 'backbone' : Tronco linear (vistas ladder sequenciais)
 *
 * @param {object} node
 * @returns {'source'|'east'|'west'|'tie'|'backbone'}
 */
function resolveNodeLane(node) {
  const props = node && typeof node.props === 'object' && node.props !== null ? node.props : {};
  const branch = String(props.branch || '').toLowerCase().trim();
  const sym = String(node.symbol_code || node.equipment_type_code || '').toLowerCase().trim();
  const op = node.operational_state || {};

  if (op.is_tie_switch || sym === 'tie_switch_no' || branch === 'tie_east_west' || branch === 'tie') {
    return 'tie';
  }
  if (branch === 'root' || sym === 'substation' || sym === 'busbar') {
    return 'source';
  }
  if (branch === 'east' || branch.startsWith('leste')) {
    return 'east';
  }
  if (branch === 'west' || branch.startsWith('oeste')) {
    return 'west';
  }
  if (sym === 'feeder' && !branch) {
    return 'source';
  }
  return 'backbone';
}

/**
 * Gera os selos (badges) didáticos humanos para exibição imediata no COI/COD.
 *
 * @param {object} opState
 * @param {boolean} deenergizedByUpstream
 * @param {string[]} upstreamOpenPhases
 * @returns {Array<{code: string, label_pt: string, severity: 'ok'|'warn'|'danger'|'tie'|'info'}>}
 */
function buildDidacticBadges(opState, deenergizedByUpstream, upstreamOpenPhases) {
  const badges = [];
  if (!opState) return badges;

  if (opState.has_hold_tag) {
    badges.push({
      code: 'HOLD_TAG',
      label_pt: '🔒 BLOQUEIO SCADA / LOTO',
      severity: 'danger',
    });
  }

  if (opState.is_tie_switch) {
    if (opState.is_fully_open) {
      badges.push({
        code: 'TIE_NA_OPEN',
        label_pt: 'NA · SOCORRO (ABERTA)',
        severity: 'tie',
      });
    } else {
      badges.push({
        code: 'TIE_NA_CLOSED',
        label_pt: '🔄 SOCORRO ATIVO (FECHADA)',
        severity: 'warn',
      });
    }
  } else if (opState.is_abnormal_state) {
    const openPh = Array.isArray(opState.open_phases) && opState.open_phases.length
      ? ` (${opState.open_phases.join(',')})`
      : '';
    badges.push({
      code: 'ABNORMAL_STATE',
      label_pt: `⚠️ FORA DO NORMAL${openPh}`,
      severity: 'danger',
    });
  } else if (opState.is_fully_open) {
    badges.push({
      code: 'OPEN_ISOLATED',
      label_pt: 'ABERTA · ISOLADA',
      severity: 'info',
    });
  } else {
    badges.push({
      code: 'NORMAL_ENERGIZED',
      label_pt: 'NF · ENERGIZADO',
      severity: 'ok',
    });
  }

  if (deenergizedByUpstream) {
    const phTxt = upstreamOpenPhases && upstreamOpenPhases.length
      ? ` [Fase ${upstreamOpenPhases.join(',')} s/ tensão]`
      : ' [Trecho Desenergizado]';
    badges.push({
      code: 'DOWNSTREAM_AFFECTED',
      label_pt: `⚡ JUSANTE AFETADO${phTxt}`,
      severity: 'warn',
    });
  }

  return badges;
}

/**
 * Constrói o layout didático ortogonal e propaga o estado elétrico/operacional
 * ao longo das arestas (identificando trechos a jusante desenergizados ou com perda de fase).
 *
 * @param {Array<object>} nodes
 * @param {Array<object>} edges
 * @returns {object}
 */
function buildDidacticLayout(nodes, edges) {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const safeEdges = Array.isArray(edges) ? edges : [];

  const nodeById = new Map();
  const childrenByNodeId = new Map();
  const incomingEdgeByNodeId = new Map();

  for (const raw of safeNodes) {
    const id = Number(raw.id);
    const opState =
      raw.operational_state ||
      classifyEquipmentOperationalState({
        type_code: raw.equipment_type_code || raw.symbol_code,
        status_0: raw.status_0,
        status_1: raw.status_1,
        status_2: raw.status_2,
        status_3: raw.status_3,
        normal_status_0: raw.normal_status_0,
        normal_status_1: raw.normal_status_1,
        normal_status_2: raw.normal_status_2,
        normal_status_3: raw.normal_status_3,
        monitoring_status_id: raw.monitoring_status_id,
        props: raw.props,
      });
    const clone = {
      ...raw,
      id,
      operational_state: opState,
      lane: resolveNodeLane({ ...raw, operational_state: opState }),
    };
    nodeById.set(id, clone);
    childrenByNodeId.set(id, []);
  }

  for (const edge of safeEdges) {
    const fromId = Number(edge.from_node_id);
    const toId = Number(edge.to_node_id);
    const kind = String(edge.edge_kind || '').toLowerCase();
    // Não propaga árvore radial através de chave de interligação NA aberta
    const toNode = nodeById.get(toId);
    if (kind === 'tie_open' || (toNode && toNode.lane === 'tie' && toNode.operational_state?.is_fully_open)) {
      if (!incomingEdgeByNodeId.has(toId)) incomingEdgeByNodeId.set(toId, edge);
      continue;
    }
    if (childrenByNodeId.has(fromId) && nodeById.has(toId)) {
      childrenByNodeId.get(fromId).push(toId);
      incomingEdgeByNodeId.set(toId, edge);
    }
  }

  // Raízes = nós sem aresta de entrada radial (exceto tie switches)
  const roots = [];
  for (const [id, n] of nodeById.entries()) {
    if (!incomingEdgeByNodeId.has(id) && n.lane !== 'tie') {
      roots.push(id);
    }
  }
  if (!roots.length && safeNodes.length) {
    roots.push(Number(safeNodes[0].id));
  }

  const upstreamStateByNodeId = new Map();
  const visited = new Set();

  function propagateDfs(nodeId, inheritedOpenPhases, inheritedFullyOpen) {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const n = nodeById.get(nodeId);
    if (!n) return;

    const op = n.operational_state || {};
    const ownOpenPhases = Array.isArray(op.open_phases) ? op.open_phases : [];
    const combinedOpenPhases = Array.from(new Set([...inheritedOpenPhases, ...ownOpenPhases]));
    const isDeenergizedUpstream = inheritedFullyOpen || inheritedOpenPhases.length > 0;

    upstreamStateByNodeId.set(nodeId, {
      deenergized_by_upstream: isDeenergizedUpstream,
      upstream_open_phases: inheritedOpenPhases,
      effective_open_phases: combinedOpenPhases,
      effective_deenergized: inheritedFullyOpen || op.is_fully_open || combinedOpenPhases.length === 3,
    });

    const nextFullyOpen = Boolean(inheritedFullyOpen || op.is_fully_open);
    const kids = childrenByNodeId.get(nodeId) || [];
    for (const kId of kids) {
      propagateDfs(kId, combinedOpenPhases, nextFullyOpen);
    }
  }

  for (const rId of roots) {
    propagateDfs(rId, [], false);
  }

  const lanes = {
    source: [],
    east: [],
    west: [],
    tie: [],
    backbone: [],
  };

  const didacticNodes = [];
  for (const raw of safeNodes) {
    const id = Number(raw.id);
    const n = nodeById.get(id);
    const up = upstreamStateByNodeId.get(id) || {
      deenergized_by_upstream: false,
      upstream_open_phases: [],
      effective_open_phases: n.operational_state?.open_phases || [],
      effective_deenergized: Boolean(n.operational_state?.is_fully_open),
    };
    const inEdge = incomingEdgeByNodeId.get(id) || null;
    const badges = buildDidacticBadges(
      n.operational_state,
      up.deenergized_by_upstream,
      up.upstream_open_phases
    );

    const enriched = {
      ...n,
      upstream_effect: up,
      didactic_badges: badges,
      incoming_edge: inEdge
        ? {
            id: inEdge.id,
            label: inEdge.label || null,
            edge_kind: inEdge.edge_kind || 'line',
            active_power_kw: inEdge.active_power_kw != null ? Number(inEdge.active_power_kw) : null,
            reactive_power_kvar:
              inEdge.reactive_power_kvar != null ? Number(inEdge.reactive_power_kvar) : null,
          }
        : null,
    };
    didacticNodes.push(enriched);
    lanes[n.lane].push(enriched);
  }

  const hasBranches = lanes.east.length > 0 || lanes.west.length > 0 || lanes.tie.length > 0;

  return {
    layout_kind: hasBranches ? 'orthogonal_branches' : 'ladder_backbone',
    has_branches: hasBranches,
    lanes,
    nodes: didacticNodes,
  };
}

/**
 * Valida e calcula a transição de manobra (Etapa 3: Abrir / Fechar / Restaurar Normal)
 * respeitando a trava de segurança de Bloqueio SCADA / Hold Tag (LOTO).
 *
 * @param {object} equipment - Linha atual de gis.equipment
 * @param {object} actionBody - { action: 'open'|'close'|'restore_normal'|'set_phases', phases?: {A,B,C}, hold_tag?: boolean }
 * @returns {{ ok: boolean, status?: number, error?: string, code?: string, nextState?: object }}
 */
function validateAndComputeSwitchTransition(equipment, actionBody) {
  if (!equipment || typeof equipment !== 'object') {
    return { ok: false, status: 404, error: 'Equipment not found' };
  }
  const body = actionBody && typeof actionBody === 'object' ? actionBody : {};
  const action = String(body.action || '').toLowerCase().trim();

  const currentOp = classifyEquipmentOperationalState(equipment);
  const currentHold = Boolean(currentOp.has_hold_tag);

  // Alteração explícita de Hold Tag (LOTO)
  let nextMonitoringId =
    equipment.monitoring_status_id != null ? Number(equipment.monitoring_status_id) : 1;
  if (typeof body.hold_tag === 'boolean') {
    nextMonitoringId = body.hold_tag ? 3 : 1;
  }

  // Se o equipamento está com Hold Tag (bloqueio SCADA/LOTO) e a ação tenta manobrar fases sem remover o bloqueio:
  if (
    currentHold &&
    body.hold_tag !== false &&
    (action === 'open' || action === 'close' || action === 'restore_normal' || action === 'set_phases')
  ) {
    return {
      ok: false,
      status: 409,
      code: 'HOLD_TAG_LOCKED',
      error:
        'Manobra bloqueada por segurança operacional: equipamento com Bloqueio SCADA / Hold Tag (LOTO) ativo.',
    };
  }

  let s0 = Number(equipment.status_0 ?? 1);
  let s1 = Number(equipment.status_1 ?? 1);
  let s2 = Number(equipment.status_2 ?? 1);
  let s3 = Number(equipment.status_3 ?? 1);

  const n0 = Number(equipment.normal_status_0 ?? 1);
  const n1 = Number(equipment.normal_status_1 ?? 1);
  const n2 = Number(equipment.normal_status_2 ?? 1);
  const n3 = Number(equipment.normal_status_3 ?? 1);

  if (action === 'open') {
    s0 = 2;
    s1 = 2;
    s2 = 2;
    s3 = 2;
  } else if (action === 'close') {
    s0 = 1;
    s1 = 1;
    s2 = 1;
    s3 = 1;
  } else if (action === 'restore_normal') {
    s0 = n0;
    s1 = n1;
    s2 = n2;
    s3 = n3;
  } else if (action === 'set_phases' && body.phases && typeof body.phases === 'object') {
    if (body.phases.A === 1 || body.phases.A === 2) s1 = Number(body.phases.A);
    if (body.phases.B === 1 || body.phases.B === 2) s2 = Number(body.phases.B);
    if (body.phases.C === 1 || body.phases.C === 2) s3 = Number(body.phases.C);
    s0 = s1 === 2 || s2 === 2 || s3 === 2 ? 2 : 1;
  } else if (typeof body.hold_tag !== 'boolean') {
    return {
      ok: false,
      status: 400,
      error: "Invalid action. Expected 'open', 'close', 'restore_normal', 'set_phases', or 'hold_tag'.",
    };
  }

  const updatedEq = {
    ...equipment,
    status_0: s0,
    status_1: s1,
    status_2: s2,
    status_3: s3,
    monitoring_status_id: nextMonitoringId,
  };

  return {
    ok: true,
    nextState: {
      status_0: s0,
      status_1: s1,
      status_2: s2,
      status_3: s3,
      monitoring_status_id: nextMonitoringId,
      operational_state: classifyEquipmentOperationalState(updatedEq),
    },
  };
}

/**
 * Etapa 3 (E3.2): Assistente de Isolamento de Falha e Recomposição (Socorro NA).
 * Dado um nó alvo no diagrama, identifica a chave seccionadora/religador a montante
 * para isolar o trecho e a chave NA de socorro disponível para transferência de carga.
 *
 * @param {number} targetNodeId
 * @param {Array<object>} nodes
 * @param {Array<object>} edges
 * @returns {object}
 */
function computeIsolationAndRestorationPlan(targetNodeId, nodes, edges) {
  const layout = buildDidacticLayout(nodes, edges);
  const byId = new Map(layout.nodes.map((n) => [Number(n.id), n]));
  const target = byId.get(Number(targetNodeId));
  if (!target) {
    return { found: false };
  }

  const parentByNodeId = new Map();
  for (const e of Array.isArray(edges) ? edges : []) {
    if (String(e.edge_kind || '') === 'tie_open') continue;
    parentByNodeId.set(Number(e.to_node_id), Number(e.from_node_id));
  }

  const switchTypes = new Set(['recloser', 'switch_nc', 'breaker', 'fuse']);
  let curId = Number(target.id);
  let isolatingSwitch = null;
  let steps = 0;
  while (curId && steps < 32) {
    const n = byId.get(curId);
    const sym = String(n?.symbol_code || n?.equipment_type_code || '').toLowerCase();
    if (n && switchTypes.has(sym)) {
      isolatingSwitch = n;
      break;
    }
    curId = parentByNodeId.get(curId);
    steps += 1;
  }

  const tieSwitch = layout.lanes.tie[0] || null;
  const hasHoldConflict = Boolean(isolatingSwitch?.operational_state?.has_hold_tag);

  return {
    found: true,
    target_node_id: Number(target.id),
    target_label: target.label,
    isolating_switch: isolatingSwitch
      ? {
          node_id: isolatingSwitch.id,
          equipment_id: isolatingSwitch.equipment_id,
          label: isolatingSwitch.label,
          has_hold_tag: hasHoldConflict,
        }
      : null,
    restoration_tie_switch: tieSwitch
      ? {
          node_id: tieSwitch.id,
          equipment_id: tieSwitch.equipment_id,
          label: tieSwitch.label,
          is_currently_open: Boolean(tieSwitch.operational_state?.is_fully_open),
        }
      : null,
    recommendation_pt: isolatingSwitch
      ? `Isolar trecho pela chave ${isolatingSwitch.label}${
          hasHoldConflict ? ' (ATENÇÃO: equipa com Bloqueio LOTO ativo)' : ''
        }${
          tieSwitch
            ? ` e avaliar socorro pela chave NA ${tieSwitch.label}.`
            : '.'
        }`
      : 'Elemento no tronco principal (subestação/alimentador).',
  };
}

module.exports = {
  resolveNodeLane,
  buildDidacticBadges,
  buildDidacticLayout,
  validateAndComputeSwitchTransition,
  computeIsolationAndRestorationPlan,
};

