/**
 * TabGis — Unifilar SLD em camadas (primário + secundário recolhível)
 */
(function (global) {
  "use strict";

  function t(deps, key, fallback) {
    if (deps && typeof deps.uiText === "function") return deps.uiText(key, fallback);
    return fallback;
  }

  function stateLabel(op, deps) {
    if (!op) return t(deps, "UI_PNG_STATE_UNKNOWN", "Desconhecido");
    if (op.has_hold_tag) return t(deps, "UI_PNG_STATE_HOLD", "Bloqueio LOTO");
    if (op.is_tie_switch && op.is_fully_open) {
      return t(deps, "UI_PNG_STATE_TIE_OPEN", "NA · Socorro aberta");
    }
    if (op.is_tie_switch) return t(deps, "UI_PNG_STATE_TIE_CLOSED", "NA · Socorro fechada");
    if (op.is_abnormal_state) return t(deps, "UI_PNG_STATE_ABNORMAL", "Fora do normal");
    if (op.is_fully_open) return t(deps, "UI_PNG_STATE_OPEN", "Aberto / seccionado");
    return t(deps, "UI_PNG_STATE_ENERGIZED", "NF · Energizado");
  }

  function kindLabel(kind, deps) {
    const map = {
      source: ["UI_PNG_KIND_SOURCE", "Subestação / Fonte"],
      eta: ["UI_PNG_KIND_ETA", "ETA / Reservatório"],
      citygate: ["UI_PNG_KIND_CITYGATE", "City Gate"],
      olt: ["UI_PNG_KIND_OLT", "OLT / POP"],
      feeder: ["UI_PNG_KIND_FEEDER", "Alimentador"],
      breaker: ["UI_PNG_KIND_BREAKER", "Disjuntor"],
      recloser: ["UI_PNG_KIND_RECLOSER", "Religador"],
      disconnector: ["UI_PNG_KIND_DISC", "Seccionador"],
      switch: ["UI_PNG_KIND_DISC", "Seccionador"],
      valve: ["UI_PNG_KIND_VALVE", "Válvula"],
      regulator: ["UI_PNG_KIND_REGULATOR", "Regulador / ERP"],
      splice: ["UI_PNG_KIND_SPLICE", "Emenda / CEO"],
      splitter: ["UI_PNG_KIND_SPLITTER", "Splitter"],
      cto: ["UI_PNG_KIND_CTO", "CTO / Assinantes"],
      fuse: ["UI_PNG_KIND_FUSE", "Fusível"],
      transformer: ["UI_PNG_KIND_TRAFO", "Transformador"],
      tie: ["UI_PNG_KIND_TIE", "Chave NA"],
      load: ["UI_PNG_KIND_LOAD", "Carga"],
      device: ["UI_PNG_KIND_DEVICE", "Equipamento"],
    };
    const entry = map[kind] || map.device;
    return t(deps, entry[0], entry[1]);
  }

  function vipTipText(n) {
    const roll = (n && n.downstream_rollup) || {};
    const critN =
      Number(roll.total_critical_consumers_downstream ?? roll.direct_critical_consumers ?? 0) ||
      0;
    if (critN < 1) return "";
    const samples = Array.isArray(roll.critical_sample_names)
      ? roll.critical_sample_names.filter(Boolean).slice(0, 2)
      : [];
    if (samples.length) return `VIP ${critN} · ${samples.join(", ")}`;
    return `VIP ${critN}`;
  }

  function phasesText(op, getPhaseEntry) {
    if (!op || !getPhaseEntry) return "A:— B:— C:— D:—";
    return ["A", "B", "C", "D"]
      .map((ph) => {
        const info = getPhaseEntry(op.phases, ph);
        const st =
          !info || info.current === "open" ? "A" : info.abnormal ? "!" : "F";
        return `${ph}:${st}`;
      })
      .join(" ");
  }

  function clientCount(n) {
    const r = n.downstream_rollup || {};
    return Number(
      r.total_consumers_downstream ??
        r.downstream_consumers_total ??
        r.total_consumers ??
        0
    ) || 0;
  }

  function phasePillsMini(op, getPhaseEntry, x, y) {
    if (!getPhaseEntry) return "";
    return ["A", "B", "C", "D"]
      .map((ph, i) => {
        const info = getPhaseEntry(op && op.phases, ph);
        let fill = "#16a34a";
        if (!info || info.current === "open") fill = "#64748b";
        else if (info.abnormal) fill = "#f59e0b";
        return `<rect x="${x + i * 11}" y="${y}" width="9" height="9" rx="1.5" fill="${fill}" stroke="#0f172a" stroke-width="0.5"/>
          <text x="${x + i * 11 + 4.5}" y="${y + 7}" text-anchor="middle" fill="#f8fafc" font-size="6" font-weight="800">${ph}</text>`;
      })
      .join("");
  }

  function shortName(n, maxLen) {
    const raw = String(n.label || n.equipment_location_desc || `#${n.id}`);
    const lim = maxLen || 22;
    return raw.length <= lim ? raw : `${raw.slice(0, lim - 1)}…`;
  }

  function renderChip(c, deps) {
    const escapeHtml = deps.escapeHtml;
    const chip = c.chip;
    if (!chip) return "";
    const riskBits = [];
    if (chip.hold) riskBits.push(`🔒${chip.hold}`);
    if (chip.open) riskBits.push(`A${chip.open}`);
    if (chip.abnormal && !chip.hold) riskBits.push(`!${chip.abnormal}`);
    if (chip.vip || (chip.critical && chip.critical > 0)) {
      riskBits.push(`VIP${chip.critical > 1 ? chip.critical : ""}`);
    } else if (chip.orders) {
      riskBits.push(`OS${chip.orders}`);
    }
    const riskTxt = riskBits.length ? ` · ${riskBits.join(" ")}` : "";
    const label = chip.expanded
      ? `▾ ${chip.laterals} ${t(deps, "UI_PNG_LATERALS", "ramais")} · ${chip.members} eq${riskTxt}`
      : `▸ ${chip.laterals} ${t(deps, "UI_PNG_LATERALS", "ramais")} · ${chip.members} eq${riskTxt}`;
    const w = chip.risk || chip.vip ? 162 : 140;
    const x = c.cx - w / 2;
    const y = c.cy - 14;
    const stroke = chip.hold
      ? "#f87171"
      : chip.abnormal || chip.open
      ? "#fbbf24"
      : chip.expanded
      ? "#22d3ee"
      : "#64748b";
    const fill = chip.hold
      ? "rgba(127,29,29,0.92)"
      : chip.expanded
      ? "rgba(8,47,73,0.95)"
      : "rgba(30,41,59,0.95)";
    return `<g class="png-chip${chip.risk ? " png-chip--risk" : ""}" data-expand-primary="${
      chip.primaryId
    }" data-expanded="${chip.expanded ? "1" : "0"}" tabindex="0" role="button"
      aria-label="${escapeHtml(label)}">
      <rect x="${x}" y="${y}" width="${w}" height="28" rx="8"
        fill="${fill}" stroke="${stroke}" stroke-width="${chip.risk ? 1.8 : 1.4}"/>
      <text x="${c.cx}" y="${c.cy + 4}" text-anchor="middle" fill="#e2e8f0" font-size="9.5" font-weight="700">${escapeHtml(
        label
      )}</text>
    </g>`;
  }

  function alertHalo(cx, cy, op) {
    if (!op) return "";
    if (op.has_hold_tag) {
      return `<circle class="png-alert-halo png-alert-halo--loto" cx="${cx}" cy="${cy}" r="30"
        fill="none" stroke="#f87171" stroke-width="3.2" opacity="0.85"/>
        <g class="png-alert-badge" transform="translate(${cx + 22},${cy - 22})">
          <rect x="-16" y="-8" width="32" height="14" rx="3" fill="#7f1d1d" stroke="#f87171" stroke-width="1"/>
          <text x="0" y="3" text-anchor="middle" fill="#fecaca" font-size="8" font-weight="800">LOTO</text>
        </g>`;
    }
    if (op.is_fully_open) {
      return `<circle class="png-alert-halo png-alert-halo--open" cx="${cx}" cy="${cy}" r="29"
        fill="none" stroke="#94a3b8" stroke-width="2.6" stroke-dasharray="4 3" opacity="0.9"/>
        <g class="png-alert-badge" transform="translate(${cx + 22},${cy - 22})">
          <rect x="-18" y="-8" width="36" height="14" rx="3" fill="#334155" stroke="#94a3b8" stroke-width="1"/>
          <text x="0" y="3" text-anchor="middle" fill="#e2e8f0" font-size="7.5" font-weight="800">ABERTO</text>
        </g>`;
    }
    if (op.is_abnormal_state) {
      return `<circle class="png-alert-halo png-alert-halo--abn" cx="${cx}" cy="${cy}" r="29"
        fill="none" stroke="#fbbf24" stroke-width="2.4" opacity="0.8"/>`;
    }
    return "";
  }

  function renderBayMarkers(layout, deps) {
    const escapeHtml = deps.escapeHtml;
    return (layout.bayMarkers || [])
      .map((b) => {
        const risk =
          b.risk && b.risk.hold
            ? "🔒"
            : b.risk && (b.risk.open || b.risk.abnormal)
            ? "!"
            : "";
        return `<g class="png-bay-marker" aria-hidden="true">
          <line x1="${b.x - 18}" y1="${b.y}" x2="${b.x + 72}" y2="${b.y}"
            stroke="#475569" stroke-width="1" stroke-dasharray="3 3" opacity="0.7"/>
          <text x="${b.x - 16}" y="${b.y - 3}" fill="#94a3b8" font-size="8" font-weight="700">${escapeHtml(
            `${b.label}${risk ? " " + risk : ""}`
          )}</text>
        </g>`;
      })
      .join("");
  }

  function renderTiePanel(layout, deps) {
    const panel = layout.tiePanel || [];
    if (!panel.length) return "";
    const escapeHtml = deps.escapeHtml;
    const title = t(deps, "UI_PNG_TIE_PANEL", "Fronteira NA / Socorro");
    const rows = panel
      .map((p, i) => {
        const st = p.hold ? "LOTO" : p.open ? "NA" : "NF";
        const y = 28 + i * 34;
        return `<g class="png-tie-panel__row" data-node-id="${p.nodeId}">
          <text x="10" y="${y}" fill="#e9d5ff" font-size="10" font-weight="700">${escapeHtml(
            p.label
          )}</text>
          <text x="10" y="${y + 12}" fill="#a78bfa" font-size="8">${escapeHtml(
            `${p.fromHint} ↔ ${p.toHint} · ${st}`
          )}</text>
          ${
            p.peerAnchor
              ? `<title>${escapeHtml(`${p.localAnchor || ""} → ${p.peerAnchor}`)}</title>`
              : ""
          }
        </g>`;
      })
      .join("");
    const h = 24 + panel.length * 34 + 8;
    return `<g class="png-tie-panel" transform="translate(8, 8)">
      <rect x="0" y="0" width="168" height="${h}" rx="8"
        fill="rgba(46,16,101,0.72)" stroke="#a78bfa" stroke-width="1.2"/>
      <text x="10" y="16" fill="#f5d0fe" font-size="9" font-weight="800">${escapeHtml(
        title
      )}</text>
      ${rows}
    </g>`;
  }

  function needsDetailLabel(op, isSel, kind) {
    if (isSel) return true;
    if (op && (op.has_hold_tag || op.is_abnormal_state || op.is_fully_open)) return true;
    if (kind === "source" || kind === "breaker") return true;
    return false;
  }

  function renderSpineRail(layout) {
    const rail = layout && layout.spineRail;
    if (!rail) return "";
    return `<g class="png-spine-rail" aria-hidden="true">
      <line x1="${rail.x}" y1="${rail.y0}" x2="${rail.x}" y2="${rail.y1}"
        stroke="#0e7490" stroke-width="10" stroke-linecap="round" opacity="0.22"/>
      <line x1="${rail.x}" y1="${rail.y0}" x2="${rail.x}" y2="${rail.y1}"
        stroke="#22d3ee" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>
    </g>`;
  }

  function renderBaySelectedMarker(layout) {
    const bus = layout && layout.bayBus;
    if (!bus || bus.selectedNodeId == null) return "";
    const x = layout.spineRail ? layout.spineRail.x : bus.x0;
    return `<g class="png-bay-selected" aria-hidden="true">
      <circle cx="${x}" cy="${bus.y}" r="6" fill="#22d3ee" stroke="#ecfeff" stroke-width="1.5"/>
    </g>`;
  }

  /**
   * Células de bay SE: retângulo por saída (AL + hops) para leitura em ≤2s.
   */
  function renderBayCells(layout, topo, deps) {
    const bus = layout && layout.bayBus;
    const exits = (layout && layout.bayExits) || [];
    if (!bus || !exits.length) return "";
    const coords = layout.coords;
    const byId = (topo && topo.byId) || new Map();
    const half = bus.cellHalfW || 44;
    const chainGap = bus.chainGap || 42;
    const escapeHtml = deps.escapeHtml;

    return `<g class="png-bay-cells" aria-hidden="true">${exits
      .map((bx) => {
        const root = byId.get(Number(bx.nodeId));
        const raw =
          bx.label ||
          (root && (root.label || root.equipment_location_desc)) ||
          `AL #${bx.nodeId}`;
        const title = String(raw).replace(/\s*\(.*$/, "").trim().slice(0, 14);
        const props = (root && root.props) || {};
        const kv =
          props.voltage_kv != null && props.voltage_kv !== ""
            ? `${props.voltage_kv} kV`
            : t(deps, "UI_PNG_BAY_KV_DEFAULT", "13,8 kV");
        const ids = bx.chainIds || [bx.nodeId];
        const pts = ids.map((id) => coords.get(Number(id))).filter(Boolean);
        const depth = Math.max(1, bx.chainDepth || ids.length || 1);
        const yTop = bus.y - 36;
        const yBot = bx.selected
          ? bus.y + 28
          : bus.y + Math.max(0, depth - 1) * chainGap + 52;
        const h = Math.max(56, yBot - yTop);
        const x = bx.cx - half;
        const fill = bx.selected ? "rgba(8,47,73,0.35)" : "rgba(15,23,42,0.55)";
        const stroke = bx.selected ? "#22d3ee" : "#334155";
        const headerY = yTop + 14;
        return `<g class="png-bay-cell${bx.selected ? " png-bay-cell--active" : ""}" data-bay-root="${
          bx.nodeId
        }">
          <rect x="${x}" y="${yTop}" width="${half * 2}" height="${h}" rx="8"
            fill="${fill}" stroke="${stroke}" stroke-width="${bx.selected ? 1.6 : 1.1}"/>
          <text x="${bx.cx}" y="${headerY}" text-anchor="middle" fill="#e2e8f0"
            font-size="8" font-weight="800">${escapeHtml(title)}</text>
          <text x="${bx.cx}" y="${headerY + 11}" text-anchor="middle" fill="#67e8f9"
            font-size="7" font-weight="600">${escapeHtml(String(kv))}</text>
        </g>`;
      })
      .join("")}</g>`;
  }

  function renderNodesSvg(nodes, layout, topo, deps) {
    const escapeHtml = deps.escapeHtml;
    const deriveOp = deps.deriveClientNodeOperationalState;
    const getPhaseEntry = deps.getPhaseEntryFromOp;
    const focusId = topo.focusNode ? Number(topo.focusNode.id) : null;
    const SYM =
      global.TabGisPrimaryNetworkGraph && global.TabGisPrimaryNetworkGraph.symbols;

    const chips = [];
    layout.coords.forEach((c) => {
      if (c && c.tier === "chip") chips.push(renderChip(c, deps));
    });

    const nodesSvg = nodes
      .map((n) => {
        const id = Number(n.id);
        const c = layout.coords.get(id);
        if (!c || c.isVirtual) return "";
        const op = deriveOp(n);
        const isSel = focusId === id;
        const dim =
          layout.highlight &&
          focusId != null &&
          !(layout.onPath && layout.onPath.has(id)) &&
          c.tier === "primary";
        const name = String(n.label || n.equipment_location_desc || `#${id}`);
        const code = String(n.equipment_location_desc || "");
        const state = stateLabel(op, deps);
        const clients = clientCount(n);
        const phases = phasesText(op, getPhaseEntry);
        const kind = c.kind || "device";
        const kLabel = kindLabel(kind, deps);
        const secondary = c.tier === "secondary";
        const fork = c.tier === "fork" || c.tier === "fork-spine";
        const forkSpine = c.tier === "fork-spine";
        const bay = c.tier === "bay";
        const bayHop = c.tier === "bay-hop";
        const bayish = bay || bayHop;
        const detail =
          needsDetailLabel(op, isSel, kind === "eta" || kind === "olt" || kind === "citygate" ? "source" : kind) &&
          !secondary &&
          !bayish;
        const lx = c.labelX != null ? c.labelX : c.cx + 32;
        const ly = c.labelY != null ? c.labelY : c.cy;
        const promoteRootId = bay ? id : c.bayRootId != null ? Number(c.bayRootId) : null;

        const glyph = SYM && SYM.renderSymbol ? SYM.renderSymbol(kind, op, c, isSel) : "";
        const halo = !secondary ? alertHalo(c.cx, c.cy, op) : "";
        const selRing = isSel
          ? `<circle cx="${c.cx}" cy="${c.cy}" r="28" fill="none" stroke="#4ade80" stroke-width="1.4" stroke-dasharray="5 3"/>`
          : "";
        const statusFill =
          op && op.has_hold_tag
            ? "#f87171"
            : op && op.is_abnormal_state
            ? "#fbbf24"
            : op && op.is_fully_open
            ? "#94a3b8"
            : fork
            ? "#a78bfa"
            : bayish
            ? "#22d3ee"
            : "#4ade80";

        const compact = Boolean(c.compactTrunk);
        const nameSize = secondary ? 10 : compact ? 11 : 12;
        const nameY = secondary || !detail ? 4 : 5;
        // Em alerta no tronco: badge no glyph; não duplicar parede de metadados salvo foco/SE/DJ
        const showMeta =
          detail &&
          (isSel || kind === "source" || kind === "breaker") &&
          !(op && (op.has_hold_tag || op.is_fully_open) && !isSel && kind !== "source");
        const detailBlock = showMeta
          ? `<text x="0" y="-10" fill="#94a3b8" font-size="8" font-weight="600">${escapeHtml(
              kLabel
            )}</text>
            <text x="0" y="18" fill="#64748b" font-size="8">${escapeHtml(
              `${clients} ${t(deps, "UI_PNG_TIP_CLIENTS", "Clientes").toLowerCase()}`
            )}</text>
            <g transform="translate(0, 24)">${phasePillsMini(op, getPhaseEntry, 0, 0)}</g>`
          : forkSpine && c.hop === 0
          ? `<text x="0" y="-8" fill="#a78bfa" font-size="7" font-weight="700">${escapeHtml(
              t(deps, "UI_PNG_FORK_SPINE", "Tronco alternativo")
            )}</text>`
          : fork && !forkSpine
          ? `<text x="0" y="-8" fill="#a78bfa" font-size="7" font-weight="700">${escapeHtml(
              t(deps, "UI_PNG_FORK", "Bifurcação")
            )}</text>`
          : "";

        const roll = n.downstream_rollup || {};
        const openOrders =
          Number(roll.total_open_orders_downstream ?? roll.open_orders_downstream ?? 0) || 0;
        const critN =
          Number(roll.total_critical_consumers_downstream ?? roll.direct_critical_consumers ?? 0) ||
          0;
        const vipTip = vipTipText(n);
        const vipBadge =
          secondary && (critN > 0 || openOrders > 0)
            ? `<g class="png-vip-badge" transform="translate(${c.cx + 18},${c.cy - 20})">
          <rect x="-14" y="-7" width="28" height="12" rx="3" fill="${
            critN > 0 ? "#854d0e" : "#334155"
          }" stroke="${critN > 0 ? "#fbbf24" : "#94a3b8"}" stroke-width="1"/>
          <text x="0" y="2" text-anchor="middle" fill="#fef3c7" font-size="7" font-weight="800">${
            critN > 0 ? "VIP" : "OS"
          }</text>
        </g>`
            : "";
        // Título do feeder fica na célula de bay; hops (DJ/RL) mantêm label curto
        const bayLabel =
          bayHop
            ? `<text x="${c.cx}" y="${c.cy + 18}" text-anchor="middle" fill="#a5f3fc" font-size="7" font-weight="700"
                pointer-events="none">${escapeHtml(shortName(n, 12))}</text>`
            : "";

        const promoteLabel = escapeHtml(t(deps, "UI_PNG_PROMOTE_SPINE", "Usar como tronco"));
        const promoteBtn =
          forkSpine && c.hop === 0
            ? `<g class="png-promote-spine" data-promote-spine="${id}" tabindex="0" role="button"
            aria-label="${promoteLabel}">
          <rect x="${c.cx + 22}" y="${c.cy + 10}" width="72" height="16" rx="4"
            fill="rgba(76,29,149,0.92)" stroke="#c4b5fd" stroke-width="1"/>
          <text x="${c.cx + 58}" y="${c.cy + 21}" text-anchor="middle" fill="#f5f3ff" font-size="8" font-weight="700">${promoteLabel}</text>
        </g>`
            : "";

        const focusLat =
          n.focus_lat != null
            ? n.focus_lat
            : n.equipment_lat != null
            ? n.equipment_lat
            : "";
        const focusLng =
          n.focus_lng != null
            ? n.focus_lng
            : n.equipment_lng != null
            ? n.equipment_lng
            : "";
        const hasGeo =
          focusLat !== "" &&
          focusLng !== "" &&
          Number.isFinite(Number(focusLat)) &&
          Number.isFinite(Number(focusLng));

        return `<g class="primary-graph-node png-sld-node png-tier-${c.tier || "primary"}${
          isSel ? " primary-graph-node--selected" : ""
        }${bay ? " png-tier-bay" : ""}${bayHop ? " png-tier-bay-hop" : ""}${
          op && op.has_hold_tag ? " png-node--loto" : ""
        }${op && op.is_fully_open ? " png-node--open" : ""}${hasGeo ? " png-node--geo" : ""}"
          data-node-id="${id}"
          data-equipment-id="${n.equipment_id != null ? n.equipment_id : ""}"
          data-kind="${escapeHtml(kind)}"
          ${bay ? `data-promote-spine="${id}"` : ""}
          ${promoteRootId != null && bayHop ? `data-bay-root="${promoteRootId}"` : ""}
          data-tip-name="${escapeHtml(name)}"
          data-tip-kind="${escapeHtml(kLabel)}"
          data-tip-state="${escapeHtml(state)}"
          data-tip-clients="${escapeHtml(String(clients))}"
          data-tip-phases="${escapeHtml(phases)}"
          data-tip-code="${escapeHtml(code)}"
          data-tip-vip="${escapeHtml(vipTip)}"
          ${hasGeo ? `data-focus-lat="${escapeHtml(String(focusLat))}" data-focus-lng="${escapeHtml(String(focusLng))}"` : ""}
          tabindex="0"
          opacity="${dim ? "0.38" : secondary ? "0.9" : fork || bayish ? "0.88" : "1"}">
          <rect class="png-hit" x="${c.cx - 36}" y="${c.cy - 30}" width="${
          secondary || fork || bayish ? 150 : showMeta ? 210 : 170
        }" height="${showMeta ? 56 : bay ? 72 : bayHop ? 48 : 44}" fill="transparent" pointer-events="all"/>
          ${halo}
          ${selRing}
          ${glyph}
          ${vipBadge}
          ${bayLabel}
          <g class="png-label" transform="translate(${lx}, ${ly})" ${bayish ? 'display="none"' : ""}>
            <circle cx="-8" cy="${secondary ? -2 : showMeta ? -12 : -2}" r="3" fill="${statusFill}"/>
            ${detailBlock}
            <text x="0" y="${nameY}" fill="#f1f5f9" font-size="${nameSize}" font-weight="700">${escapeHtml(
          shortName(n, secondary ? 14 : showMeta ? 24 : 18)
        )}</text>
          </g>
          ${promoteBtn}
        </g>`;
      })
      .join("");

    return (
      renderBayMarkers(layout, deps) + chips.join("") + nodesSvg
    );
  }

  function renderEdgesSvg(routed) {
    return routed
      .map((r) => {
        const dash = r.dash ? ` stroke-dasharray="${r.dash}"` : "";
        const op =
          r.opacity != null && r.opacity < 1 ? ` opacity="${r.opacity}"` : "";
        const kind = r.path && r.path.kind ? ` png-edge--${r.path.kind}` : "";
        return `<g class="png-edge png-edge--${r.role}${kind}"${op}>
          <path d="${r.path.d}" fill="none" stroke="${r.stroke}" stroke-width="${r.width}"${dash}
            stroke-linecap="round" stroke-linejoin="round" />
        </g>`;
      })
      .join("");
  }

  function legendStrip(deps, utilityDomain) {
    const dom = String(utilityDomain || "electric").toLowerCase();
    let items;
    if (dom === "water") {
      items = [
        ["eta", "UI_PNG_KIND_ETA", "ETA / Reservatório"],
        ["valve", "UI_PNG_KIND_VALVE", "Válvula"],
        ["feeder", "UI_PNG_KIND_FEEDER", "Adutora"],
        ["tie", "UI_PNG_KIND_TIE", "NA"],
        ["load", "UI_PNG_KIND_LOAD", "Carga"],
      ];
    } else if (dom === "gas") {
      items = [
        ["citygate", "UI_PNG_KIND_CITYGATE", "City Gate"],
        ["regulator", "UI_PNG_KIND_REGULATOR", "Regulador / ERP"],
        ["valve", "UI_PNG_KIND_VALVE", "Válvula"],
        ["tie", "UI_PNG_KIND_TIE", "NA"],
        ["load", "UI_PNG_KIND_LOAD", "Carga"],
      ];
    } else if (dom === "telecom") {
      items = [
        ["olt", "UI_PNG_KIND_OLT", "OLT / POP"],
        ["splitter", "UI_PNG_KIND_SPLITTER", "Splitter"],
        ["splice", "UI_PNG_KIND_SPLICE", "Emenda / CEO"],
        ["cto", "UI_PNG_KIND_CTO", "CTO / Assinantes"],
        ["tie", "UI_PNG_KIND_TIE", "NA"],
      ];
    } else {
      items = [
        ["breaker", "UI_PNG_KIND_BREAKER", "Disjuntor"],
        ["recloser", "UI_PNG_KIND_RECLOSER", "Religador"],
        ["disconnector", "UI_PNG_KIND_DISC", "Seccionador"],
        ["fuse", "UI_PNG_KIND_FUSE", "Fusível"],
        ["transformer", "UI_PNG_KIND_TRAFO", "Trafo"],
        ["tie", "UI_PNG_KIND_TIE", "NA"],
      ];
    }
    return `<div class="png-sym-legend" data-utility-domain="${dom}" aria-hidden="true">${items
      .map(([kind, key, fb]) => {
        return `<span class="png-sym-legend__item" title="${t(deps, key, fb)}">
          <svg width="28" height="36" viewBox="0 0 40 56" xmlns="http://www.w3.org/2000/svg">
            ${(global.TabGisPrimaryNetworkGraph &&
              global.TabGisPrimaryNetworkGraph.symbols &&
              global.TabGisPrimaryNetworkGraph.symbols.renderSymbol(
                kind,
                { is_fully_open: false },
                { cx: 20, cy: 28 },
                false
              )) ||
              ""}
          </svg>
          <em>${t(deps, key, fb)}</em>
        </span>`;
      })
      .join("")}</div>`;
  }

  function toolbarHtml(opts, deps, metrics) {
    const highlightOn = opts.highlight !== false;
    const secOn = Boolean(opts.showSecondaries);
    const tiesOn = Boolean(opts.showTies);
    const preferOn = opts.preferredSpineNodeId != null && opts.preferredSpineNodeId !== "";
    const bayOn = opts.showBay !== false;
    const primary = metrics && metrics.primaryCount != null ? metrics.primaryCount : null;
    const hidden = metrics && metrics.secondaryHidden != null ? metrics.secondaryHidden : null;
    return `<div class="png-toolbar" role="toolbar" aria-label="${t(
      deps,
      "UI_PNG_TOOLBAR",
      "Opções do unifilar"
    )}">
      <label class="png-toolbar__opt">
        <input type="checkbox" class="png-opt-highlight" ${highlightOn ? "checked" : ""} />
        <span>${t(deps, "UI_PNG_HIGHLIGHT", "Destacar caminho do foco")}</span>
      </label>
      <label class="png-toolbar__opt">
        <input type="checkbox" class="png-opt-secondaries" ${secOn ? "checked" : ""} />
        <span>${t(deps, "UI_PNG_SHOW_SEC", "Expandir todos os ramais")}</span>
      </label>
      <label class="png-toolbar__opt">
        <input type="checkbox" class="png-opt-ties" ${tiesOn ? "checked" : ""} />
        <span>${t(deps, "UI_PNG_SHOW_TIES", "Mostrar chaves NA")}</span>
      </label>
      <label class="png-toolbar__opt">
        <input type="checkbox" class="png-opt-bay" ${bayOn ? "checked" : ""} />
        <span>${t(deps, "UI_PNG_SHOW_BAY", "Faixa bay da SE")}</span>
      </label>
      ${
        preferOn
          ? `<button type="button" class="png-opt-clear-spine">${t(
              deps,
              "UI_PNG_CLEAR_SPINE",
              "Restaurar tronco automático"
            )}</button>`
          : ""
      }
      ${
        primary != null
          ? `<span class="png-toolbar__count">${primary} ${t(
              deps,
              "UI_PNG_PRIMARY",
              "primários"
            )}${
              hidden
                ? ` · ${hidden} ${t(deps, "UI_PNG_SEC_HIDDEN", "secundários ocultos")}`
                : ""
            }</span>`
          : ""
      }
      <span class="png-toolbar__hint">${t(
        deps,
        "UI_PNG_MODEL_HINT",
        "Tronco limpo · clique ▸ ramais · detalhe no hover"
      )}</span>
    </div>`;
  }

  function renderHtml(detail, topo, deps, viewOpts) {
    const PNG = global.TabGisPrimaryNetworkGraph;
    if (!PNG || !PNG.layout || !PNG.route) {
      return `<p class="mock-hint">Módulo Primary Network Graph não carregado.</p>`;
    }
    const escapeHtml = deps.escapeHtml;
    const opts = Object.assign(
      {
        highlight: true,
        showSecondaries: false,
        showTies: false,
        showBay: true,
        expandedIds: [],
        preferredSpineNodeId: null,
      },
      viewOpts || {}
    );
    const nodes = topo.nodes || [];
    const edges = topo.edges || [];
    if (!nodes.length) return "";

    const layout = PNG.layout.computeFocusPathLayout(topo, opts);
    const routed = PNG.route.routeAllEdges(edges, layout, topo);
    const visibleNodes = nodes.filter((n) => layout.coords.has(Number(n.id)));
    const { svgW, svgH } = layout.metrics;
    const title = String((detail && detail.view && detail.view.name) || "Circuito");
    const viewMeta =
      (detail && detail.view && detail.view.metadata) ||
      (detail && detail.metadata) ||
      {};
    const utilityDomain =
      viewMeta.utility_domain ||
      viewMeta.domain ||
      (detail && detail.view && detail.view.utility_domain) ||
      "electric";
    const promoteLabel = escapeHtml(t(deps, "UI_PNG_PROMOTE_SPINE", "Usar como tronco"));
    const bayActions = (layout.bayExits || [])
      .filter((bx) => !bx.selected && bx.nodeId != null)
      .map((bx) => {
        const left = (Number(bx.cx) / svgW) * 100;
        const top = ((Number(bx.cy) + 22) / svgH) * 100;
        return `<button type="button" class="png-promote-bay-btn png-promote-spine png-promote-bay"
          data-promote-spine="${Number(bx.nodeId)}"
          style="left:${left.toFixed(2)}%;top:${top.toFixed(2)}%"
          aria-label="${promoteLabel}">${promoteLabel}</button>`;
      })
      .join("");

    return `<div class="primary-graph-card primary-graph-card--v2 primary-graph-card--sld primary-graph-card--layered" data-png-root="1" data-utility-domain="${escapeHtml(
      String(utilityDomain)
    )}">
      <div class="primary-graph-card__head">
        <span class="primary-graph-card__title">${t(
          deps,
          "UI_PNG_TITLE",
          "Diagrama unifilar"
        )} — ${escapeHtml(title)}</span>
        <span class="primary-graph-card__legend" aria-hidden="true">
          <span class="png-leg png-leg--up">${t(deps, "UI_PNG_LEG_UP", "Montante")}</span>
          <span class="png-leg png-leg--sel">${t(deps, "UI_PNG_LEG_SEL", "Foco")}</span>
          <span class="png-leg png-leg--down">${t(deps, "UI_PNG_LEG_DOWN", "Jusante")}</span>
        </span>
      </div>
      ${toolbarHtml(opts, deps, layout.metrics)}
      ${legendStrip(deps, utilityDomain)}
      <div class="primary-graph-svg-wrap png-sld-wrap">
        <div class="png-tooltip" hidden role="tooltip"></div>
        <div class="png-sld-canvas">
          <svg class="primary-graph-svg primary-graph-svg--sld" viewBox="0 0 ${Math.ceil(
            svgW
          )} ${Math.ceil(svgH)}" xmlns="http://www.w3.org/2000/svg" role="img"
            aria-label="${t(deps, "UI_PNG_ARIA", "Diagrama unifilar interativo")}">
            <defs></defs>
            ${renderSpineRail(layout)}
            ${renderBayCells(layout, topo, deps)}
            ${renderBaySelectedMarker(layout)}
            <g class="png-edges">${renderEdgesSvg(routed)}</g>
            <g class="png-nodes">${renderNodesSvg(visibleNodes, layout, topo, deps)}</g>
            ${layout.showTies ? renderTiePanel(layout, deps) : ""}
          </svg>
          <div class="png-bay-actions">${bayActions}</div>
        </div>
      </div>
    </div>`;
  }

  global.TabGisPrimaryNetworkGraph = global.TabGisPrimaryNetworkGraph || {};
  global.TabGisPrimaryNetworkGraph.render = {
    renderHtml,
    stateLabel,
    phasesText,
    kindLabel,
  };
})(typeof window !== "undefined" ? window : globalThis);
