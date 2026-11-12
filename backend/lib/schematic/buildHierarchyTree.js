'use strict';

/**
 * Constrói árvore a partir de lista plana { id, parent_id, ... }.
 * @param {Array<Record<string, unknown>>} rows
 * @param {number|null} rootId
 * @returns {Record<string, unknown>|null}
 */
function buildEquipmentTree(rows, rootId) {
  const byId = new Map();
  for (const r of rows) {
    byId.set(Number(r.id), {
      id: Number(r.id),
      parent_id: r.parent_id != null ? Number(r.parent_id) : null,
      label: r.label,
      type_code: r.type_code,
      type_label: r.type_label,
      location_desc: r.location_desc,
      lat: r.lat != null ? Number(r.lat) : null,
      lng: r.lng != null ? Number(r.lng) : null,
      operational_state: r.operational_state || null,
      downstream_rollup: r.downstream_rollup || null,
      children: [],
    });
  }
  let root = null;
  for (const node of byId.values()) {
    if (node.parent_id != null && byId.has(node.parent_id)) {
      byId.get(node.parent_id).children.push(node);
    } else if (rootId == null || node.id === Number(rootId)) {
      root = node;
    }
  }
  if (!root && rootId != null && byId.has(Number(rootId))) {
    root = byId.get(Number(rootId));
  }
  return root;
}

/**
 * Marca nós no caminho foco→fonte e irmãos (galhos).
 * @param {Record<string, unknown>|null} tree
 * @param {number[]} pathIds source-first or focus-first
 * @param {number} focusId
 */
function annotateTreePath(tree, pathIds, focusId) {
  const pathSet = new Set(pathIds.map(Number));
  function walk(node, parentOnPath) {
    if (!node) return;
    const id = Number(node.id);
    const onPath = pathSet.has(id);
    node.on_path = onPath;
    node.is_focus = id === Number(focusId);
    node.is_source = onPath && node.parent_id == null;
    node.is_branch = Boolean(parentOnPath && !onPath);
    for (const ch of node.children || []) {
      walk(ch, onPath);
    }
  }
  walk(tree, false);
  return tree;
}

module.exports = {
  buildEquipmentTree,
  annotateTreePath,
};
