'use strict';

/**
 * TabGis Trace (Trilha) — motor de caminho com dependência e precedência.
 *
 * Dado um grafo de equipamentos ligados por parent_equipment_id, calcula o
 * caminho origem → destino via LCA (lowest common ancestor), produzindo:
 * - keys: todas as chaves no caminho
 * - hops: cada equipamento com parent_id (predecessor) e child_id (sucessor)
 * - edges / dependencies: contrato explícito de precedência
 */

/**
 * @typedef {object} TraceEquipment
 * @property {number} id
 * @property {number|null} [parent_id]
 * @property {string} [label]
 * @property {string} [location_desc]
 * @property {string} [type_code]
 * @property {string} [type_label]
 * @property {number|null} [lat]
 * @property {number|null} [lng]
 */

/**
 * Sobe até à raiz: [equipamento, …, raiz].
 * @param {number} startId
 * @param {Map<number, TraceEquipment>} byId
 * @param {number} [maxDepth=64]
 * @returns {number[]}
 */
function ancestorsToRoot(startId, byId, maxDepth = 64) {
  const chain = [];
  let cur = Number(startId);
  const seen = new Set();
  for (let i = 0; i < maxDepth; i += 1) {
    if (!Number.isInteger(cur) || cur < 1 || seen.has(cur)) break;
    if (!byId.has(cur)) break;
    seen.add(cur);
    chain.push(cur);
    const p = byId.get(cur).parent_id;
    if (p == null) break;
    cur = Number(p);
  }
  return chain;
}

/**
 * Caminho de nós (ids) de from → to via LCA na árvore parent_id.
 * @param {number} fromId
 * @param {number} toId
 * @param {Map<number, TraceEquipment>} byId
 * @returns {{ pathIds: number[], lcaId: number|null, direction: string, reachable: boolean, reason?: string }}
 */
function resolvePathIds(fromId, toId, byId) {
  const from = Number(fromId);
  const to = Number(toId);
  if (!byId.has(from) || !byId.has(to)) {
    return {
      pathIds: [],
      lcaId: null,
      direction: 'none',
      reachable: false,
      reason: 'equipment_not_found',
    };
  }
  if (from === to) {
    return {
      pathIds: [from],
      lcaId: from,
      direction: 'identity',
      reachable: true,
    };
  }

  const fromUp = ancestorsToRoot(from, byId);
  const toUp = ancestorsToRoot(to, byId);
  const fromSet = new Set(fromUp);
  let lcaId = null;
  for (const id of toUp) {
    if (fromSet.has(id)) {
      lcaId = id;
      break;
    }
  }
  if (lcaId == null) {
    return {
      pathIds: [],
      lcaId: null,
      direction: 'none',
      reachable: false,
      reason: 'disconnected_trees',
    };
  }

  const fromIdx = fromUp.indexOf(lcaId);
  const toIdx = toUp.indexOf(lcaId);
  const upPart = fromUp.slice(0, fromIdx + 1); // from … lca
  const downPart = toUp.slice(0, toIdx).reverse(); // lca+1 … to
  const pathIds = [...upPart, ...downPart];

  let direction = 'up_then_down';
  if (fromIdx === 0 && downPart.length) direction = 'downstream';
  else if (toIdx === 0 && upPart.length > 1) direction = 'upstream';
  else if (fromIdx === 0 && toIdx === 0) direction = 'identity';

  return { pathIds, lcaId, direction, reachable: true };
}

/**
 * @param {TraceEquipment} eq
 * @param {object} extra
 */
function hopFromEquipment(eq, extra) {
  return {
    precedence: extra.precedence,
    equipment_id: eq.id,
    parent_id: extra.parent_id,
    child_id: extra.child_id,
    network_parent_id: eq.parent_id != null ? Number(eq.parent_id) : null,
    role: extra.role,
    label: eq.label != null ? eq.label : eq.location_desc || null,
    location_desc: eq.location_desc != null ? eq.location_desc : null,
    type_code: eq.type_code != null ? eq.type_code : null,
    type_label: eq.type_label != null ? eq.type_label : null,
    lat: eq.lat != null ? Number(eq.lat) : null,
    lng: eq.lng != null ? Number(eq.lng) : null,
    operational_state: eq.operational_state != null ? eq.operational_state : null,
    downstream_rollup: eq.downstream_rollup != null ? eq.downstream_rollup : null,
  };
}

/**
 * Constrói o contrato Trace a partir de equipamentos indexados por id.
 * @param {number} fromId
 * @param {number} toId
 * @param {Iterable<TraceEquipment>|Map<number, TraceEquipment>} equipmentList
 * @returns {Record<string, unknown>}
 */
function buildDependencyPath(fromId, toId, equipmentList) {
  /** @type {Map<number, TraceEquipment>} */
  const byId =
    equipmentList instanceof Map
      ? equipmentList
      : new Map(
          [...equipmentList].map((e) => [
            Number(e.id),
            {
              ...e,
              id: Number(e.id),
              parent_id: e.parent_id != null ? Number(e.parent_id) : null,
            },
          ])
        );

  const resolved = resolvePathIds(fromId, toId, byId);
  if (!resolved.reachable) {
    return {
      module: 'trace',
      version: 1,
      from_id: Number(fromId),
      to_id: Number(toId),
      reachable: false,
      reason: resolved.reason || 'unreachable',
      lca_id: null,
      direction: 'none',
      keys: [],
      hops: [],
      edges: [],
      dependencies: [],
    };
  }

  const { pathIds, lcaId, direction } = resolved;
  const hops = [];
  const edges = [];
  const dependencies = [];

  for (let i = 0; i < pathIds.length; i += 1) {
    const id = pathIds[i];
    const eq = byId.get(id);
    const parent_id = i > 0 ? pathIds[i - 1] : null;
    const child_id = i < pathIds.length - 1 ? pathIds[i + 1] : null;
    let role = 'transit';
    if (pathIds.length === 1) role = 'origin_destination';
    else if (i === 0) role = 'origin';
    else if (i === pathIds.length - 1) role = 'destination';
    else if (id === lcaId) role = 'lca';

    hops.push(
      hopFromEquipment(eq, {
        precedence: i + 1,
        parent_id,
        child_id,
        role,
      })
    );

    if (child_id != null) {
      edges.push({
        precedence: i + 1,
        from_id: id,
        to_id: child_id,
        kind: 'feeds',
      });
      dependencies.push({
        precedence: i + 1,
        equipment_id: child_id,
        depends_on_id: id,
        relation: 'network_feed',
      });
    }
  }

  return {
    module: 'trace',
    version: 1,
    from_id: Number(fromId),
    to_id: Number(toId),
    reachable: true,
    lca_id: lcaId,
    direction,
    keys: pathIds.slice(),
    hops,
    edges,
    dependencies,
  };
}

module.exports = {
  ancestorsToRoot,
  resolvePathIds,
  buildDependencyPath,
};
