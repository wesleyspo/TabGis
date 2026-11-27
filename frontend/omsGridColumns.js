/**
 * TabGis OMS — motor de colunas da grelha (prioridade, visibilidade, cabimento).
 * Carregar antes de main.js. Expõe window.TabGisOmsGrid.
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "tabgis_oms_grid_columns_v1";

  /** @typedef {{ id: string, sortKey: string|null, pinned?: boolean, fitLast?: boolean, minWidth: number, headerKind: 'text'|'icon'|'map'|'sheet', icon?: string, i18nLabel?: string, i18nTitle?: string, defaultLabel: string }} OmsColDef */

  /** Definição canónica — ordem = prioridade padrão (após pinados). */
  /** @type {OmsColDef[]} */
  const COLUMN_DEFS = [
    {
      id: "map",
      sortKey: null,
      pinned: true,
      minWidth: 52,
      headerKind: "map",
      i18nLabel: "UI_OP_COL_MAP_SHORT",
      defaultLabel: "Mapa",
    },
    {
      id: "code",
      sortKey: "code",
      pinned: true,
      minWidth: 108,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_ORDER_CODE",
      defaultLabel: "Nº Ordem",
    },
    {
      id: "priority",
      sortKey: "priority",
      minWidth: 44,
      headerKind: "icon",
      icon: "priority",
      i18nTitle: "UI_TT_PRIORITY_LETTER",
      defaultLabel: "Prioridade",
    },
    {
      id: "status",
      sortKey: "status",
      minWidth: 56,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_ORDER_STATUS",
      defaultLabel: "Est.",
    },
    {
      id: "affected",
      sortKey: "affected",
      minWidth: 48,
      headerKind: "icon",
      icon: "person",
      i18nTitle: "UI_TT_AFFECTED",
      defaultLabel: "Clientes",
    },
    {
      id: "complaints",
      sortKey: "complaints",
      minWidth: 48,
      headerKind: "icon",
      icon: "phone_red",
      i18nTitle: "UI_TT_COMPLAINTS",
      defaultLabel: "Reclamações",
    },
    {
      id: "cb_hum",
      sortKey: "cb_hum",
      minWidth: 48,
      headerKind: "icon",
      icon: "operator",
      i18nTitle: "UI_TT_CALLBACK_HUM",
      defaultLabel: "Callback",
    },
    {
      id: "hours",
      sortKey: "hours",
      minWidth: 44,
      headerKind: "icon",
      icon: "clock",
      i18nTitle: "UI_TT_HOURS_OPEN",
      defaultLabel: "Horas",
    },
    {
      id: "team",
      sortKey: "team",
      minWidth: 56,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_TEAM",
      defaultLabel: "Eqp.",
    },
    {
      id: "loc",
      sortKey: "loc",
      minWidth: 88,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_LOC_SHORT",
      defaultLabel: "Loc.",
    },
    {
      id: "equip",
      sortKey: "equip",
      minWidth: 64,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_EQUIP_SHORT",
      defaultLabel: "Eq.",
    },
    {
      id: "feeder",
      sortKey: "feeder",
      minWidth: 64,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_FEEDER",
      i18nTitle: "UI_TT_FEEDER_GRID",
      defaultLabel: "Alim.",
    },
    {
      id: "start",
      sortKey: "start",
      minWidth: 72,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_START_TIME",
      defaultLabel: "Início",
    },
    {
      id: "category",
      sortKey: "category",
      minWidth: 44,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_CAT",
      defaultLabel: "Cat.",
    },
    {
      id: "type",
      sortKey: "type",
      minWidth: 36,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_TYPE_ABBR",
      defaultLabel: "T",
    },
    {
      id: "flags",
      sortKey: "flags",
      minWidth: 48,
      headerKind: "icon",
      icon: "flags",
      i18nTitle: "UI_OP_COL_FLAGS_SHORT",
      defaultLabel: "Flags",
    },
    {
      id: "pos",
      sortKey: "pos",
      minWidth: 44,
      headerKind: "icon",
      icon: "score",
      i18nTitle: "UI_TT_POS_SCORE",
      defaultLabel: "POS",
    },
    {
      id: "cb_auto",
      sortKey: "cb_auto",
      minWidth: 48,
      headerKind: "icon",
      icon: "phone_auto",
      i18nTitle: "UI_TT_CALLBACK_AUTO",
      defaultLabel: "CB auto",
    },
    {
      id: "org",
      sortKey: "org",
      minWidth: 72,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_ORG_SHORT",
      defaultLabel: "Org.",
    },
    {
      id: "owner",
      sortKey: "owner",
      minWidth: 64,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_ORDER_OWNER",
      defaultLabel: "Resp.",
    },
    {
      id: "updated",
      sortKey: "updated",
      minWidth: 72,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_ACT",
      defaultLabel: "Act.",
    },
    {
      id: "lock",
      sortKey: "lock",
      minWidth: 56,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_BLOQ",
      defaultLabel: "Blq.",
    },
    {
      id: "descr",
      sortKey: "descr",
      minWidth: 96,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_DET",
      defaultLabel: "Det.",
    },
    {
      id: "summary",
      sortKey: "summary",
      minWidth: 120,
      headerKind: "text",
      i18nLabel: "UI_OP_COL_ORDER_SUMMARY",
      defaultLabel: "Resumo",
    },
    {
      id: "sheet",
      sortKey: null,
      fitLast: true,
      minWidth: 56,
      headerKind: "sheet",
      i18nLabel: "UI_OP_OPEN_DETAIL",
      defaultLabel: "Folha",
    },
  ];

  const DEF_BY_ID = new Map(COLUMN_DEFS.map((c) => [c.id, c]));

  function defaultPrefs() {
    return {
      order: COLUMN_DEFS.filter((c) => !c.pinned).map((c) => c.id),
      hidden: /** @type {string[]} */ ([]),
    };
  }

  function loadPrefs() {
    const base = defaultPrefs();
    try {
      const raw = global.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return base;
      const known = new Set(COLUMN_DEFS.filter((c) => !c.pinned).map((c) => c.id));
      let order = Array.isArray(parsed.order)
        ? parsed.order.filter((id) => known.has(id))
        : base.order.slice();
      for (const id of known) {
        if (!order.includes(id)) order.push(id);
      }
      const hidden = Array.isArray(parsed.hidden)
        ? parsed.hidden.filter((id) => known.has(id))
        : [];
      return { order, hidden };
    } catch {
      return base;
    }
  }

  function savePrefs(prefs) {
    try {
      global.localStorage?.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      /* ignore quota */
    }
  }

  /**
   * Colunas a renderizar dado a largura disponível.
   * Pinados sempre; depois por ordem do utilizador (exceto hidden);
   * sheet só se couber no fim (fitLast).
   * @param {number} availableWidth
   * @param {{ order: string[], hidden: string[] }} prefs
   */
  function resolveVisibleColumns(availableWidth, prefs) {
    const p = prefs || loadPrefs();
    const hidden = new Set(p.hidden || []);
    const width = Math.max(0, Number(availableWidth) || 0);

    const pinned = COLUMN_DEFS.filter((c) => c.pinned);
    const flexibleIds = (p.order || []).filter((id) => {
      const def = DEF_BY_ID.get(id);
      return def && !def.pinned && !def.fitLast && !hidden.has(id);
    });

    let used = pinned.reduce((s, c) => s + c.minWidth, 0);
    /** @type {OmsColDef[]} */
    const out = pinned.slice();

    for (const id of flexibleIds) {
      const def = DEF_BY_ID.get(id);
      if (!def) continue;
      if (width > 0 && used + def.minWidth > width && out.length > pinned.length) {
        break;
      }
      out.push(def);
      used += def.minWidth;
    }

    const sheetDef = DEF_BY_ID.get("sheet");
    if (
      sheetDef &&
      !hidden.has("sheet") &&
      (width <= 0 || used + sheetDef.minWidth <= width)
    ) {
      out.push(sheetDef);
    }

    return out;
  }

  function moveColumn(prefs, id, direction) {
    const order = prefs.order.slice();
    const i = order.indexOf(id);
    if (i < 0) return prefs;
    const j = direction === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= order.length) return prefs;
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
    return { ...prefs, order };
  }

  function setColumnHidden(prefs, id, hide) {
    if (!DEF_BY_ID.has(id) || DEF_BY_ID.get(id).pinned) return prefs;
    const hidden = new Set(prefs.hidden || []);
    if (hide) hidden.add(id);
    else hidden.delete(id);
    return { ...prefs, hidden: [...hidden] };
  }

  function resetPrefs() {
    const p = defaultPrefs();
    savePrefs(p);
    return p;
  }

  /** SVGs monocromáticos para cabeçalhos / células. */
  const ICONS = {
    phone_red:
      '<svg class="wo-svg wo-svg--phone-red" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.2 1.2.4 2.5.6 3.8.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.7 21 3 13.3 3 3.9 3 3.4 3.4 3 4 3h3.5c.6 0 1 .4 1 1 0 1.3.2 2.6.6 3.8.1.4 0 .8-.3 1.1L6.6 10.8z"/></svg>',
    operator:
      '<svg class="wo-svg wo-svg--operator" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M12 12a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 12 12zm-7.5 1.2c0-.7.6-1.2 1.2-1.2h1.1c.4 1.6 1.6 2.9 3.2 3.5v1.5c-1.1.3-2.1.9-2.8 1.7H5.7c-.7 0-1.2-.5-1.2-1.2v-4.3zm15 0v4.3c0 .7-.5 1.2-1.2 1.2h-1.5a4.8 4.8 0 0 0-2.8-1.7v-1.5c1.6-.6 2.8-1.9 3.2-3.5h1.1c.7 0 1.2.5 1.2 1.2zM7.2 9.2a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm9.6 0a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zM4.5 8.5c0-1.1.6-2 1.5-2.5V4.8C4.4 5.5 3.2 7 3.2 8.8v2.4h1.3V8.5zm14.5-2.5c.9.5 1.5 1.4 1.5 2.5v2.7h1.3V8.8c0-1.8-1.2-3.3-2.8-4v1.2z"/></svg>',
    person:
      '<svg class="wo-svg wo-svg--person" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm0 1.5c-3.6 0-6.5 2-6.5 4.5V20h13v-2c0-2.5-2.9-4.5-6.5-4.5z"/></svg>',
    priority:
      '<svg class="wo-svg wo-svg--priority" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6 3h2v18H6V3zm4 0 9 4.5L10 12V3z"/></svg>',
    clock:
      '<svg class="wo-svg wo-svg--clock" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 10.4 3.2 1.9-.9 1.5L11 13.2V7h2v5.4z"/></svg>',
    flags:
      '<svg class="wo-svg wo-svg--flags" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M5 3h2v18H5V3zm3 1 9 3.5L8 11V4z"/></svg>',
    score:
      '<svg class="wo-svg wo-svg--score" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><text x="12" y="16" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">Σ</text></svg>',
    phone_auto:
      '<svg class="wo-svg wo-svg--phone-auto" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.2 1.2.4 2.5.6 3.8.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.7 21 3 13.3 3 3.9 3 3.4 3.4 3 4 3h3.5c.6 0 1 .4 1 1 0 1.3.2 2.6.6 3.8.1.4 0 .8-.3 1.1L6.6 10.8z"/><text x="18" y="9" font-size="8" font-weight="700" fill="currentColor">A</text></svg>',
  };

  function iconHtml(name) {
    return ICONS[name] || "";
  }

  global.TabGisOmsGrid = {
    STORAGE_KEY,
    COLUMN_DEFS,
    DEF_BY_ID,
    defaultPrefs,
    loadPrefs,
    savePrefs,
    resetPrefs,
    resolveVisibleColumns,
    moveColumn,
    setColumnHidden,
    iconHtml,
  };
})(typeof window !== "undefined" ? window : globalThis);
