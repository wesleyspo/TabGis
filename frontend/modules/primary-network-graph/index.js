/**
 * TabGis — Primary Network Graph (SLD em camadas + progressive disclosure)
 * @see docs/mds/MODULE_PRIMARY_NETWORK_GRAPH.md
 */
(function (global) {
  "use strict";

  const PNG = global.TabGisPrimaryNetworkGraph || (global.TabGisPrimaryNetworkGraph = {});

  PNG.renderCard = function renderCard(detail, topo, deps, viewOpts) {
    if (!PNG.render || typeof PNG.render.renderHtml !== "function") {
      return '<p class="mock-hint">Primary Network Graph: render em falta.</p>';
    }
    return PNG.render.renderHtml(detail, topo, deps || {}, viewOpts || {});
  };

  PNG.readToolbarOpts = function readToolbarOpts(rootEl, prevOpts) {
    const prev = prevOpts || {};
    if (!rootEl) {
      return {
        highlight: true,
        showSecondaries: false,
        showTies: false,
        showBay: prev.showBay !== false,
        expandedIds: prev.expandedIds || [],
        preferredSpineNodeId:
          prev.preferredSpineNodeId != null ? prev.preferredSpineNodeId : null,
      };
    }
    const hi = rootEl.querySelector(".png-opt-highlight");
    const sec = rootEl.querySelector(".png-opt-secondaries");
    const ties = rootEl.querySelector(".png-opt-ties");
    const bay = rootEl.querySelector(".png-opt-bay");
    return {
      highlight: hi ? Boolean(hi.checked) : true,
      showSecondaries: sec ? Boolean(sec.checked) : false,
      showTies: ties ? Boolean(ties.checked) : false,
      showBay: bay ? Boolean(bay.checked) : prev.showBay !== false,
      // legado: showFullNetwork ≈ expandir secundários
      showFullNetwork: sec ? Boolean(sec.checked) : false,
      expandedIds: Array.isArray(prev.expandedIds) ? prev.expandedIds.slice() : [],
      preferredSpineNodeId:
        prev.preferredSpineNodeId != null ? prev.preferredSpineNodeId : null,
    };
  };

  PNG.setPreferredSpine = function setPreferredSpine(opts, nodeId) {
    const next = Object.assign({}, opts || {});
    const id = nodeId != null && nodeId !== "" ? Number(nodeId) : null;
    next.preferredSpineNodeId =
      id != null && !Number.isNaN(id) ? id : null;
    return next;
  };

  PNG.toggleExpandedPrimary = function toggleExpandedPrimary(opts, primaryId) {
    const next = Object.assign({}, opts || {});
    const id = Number(primaryId);
    const set = new Set(next.expandedIds || []);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    next.expandedIds = [...set];
    return next;
  };

  /**
   * Tooltip ao hover: Estado, Clientes, Nome, Fases.
   */
  PNG.bindTooltips = function bindTooltips(rootEl, deps) {
    const card = rootEl && (rootEl.querySelector("[data-png-root]") || rootEl);
    if (!card) return;
    const wrap = card.querySelector(".png-sld-wrap") || card;
    let tip = wrap.querySelector(".png-tooltip");
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "png-tooltip";
      tip.hidden = true;
      tip.setAttribute("role", "tooltip");
      wrap.appendChild(tip);
    }
    const uiText =
      deps && typeof deps.uiText === "function" ? deps.uiText : (k, fb) => fb;
    const esc =
      deps && typeof deps.escapeHtml === "function"
        ? deps.escapeHtml
        : (s) => String(s);

    const show = (ev) => {
      const g = ev.currentTarget;
      const name = esc(g.getAttribute("data-tip-name") || "—");
      const kind = esc(g.getAttribute("data-tip-kind") || "");
      const state = esc(g.getAttribute("data-tip-state") || "—");
      const clients = esc(g.getAttribute("data-tip-clients") || "0");
      const phases = esc(g.getAttribute("data-tip-phases") || "—");
      const code = esc(g.getAttribute("data-tip-code") || "");
      const vip = esc(g.getAttribute("data-tip-vip") || "");
      tip.innerHTML = `
        <div class="png-tooltip__row"><span>${esc(
          uiText("UI_PNG_TIP_NAME", "Nome")
        )}</span><strong>${name}</strong></div>
        ${
          kind
            ? `<div class="png-tooltip__row"><span>${esc(
                uiText("UI_PNG_TIP_KIND", "Tipo")
              )}</span><strong>${kind}</strong></div>`
            : ""
        }
        ${
          code
            ? `<div class="png-tooltip__row"><span>${esc(
                uiText("UI_PNG_TIP_CODE", "Código")
              )}</span><strong>${code}</strong></div>`
            : ""
        }
        <div class="png-tooltip__row"><span>${esc(
          uiText("UI_PNG_TIP_STATE", "Estado")
        )}</span><strong>${state}</strong></div>
        <div class="png-tooltip__row"><span>${esc(
          uiText("UI_PNG_TIP_CLIENTS", "Clientes")
        )}</span><strong>${clients}</strong></div>
        ${
          vip
            ? `<div class="png-tooltip__row png-tooltip__row--vip"><span>${esc(
                uiText("UI_PNG_TIP_VIP", "Críticos")
              )}</span><strong>${vip}</strong></div>`
            : ""
        }
        <div class="png-tooltip__row"><span>${esc(
          uiText("UI_PNG_TIP_PHASES", "Fases")
        )}</span><strong class="png-tooltip__phases">${phases}</strong></div>`;
      tip.hidden = false;
      const rect = wrap.getBoundingClientRect();
      tip.style.left = `${Math.min(ev.clientX - rect.left + 12, Math.max(8, rect.width - 200))}px`;
      tip.style.top = `${Math.min(ev.clientY - rect.top + 12, Math.max(8, rect.height - 120))}px`;
    };
    const move = (ev) => {
      if (tip.hidden) return;
      const rect = wrap.getBoundingClientRect();
      tip.style.left = `${Math.min(
        ev.clientX - rect.left + 12,
        Math.max(8, rect.width - 200)
      )}px`;
      tip.style.top = `${Math.min(
        ev.clientY - rect.top + 12,
        Math.max(8, rect.height - 120)
      )}px`;
    };
    const hide = () => {
      tip.hidden = true;
    };

    card.querySelectorAll(".png-sld-node").forEach((g) => {
      g.addEventListener("mouseenter", show);
      g.addEventListener("mousemove", move);
      g.addEventListener("mouseleave", hide);
      g.addEventListener("focus", show);
      g.addEventListener("blur", hide);
    });
  };

  PNG.bindExpandChips = function bindExpandChips(rootEl, onToggle) {
    const card = rootEl && (rootEl.querySelector("[data-png-root]") || rootEl);
    if (!card || typeof onToggle !== "function") return;
    card.querySelectorAll(".png-chip[data-expand-primary]").forEach((chip) => {
      const fire = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        onToggle(chip.getAttribute("data-expand-primary"));
      };
      chip.addEventListener("click", fire);
      chip.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") fire(ev);
      });
    });
  };

  PNG.bindPromoteSpine = function bindPromoteSpine(rootEl, onPromote) {
    const card = rootEl && (rootEl.querySelector("[data-png-root]") || rootEl);
    if (!card || typeof onPromote !== "function") return;
    const fireFor = (el) => (ev) => {
      const id = el.getAttribute("data-promote-spine");
      if (id == null || id === "") return;
      ev.preventDefault();
      ev.stopPropagation();
      onPromote(id);
    };
    card.querySelectorAll("[data-promote-spine]").forEach((el) => {
      el.addEventListener("click", fireFor(el));
      el.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") fireFor(el)(ev);
      });
    });
  };

  /**
   * Regra de ouro (harness/OMS): nó com geo → data-map-* + botão «Ir para o Mapa».
   */
  PNG.bindGeoGoldenRule = function bindGeoGoldenRule(rootEl, deps) {
    const card = rootEl && (rootEl.querySelector("[data-png-root]") || rootEl);
    if (!card) return;
    const wrap = card.querySelector(".png-sld-wrap") || card;
    let bar = wrap.querySelector(".png-geo-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "png-geo-bar";
      bar.hidden = true;
      wrap.insertBefore(bar, wrap.firstChild);
    }
    const uiText =
      deps && typeof deps.uiText === "function" ? deps.uiText : (k, fb) => fb;
    const esc =
      deps && typeof deps.escapeHtml === "function"
        ? deps.escapeHtml
        : (s) => String(s == null ? "" : s);

    const setFocus = (g) => {
      const lat = g.getAttribute("data-focus-lat");
      const lng = g.getAttribute("data-focus-lng");
      const eq = g.getAttribute("data-equipment-id") || "";
      const name = g.getAttribute("data-tip-name") || "";
      if (lat == null || lng == null || lat === "" || lng === "") {
        bar.hidden = true;
        document.body.removeAttribute("data-map-lat");
        document.body.removeAttribute("data-map-lng");
        document.body.removeAttribute("data-map-equipment-id");
        document.body.setAttribute("data-map-nav", "0");
        return;
      }
      document.body.setAttribute("data-map-lat", lat);
      document.body.setAttribute("data-map-lng", lng);
      document.body.setAttribute("data-map-equipment-id", eq);
      document.body.setAttribute("data-map-nav", "0");
      bar.hidden = false;
      bar.innerHTML = `<span class="png-geo-bar__meta">${esc(name)} · ${esc(lat)}, ${esc(
        lng
      )}</span>
        <button type="button" class="png-geo-map-btn" data-lat="${esc(lat)}" data-lng="${esc(
        lng
      )}" data-equipment-id="${esc(eq)}">${esc(
        uiText("UI_OP_GO_MAP", "Ir para o Mapa")
      )}</button>`;
      const btn = bar.querySelector(".png-geo-map-btn");
      if (btn) {
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          document.body.setAttribute("data-map-nav", "1");
          document.body.setAttribute("data-map-lat", btn.getAttribute("data-lat") || "");
          document.body.setAttribute("data-map-lng", btn.getAttribute("data-lng") || "");
          document.body.setAttribute(
            "data-map-equipment-id",
            btn.getAttribute("data-equipment-id") || ""
          );
        });
      }
    };

    card.querySelectorAll(".png-sld-node.png-node--geo").forEach((g) => {
      g.addEventListener("click", (ev) => {
        if (ev.target && ev.target.closest && ev.target.closest("[data-promote-spine]")) return;
        setFocus(g);
      });
    });
  };

  /**
   * Âncora COI: traz foco ou primeiro LOTO/aberto para o viewport do wrap SLD.
   */
  PNG.scrollToFocusOrAlert = function scrollToFocusOrAlert(rootEl) {
    const card = rootEl && (rootEl.querySelector("[data-png-root]") || rootEl);
    if (!card) return;
    const wrap = card.querySelector(".png-sld-wrap");
    if (!wrap) return;
    const target =
      card.querySelector(".primary-graph-node--selected") ||
      card.querySelector(".png-node--loto") ||
      card.querySelector(".png-node--open");
    if (!target || typeof target.scrollIntoView !== "function") return;
    try {
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
    } catch (err) {
      target.scrollIntoView(true);
    }
  };

  PNG.version = "3.12.1";
})(typeof window !== "undefined" ? window : globalThis);
