/**
 * TabGis — Classificação primário / secundário (progressive disclosure SLD)
 * Primário: SE, alimentador, DJ, RL, chaves de tronco, NA
 * Secundário: ramais CH→FU→TR (e cargas)
 * Refs: hierarchy-focused SLD, progressive disclosure COI
 */
(function (global) {
  "use strict";

  function resolveKind(n) {
    const SYM = global.TabGisPrimaryNetworkGraph && global.TabGisPrimaryNetworkGraph.symbols;
    if (SYM && SYM.resolveKind) {
      return SYM.resolveKind(n.symbol_code, n.equipment_type_code || n.type_code);
    }
    return "device";
  }

  function childrenOf(topo, id) {
    const ids = (topo.childrenMap && topo.childrenMap.get(Number(id))) || [];
    return ids.map((cid) => topo.byId && topo.byId.get(Number(cid))).filter(Boolean);
  }

  function isAlwaysPrimary(kind) {
    return (
      kind === "source" ||
      kind === "olt" ||
      kind === "eta" ||
      kind === "citygate" ||
      kind === "feeder" ||
      kind === "breaker" ||
      kind === "recloser" ||
      kind === "tie"
    );
  }

  function isAlwaysSecondary(kind) {
    return kind === "fuse" || kind === "transformer" || kind === "load" || kind === "cto";
  }

  /**
   * Primário = backbone operacional.
   * props.branch_idx > 0 → ramal secundário (massa densa).
   * Seccionador de tronco (branch_idx 0 / CHT) permanece primário mesmo no fim da linha.
   */
  function isPrimary(n, topo, memo) {
    if (!n) return false;
    const id = Number(n.id);
    if (memo && memo.has(id)) return memo.get(id);
    const kind = resolveKind(n);
    const props = n.props && typeof n.props === "object" ? n.props : {};
    const branchIdx =
      props.branch_idx != null && props.branch_idx !== ""
        ? Number(props.branch_idx)
        : null;
    let result;
    if (branchIdx != null && !Number.isNaN(branchIdx) && branchIdx > 0) {
      result = false;
    } else if (isAlwaysPrimary(kind)) {
      result = true;
    } else if (isAlwaysSecondary(kind)) {
      result = false;
    } else if (branchIdx === 0) {
      result = true;
    } else {
      const kids = childrenOf(topo, id);
      if (!kids.length) {
        result = true;
      } else {
        const continues = kids.some((c) => {
          const ck = resolveKind(c);
          if (isAlwaysPrimary(ck)) return true;
          if (isAlwaysSecondary(ck)) return false;
          return isPrimary(c, topo, memo);
        });
        // Último seccionador do tronco: só tem ramais → ainda primário
        const onlyLaterals = kids.every((c) => !isPrimary(c, topo, memo));
        result = continues || onlyLaterals;
      }
    }
    if (memo) memo.set(id, result);
    return result;
  }

  function isLateralRoot(n, topo, memo) {
    if (!n || isPrimary(n, topo, memo)) return false;
    const kind = resolveKind(n);
    if (isAlwaysSecondary(kind)) return false;
    // seccionador / device que abre um ramal
    return kind === "disconnector" || kind === "switch" || kind === "device";
  }

  function collectSecondarySubtree(topo, root, memo, out, guard) {
    const id = Number(root.id);
    if (guard.has(id)) return;
    guard.add(id);
    out.push(root);
    childrenOf(topo, id).forEach((c) => {
      if (isPrimary(c, topo, memo)) return;
      collectSecondarySubtree(topo, c, memo, out, guard);
    });
  }

  function lateralsUnder(topo, primaryNode, memo) {
    const groups = [];
    childrenOf(topo, primaryNode.id).forEach((c) => {
      if (isPrimary(c, topo, memo)) return;
      const members = [];
      collectSecondarySubtree(topo, c, memo, members, new Set());
      groups.push({ root: c, members });
    });
    return groups;
  }

  function primaryChildren(topo, primaryNode, memo) {
    // Ties NA não continuam o tronco (evitam bifurcar / cortar a spine)
    return childrenOf(topo, primaryNode.id).filter((c) => {
      if (resolveKind(c) === "tie") return false;
      return isPrimary(c, topo, memo);
    });
  }

  /** Profundidade eléctrica só por filhos primários (para escolher tronco em bifurcações). */
  function primarySubtreeDepth(n, topo, memo, guard) {
    if (!n) return 0;
    const id = Number(n.id);
    if (guard.has(id)) return 0;
    guard.add(id);
    const kids = primaryChildren(topo, n, memo);
    if (!kids.length) return 1;
    let best = 0;
    kids.forEach((c) => {
      best = Math.max(best, primarySubtreeDepth(c, topo, memo, guard));
    });
    return 1 + best;
  }

  /**
   * Em bifurcação: continua pelo filho primário com maior profundidade.
   * Empate: preferir recloser/breaker; senão menor id (estável).
   */
  function pickSpineContinuation(pkids, topo, memo) {
    if (!pkids || !pkids.length) return null;
    if (pkids.length === 1) return pkids[0];
    let best = null;
    let bestDepth = -1;
    let bestRank = 99;
    const rank = (n) => {
      const k = resolveKind(n);
      if (k === "recloser") return 0;
      if (k === "breaker") return 1;
      if (k === "disconnector" || k === "switch") return 2;
      if (k === "feeder") return 3;
      return 4;
    };
    pkids.forEach((c) => {
      const d = primarySubtreeDepth(c, topo, memo, new Set());
      const r = rank(c);
      if (
        d > bestDepth ||
        (d === bestDepth && r < bestRank) ||
        (d === bestDepth && r === bestRank && Number(c.id) < Number(best.id))
      ) {
        best = c;
        bestDepth = d;
        bestRank = r;
      }
    });
    return best;
  }

  function extendSpineDownstream(spine, topo, memo) {
    let tip = spine[spine.length - 1];
    for (let i = 0; i < 48; i += 1) {
      const pkids = primaryChildren(topo, tip, memo);
      const next = pickSpineContinuation(pkids, topo, memo);
      if (!next) break;
      if (spine.some((n) => Number(n.id) === Number(next.id))) break;
      spine.push(next);
      tip = next;
    }
    return spine;
  }

  /**
   * Caminho primário da raiz até ao foco (sobe até fonte, desce só primários).
   * @param {number|null} preferId — nó primário a forçar como tronco (promover fork-spine)
   */
  function buildPrimarySpine(topo, memo, preferId) {
    const focus = topo.focusNode;
    const roots = (topo.roots && topo.roots.length
      ? topo.roots
      : (topo.nodes || []).filter((n) => !(topo.parentMap && topo.parentMap.has(Number(n.id))))
    ).filter((n) => isPrimary(n, topo, memo));
    const root = roots[0] || (topo.nodes || [])[0];
    if (!root) return [];

    const forcedId = preferId != null && preferId !== "" ? Number(preferId) : null;
    if (forcedId != null && topo.byId && topo.byId.has(forcedId)) {
      const prefer = topo.byId.get(forcedId);
      if (prefer && isPrimary(prefer, topo, memo)) {
        const up = [];
        let cur = prefer;
        const guard = new Set();
        while (cur && !guard.has(Number(cur.id))) {
          guard.add(Number(cur.id));
          if (isPrimary(cur, topo, memo)) up.unshift(cur);
          const pid = topo.parentMap && topo.parentMap.get(Number(cur.id));
          cur = pid != null && topo.byId ? topo.byId.get(pid) : null;
        }
        if (up.length) return extendSpineDownstream(up, topo, memo);
      }
    }

    // Preferir caminho raiz → foco (só nós primários)
    if (focus) {
      const up = [];
      let cur = focus;
      const guard = new Set();
      while (cur && !guard.has(Number(cur.id))) {
        guard.add(Number(cur.id));
        if (isPrimary(cur, topo, memo)) up.unshift(cur);
        const pid = topo.parentMap && topo.parentMap.get(Number(cur.id));
        cur = pid != null && topo.byId ? topo.byId.get(pid) : null;
      }
      if (up.length) {
        return extendSpineDownstream(up, topo, memo);
      }
    }

    // Sem foco: tronco pela maior profundidade em cada bifurcação
    return extendSpineDownstream([root], topo, memo);
  }

  function nodeContainsFocus(topo, rootId, focusId, guard) {
    if (focusId == null) return false;
    if (Number(rootId) === Number(focusId)) return true;
    if (guard.has(Number(rootId))) return false;
    guard.add(Number(rootId));
    const kids = (topo.childrenMap && topo.childrenMap.get(Number(rootId))) || [];
    return kids.some((cid) => nodeContainsFocus(topo, cid, focusId, guard));
  }

  /**
   * Cadeia de bay SE: feeder/breaker de saída + até maxHops de DJ/RL/CH (primários).
   * Não inclui nós já no tronco dominante (spineIds).
   */
  function collectBayExitChain(root, topo, memo, spineIds, maxHops) {
    if (!root) return [];
    const chain = [root];
    let tip = root;
    const hops = maxHops != null ? maxHops : 2;
    for (let h = 0; h < hops; h += 1) {
      // Bay de SE: só DJ/RL na cadeia (CH/LOTO ficam no tronco após promote)
      const pkids = primaryChildren(topo, tip, memo).filter((c) => {
        if (spineIds && spineIds.has(Number(c.id))) return false;
        const k = resolveKind(c);
        return k === "breaker" || k === "recloser";
      });
      if (!pkids.length) break;
      const next =
        pkids.length > 1 ? pickSpineContinuation(pkids, topo, memo) : pkids[0];
      if (!next || chain.some((n) => Number(n.id) === Number(next.id))) break;
      chain.push(next);
      tip = next;
    }
    return chain;
  }

  global.TabGisPrimaryNetworkGraph = global.TabGisPrimaryNetworkGraph || {};
  global.TabGisPrimaryNetworkGraph.classify = {
    resolveKind,
    isPrimary,
    isLateralRoot,
    lateralsUnder,
    primaryChildren,
    primarySubtreeDepth,
    pickSpineContinuation,
    collectBayExitChain,
    buildPrimarySpine,
    nodeContainsFocus,
    childrenOf,
  };
})(typeof window !== "undefined" ? window : globalThis);
