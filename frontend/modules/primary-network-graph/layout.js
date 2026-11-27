/**
 * TabGis — Layout SLD hierárquico (tronco primário + ramais recolhíveis)
 * v3.5: semantic zoom da spine, degraus de ramal (bayGap), chips com risco,
 * painel NA de fronteira.
 */
(function (global) {
  "use strict";

  const DEFAULTS = {
    symbolSlot: 52,
    pathGapY: 78,
    padX: 36,
    padY: 48,
    spineX: 72,
    labelColW: 168,
    lateralGapY: 44,
    lateralColX: 248,
    chipW: 148,
    chipH: 28,
    afterExpandGap: 36,
    bayGapY: 22,
  };

  function dedupeNodes(list) {
    const seen = new Set();
    const out = [];
    (list || []).forEach((n) => {
      if (!n) return;
      const id = Number(n.id);
      if (seen.has(id)) return;
      seen.add(id);
      out.push(n);
    });
    return out;
  }

  function buildFocusPath(topo) {
    const path = dedupeNodes([...(topo.upstreamNodes || []), topo.focusNode]);
    if (!path.length && topo.nodes && topo.nodes.length) {
      return dedupeNodes(topo.roots || [topo.nodes[0]]);
    }
    return path;
  }

  function getClassify() {
    return (
      (global.TabGisPrimaryNetworkGraph && global.TabGisPrimaryNetworkGraph.classify) ||
      null
    );
  }

  function resolveKind(n) {
    const C = getClassify();
    if (C && C.resolveKind) return C.resolveKind(n);
    const SYM = global.TabGisPrimaryNetworkGraph && global.TabGisPrimaryNetworkGraph.symbols;
    if (SYM && SYM.resolveKind) {
      return SYM.resolveKind(n.symbol_code, n.equipment_type_code || n.type_code);
    }
    return "device";
  }

  function parseExpanded(opts) {
    const raw = (opts && opts.expandedIds) || [];
    const set = new Set();
    (Array.isArray(raw) ? raw : []).forEach((id) => set.add(Number(id)));
    return set;
  }

  /** Ritmo vertical da spine: spines longas compactam para caber no card COI. */
  function applySemanticZoom(cfg, spineLen) {
    const next = Object.assign({}, cfg);
    if (spineLen > 18) {
      next.pathGapY = 56;
      next.symbolSlot = 44;
      next.padY = 36;
      next.compactTrunk = true;
    } else if (spineLen > 12) {
      next.pathGapY = 64;
      next.symbolSlot = 48;
      next.padY = 40;
      next.compactTrunk = true;
    } else {
      next.compactTrunk = false;
    }
    return next;
  }

  function nodeOp(n) {
    return (n && n.operational_state) || {};
  }

  function aggregateRisk(members) {
    let hold = 0;
    let abnormal = 0;
    let open = 0;
    let clients = 0;
    let orders = 0;
    let critical = 0;
    (members || []).forEach((m) => {
      const op = nodeOp(m);
      if (op.has_hold_tag) hold += 1;
      if (op.is_abnormal_state) abnormal += 1;
      if (op.is_fully_open) open += 1;
      const r = m.downstream_rollup || {};
      clients +=
        Number(
          r.total_consumers_downstream ??
            r.downstream_consumers_total ??
            r.total_consumers ??
            0
        ) || 0;
      orders +=
        Number(
          r.total_open_orders_downstream ??
            r.open_orders_downstream ??
            r.total_open_orders ??
            0
        ) || 0;
      critical +=
        Number(
          r.total_critical_consumers_downstream ??
            r.direct_critical_consumers ??
            0
        ) || 0;
    });
    // VIP cadastral (is_critical) tem prioridade; OS/carga ficam como atenção operacional
    const vip = critical > 0;
    return { hold, abnormal, open, clients, orders, critical, vip };
  }

  function shortLabel(n, maxLen) {
    const raw = String((n && (n.label || n.equipment_location_desc)) || `#${n && n.id}`);
    const lim = maxLen || 18;
    return raw.length <= lim ? raw : `${raw.slice(0, lim - 1)}…`;
  }

  function feederHint(n, topo) {
    if (!n || !topo || !topo.byId) return "";
    let cur = n;
    const guard = new Set();
    while (cur && !guard.has(Number(cur.id))) {
      guard.add(Number(cur.id));
      const k = resolveKind(cur);
      if (k === "feeder" || k === "source") return shortLabel(cur, 16);
      const pid = topo.parentMap && topo.parentMap.get(Number(cur.id));
      cur = pid != null ? topo.byId.get(pid) : null;
    }
    return shortLabel(n, 16);
  }

  function buildTiePanel(topo, coords, spineX, cfg) {
    const ties = topo.tieNodes || [];
    const edges = topo.tieEdges || [];
    const byId = topo.byId || new Map();
    const panel = [];
    ties.forEach((n, i) => {
      const id = Number(n.id);
      const c = coords.get(id);
      const op = nodeOp(n);
      const props = (n && n.props && typeof n.props === "object" ? n.props : {}) || {};
      // Preferir metadado canónico (SQL 41_): tie_local_feeder ↔ tie_peer_feeder
      let fromHint = String(props.tie_local_feeder || props.feeder || "").trim();
      let toHint = String(props.tie_peer_feeder || "").trim();
      if (!fromHint || !toHint) {
        const linked = edges.filter(
          (e) => Number(e.from_node_id) === id || Number(e.to_node_id) === id
        );
        if (linked.length) {
          const e0 = linked[0];
          const a = byId.get(Number(e0.from_node_id));
          const b = byId.get(Number(e0.to_node_id));
          const other = a && Number(a.id) === id ? b : a;
          if (!fromHint) {
            fromHint = feederHint(a && Number(a.id) !== id ? a : b, topo);
          }
          if (!toHint) toHint = feederHint(other, topo);
        }
        const parentId = topo.parentMap && topo.parentMap.get(id);
        const parent = parentId != null ? byId.get(parentId) : null;
        if (parent && !fromHint) fromHint = feederHint(parent, topo);
      }
      const parentId = topo.parentMap && topo.parentMap.get(id);
      panel.push({
        nodeId: id,
        label: shortLabel(n, 20),
        fromHint: fromHint || "—",
        toHint: toHint || "socorro",
        peerAnchor: String(props.tie_peer_anchor || "").trim(),
        localAnchor: String(props.tie_local_anchor || "").trim(),
        open: Boolean(op.is_fully_open || op.is_tie_switch),
        hold: Boolean(op.has_hold_tag),
        cx: c ? c.cx : Math.max(36, spineX - 92),
        cy: c ? c.cy : cfg.padY + 36 + i * 64,
        parentId: parentId != null ? parentId : null,
        canonical: Boolean(props.tie_peer_feeder && props.tie_local_feeder),
      });
    });
    return panel;
  }

  /** Mini-spine de bifurcação: até 3 hops primários fora do tronco dominante. */
  function collectForkSpine(root, topo, C, memo, spineIds, maxHops) {
    const chain = [root];
    let tip = root;
    for (let h = 0; h < (maxHops || 3); h += 1) {
      const pkids = C.primaryChildren(topo, tip, memo).filter(
        (c) => !spineIds.has(Number(c.id))
      );
      if (!pkids.length) break;
      const next =
        C.pickSpineContinuation && pkids.length > 1
          ? C.pickSpineContinuation(pkids, topo, memo)
          : pkids[0];
      if (!next || chain.some((n) => Number(n.id) === Number(next.id))) break;
      chain.push(next);
      tip = next;
    }
    return chain;
  }

  function computeFocusPathLayout(topo, opts) {
    const baseCfg = Object.assign({}, DEFAULTS, (opts && opts.layout) || {});
    const highlight = opts && opts.highlight !== false;
    const showSecondaries = Boolean(opts && opts.showSecondaries);
    const showTies = Boolean(opts && opts.showTies);
    const showBay = opts && opts.showBay !== false;
    const expandedIds = parseExpanded(opts);
    const C = getClassify();
    const memo = new Map();
    const focusId = topo.focusNode ? Number(topo.focusNode.id) : null;
    const path = buildFocusPath(topo);
    const onPath = new Set(path.map((n) => Number(n.id)));

    const preferredSpineNodeId =
      opts && opts.preferredSpineNodeId != null && opts.preferredSpineNodeId !== ""
        ? Number(opts.preferredSpineNodeId)
        : null;

    const spine = C
      ? C.buildPrimarySpine(topo, memo, preferredSpineNodeId)
      : path.filter((n) => {
          const k = resolveKind(n);
          return !["fuse", "transformer", "load"].includes(k);
        });

    const cfg = applySemanticZoom(baseCfg, spine.length);
    const coords = new Map();
    const pathIndex = new Map();
    const lateralGroups = [];
    const bayMarkers = [];
    const forkNotes = [];
    const bayExits = [];
    let bayBus = null;
    const spineX = cfg.spineX;
    const spineIds = new Set(spine.map((n) => Number(n.id)));

    let yCursor = cfg.padY + cfg.pathGapY / 2;

    spine.forEach((pn, i) => {
      const id = Number(pn.id);
      const cy = yCursor;
      pathIndex.set(id, i);
      coords.set(id, {
        x: spineX - cfg.symbolSlot / 2,
        y: cy - 28,
        cx: spineX,
        cy,
        labelX: spineX + 30,
        labelY: cy,
        labelMode: "side",
        lane: "spine",
        tier: "primary",
        depth: i,
        onPath: onPath.has(id),
        kind: resolveKind(pn),
        compactLabel: true,
        compactTrunk: cfg.compactTrunk,
      });

      // Faixa bay da SE: saídas + cadeia DJ/RL (até 2 hops) sob a barra
      if (
        showBay &&
        i === 0 &&
        resolveKind(pn) === "source" &&
        C &&
        C.primaryChildren
      ) {
        const exits = C.primaryChildren(topo, pn, memo).filter((c) => {
          const k = resolveKind(c);
          return k === "feeder" || k === "breaker";
        });
        const others = exits.filter((c) => !spineIds.has(Number(c.id)));
        const selectedExit = exits.find((c) => spineIds.has(Number(c.id)));
        const pitch = 112;
        const chainGap = Math.min(cfg.pathGapY * 0.55, 42);
        const bayY = cy + Math.min(cfg.pathGapY * 0.55, 42);
        let maxBayDepth = 1;
        // Saída seleccionada: só marcador na barra (DJ/RL já seguem no tronco)
        if (selectedExit) {
          bayExits.push({
            parentId: id,
            nodeId: Number(selectedExit.id),
            cx: spineX,
            cy: bayY,
            selected: true,
            chainDepth: 1,
            chainIds: [Number(selectedExit.id)],
            label: String(selectedExit.label || selectedExit.equipment_location_desc || ""),
          });
        }
        others.forEach((ex, ei) => {
          const side = ei % 2 === 0 ? -1 : 1;
          const rank = Math.floor(ei / 2) + 1;
          const bx = spineX + side * rank * pitch;
          const eid = Number(ex.id);
          const chain =
            C.collectBayExitChain
              ? C.collectBayExitChain(ex, topo, memo, spineIds, 2)
              : [ex];
          maxBayDepth = Math.max(maxBayDepth, chain.length);
          chain.forEach((node, hi) => {
            const nid = Number(node.id);
            if (coords.has(nid)) return;
            const ny = bayY + hi * chainGap;
            coords.set(nid, {
              x: bx - cfg.symbolSlot / 2,
              y: ny - 28,
              cx: bx,
              cy: ny,
              labelX: bx,
              labelY: ny + (hi === 0 ? 18 : 22),
              labelMode: "below",
              lane: "bay",
              tier: hi === 0 ? "bay" : "bay-hop",
              depth: hi,
              hop: hi,
              onPath: onPath.has(nid),
              kind: resolveKind(node),
              compactLabel: true,
              bayOf: id,
              bayRootId: eid,
            });
          });
          bayExits.push({
            parentId: id,
            nodeId: eid,
            cx: bx,
            cy: bayY,
            selected: false,
            chainDepth: chain.length,
            chainIds: chain.map((n) => Number(n.id)),
            label: String(ex.label || ex.equipment_location_desc || ""),
          });
        });
        if (exits.length > 1) {
          const xs = bayExits.map((b) => b.cx);
          xs.push(spineX);
          const cellHalf = 44;
          bayBus = {
            y: bayY,
            x0: Math.min(...xs) - cellHalf,
            x1: Math.max(...xs) + cellHalf,
            sourceId: id,
            selectedNodeId: selectedExit ? Number(selectedExit.id) : null,
            maxChainDepth: maxBayDepth,
            chainGap,
            cellHalfW: cellHalf,
          };
          coords.get(id).bayAdvanceY =
            bayY + Math.max(0, maxBayDepth - 1) * chainGap + cfg.pathGapY * 0.75;
        }
      }

      const groups = C ? C.lateralsUnder(topo, pn, memo) : [];
      const mustExpand =
        groups.length > 0 &&
        (showSecondaries ||
          expandedIds.has(id) ||
          (focusId != null &&
            C &&
            groups.some((g) =>
              C.nodeContainsFocus(topo, g.root.id, focusId, new Set())
            )));

      if (groups.length) {
        const allMembers = [];
        groups.forEach((g) => g.members.forEach((m) => allMembers.push(m)));
        const risk = aggregateRisk(allMembers);
        lateralGroups.push({
          primaryId: id,
          groups,
          expanded: mustExpand,
          cx: spineX,
          cy,
          totalMembers: allMembers.length,
          risk,
        });

        const chipCx = spineX + cfg.lateralColX - 18;
        const chipW = risk.hold || risk.abnormal || risk.open ? 156 : 140;
        coords.set(`chip:${pn.id}`, {
          x: chipCx - chipW / 2,
          y: cy - 14,
          cx: chipCx,
          cy,
          labelX: chipCx,
          labelY: cy,
          labelMode: "chip",
          lane: "chip",
          tier: "chip",
          depth: -1,
          onPath: false,
          kind: "chip",
          chip: {
            primaryId: id,
            expanded: mustExpand,
            laterals: groups.length,
            members: allMembers.length,
            hold: risk.hold,
            abnormal: risk.abnormal,
            open: risk.open,
            clients: risk.clients,
            orders: risk.orders,
            critical: risk.critical,
            vip: Boolean(risk.vip),
            risk: Boolean(risk.hold || risk.abnormal || risk.open || risk.vip),
          },
          isVirtual: true,
        });
      }

      let bottom = cy + 28;

      if (C && C.primaryChildren) {
        const pkids = C.primaryChildren(topo, pn, memo);
        const forkRoots = pkids.filter((fk) => !spineIds.has(Number(fk.id)));
        forkRoots.forEach((fk, fi) => {
          if (coords.has(Number(fk.id))) return;
          const chain = collectForkSpine(fk, topo, C, memo, spineIds, 3);
          const fcx = spineX + cfg.lateralColX + 118 + fi * 56;
          const gap = Math.min(cfg.pathGapY * 0.72, 52);
          chain.forEach((node, hi) => {
            const fid = Number(node.id);
            if (coords.has(fid) || spineIds.has(fid)) return;
            const fcy = cy + hi * gap;
            coords.set(fid, {
              x: fcx - cfg.symbolSlot / 2,
              y: fcy - 28,
              cx: fcx,
              cy: fcy,
              labelX: fcx + 26,
              labelY: fcy,
              labelMode: "side",
              lane: "fork",
              tier: "fork-spine",
              depth: i,
              hop: hi,
              onPath: onPath.has(fid),
              kind: resolveKind(node),
              compactLabel: true,
              forkOf: id,
              forkRootId: Number(fk.id),
            });
            bottom = Math.max(bottom, fcy + 28);
          });
          forkNotes.push({
            parentId: id,
            node: fk,
            chain,
            cx: fcx,
            y0: cy,
            y1: cy + Math.max(0, chain.length - 1) * gap,
          });
        });
      }

      if (mustExpand && groups.length) {
        let ly = cy + cfg.lateralGapY * 0.85;
        groups.forEach((g, gi) => {
          const bayY = ly - cfg.bayGapY * 0.45;
          const props = (g.root && g.root.props) || {};
          const branchIdx =
            props.branch_idx != null && props.branch_idx !== ""
              ? Number(props.branch_idx)
              : gi + 1;
          bayMarkers.push({
            primaryId: id,
            bayIndex: gi,
            branchIdx,
            label: `Ramal ${branchIdx}`,
            x: spineX + cfg.lateralColX - 8,
            y: bayY,
            risk: aggregateRisk(g.members),
          });

          g.members.forEach((m) => {
            const mid = Number(m.id);
            if (coords.has(mid)) return;
            const mcy = ly;
            const mcx = spineX + cfg.lateralColX;
            coords.set(mid, {
              x: mcx - cfg.symbolSlot / 2,
              y: mcy - 24,
              cx: mcx,
              cy: mcy,
              labelX: mcx + 26,
              labelY: mcy,
              labelMode: "side",
              lane: "lateral",
              tier: "secondary",
              depth: 100 + gi,
              onPath: onPath.has(mid),
              kind: resolveKind(m),
              lateralOf: id,
              bayIndex: gi,
              compactLabel: true,
            });
            bottom = Math.max(bottom, mcy + 28);
            ly += cfg.lateralGapY;
          });
          // Degrau entre ramais (bay gap)
          if (gi < groups.length - 1) ly += cfg.bayGapY;
        });
        yCursor = bottom + cfg.afterExpandGap;
      } else {
        const placed = coords.get(id);
        const bayAdvance =
          placed && placed.bayAdvanceY != null ? placed.bayAdvanceY : null;
        yCursor = Math.max(
          bayAdvance != null ? bayAdvance : cy + cfg.pathGapY,
          bottom + (bottom > cy + 28 ? cfg.afterExpandGap : 0)
        );
      }
    });

    if (showTies) {
      const ties = (topo.tieNodes || []).filter((n) => !coords.has(Number(n.id)));
      ties.forEach((n, i) => {
        const id = Number(n.id);
        const cx = Math.max(40, spineX - 100);
        const cy = cfg.padY + 48 + i * Math.min(cfg.pathGapY, 72);
        coords.set(id, {
          x: cx - cfg.symbolSlot / 2,
          y: cy - 28,
          cx,
          cy,
          labelX: cx + 28,
          labelY: cy,
          labelMode: "side",
          lane: "tie",
          tier: "tie",
          depth: -1,
          onPath: false,
          kind: "tie",
          compactLabel: true,
        });
      });
    }

    const tiePanel = showTies ? buildTiePanel(topo, coords, spineX, cfg) : [];

    let maxX = spineX + cfg.labelColW + cfg.lateralColX + 100;
    let maxY = yCursor + 48;
    if (tiePanel.length) {
      maxX = Math.max(maxX, 280);
    }
    coords.forEach((c) => {
      if (c.isVirtual) return;
      maxX = Math.max(maxX, (c.labelX || c.cx) + (c.tier === "secondary" ? 120 : cfg.labelColW));
      maxY = Math.max(
        maxY,
        c.cy + (c.tier === "bay" || c.tier === "bay-hop" ? 72 : 56)
      );
    });
    bayMarkers.forEach((b) => {
      maxY = Math.max(maxY, b.y + 20);
    });

    const visibleReal = [...coords.keys()].filter(
      (k) => typeof k === "number" || !String(k).startsWith("chip:")
    ).length;

    const spineRail =
      spine.length >= 2
        ? {
            x: spineX,
            y0: coords.get(Number(spine[0].id)).cy - 28,
            y1: coords.get(Number(spine[spine.length - 1].id)).cy + 28,
          }
        : null;

    return {
      mode: "sld-layered",
      coords,
      path,
      spine,
      downs: [],
      branchChains: [],
      lateralGroups,
      bayMarkers,
      forkNotes,
      bayExits,
      bayBus,
      tiePanel,
      spineRail,
      pathIndex,
      onPath,
      highlight,
      showFullNetwork: showSecondaries,
      showSecondaries,
      showTies,
      showBay,
      expandedIds: [...expandedIds],
      preferredSpineNodeId,
      placeAll: false,
      bus: null,
      metrics: {
        svgW: Math.max(540, maxX + cfg.padX),
        svgH: Math.max(280, maxY + cfg.padY),
        orientation: "sld",
        nodeCount: visibleReal,
        primaryCount: spine.length,
        secondaryHidden: lateralGroups
          .filter((g) => !g.expanded)
          .reduce((s, g) => s + g.totalMembers, 0),
        compactTrunk: Boolean(cfg.compactTrunk),
      },
      cfg: Object.assign({}, cfg, { nodeW: cfg.symbolSlot + cfg.labelColW, nodeH: 52 }),
    };
  }

  function computeOrthogonalLayout(topo, opts) {
    return computeFocusPathLayout(topo, opts);
  }

  global.TabGisPrimaryNetworkGraph = global.TabGisPrimaryNetworkGraph || {};
  global.TabGisPrimaryNetworkGraph.layout = {
    DEFAULTS,
    applySemanticZoom,
    computeFocusPathLayout,
    computeOrthogonalLayout,
    buildFocusPath,
  };
})(typeof window !== "undefined" ? window : globalThis);
