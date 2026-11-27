/**
 * TabGis — Condutores limpos: só tronco vertical + stubs de ramal
 * Sem setas; sem diagonais NA a atravessar o diagrama.
 */
(function (global) {
  "use strict";

  function classifyEdgeRole(e, topo, focusId, onPath) {
    const isTie = String(e.edge_kind || "") === "tie_open";
    if (isTie) return "tie";
    const from = Number(e.from_node_id);
    const to = Number(e.to_node_id);
    if (!onPath || !onPath.has(from) || !onPath.has(to)) return "neutral";
    if (focusId != null && topo.downstreamSet && topo.downstreamSet.has(to)) return "downstream";
    return "upstream";
  }

  function routeAllEdges(edges, layout, topo) {
    const coords = layout.coords;
    const onPath = layout.onPath || new Set();
    const focusId = topo.focusNode ? Number(topo.focusNode.id) : null;
    const CYAN = "#22d3ee";
    const GREEN = "#4ade80";
    const MUTED = "#475569";
    const routed = [];
    const seen = new Set();

    function pushVertical(fromId, toId, role) {
      const key = `${fromId}->${toId}`;
      if (seen.has(key)) return;
      seen.add(key);
      const f = coords.get(Number(fromId));
      const t = coords.get(Number(toId));
      if (!f || !t) return;
      const bothOn = onPath.has(Number(fromId)) && onPath.has(Number(toId));
      let stroke = MUTED;
      let width = 1.6;
      if (role === "downstream") {
        stroke = GREEN;
        width = 2.2;
      } else if (role === "upstream" || bothOn) {
        stroke = CYAN;
        width = 2.5;
      } else if (f.tier === "secondary" || t.tier === "secondary") {
        stroke = "#64748b";
        width = 1.5;
      }

      // Apenas vertical se alinhados; senão L curto (sem setas)
      let d;
      if (Math.abs(f.cx - t.cx) < 1.5) {
        const y0 = Math.min(f.cy, t.cy) + 28;
        const y1 = Math.max(f.cy, t.cy) - 28;
        if (y1 <= y0) return;
        d = `M ${f.cx} ${f.cy < t.cy ? f.cy + 28 : f.cy - 28} L ${t.cx} ${
          f.cy < t.cy ? t.cy - 28 : t.cy + 28
        }`;
      } else {
        // Stub horizontal curto do tronco ao ramal + vertical
        const midX = f.lane === "spine" ? f.cx : t.cx;
        const spine = f.lane === "spine" ? f : t;
        const lat = f.lane === "spine" ? t : f;
        d = `M ${spine.cx} ${spine.cy} L ${lat.cx} ${spine.cy} L ${lat.cx} ${lat.cy}`;
      }

      routed.push({
        edge: { from_node_id: fromId, to_node_id: toId },
        role: role || "neutral",
        path: { d, mid: { x: (f.cx + t.cx) / 2, y: (f.cy + t.cy) / 2 }, kind: "tree" },
        stroke,
        width,
        dash: "",
        marker: "none",
        showAbcd: false,
        opacity: 1,
      });
    }

    // Tronco: segmentos consecutivos da spine
    const spine = layout.spine || [];
    for (let i = 0; i < spine.length - 1; i += 1) {
      const a = Number(spine[i].id);
      const b = Number(spine[i + 1].id);
      const role =
        onPath.has(a) && onPath.has(b)
          ? focusId != null && topo.downstreamSet && topo.downstreamSet.has(b)
            ? "downstream"
            : "upstream"
          : "neutral";
      pushVertical(a, b, role);
    }

    // Ramais expandidos: pai→filho só entre nós colocados (sem tie_open)
    (edges || []).forEach((e) => {
      if (String(e.edge_kind || "") === "tie_open") return;
      const f = Number(e.from_node_id);
      const t = Number(e.to_node_id);
      if (!coords.has(f) || !coords.has(t)) return;
      // já ligado no spine?
      if (seen.has(`${f}->${t}`)) return;
      const fc = coords.get(f);
      const tc = coords.get(t);
      if (fc.tier === "primary" && tc.tier === "primary") return; // spine já tratou
      pushVertical(f, t, "neutral");
    });

    // Stub tronco → primeiro secundário (L: horizontal no tronco + vertical na coluna)
    (layout.lateralGroups || []).forEach((lg) => {
      if (!lg.expanded || !lg.groups.length) return;
      const first = lg.groups[0].members[0];
      if (!first) return;
      const pc = coords.get(lg.primaryId);
      const tc = coords.get(Number(first.id));
      if (!pc || !tc) return;
      const key = `stub:${lg.primaryId}`;
      if (seen.has(key)) return;
      seen.add(key);
      routed.push({
        edge: { label: "stub" },
        role: "neutral",
        path: {
          d: `M ${pc.cx} ${pc.cy} L ${tc.cx} ${pc.cy} L ${tc.cx} ${tc.cy - 24}`,
          mid: { x: (pc.cx + tc.cx) / 2, y: pc.cy - 6 },
          kind: "stub",
        },
        stroke: "#64748b",
        width: 1.5,
        dash: "5 4",
        marker: "none",
        showAbcd: false,
      });
    });

    // Barra bay SE → saídas laterais
    if (layout.bayBus) {
      const bus = layout.bayBus;
      routed.push({
        edge: { label: "bay-bus" },
        role: "neutral",
        path: {
          d: `M ${bus.x0} ${bus.y} L ${bus.x1} ${bus.y}`,
          mid: { x: (bus.x0 + bus.x1) / 2, y: bus.y - 6 },
          kind: "bay-bus",
        },
        stroke: "#22d3ee",
        width: 3.2,
        dash: "",
        marker: "none",
        showAbcd: false,
        opacity: 0.75,
      });
      const sc = coords.get(Number(bus.sourceId));
      if (sc) {
        routed.push({
          edge: { label: "bay-drop" },
          role: "upstream",
          path: {
            d: `M ${sc.cx} ${sc.cy + 28} L ${sc.cx} ${bus.y}`,
            mid: { x: sc.cx, y: (sc.cy + bus.y) / 2 },
            kind: "bay-drop",
          },
          stroke: "#22d3ee",
          width: 2.2,
          dash: "",
          marker: "none",
          showAbcd: false,
        });
      }
      (layout.bayExits || []).forEach((bx) => {
        if (bx.selected) return; // já no eixo do drop
        routed.push({
          edge: { label: "bay-exit" },
          role: "neutral",
          path: {
            d: `M ${sc ? sc.cx : bus.x0} ${bus.y} L ${bx.cx} ${bus.y}`,
            mid: { x: (bx.cx + (sc ? sc.cx : bus.x0)) / 2, y: bus.y - 4 },
            kind: "bay-exit",
          },
          stroke: "#67e8f9",
          width: 1.6,
          dash: "4 3",
          marker: "none",
          showAbcd: false,
        });
        // Cadeia vertical do bay: feeder → DJ → RL
        const ids = bx.chainIds || [bx.nodeId];
        for (let hi = 0; hi < ids.length - 1; hi += 1) {
          const a = coords.get(Number(ids[hi]));
          const b = coords.get(Number(ids[hi + 1]));
          if (!a || !b) continue;
          const key = `bay-chain:${ids[hi]}->${ids[hi + 1]}`;
          if (seen.has(key)) continue;
          seen.add(key);
          routed.push({
            edge: { label: "bay-chain" },
            role: "neutral",
            path: {
              d: `M ${a.cx} ${a.cy + 18} L ${b.cx} ${b.cy - 18}`,
              mid: { x: a.cx, y: (a.cy + b.cy) / 2 },
              kind: "bay-chain",
            },
            stroke: "#22d3ee",
            width: 1.8,
            dash: "",
            marker: "none",
            showAbcd: false,
            opacity: 0.85,
          });
        }
      });
    }

    // Bifurcações: stub ao tronco + mini-spine vertical (até 3 hops)
    (layout.forkNotes || []).forEach((fn) => {
      const pc = coords.get(Number(fn.parentId));
      const chain = fn.chain || (fn.node ? [fn.node] : []);
      const first = chain[0] ? coords.get(Number(chain[0].id)) : null;
      if (!pc || !first) return;
      const stubKey = `fork:${fn.parentId}->${chain[0].id}`;
      if (!seen.has(stubKey)) {
        seen.add(stubKey);
        routed.push({
          edge: { label: "fork" },
          role: "neutral",
          path: {
            d: `M ${pc.cx} ${pc.cy} L ${first.cx} ${pc.cy}`,
            mid: { x: (pc.cx + first.cx) / 2, y: pc.cy - 8 },
            kind: "fork",
          },
          stroke: "#a78bfa",
          width: 1.5,
          dash: "3 3",
          marker: "none",
          showAbcd: false,
        });
      }
      for (let i = 0; i < chain.length - 1; i += 1) {
        const a = coords.get(Number(chain[i].id));
        const b = coords.get(Number(chain[i + 1].id));
        if (!a || !b) continue;
        const key = `fork-spine:${chain[i].id}->${chain[i + 1].id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        routed.push({
          edge: { label: "fork-spine" },
          role: "neutral",
          path: {
            d: `M ${a.cx} ${a.cy + 24} L ${b.cx} ${b.cy - 24}`,
            mid: { x: a.cx + 4, y: (a.cy + b.cy) / 2 },
            kind: "fork-spine",
          },
          stroke: "#c4b5fd",
          width: 1.6,
          dash: "",
          marker: "none",
          showAbcd: false,
        });
      }
      // Trilho fino da mini-spine
      if (fn.cx != null && fn.y0 != null && fn.y1 != null && fn.y1 > fn.y0) {
        routed.push({
          edge: { label: "fork-rail" },
          role: "neutral",
          path: {
            d: `M ${fn.cx} ${fn.y0 - 20} L ${fn.cx} ${fn.y1 + 20}`,
            mid: { x: fn.cx, y: (fn.y0 + fn.y1) / 2 },
            kind: "fork-rail",
          },
          stroke: "#7c3aed",
          width: 6,
          dash: "",
          marker: "none",
          showAbcd: false,
          opacity: 0.2,
        });
      }
    });

    return routed;
  }

  global.TabGisPrimaryNetworkGraph = global.TabGisPrimaryNetworkGraph || {};
  global.TabGisPrimaryNetworkGraph.route = { routeAllEdges, classifyEdgeRole };
})(typeof window !== "undefined" ? window : globalThis);
