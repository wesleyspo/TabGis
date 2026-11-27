/**
 * TabGis — Biblioteca de símbolos unifilares (IEC 60617–inspired)
 * Glyphs originais TabGis (OSS). Convenções:
 * - Disjuntor: lâmina + marca × no contacto fixo
 * - Seccionador: lâmina + traço curto (isolação)
 * - Religador: lâmina + arco de rearme
 * - Fusível: rectângulo no condutor
 * - Trafo: dois círculos entrelaçados (IEC form)
 * - Aberto: lâmina desviada com gap visível
 * - LOTO: cadeado
 */
(function (global) {
  "use strict";

  function resolveKind(symbolCode, typeCode) {
    // Prefer type_code canónico (ref.equipment_type) sobre symbol_code genérico
    const raw = String(typeCode || symbolCode || "").toLowerCase().trim();
    const s = raw.replace(/[\s-]+/g, "_");
    // Multi-utility fontes dedicadas ANTES do catch-all "source"
    if (/telecom_olt|olt_pop|\bolt\b/.test(s)) return "olt";
    if (/water_eta|eta_source|reservat|reservoir/.test(s)) return "eta";
    if (/gas_city_gate|city.?gate/.test(s)) return "citygate";
    if (s === "substation" || s === "source" || /substation|\bsource\b/.test(s)) {
      return "source";
    }
    if (s === "tie_switch_no" || s === "tie" || /tie|socorro|bypass|ring_tie/.test(s)) {
      return "tie";
    }
    // Multi-utility dispositivos
    if (/water_valve|valve|vrp|prv|hidrant|block_valve/.test(s)) return "valve";
    if (/gas_erp|erp_station|regulador/.test(s)) return "regulator";
    if (/telecom_cto|\bcto\b|ont|onu/.test(s)) return "cto";
    if (/telecom_splitter|splitter/.test(s)) return "splitter";
    if (/telecom_splice|ceo|dio|splice/.test(s)) return "splice";
    if (s === "recloser" || /recloser|religador/.test(s)) return "recloser";
    if (s === "breaker" || /breaker|disjuntor|\bdj\b/.test(s)) return "breaker";
    if (s === "fuse" || /fuse|fusivel|fusível/.test(s)) return "fuse";
    if (
      s === "switch_nc" ||
      s === "switch" ||
      s === "disconnector" ||
      /switch|chave|seccion|isolat/.test(s)
    ) {
      return "disconnector";
    }
    if (s === "transformer" || /trafo|transformer|xfmr/.test(s)) return "transformer";
    if (s === "feeder" || /feeder|alimentador|bus|adutor|coletor/.test(s)) return "feeder";
    if (s === "load" || /load|consumer|carga|meter/.test(s)) return "load";
    return "device";
  }

  function strokeColor(op, isSel, role) {
    if (isSel) return "#4ade80";
    if (op && op.has_hold_tag) return "#f87171";
    if (op && op.is_abnormal_state) return "#fbbf24";
    if (role === "tie" || (op && op.is_tie_switch)) return "#d8b4fe";
    if (op && op.is_fully_open) return "#94a3b8";
    return "#22d3ee";
  }

  function isOpen(op) {
    return Boolean(op && (op.is_fully_open || (op.is_tie_switch && op.is_fully_open)));
  }

  function lockBadge(cx, cy, op) {
    if (!op || !op.has_hold_tag) return "";
    return `<g class="png-loto" transform="translate(${cx + 16},${cy - 18})">
      <rect x="-6" y="-2" width="12" height="10" rx="1.5" fill="#7f1d1d" stroke="#f87171" stroke-width="1"/>
      <path d="M -3 -2 V -6 A 3 3 0 0 1 3 -6 V -2" fill="none" stroke="#fbbf24" stroke-width="1.4"/>
      <circle cx="0" cy="3" r="1.2" fill="#fbbf24"/>
    </g>`;
  }

  /** Condutor vertical de entrada/saída do símbolo (altura total ~48). */
  function leads(cx, y0, y1, stroke, sw) {
    return `<line x1="${cx}" y1="${y0}" x2="${cx}" y2="${y1}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/>`;
  }

  function sourceSymbol(cx, cy, stroke, sw, tag) {
    const label = tag || "SE";
    return `<g class="png-sym png-sym--source">
      ${leads(cx, cy - 28, cy - 14, stroke, sw)}
      <polygon points="${cx},${cy - 14} ${cx + 14},${cy + 10} ${cx - 14},${cy + 10}"
        fill="rgba(8,47,73,0.85)" stroke="${stroke}" stroke-width="${sw}"/>
      <line x1="${cx}" y1="${cy + 10}" x2="${cx}" y2="${cy + 28}" stroke="${stroke}" stroke-width="${sw}"/>
      <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="${stroke}" font-size="6.5" font-weight="800">${label}</text>
    </g>`;
  }

  /** OLT / POP telecom: rectângulo com fibra. */
  function oltSymbol(cx, cy, stroke, sw) {
    return `<g class="png-sym png-sym--olt">
      ${leads(cx, cy - 28, cy - 14, stroke, sw)}
      <rect x="${cx - 16}" y="${cy - 12}" width="32" height="24" rx="3"
        fill="rgba(8,47,73,0.9)" stroke="${stroke}" stroke-width="${sw}"/>
      <circle cx="${cx - 6}" cy="${cy}" r="3" fill="none" stroke="${stroke}" stroke-width="1.3"/>
      <circle cx="${cx + 6}" cy="${cy}" r="3" fill="none" stroke="${stroke}" stroke-width="1.3"/>
      <path d="M ${cx - 6} ${cy} Q ${cx} ${cy - 8} ${cx + 6} ${cy}" fill="none" stroke="${stroke}" stroke-width="1.2"/>
      <text x="${cx}" y="${cy + 20}" text-anchor="middle" fill="${stroke}" font-size="6" font-weight="800">OLT</text>
      ${leads(cx, cy + 14, cy + 28, stroke, sw)}
    </g>`;
  }

  /** ERP / regulador de gás: trafo + R. */
  function regulatorSymbol(cx, cy, stroke, sw) {
    return `<g class="png-sym png-sym--regulator">
      ${leads(cx, cy - 28, cy - 16, stroke, sw)}
      <circle cx="${cx}" cy="${cy - 5}" r="9" fill="none" stroke="${stroke}" stroke-width="${sw}"/>
      <circle cx="${cx}" cy="${cy + 7}" r="9" fill="none" stroke="${stroke}" stroke-width="${sw}"/>
      <text x="${cx + 14}" y="${cy + 3}" fill="${stroke}" font-size="7" font-weight="800">ERP</text>
      ${leads(cx, cy + 16, cy + 28, stroke, sw)}
    </g>`;
  }

  /** CTO / caixa de assinantes FTTH. */
  function ctoSymbol(cx, cy, stroke, sw) {
    return `<g class="png-sym png-sym--cto">
      ${leads(cx, cy - 28, cy - 12, stroke, sw)}
      <rect x="${cx - 14}" y="${cy - 12}" width="28" height="20" rx="2"
        fill="rgba(15,23,42,0.95)" stroke="${stroke}" stroke-width="${sw}"/>
      <line x1="${cx - 8}" y1="${cy - 4}" x2="${cx + 8}" y2="${cy - 4}" stroke="${stroke}" stroke-width="1.2"/>
      <line x1="${cx - 8}" y1="${cy + 2}" x2="${cx + 8}" y2="${cy + 2}" stroke="${stroke}" stroke-width="1.2"/>
      <line x1="${cx - 8}" y1="${cy + 8}" x2="${cx + 4}" y2="${cy + 8}" stroke="${stroke}" stroke-width="1.2"/>
      <text x="${cx}" y="${cy + 24}" text-anchor="middle" fill="${stroke}" font-size="6" font-weight="800">CTO</text>
      ${leads(cx, cy + 12, cy + 28, stroke, sw)}
    </g>`;
  }

  function feederSymbol(cx, cy, stroke, sw) {
    // Barramento / alimentador — nó grosso no tronco
    return `<g class="png-sym png-sym--feeder">
      ${leads(cx, cy - 28, cy - 8, stroke, sw)}
      <rect x="${cx - 18}" y="${cy - 8}" width="36" height="16" rx="2"
        fill="rgba(8,47,73,0.9)" stroke="${stroke}" stroke-width="${sw}"/>
      <line x1="${cx}" y1="${cy + 8}" x2="${cx}" y2="${cy + 28}" stroke="${stroke}" stroke-width="${sw}"/>
    </g>`;
  }

  /** Disjuntor IEC: lâmina + × no contacto fixo (gap claro quando aberto). */
  function breakerSymbol(cx, cy, stroke, sw, open) {
    if (open) {
      return `<g class="png-sym png-sym--breaker png-sym--open">
        ${leads(cx, cy - 28, cy - 12, stroke, sw)}
        <circle cx="${cx}" cy="${cy - 10}" r="2.8" fill="${stroke}"/>
        <line x1="${cx}" y1="${cy - 10}" x2="${cx + 18}" y2="${cy + 4}" stroke="${stroke}" stroke-width="${sw + 0.6}" stroke-linecap="round"/>
        <line x1="${cx - 5}" y1="${cy - 16}" x2="${cx + 5}" y2="${cy - 6}" stroke="${stroke}" stroke-width="1.6"/>
        <line x1="${cx + 5}" y1="${cy - 16}" x2="${cx - 5}" y2="${cy - 6}" stroke="${stroke}" stroke-width="1.6"/>
        <circle cx="${cx}" cy="${cy + 12}" r="2.8" fill="none" stroke="${stroke}" stroke-width="${sw}"/>
        ${leads(cx, cy + 14, cy + 28, stroke, sw)}
      </g>`;
    }
    return `<g class="png-sym png-sym--breaker">
      ${leads(cx, cy - 28, cy - 12, stroke, sw)}
      <circle cx="${cx}" cy="${cy - 10}" r="2.8" fill="${stroke}"/>
      <line x1="${cx}" y1="${cy - 10}" x2="${cx}" y2="${cy + 10}" stroke="${stroke}" stroke-width="${sw + 0.7}" stroke-linecap="round"/>
      <line x1="${cx + 5}" y1="${cy - 5}" x2="${cx + 13}" y2="${cy + 3}" stroke="${stroke}" stroke-width="1.7"/>
      <line x1="${cx + 13}" y1="${cy - 5}" x2="${cx + 5}" y2="${cy + 3}" stroke="${stroke}" stroke-width="1.7"/>
      <circle cx="${cx}" cy="${cy + 10}" r="2.8" fill="${stroke}"/>
      ${leads(cx, cy + 12, cy + 28, stroke, sw)}
    </g>`;
  }

  /** Seccionador / chave NF: lâmina + traço de isolação (IEC). */
  function disconnectorSymbol(cx, cy, stroke, sw, open) {
    if (open) {
      return `<g class="png-sym png-sym--disconnector png-sym--open">
        ${leads(cx, cy - 28, cy - 12, stroke, sw)}
        <circle cx="${cx}" cy="${cy - 10}" r="2.6" fill="${stroke}"/>
        <line x1="${cx}" y1="${cy - 10}" x2="${cx + 17}" y2="${cy + 6}" stroke="${stroke}" stroke-width="${sw + 0.5}" stroke-linecap="round"/>
        <line x1="${cx - 7}" y1="${cy + 12}" x2="${cx + 7}" y2="${cy + 12}" stroke="${stroke}" stroke-width="${sw + 0.3}"/>
        ${leads(cx, cy + 14, cy + 28, stroke, sw)}
      </g>`;
    }
    return `<g class="png-sym png-sym--disconnector">
      ${leads(cx, cy - 28, cy - 12, stroke, sw)}
      <circle cx="${cx}" cy="${cy - 10}" r="2.6" fill="${stroke}"/>
      <line x1="${cx}" y1="${cy - 10}" x2="${cx}" y2="${cy + 10}" stroke="${stroke}" stroke-width="${sw + 0.6}" stroke-linecap="round"/>
      <line x1="${cx - 8}" y1="${cy}" x2="${cx + 8}" y2="${cy}" stroke="${stroke}" stroke-width="${sw + 0.2}"/>
      <circle cx="${cx}" cy="${cy + 10}" r="2.6" fill="${stroke}"/>
      ${leads(cx, cy + 12, cy + 28, stroke, sw)}
    </g>`;
  }

  /** Religador: lâmina + arco de rearme + letra R. */
  function recloserSymbol(cx, cy, stroke, sw, open) {
    const blade = open
      ? `<line x1="${cx}" y1="${cy - 10}" x2="${cx + 17}" y2="${cy + 5}" stroke="${stroke}" stroke-width="${sw + 0.6}" stroke-linecap="round"/>`
      : `<line x1="${cx}" y1="${cy - 10}" x2="${cx}" y2="${cy + 10}" stroke="${stroke}" stroke-width="${sw + 0.7}" stroke-linecap="round"/>`;
    return `<g class="png-sym png-sym--recloser${open ? " png-sym--open" : ""}">
      ${leads(cx, cy - 28, cy - 12, stroke, sw)}
      <circle cx="${cx}" cy="${cy - 10}" r="2.6" fill="${stroke}"/>
      ${blade}
      <path d="M ${cx + 7} ${cy - 5} A 8 8 0 0 1 ${cx + 15} ${cy + 7}" fill="none" stroke="${stroke}" stroke-width="1.5"/>
      <polygon points="${cx + 15},${cy + 7} ${cx + 19},${cy + 2} ${cx + 12},${cy + 3}" fill="${stroke}"/>
      <circle cx="${cx - 11}" cy="${cy}" r="7" fill="rgba(8,47,73,0.85)" stroke="${stroke}" stroke-width="1.2"/>
      <text x="${cx - 11}" y="${cy + 3.5}" text-anchor="middle" fill="${stroke}" font-size="8" font-weight="800">R</text>
      <circle cx="${cx}" cy="${cy + 10}" r="2.6" fill="${open ? "none" : stroke}" stroke="${stroke}" stroke-width="${sw}"/>
      ${leads(cx, cy + 12, cy + 28, stroke, sw)}
    </g>`;
  }

  /** Fusível. */
  function fuseSymbol(cx, cy, stroke, sw, open) {
    return `<g class="png-sym png-sym--fuse${open ? " png-sym--open" : ""}">
      ${leads(cx, cy - 28, cy - 12, stroke, sw)}
      <rect x="${cx - 7}" y="${cy - 12}" width="14" height="24" rx="2"
        fill="${open ? "rgba(51,65,85,0.5)" : "rgba(8,47,73,0.7)"}" stroke="${stroke}" stroke-width="${sw}"/>
      <line x1="${cx}" y1="${cy - 8}" x2="${cx}" y2="${cy + 8}" stroke="${stroke}" stroke-width="1.2" stroke-dasharray="${
      open ? "2 2" : "0"
    }"/>
      ${leads(cx, cy + 12, cy + 28, stroke, sw)}
    </g>`;
  }

  /** Trafo IEC: dois círculos. */
  function transformerSymbol(cx, cy, stroke, sw) {
    return `<g class="png-sym png-sym--transformer">
      ${leads(cx, cy - 28, cy - 18, stroke, sw)}
      <circle cx="${cx}" cy="${cy - 7}" r="11" fill="none" stroke="${stroke}" stroke-width="${sw}"/>
      <circle cx="${cx}" cy="${cy + 7}" r="11" fill="none" stroke="${stroke}" stroke-width="${sw}"/>
      ${leads(cx, cy + 18, cy + 28, stroke, sw)}
    </g>`;
  }

  /** Chave NA de socorro / tie. */
  function tieSymbol(cx, cy, stroke, sw, open) {
    const col = "#d8b4fe";
    return `<g class="png-sym png-sym--tie">
      ${leads(cx, cy - 28, cy - 10, col, sw)}
      <circle cx="${cx}" cy="${cy - 10}" r="2.2" fill="${col}"/>
      <line x1="${cx}" y1="${cy - 10}" x2="${open ? cx + 14 : cx}" y2="${open ? cy + 6 : cy + 10}"
        stroke="${col}" stroke-width="${sw + 0.3}" stroke-dasharray="5 3" stroke-linecap="round"/>
      <line x1="${cx - 7}" y1="${cy + 12}" x2="${cx + 7}" y2="${cy + 12}" stroke="${col}" stroke-width="${sw}"/>
      <text x="${cx + 18}" y="${cy}" fill="${col}" font-size="8" font-weight="800">NA</text>
      ${leads(cx, cy + 14, cy + 28, col, sw)}
    </g>`;
  }

  function loadSymbol(cx, cy, stroke, sw) {
    return `<g class="png-sym png-sym--load">
      ${leads(cx, cy - 28, cy - 10, stroke, sw)}
      <rect x="${cx - 11}" y="${cy - 10}" width="22" height="20" fill="rgba(15,23,42,0.9)" stroke="${stroke}" stroke-width="${sw}"/>
      <line x1="${cx - 11}" y1="${cy - 10}" x2="${cx + 11}" y2="${cy + 10}" stroke="${stroke}" stroke-width="1.2"/>
      ${leads(cx, cy + 10, cy + 28, stroke, sw)}
    </g>`;
  }

  function deviceSymbol(cx, cy, stroke, sw) {
    return `<g class="png-sym png-sym--device">
      ${leads(cx, cy - 28, cy - 10, stroke, sw)}
      <rect x="${cx - 10}" y="${cy - 10}" width="20" height="20" rx="3" fill="none" stroke="${stroke}" stroke-width="${sw}"/>
      ${leads(cx, cy + 10, cy + 28, stroke, sw)}
    </g>`;
  }

  /** Válvula (água/gás): losango no condutor — distinto do seccionador eléctrico. */
  function valveSymbol(cx, cy, stroke, sw, open) {
    const gap = open ? 6 : 0;
    return `<g class="png-sym png-sym--valve">
      ${leads(cx, cy - 28, cy - 12 - gap / 2, stroke, sw)}
      <polygon points="${cx},${cy - 12} ${cx + 11},${cy} ${cx},${cy + 12} ${cx - 11},${cy}"
        fill="${open ? "none" : "rgba(8,47,73,0.9)"}" stroke="${stroke}" stroke-width="${sw}"/>
      ${open ? `<line x1="${cx - 5}" y1="${cy}" x2="${cx + 5}" y2="${cy}" stroke="${stroke}" stroke-width="1.2" stroke-dasharray="2 2"/>` : ""}
      ${leads(cx, cy + 12 + gap / 2, cy + 28, stroke, sw)}
      <text x="${cx + 14}" y="${cy + 3}" fill="${stroke}" font-size="7" font-weight="800">V</text>
    </g>`;
  }

  /**
   * @param {string} kind
   * @param {object} op — operational_state
   * @param {{cx:number,cy:number}} c
   * @param {boolean} isSel
   */
  function renderSymbol(kind, op, c, isSel) {
    const stroke = strokeColor(op, isSel, kind);
    const sw = isSel ? 2.2 : 1.7;
    const open = isOpen(op);
    const cx = c.cx;
    const cy = c.cy;
    let body = "";
    switch (kind) {
      case "source":
        body = sourceSymbol(cx, cy, stroke, sw, "SE");
        break;
      case "eta":
        body = sourceSymbol(cx, cy, stroke, sw, "ETA");
        break;
      case "citygate":
        body = sourceSymbol(cx, cy, stroke, sw, "CG");
        break;
      case "olt":
        body = oltSymbol(cx, cy, stroke, sw);
        break;
      case "feeder":
        body = feederSymbol(cx, cy, stroke, sw);
        break;
      case "breaker":
        body = breakerSymbol(cx, cy, stroke, sw, open);
        break;
      case "recloser":
        body = recloserSymbol(cx, cy, stroke, sw, open);
        break;
      case "valve":
        body = valveSymbol(cx, cy, stroke, sw, open);
        break;
      case "disconnector":
      case "switch":
      case "splice":
        body = disconnectorSymbol(cx, cy, stroke, sw, open);
        break;
      case "fuse":
      case "splitter":
        body = fuseSymbol(cx, cy, stroke, sw, open);
        break;
      case "transformer":
        body = transformerSymbol(cx, cy, stroke, sw);
        break;
      case "regulator":
        body = regulatorSymbol(cx, cy, stroke, sw);
        break;
      case "tie":
        body = tieSymbol(cx, cy, stroke, sw, open);
        break;
      case "load":
        body = loadSymbol(cx, cy, stroke, sw);
        break;
      case "cto":
        body = ctoSymbol(cx, cy, stroke, sw);
        break;
      default:
        body = deviceSymbol(cx, cy, stroke, sw);
    }
    return body + lockBadge(cx, cy, op);
  }

  /** Miniaturas para a legenda do cartão. */
  function legendSample(kind, x, y) {
    const c = { cx: x, cy: y };
    const op = { is_fully_open: false, has_hold_tag: false };
    return `<g transform="scale(0.55)" transform-origin="${x} ${y}">${renderSymbol(
      kind,
      op,
      c,
      false
    )}</g>`;
  }

  global.TabGisPrimaryNetworkGraph = global.TabGisPrimaryNetworkGraph || {};
  global.TabGisPrimaryNetworkGraph.symbols = {
    resolveKind,
    renderSymbol,
    legendSample,
    strokeColor,
    isOpen,
  };
})(typeof window !== "undefined" ? window : globalThis);
