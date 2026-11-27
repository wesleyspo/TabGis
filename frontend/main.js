/**
 * TabGis — frontend/main.js
 *
 * Lógica de mapa Leaflet: camadas WMS (GeoServer), satélite online/offline,
 * busca WFS (municípios e bairros), GetFeatureInfo ao clique e controlo de camadas.
 *
 * Convenção de mensagens de erro (setStatus):
 *   "Falha em [recurso]. [Instrução de remediação] (ver docs/[RUNBOOK].md)."
 * Todas as falhas seguem este padrão para que o operador saiba exactamente
 * qual serviço recuperar e onde encontrar o procedimento.
 */

// ── Referência ao elemento de status no rodapé da sidebar ─────────────────
const statusEl = document.getElementById("status");

/**
 * Menus da topbar (<details>): um só aberto de cada vez; clique fora fecha todos.
 */
function initTopbarMenuDetails() {
  const topbar = document.querySelector(".topbar");
  if (!topbar) return;
  const allDetails = () => Array.from(topbar.querySelectorAll("details"));
  allDetails().forEach((d) => {
    d.addEventListener("toggle", () => {
      if (!d.open) return;
      allDetails().forEach((o) => {
        if (o !== d) o.open = false;
      });
    });
  });
  document.addEventListener(
    "click",
    (ev) => {
      if (topbar.contains(ev.target)) return;
      allDetails().forEach((d) => {
        d.open = false;
      });
    },
    true
  );
}
initTopbarMenuDetails();

// ── Resolução de URLs base ────────────────────────────────────────────────

/**
 * Devolve a raiz dos tiles locais (TileServer GL).
 * Em produção (:8088) o nginx faz proxy de /tiles → TileServer :8081.
 * Em desenvolvimento (:5173 ou outra porta) aponta directamente para :8088/tiles
 * para evitar CORS e garantir acesso ao proxy.
 */
function getLocalTilesBase() {
  const port = window.location.port;
  if (port && port !== "80" && port !== "443" && port !== "8088") {
    return `${window.location.protocol}//${window.location.hostname}:8088/tiles`;
  }
  return `${window.location.origin}/tiles`;
}

/**
 * Devolve a URL base do GeoServer.
 * Suporta override via atributo data-geoserver-base num elemento HTML,
 * útil para testes em ambientes distintos sem editar o ficheiro.
 * Em produção (:8088) usa same-origin; fora disso aponta para :8080.
 */
function getGeoserverBase() {
  const override = document.querySelector("[data-geoserver-base]")
    ?.getAttribute("data-geoserver-base");
  if (override) return override.replace(/\/$/, "");
  const port = window.location.port;
  if (port && port !== "80" && port !== "443" && port !== "8088") {
    return `${window.location.protocol}//${window.location.hostname}:8080/geoserver`;
  }
  return `${window.location.origin}/geoserver`;
}

const geoserverBase = getGeoserverBase();

/** Último mapa de traduções carregado (i18n em painéis dinâmicos). */
let i18nCache = {};

/** Rótulo i18n com fallback (ex.: busca no mapa antes do fetch completar). */
function uiText(key, fallback) {
  const v = i18nCache[key];
  return v != null && v !== "" ? v : fallback;
}
/** Endpoint WMS do workspace base_sp */
const geoserverWms = `${geoserverBase}/base_sp/wms`;
/** Endpoint OWS genérico — usado para pedidos WFS */
const geoserverOws = `${geoserverBase}/ows`;

// ── Inicialização do mapa ─────────────────────────────────────────────────

// Restringe o zoom e área de exploração ao foco do satélite (São Paulo - RMSP ampliada)
// A área de maxBounds foi intencionalmente expandida para permitir o pan da tela e a abertura de popups
const homeBounds = L.latLngBounds([
  [-25.0, -49.0],
  [-22.0, -44.0]
]);

/**
 * preferCanvas melhora performance para muitas features vectoriais.
 * minZoom/maxZoom definem o envelope operacional: estado SP até rua.
 */
const map = L.map("map", {
  zoomControl: true,
  preferCanvas: true,
  minZoom: 9, // Impede um zoom out que mostra o mundo inteiro
  maxZoom: 20,
  zoomDelta: 0.2,
  zoomSnap: 0.2,
  wheelPxPerZoomLevel: 300,
  maxBounds: homeBounds, // Limita o arrasto e o zoom out para esta BBOX
  maxBoundsViscosity: 1.0 // Torna os limites "rígidos", o ecrã não foge
});
/** Exposto p/ Playwright / harness (portfólio, E2E). */
window.__tabgisMap = map;


/** Mínimo absoluto (L.map); o indicador % e `setMinZoom` nunca ficam abaixo disto. */
const MAP_ORIG_MIN_ZOOM = map.getMinZoom();

/**
 * Pane dedicado para o satélite (raster de fundo).
 * zIndex 100 garante que fica abaixo das camadas vectoriais WMS
 * mas acima do fundo cinza padrão do Leaflet.
 */
map.createPane("satellite");
map.getPane("satellite").style.zIndex = "100";

/** Radar RainViewer acima do basemap, abaixo de marcadores WMS densos. */
map.createPane("weatherRadar");
map.getPane("weatherRadar").style.zIndex = "350";

/** Vias OSM acima de bairros/municípios WMS — legível sobre satélite em zoom máximo. */
map.createPane("roads");
map.getPane("roads").style.zIndex = "450";

// ── Definição das camadas ─────────────────────────────────────────────────

/**
 * Satélite online — tiles XYZ Esri World Imagery.
 * Requer acesso à Internet; qualidade até zoom 19.
 * Uso sujeito aos termos de serviço Esri.
 */
const satelliteLayer = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  {
    pane: "satellite",
    attribution:
      "Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics | Uso sujeito a termos Esri",
    maxZoom: 19,
    maxNativeZoom: 19,
    tileSize: 256,
  }
);

/**
 * Satélite local — raster MBTiles servido pelo TileServer GL.
 * Ficheiro: data/tiles/sp_satellite.mbtiles (gerado por build_sp_satellite_mbtiles.sh).
 *
 * minNativeZoom=10: o MBTiles começa no zoom 10; abaixo disso o Leaflet
 *   faria upscale de tiles inexistentes → 404. Com este parâmetro o Leaflet
 *   upscala os tiles de zoom 10 para qualquer zoom inferior ao invés de pedir
 *   tiles que não existem.
 * maxNativeZoom=17: alinhado ao ZMAX=17 do script de geração (resolução 1,2 m/px).
 *   Acima de 17 o Leaflet upscala os tiles mais próximos disponíveis.
 */
const satelliteLocalLayer = L.tileLayer(
  `${getLocalTilesBase()}/data/sp_sat/{z}/{x}/{y}.png`,
  {
    pane: "satellite",
    attribution: "Imagem local (MBTiles — respeitar termos da fonte original)",
    maxZoom: 20,
    minNativeZoom: 10,
    maxNativeZoom: 17,
    tileSize: 256,
  }
);

/**
 * GeoSampa offline — ortofoto MBTiles servida pelo TileServer GL.
 * Dataset esperado: /tiles/data/geosampa_offline/{z}/{x}/{y}.png
 */
const geosampaOfflineLayer = L.tileLayer(
  `${getLocalTilesBase()}/data/geosampa_offline/{z}/{x}/{y}.png`,
  {
    pane: "satellite",
    attribution: "GeoSampa (PMSP) — camada offline local (MBTiles)",
    maxZoom: 22,
    minNativeZoom: 10,
    maxNativeZoom: 19,
    tileSize: 256,
  }
);

/**
 * Camadas WMS do GeoServer — workspace base_sp.
 * transparent:false na UF porque serve como fundo sólido quando sem satélite.
 * Os estilos SLD estão versionados em infra/geoserver/styles/.
 */
const ufLayer = L.tileLayer.wms(geoserverWms, {
  layers: "base_sp:uf_sp",
  format: "image/png",
  transparent: false,
  styles: "base_sp_uf_outline",
  version: "1.1.1",
});

const municipiosLayer = L.tileLayer.wms(geoserverWms, {
  layers: "base_sp:municipios_sp",
  format: "image/png",
  transparent: true,
  styles: "base_sp_municipios_outline",
  version: "1.1.1",
});

/** Municípios-alvo com destaque de cor — 24 municípios da RMSP ampliada */
const municipiosAlvoLayer = L.tileLayer.wms(geoserverWms, {
  layers: "base_sp:municipios_alvo_sp",
  format: "image/png",
  transparent: true,
  styles: "base_sp_municipios_alvo_highlight",
  version: "1.1.1",
  tileSize: 512,
});

/** Bairros dos municípios-alvo — desligado por defeito (muito denso em zoom baixo) */
const bairrosAlvoLayer = L.tileLayer.wms(geoserverWms, {
  layers: "base_sp:bairros_alvo_sp",
  format: "image/png",
  transparent: true,
  styles: "base_sp_bairros_alvo",
  version: "1.1.1",
  tileSize: 512,
});

/** Vias dos municípios-alvo — maior detalhe OSM dentro da RMSP ampliada */
const viasAlvoLayer = L.tileLayer.wms(geoserverWms, {
  layers: "base_sp:vias_alvo_sp",
  format: "image/png",
  transparent: true,
  styles: "base_sp_vias_zoom_scales",
  version: "1.1.1",
  pane: "roads",
  maxZoom: map.getMaxZoom(),
  tileSize: 512,
});

/** Segmentos lineares da rede — topologia nativa PostGIS (gis.network_span via vista WMS) */
const networkSpanLayer = L.tileLayer.wms(geoserverWms, {
  layers: "base_sp:v_network_span_wms",
  format: "image/png",
  transparent: true,
  styles: "gis_network_span",
  version: "1.1.1",
});

/** Rotas MWM demo (só no mapa com a guia Equipes activa e toggle ligado) */
const mwmDemoCrewRoutesGroup = L.layerGroup();

/** Rotas operacionais 48h (`operations.team_route`) */
const mwmOperationalRoutesGroup = L.layerGroup();

/** Agregados por município / bairro (zoom afastado) — só na guia OMS */
const omsAggregateMarkersGroup = L.layerGroup();

/** Marcadores de ordens (triângulo ▲ + «!» + Nº; vermelho = interrupção, verde = com energia) — guia OMS */
const workOrderMarkersGroup = L.layerGroup();

/** Grafo geográfico da rede primária ativa — só na guia ESQ */
const schematicCircuitMapGroup = L.layerGroup();

/** Overlays de clima (TMP) — radar / círculo de referência */
const weatherOverlayGroup = L.layerGroup();

/** Guia activa do painel Operação (isola overlays do mapa e o detalhe CCC). */
let activeOperacaoTab = "oms";

/** Vista interna OMS: orders | calls (subnav Ordens / Chamadas). */
let omsInnerView = "orders";

/** Estado ESQ — declarado cedo (TDZ): `activateOperacaoTab` / placeholder CCC referenciam estes. */
let esqDisplayMode = "ladder";
let esqLastDetail = null;
let esqFromEquipmentId = null;
let esqToEquipmentId = null;
let esqSelectedNodeId = null;
let esqFilterAbnormalOnly = false;
/** Overrides locais de manobra quando o contentor API corre imagem anterior sem rebuild. */
const esqClientStateOverrides = new Map();

/** Preferência do operador: mostrar rotas MWM quando a guia Equipes está activa. */
let mwmRoutesOverlayWanted = true;

/** Zoom: até 10 → rótulo município na agregação; até `OMS_ZOOM_AGGREGATE_MAX` → grelha espacial + calor. */
const OMS_ZOOM_MUNICIPIO_MAX = 10;
/** Alinhado ao painel de zoom das camadas (bairros-alvo WMS). */
const OMS_ZOOM_BAIRRO_MAX = 12;
/** Acima disto o mapa OMS mostra ordens individuais; em painéis estreitos o «Home» costuma ficar entre 12 e 15. */
const OMS_ZOOM_AGGREGATE_MAX = 15;

/** Alinhado a `enforceZoomValidation` das vias (WMS denso abaixo disto). */
const VIAS_LAYER_MIN_ZOOM = 13;
const LAYER_ZOOM_CFG_STORAGE_KEY = "tabgis_layer_zoom_cfg_v1";
const DEFAULT_LAYER_ZOOM_CFG = {
  override: false,
  bairrosEnableMin: OMS_ZOOM_BAIRRO_MAX,
  bairrosDisableBelow: OMS_ZOOM_BAIRRO_MAX,
  viasEnableMin: VIAS_LAYER_MIN_ZOOM,
  viasDisableBelow: VIAS_LAYER_MIN_ZOOM,
};
/** Tecto ao focar por «Ir para» (próximo do objeto; alinhado ao satélite online Esri z19). */
const MAP_FOCUS_MAX_ZOOM = 19;
const MAP_FOCUS_ZOOM_ORDER = 18;
const MAP_FOCUS_ZOOM_TEAM = 18;
const MAP_FOCUS_ZOOM_ADDRESS = 19;
const MAP_FOCUS_ZOOM_SCHEMATIC = 18;

/** @type {'municipio' | 'bairro' | 'detail'} */
let omsMapDisplayMode = 'detail';
let omsAggregateFetchToken = 0;

const OMS_HEAT_METRIC_STORAGE_KEY = "tabgis_oms_heat_metric";
let omsHeatLayer = null;

function clampZoomLevel(v, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(22, Math.round(n)));
}

function readLayerZoomCfg() {
  try {
    const raw = localStorage.getItem(LAYER_ZOOM_CFG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LAYER_ZOOM_CFG };
    const parsed = JSON.parse(raw);
    return {
      override: !!parsed.override,
      bairrosEnableMin: clampZoomLevel(parsed.bairrosEnableMin, DEFAULT_LAYER_ZOOM_CFG.bairrosEnableMin),
      bairrosDisableBelow: clampZoomLevel(parsed.bairrosDisableBelow, DEFAULT_LAYER_ZOOM_CFG.bairrosDisableBelow),
      viasEnableMin: clampZoomLevel(parsed.viasEnableMin, DEFAULT_LAYER_ZOOM_CFG.viasEnableMin),
      viasDisableBelow: clampZoomLevel(parsed.viasDisableBelow, DEFAULT_LAYER_ZOOM_CFG.viasDisableBelow),
    };
  } catch {
    return { ...DEFAULT_LAYER_ZOOM_CFG };
  }
}

function getEffectiveLayerZoomCfg() {
  const cfg = readLayerZoomCfg();
  return cfg.override ? cfg : { ...DEFAULT_LAYER_ZOOM_CFG };
}

// Camadas ativas por defeito ao iniciar (apenas limites municipais e municípios)
municipiosLayer.addTo(map);
municipiosAlvoLayer.addTo(map);

// ── Gestão de opacidade com satélite ─────────────────────────────────────

/**
 * Reduz a opacidade das camadas de limite quando o satélite está activo,
 * para não obstruir a imagem de fundo.
 * @param {boolean} on - true quando qualquer camada satélite está visível
 */
function setVectorOverSatOpacity(on) {
  const opacity = on ? 0.32 : 1;
  ufLayer.setOpacity(opacity);
  municipiosLayer.setOpacity(opacity);
}

/** Relê o estado das camadas satélite e ajusta opacidade dos vectores. */
function refreshSatelliteOpacity() {
  const satActive =
    map.hasLayer(satelliteLayer) ||
    map.hasLayer(satelliteLocalLayer) ||
    map.hasLayer(geosampaOfflineLayer);
  setVectorOverSatOpacity(satActive);
}

// ── Controlos de camadas satélite (exclusão mútua online/local) ───────────

/**
 * Os dois satélites são mutuamente exclusivos: activar um desliga o outro.
 * Isto evita tiles sobrepostos que causariam degradação visual.
 */
document.getElementById("satellite_online").addEventListener("change", (event) => {
  const localCb = document.getElementById("satellite_local");
  const geosampaCb = document.getElementById("geosampa_offline");
  if (event.target.checked) {
    localCb.checked = false;
    geosampaCb.checked = false;
    map.removeLayer(satelliteLocalLayer);
    map.removeLayer(geosampaOfflineLayer);
    geosampaOfflineConfirmed = false;
    satelliteLayer.addTo(map);
    refreshSatelliteOpacity();
    updateMapZoomPercentLabel();
    setStatus("Satélite online activo (UF/municípios mais transparentes).");
  } else {
    map.removeLayer(satelliteLayer);
    refreshSatelliteOpacity();
    updateMapZoomPercentLabel();
    setStatus("Satélite online desligado.");
  }
});

/**
 * Activação do satélite local com verificação de saúde prévia do TileServer.
 * Antes de adicionar a camada ao mapa, consulta o endpoint de metadados do
 * dataset para confirmar que o serviço está acessível e o ficheiro MBTiles
 * existe. Só mostra a mensagem de erro se o servidor estiver realmente
 * inacessível — 404s de cobertura parcial são silenciados quando confirmado=true.
 */
document.getElementById("satellite_local").addEventListener("change", async (event) => {
  const onlineCb = document.getElementById("satellite_online");
  const geosampaCb = document.getElementById("geosampa_offline");
  if (event.target.checked) {
    onlineCb.checked = false;
    geosampaCb.checked = false;
    map.removeLayer(satelliteLayer);
    map.removeLayer(geosampaOfflineLayer);
    setStatus("A verificar TileServer…");
    try {
      const meta = await checkLocalRasterHealth("sp_sat");
      satelliteLocalConfirmed = true;
      geosampaOfflineConfirmed = false;
      satelliteLocalLayer.addTo(map);
      refreshSatelliteOpacity();
      updateMapZoomPercentLabel();
      setStatus(
        `Satélite local activo — capital SP, zoom ${meta.minzoom}–${meta.maxzoom}.`
      );
    } catch {
      satelliteLocalConfirmed = false;
      geosampaOfflineConfirmed = false;
      spSatMbtilesBounds = null;
      event.target.checked = false;
      setStatus(
        "Falha tiles MBTiles. Gere sp_satellite.mbtiles e suba tileserver (ver docs/mds/DEPLOY.md)."
      );
    }
  } else {
    map.removeLayer(satelliteLocalLayer);
    satelliteLocalConfirmed = false;
    geosampaOfflineConfirmed = false;
    spSatMbtilesBounds = null;
    refreshSatelliteOpacity();
    updateMapZoomPercentLabel();
    setStatus("Satélite local desligado.");
  }
});

/**
 * Activação da ortofoto GeoSampa local com verificação de saúde prévia.
 * Exclusão mútua com os satélites para evitar sobreposição de rasters.
 */
document.getElementById("geosampa_offline").addEventListener("change", async (event) => {
  const onlineCb = document.getElementById("satellite_online");
  const localCb = document.getElementById("satellite_local");
  if (event.target.checked) {
    onlineCb.checked = false;
    localCb.checked = false;
    map.removeLayer(satelliteLayer);
    map.removeLayer(satelliteLocalLayer);
    satelliteLocalConfirmed = false;
    geosampaOfflineConfirmed = false;
    spSatMbtilesBounds = null;
    setStatus("A verificar TileServer (GeoSampa offline)…");
    try {
      const meta = await checkLocalRasterHealth("geosampa_offline");
      geosampaOfflineConfirmed = true;
      geosampaOfflineLayer.addTo(map);
      refreshSatelliteOpacity();
      updateMapZoomPercentLabel();
      setStatus(
        `GeoSampa - Offline activo — zoom ${meta.minzoom ?? "?"}–${meta.maxzoom ?? "?"}.`
      );
    } catch {
      geosampaOfflineConfirmed = false;
      event.target.checked = false;
      setStatus(
        "Falha na camada GeoSampa offline. Gere geosampa_offline.mbtiles e suba tileserver (ver docs/mds/DEPLOY.md)."
      );
    }
  } else {
    map.removeLayer(geosampaOfflineLayer);
    geosampaOfflineConfirmed = false;
    refreshSatelliteOpacity();
    updateMapZoomPercentLabel();
    setStatus("GeoSampa - Offline desligado.");
  }
});

/**
 * Zoom da última vista «Home» (0% no indicador). `null` até o primeiro encaixe de bounds.
 * @type {number | null}
 */
let mapZoomPctBaselineZ = null;

/**
 * Extremos do indicador %: 100% = detalhe nativo do satélite activo (ou maxZoom).
 */
function getZoomPercentExtents() {
  let zMax = map.getMaxZoom();
  if (map.hasLayer(satelliteLayer)) {
    zMax = satelliteLayer.options.maxNativeZoom ?? satelliteLayer.options.maxZoom ?? 19;
  } else if (map.hasLayer(satelliteLocalLayer)) {
    zMax = satelliteLocalLayer.options.maxNativeZoom ?? 17;
  } else if (map.hasLayer(geosampaOfflineLayer)) {
    zMax = geosampaOfflineLayer.options.maxNativeZoom ?? 19;
  }
  return { zMax };
}

/**
 * Define 0% = zoom actual após vista Home; impede afastar mais que esse nível (`setMinZoom`).
 */
function applyZoomPctBaselineFromCurrentView() {
  const z = map.getZoom();
  mapZoomPctBaselineZ = z;
  map.setMinZoom(Math.max(MAP_ORIG_MIN_ZOOM, z));
  updateMapZoomPercentLabel();
}

function updateMapZoomPercentLabel() {
  const el = document.getElementById("map-zoom-pct-value");
  if (!el) return;
  if (mapZoomPctBaselineZ == null) {
    el.textContent = "—";
    return;
  }
  const { zMax } = getZoomPercentExtents();
  const z0 = mapZoomPctBaselineZ;
  const span = Math.max(1e-6, zMax - z0);
  const z = map.getZoom();
  const pct = ((z - z0) / span) * 100;
  el.textContent = `${Math.round(Math.max(0, Math.min(100, pct)))}%`;
}

/** Percentagem 0–100 igual ao indicador %; `null` se ainda não há baseline da vista Home. */
function getCurrentMapZoomPercent() {
  if (mapZoomPctBaselineZ == null) return null;
  const { zMax } = getZoomPercentExtents();
  const z0 = mapZoomPctBaselineZ;
  const span = Math.max(1e-6, zMax - z0);
  const z = map.getZoom();
  return ((z - z0) / span) * 100;
}

/** Acima deste valor no indicador %, bairros e vias passam a ser mostrados automaticamente (se o zoom Leaflet permitir). */
const MAP_ZOOM_PCT_AUTO_BAIRROS_VIAS = 50;

/**
 * Indicador de zoom ≥ 50%: activa checkboxes e camadas de bairros (z≥12) e vias (z≥13).
 * Não desliga camadas quando o % baixa — só reforça o comportamento «aproximar para ver detalhe».
 */
function maybeAutoShowBairrosEViasByZoomPercent() {
  const pct = getCurrentMapZoomPercent();
  if (pct == null || pct < MAP_ZOOM_PCT_AUTO_BAIRROS_VIAS) return;
  const cfg = getEffectiveLayerZoomCfg();
  const z = map.getZoom();
  const cbBairros = document.getElementById("bairros_alvo_sp");
  const cbVias = document.getElementById("vias_alvo_sp");
  if (z >= cfg.bairrosEnableMin) {
    if (cbBairros && !cbBairros.checked) cbBairros.checked = true;
    if (cbBairros?.checked && !map.hasLayer(bairrosAlvoLayer)) bairrosAlvoLayer.addTo(map);
  }
  if (z >= cfg.viasEnableMin) {
    if (cbVias && !cbVias.checked) cbVias.checked = true;
    if (cbVias?.checked && !map.hasLayer(viasAlvoLayer)) viasAlvoLayer.addTo(map);
  }
}

function initMapZoomPercentIndicator() {
  const topLeft = map.getContainer().querySelector(".leaflet-top.leaflet-left");
  if (!topLeft || document.getElementById("map-zoom-pct-value")) return;
  const zoomCtrl = topLeft.querySelector(".leaflet-control-zoom");
  if (!zoomCtrl) return;

  const strip = L.DomUtil.create("div", "leaflet-control map-zoom-strip");
  topLeft.insertBefore(strip, zoomCtrl);
  strip.appendChild(zoomCtrl);

  const bar = L.DomUtil.create("div", "leaflet-bar leaflet-control map-zoom-pct");
  const inner = L.DomUtil.create("span", "map-zoom-pct__value", bar);
  inner.id = "map-zoom-pct-value";
  inner.textContent = "—";
  inner.setAttribute(
    "title",
    "Zoom: 0% = vista Home actual (não é possível afastar mais); 100% = detalhe máximo nativo do satélite activo (ou máximo do mapa sem satélite)."
  );
  strip.appendChild(bar);

  L.DomEvent.disableClickPropagation(strip);
  L.DomEvent.disableScrollPropagation(strip);
  map.on("zoom zoomend", updateMapZoomPercentLabel);
  updateMapZoomPercentLabel();
}

// ── Utilitários ───────────────────────────────────────────────────────────

/**
 * Exibe mensagem de estado no rodapé da sidebar.
 * Convenção: sucessos são frases simples; erros seguem o padrão
 * "Falha em [recurso]. [Instrução de remediação] (ver docs/[RUNBOOK].md)."
 * @param {string} message
 */
function setStatus(message) {
  statusEl.textContent = message;
}

function initLayerZoomConfigUI() {
  const overrideEl = document.getElementById("cfg-zoom-override");
  const bEnEl = document.getElementById("cfg-zoom-bairros-enable");
  const bDisEl = document.getElementById("cfg-zoom-bairros-disable");
  const vEnEl = document.getElementById("cfg-zoom-vias-enable");
  const vDisEl = document.getElementById("cfg-zoom-vias-disable");
  const btnSave = document.getElementById("cfg-zoom-save");
  const btnReset = document.getElementById("cfg-zoom-reset");
  if (!overrideEl || !bEnEl || !bDisEl || !vEnEl || !vDisEl || !btnSave || !btnReset) return;

  function fillForm() {
    const cfg = readLayerZoomCfg();
    overrideEl.checked = !!cfg.override;
    bEnEl.value = String(cfg.bairrosEnableMin);
    bDisEl.value = String(cfg.bairrosDisableBelow);
    vEnEl.value = String(cfg.viasEnableMin);
    vDisEl.value = String(cfg.viasDisableBelow);
  }

  btnSave.addEventListener("click", () => {
    const nextCfg = {
      override: overrideEl.checked,
      bairrosEnableMin: clampZoomLevel(bEnEl.value, DEFAULT_LAYER_ZOOM_CFG.bairrosEnableMin),
      bairrosDisableBelow: clampZoomLevel(bDisEl.value, DEFAULT_LAYER_ZOOM_CFG.bairrosDisableBelow),
      viasEnableMin: clampZoomLevel(vEnEl.value, DEFAULT_LAYER_ZOOM_CFG.viasEnableMin),
      viasDisableBelow: clampZoomLevel(vDisEl.value, DEFAULT_LAYER_ZOOM_CFG.viasDisableBelow),
    };
    localStorage.setItem(LAYER_ZOOM_CFG_STORAGE_KEY, JSON.stringify(nextCfg));
    fillForm();
    map.fire("zoomend");
    setStatus(
      nextCfg.override
        ? "Configuração de zoom aplicada (sobreposição ativa)."
        : "Configuração de zoom salva (regras atuais preservadas)."
    );
  });

  btnReset.addEventListener("click", () => {
    localStorage.removeItem(LAYER_ZOOM_CFG_STORAGE_KEY);
    fillForm();
    map.fire("zoomend");
    setStatus("Configuração de zoom resetada para o padrão.");
  });

  fillForm();
}

/**
 * Enquadra o mapa num bbox WGS84.
 * @param {number} minLon @param {number} minLat
 * @param {number} maxLon @param {number} maxLat
 */
function fitBounds(minLon, minLat, maxLon, maxLat) {
  map.fitBounds([
    [minLat, minLon],
    [maxLat, maxLon],
  ]);
}

/**
 * Vista inicial: inset = metade da extensão em proporção ao bbox (menor inset ⇒ mais zoom).
 * @param {number} [lonInsetFactor=1] — só longitude; valor menor que 1 aperta o enquadramento horizontal
 *   (útil com satélite local + ecrã largo, para reduzir letterbox lateral).
 */
function fitBoundsHomeInset(minLon, minLat, maxLon, maxLat, inset, lonInsetFactor = 1) {
  const cLat = (minLat + maxLat) / 2;
  const cLon = (minLon + maxLon) / 2;
  const hLat = ((maxLat - minLat) / 2) * inset;
  const hLon = ((maxLon - minLon) / 2) * inset * lonInsetFactor;
  map.fitBounds([
    [cLat - hLat, cLon - hLon],
    [cLat + hLat, cLon + hLon],
  ]);
}

/** Mapa em tela cheia: ~4% menos zoom que inset 0,9 (área visível um pouco maior). */
const HOME_INSET_FULL = 0.9 * 1.04;

/** Com painel 50%: ~8% mais zoom que a mesma cena em tela cheia (compensa metade da largura). */
const HOME_INSET_SPLIT = HOME_INSET_FULL / 1.08;

/** Mapa no quadrante inferior direito (layout CC): enquadramento ligeiramente distinto do 50/50. */
const HOME_INSET_CCC = HOME_INSET_SPLIT * 0.94;

/**
 * Com satélite local MBTiles: ligeira compressão só em longitude no Home (ecrãs muito largos
 * mostram mais lon que o rect vertical «cabe»; isto aproxima a moldura da cobertura raster).
 */
const HOME_LOCAL_SAT_LON_INSET_FACTOR = 0.88;

const OPER_LAYOUT_STORAGE_KEY = "tabgis_oper_layout";

/** Percentagens da grelha CCC (área operação / detalhe+mapa), persistidas no browser. */
const CCC_PANE_ROW_PCT_KEY = "tabgis_ccc_pane_row_pct";
const CCC_PANE_COL_DET_PCT_KEY = "tabgis_ccc_pane_col_det_pct";

/** @type {Map<string, object>} última listagem OMS por id (detalhe + marcadores). */
let workOrderRowsById = new Map();

/** Última resposta bruta da API (ordenação client-side). */
let workOrdersListCache = [];
/** Cache da grelha MWM para filtros por ecrã. */
let teamsListCache = [];

/** Estado da ordenação na grelha OMS. */
const omsSortState = { key: null, dir: /** @type {'asc' | 'desc'} */ ("asc") };

/**
 * Constrói a string BBOX em EPSG:3857 para os pedidos WMS GetFeatureInfo.
 * O GeoServer 1.1.1 espera BBOX no SRS da camada (3857 quando publicado em WebMercator).
 * @returns {string} "minX,minY,maxX,maxY"
 */
function bbox3857String() {
  const b = map.getBounds();
  const crs = map.options.crs;
  const corners = [b.getNorthWest(), b.getNorthEast(), b.getSouthEast(), b.getSouthWest()]
    .map((ll) => crs.project(ll));
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].join(",");
}

/**
 * Enquadra o mapa em torno de uma FeatureCollection GeoJSON.
 * maxZoom:16 impede zoom excessivo em polígonos muito pequenos.
 * @param {object} data - GeoJSON FeatureCollection
 */
function fitMapToGeoJSONFeatureCollection(data) {
  if (!data || !data.features || !data.features.length) {
    setStatus("Nenhuma geometria encontrada.");
    return;
  }
  const gj = L.geoJSON(data);
  const bounds = gj.getBounds();
  if (bounds.isValid()) map.fitBounds(bounds, { maxZoom: 16 });
}

// ── Estado de saúde do TileServer local ──────────────────────────────────────

/**
 * Confirmado como true após fetch bem-sucedido ao endpoint de metadados do TileServer.
 * Enquanto false, qualquer tileerror é reportado como falha de infraestrutura.
 * Quando true, 404s de tiles fora da cobertura são silenciados — comportamento
 * normal para MBTiles de área parcial (bbox capital SP não cobre o estado inteiro).
 */
let satelliteLocalConfirmed = false;
let geosampaOfflineConfirmed = false;

/**
 * Bounds WGS84 do MBTiles (west,south,east,north) vindos do TileJSON, se disponíveis.
 * @type {null | { west: number, south: number, east: number, north: number }}
 */
let spSatMbtilesBounds = null;

/**
 * Cruza o intervalo de longitude do Home com a extensão declarada do MBTiles,
 * para não enquadrar área fora dos tiles (faixas laterais vazias).
 * @returns {{ minLon: number, maxLon: number }}
 */
function clipHomeLonToSpSatMbtiles(minLon, maxLon) {
  const t = spSatMbtilesBounds;
  if (!t) return { minLon, maxLon };
  const { west, east } = t;
  if (!Number.isFinite(west) || !Number.isFinite(east) || east <= west) {
    return { minLon, maxLon };
  }
  let a = Math.max(minLon, west);
  let b = Math.min(maxLon, east);
  if (b <= a) {
    return { minLon: west, maxLon: east };
  }
  return { minLon: a, maxLon: b };
}

/**
 * Verifica a disponibilidade do TileServer consultando o endpoint de metadados
 * do dataset (não depende de coordenadas específicas de tile).
 * Devolve os metadados em caso de sucesso, ou lança excepção se inacessível.
 * @returns {Promise<object>}
 */
async function checkLocalRasterHealth(datasetId) {
  const res = await fetch(`${getLocalTilesBase()}/data/${datasetId}.json`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`TileServer respondeu HTTP ${res.status}`);
  const meta = await res.json();
  const b = meta.bounds;
  if (Array.isArray(b) && b.length >= 4) {
    const west = Number(b[0]);
    const south = Number(b[1]);
    const east = Number(b[2]);
    const north = Number(b[3]);
    if (
      [west, south, east, north].every(Number.isFinite) &&
      east > west &&
      north > south
    ) {
      spSatMbtilesBounds = { west, south, east, north };
    } else {
      spSatMbtilesBounds = null;
    }
  } else {
    spSatMbtilesBounds = null;
  }
  return meta;
}

// ── Busca no mapa (WFS — municípios e bairros). Filtros ficam para a parte tabular. ──

let municipiosGeoJSON = null;
let selectedMunicipioName = "";
let selectedMunicipioFocusLabel = null;
let selectedMunicipioFocusLatLng = null;
let selectedBairroName = "";
let selectedBairroFocusLabel = null;
let selectedBairroFocusLatLng = null;
const MAP_ZOOM_PCT_MUNICIPIO_LABEL_MAX = 45;
const MAP_ZOOM_PCT_BAIRRO_LABEL_MAX = 55;

function municipioNameFromFeature(f) {
  const p = f.properties || {};
  return p.nm_mun || p.NM_MUN || "";
}

function clearSelectedMunicipioFocusLabel() {
  if (selectedMunicipioFocusLabel && map.hasLayer(selectedMunicipioFocusLabel)) {
    map.removeLayer(selectedMunicipioFocusLabel);
  }
  selectedMunicipioFocusLabel = null;
}

function clearSelectedBairroFocusLabel() {
  if (selectedBairroFocusLabel && map.hasLayer(selectedBairroFocusLabel)) {
    map.removeLayer(selectedBairroFocusLabel);
  }
  selectedBairroFocusLabel = null;
}

function pointInRing(pt, ring) {
  const x = Number(pt[0]);
  const y = Number(pt[1]);
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = Number(ring[i][0]);
    const yi = Number(ring[i][1]);
    const xj = Number(ring[j][0]);
    const yj = Number(ring[j][1]);
    const intersects =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(pt, polyRings) {
  if (!Array.isArray(polyRings) || polyRings.length === 0) return false;
  const outer = polyRings[0];
  if (!pointInRing(pt, outer)) return false;
  for (let i = 1; i < polyRings.length; i += 1) {
    if (pointInRing(pt, polyRings[i])) return false;
  }
  return true;
}

function polygonCentroid(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return null;
  let a2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const x0 = Number(ring[i][0]);
    const y0 = Number(ring[i][1]);
    const x1 = Number(ring[i + 1][0]);
    const y1 = Number(ring[i + 1][1]);
    const cross = x0 * y1 - x1 * y0;
    a2 += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  if (Math.abs(a2) < 1e-12) return null;
  return [cx / (3 * a2), cy / (3 * a2)];
}

function latLngFromMunicipioFeature(feature) {
  try {
    const g = feature && feature.geometry ? feature.geometry : null;
    const polys = [];
    if (g?.type === "Polygon" && Array.isArray(g.coordinates)) {
      polys.push(g.coordinates);
    } else if (g?.type === "MultiPolygon" && Array.isArray(g.coordinates)) {
      g.coordinates.forEach((poly) => polys.push(poly));
    } else {
      const layer = L.geoJSON(feature);
      const bounds = layer.getBounds();
      if (!bounds || !bounds.isValid()) return null;
      return bounds.getCenter();
    }

    for (const poly of polys) {
      const outer = Array.isArray(poly) ? poly[0] : null;
      const c = polygonCentroid(outer || []);
      if (c && pointInPolygonCoords(c, poly)) {
        return L.latLng(c[1], c[0]);
      }
    }

    for (const poly of polys) {
      const outer = Array.isArray(poly) ? poly[0] : null;
      if (!outer || !outer.length) continue;
      const xs = outer.map((p) => Number(p[0]));
      const ys = outer.map((p) => Number(p[1]));
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      for (let gy = 0; gy <= 6; gy += 1) {
        for (let gx = 0; gx <= 6; gx += 1) {
          const x = minX + ((maxX - minX) * gx) / 6;
          const y = minY + ((maxY - minY) * gy) / 6;
          if (pointInPolygonCoords([x, y], poly)) {
            return L.latLng(y, x);
          }
        }
      }
    }

    const layer = L.geoJSON(feature);
    const bounds = layer.getBounds();
    if (!bounds || !bounds.isValid()) return null;
    return bounds.getCenter();
  } catch {
    return null;
  }
}

function refreshSelectedMunicipioFocusLabel() {
  const shouldShowName = !!selectedMunicipioName;
  const layerOn = map.hasLayer(municipiosAlvoLayer);
  const pct = getCurrentMapZoomPercent();
  const pctOk = pct != null && pct <= MAP_ZOOM_PCT_MUNICIPIO_LABEL_MAX;
  if (!shouldShowName || !layerOn || !pctOk) {
    clearSelectedMunicipioFocusLabel();
    return;
  }
  const center = selectedMunicipioFocusLatLng || map.getCenter();
  const icon = L.divIcon({
    className: "map-municipio-focus-label",
    html: `<span>${escapeHtml(selectedMunicipioName)}</span>`,
    iconSize: null,
  });
  if (!selectedMunicipioFocusLabel) {
    selectedMunicipioFocusLabel = L.marker(center, {
      icon,
      interactive: false,
      keyboard: false,
      zIndexOffset: 1200,
    }).addTo(map);
    return;
  }
  selectedMunicipioFocusLabel.setIcon(icon);
  selectedMunicipioFocusLabel.setLatLng(center);
  if (!map.hasLayer(selectedMunicipioFocusLabel)) {
    selectedMunicipioFocusLabel.addTo(map);
  }
}

function refreshSelectedBairroFocusLabel() {
  const shouldShowName = !!selectedBairroName;
  const layerOn = map.hasLayer(bairrosAlvoLayer);
  const pct = getCurrentMapZoomPercent();
  const pctOk = pct != null && pct <= MAP_ZOOM_PCT_BAIRRO_LABEL_MAX;
  if (!shouldShowName || !layerOn || !pctOk) {
    clearSelectedBairroFocusLabel();
    return;
  }
  const center = selectedBairroFocusLatLng || map.getCenter();
  const icon = L.divIcon({
    className: "map-bairro-focus-label",
    html: `<span>${escapeHtml(selectedBairroName)}</span>`,
    iconSize: null,
  });
  if (!selectedBairroFocusLabel) {
    selectedBairroFocusLabel = L.marker(center, {
      icon,
      interactive: false,
      keyboard: false,
      zIndexOffset: 1210,
    }).addTo(map);
    return;
  }
  selectedBairroFocusLabel.setIcon(icon);
  selectedBairroFocusLabel.setLatLng(center);
  if (!map.hasLayer(selectedBairroFocusLabel)) {
    selectedBairroFocusLabel.addTo(map);
  }
}

/**
 * Carrega a lista de municípios via WFS e preenche a listbox.
 */
async function loadMunicipiosAlvoWfs() {
  const url = new URL(geoserverOws);
  url.searchParams.set("service", "WFS");
  url.searchParams.set("version", "1.0.0");
  url.searchParams.set("request", "GetFeature");
  url.searchParams.set("typeName", "base_sp:municipios_alvo_sp");
  url.searchParams.set("outputFormat", "application/json");
  url.searchParams.set("srsName", "EPSG:4326");

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  municipiosGeoJSON = await res.json();

  const sel = document.getElementById("search-municipio");
  if (!sel) return;

  const names = (municipiosGeoJSON.features || [])
    .map(municipioNameFromFeature)
    .filter(Boolean)
    .sort();

  sel.innerHTML = `<option value="">${uiText("UI_SEARCH_SELECT_MUNI", "Selecione um município…")}</option>`;
  names.forEach((n) => {
    const opt = document.createElement("option");
    opt.value = n;
    opt.textContent = n;
    sel.appendChild(opt);
  });
}

async function onMunicipioSelected(name) {
  if (!name) {
    selectedMunicipioName = "";
    selectedMunicipioFocusLatLng = null;
    clearSelectedMunicipioFocusLabel();
    selectedBairroName = "";
    selectedBairroFocusLatLng = null;
    clearSelectedBairroFocusLabel();
    document.getElementById("search-bairro").innerHTML = `<option value="">${uiText("UI_SEARCH_NEED_MUNI_FIRST", "Selecione um município primeiro…")}</option>`;
    return;
  }
  selectedMunicipioName = name;
  const f = municipiosGeoJSON.features.find((x) => municipioNameFromFeature(x) === name);
  if (f) {
    selectedMunicipioFocusLatLng = latLngFromMunicipioFeature(f);
    fitMapToGeoJSONFeatureCollection({ type: "FeatureCollection", features: [f] });
  } else {
    selectedMunicipioFocusLatLng = null;
  }
  selectedBairroName = "";
  selectedBairroFocusLatLng = null;
  clearSelectedBairroFocusLabel();
  map.once("moveend", () => {
    refreshSelectedMunicipioFocusLabel();
  });
  await loadBairrosWfs(name);
}

/**
 * Carrega os bairros do município selecionado via WFS e preenche a listbox.
 */
async function loadBairrosWfs(municipioNome) {
  const sel = document.getElementById("search-bairro");
  sel.innerHTML = `<option value="">${uiText("UI_SEARCH_LOADING_BAIRROS", "Carregando bairros…")}</option>`;

  const cql = `municipio_nome = '${municipioNome.replace(/'/g, "''")}'`;

  const url = new URL(geoserverOws);
  url.searchParams.set("service", "WFS");
  url.searchParams.set("version", "1.0.0");
  url.searchParams.set("request", "GetFeature");
  url.searchParams.set("typeName", "base_sp:bairros_alvo_sp");
  url.searchParams.set("outputFormat", "application/json");
  url.searchParams.set("srsName", "EPSG:4326");
  url.searchParams.set("CQL_FILTER", cql);

  try {
    const res = await fetch(url.toString());
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const gj = await res.json();

    const municipioNamesNorm = new Set(
      ((municipiosGeoJSON && municipiosGeoJSON.features) || [])
        .map(municipioNameFromFeature)
        .filter(Boolean)
        .map((n) =>
          String(n)
            .normalize("NFD")
            .replace(/\p{Diacritic}/gu, "")
            .toLowerCase()
            .trim()
        )
    );

    const bairros = Array.from(
      new Set(
        (gj.features || [])
          .map((f) => String(f.properties?.bairro_nome || "").trim())
          .filter(Boolean)
          // Salvaguarda: evita "bairro" com nome idêntico a município (ruído de boundary administrativo)
          .filter((n) => {
            const norm = n
              .normalize("NFD")
              .replace(/\p{Diacritic}/gu, "")
              .toLowerCase()
              .trim();
            return !municipioNamesNorm.has(norm);
          })
      )
    ).sort();

    sel.innerHTML = `<option value="">${uiText("UI_SEARCH_SELECT_BAIRRO", "Selecione um bairro…")}</option>`;
    bairros.forEach((b) => {
      const opt = document.createElement("option");
      opt.value = b;
      opt.textContent = b;
      sel.appendChild(opt);
    });
    
    // Armazena o GeoJSON no elemento para uso posterior no zoom
    sel._bairrosGeoJSON = gj;
  } catch (e) {
    setStatus(
      `Falha na busca de bairros. Verifique GeoServer em ${geoserverBase} (ver docs/mds/DEPLOY.md).`
    );
  }
}

function onBairroSelected(bairroNome) {
  if (!bairroNome) {
    selectedBairroName = "";
    selectedBairroFocusLatLng = null;
    clearSelectedBairroFocusLabel();
    return;
  }
  const sel = document.getElementById("search-bairro");
  const gj = sel._bairrosGeoJSON;
  if (!gj) return;

  const f = gj.features.find((x) => (x.properties?.bairro_nome || "") === bairroNome);
  if (!f) return;
  selectedBairroName = bairroNome;
  selectedBairroFocusLatLng = latLngFromMunicipioFeature(f);
  fitMapToGeoJSONFeatureCollection({ type: "FeatureCollection", features: [f] });
  map.once("moveend", () => {
    const cfg = getEffectiveLayerZoomCfg();
    enableBairrosEViasNoMapa();
    if (map.getZoom() < cfg.viasEnableMin) {
      map.setZoom(cfg.viasEnableMin);
    }
    refreshSelectedBairroFocusLabel();
    setStatus(`Bairro focado: ${bairroNome} — bairros e vias activos.`);
  });
}

/** Preferência: geocodificação em PostGIS vs Nominatim (localStorage). */
const ADDRESS_SEARCH_LOCAL_KEY = "tabgis_geocode_local";

/** Marcador temporário após geocodificação. */
let addressSearchPulseMarker = null;

function initAddressSearch() {
  const input = document.getElementById("search-address");
  const btn = document.getElementById("search-address-btn");
  const ul = document.getElementById("search-address-results");
  const localCb = document.getElementById("search-address-local");
  const hintEl = document.querySelector(".search-address-hint");
  if (!input || !btn || !ul) return;

  function updateAddressSearchHint() {
    if (!hintEl) return;
    const local = localCb instanceof HTMLInputElement && localCb.checked;
    hintEl.textContent = local
      ? uiText(
          "UI_SEARCH_ADDRESS_HINT_LOCAL",
          "Busca só nomes de vias nos municípios-alvo (PostGIS). Sem número de porta. Não usa Internet."
        )
      : uiText(
          "UI_SEARCH_ADDRESS_HINT",
          "Busca em linha (Nominatim / OSM), com prioridade na região de São Paulo. Requer Internet."
        );
  }

  if (localCb instanceof HTMLInputElement) {
    localCb.checked = localStorage.getItem(ADDRESS_SEARCH_LOCAL_KEY) === "1";
    localCb.addEventListener("change", () => {
      localStorage.setItem(ADDRESS_SEARCH_LOCAL_KEY, localCb.checked ? "1" : "0");
      updateAddressSearchHint();
    });
  }
  updateAddressSearchHint();

  async function runSearch() {
    const q = input.value.trim();
    if (q.length < 3) {
      setStatus(uiText("UI_SEARCH_ADDRESS_SHORT", "Digite pelo menos 3 caracteres."));
      return;
    }
    ul.innerHTML = "";
    ul.hidden = true;
    const useLocal = localCb instanceof HTMLInputElement && localCb.checked;
    const url = useLocal
      ? `/api/geocode-local?q=${encodeURIComponent(q)}`
      : `/api/geocode?q=${encodeURIComponent(q)}`;
    try {
      const res = await fetch(url);
      const data = await res.json();
      const results = Array.isArray(data.results) ? data.results : [];
      if (!results.length) {
        setStatus(uiText("UI_SEARCH_ADDRESS_NONE", "Nenhum resultado encontrado."));
        return;
      }
      results.forEach((item) => {
        const li = document.createElement("li");
        const hit = document.createElement("button");
        hit.type = "button";
        hit.className = "search-address-hit";
        hit.textContent = item.display_name || "—";
        hit.addEventListener("click", () => focusAddressSearchResult(item));
        li.appendChild(hit);
        ul.appendChild(li);
      });
      ul.hidden = false;
    } catch (e) {
      console.error(e);
      setStatus(
        useLocal
          ? uiText("UI_SEARCH_ADDRESS_FAIL_LOCAL", "Falha na busca local (base de dados).")
          : uiText("UI_SEARCH_ADDRESS_FAIL", "Falha na busca de endereço (rede ou serviço indisponível).")
      );
    }
  }

  function focusAddressSearchResult(item) {
    const lat = item.lat;
    const lon = item.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    focusMapWithVias(lat, lon, MAP_FOCUS_ZOOM_ADDRESS);
    if (addressSearchPulseMarker && map.hasLayer(addressSearchPulseMarker)) {
      map.removeLayer(addressSearchPulseMarker);
    }
    addressSearchPulseMarker = L.circleMarker([lat, lon], {
      radius: 9,
      color: "#0284c7",
      weight: 2,
      fillColor: "#38bdf8",
      fillOpacity: 0.88,
    });
    addressSearchPulseMarker.addTo(map);
    window.setTimeout(() => {
      if (addressSearchPulseMarker && map.hasLayer(addressSearchPulseMarker)) {
        map.removeLayer(addressSearchPulseMarker);
      }
      addressSearchPulseMarker = null;
    }, 14000);
    ul.hidden = true;
    setStatus(uiText("UI_SEARCH_ADDRESS_OK", "Endereço localizado no mapa."));
  }

  btn.addEventListener("click", runSearch);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") runSearch();
  });
}

// ── GetFeatureInfo (clique no mapa) ───────────────────────────────────────

/**
 * Devolve as camadas WMS visíveis para o pedido GFI, ordenadas do mais
 * específico (bairro/via alvo) para o mais genérico (UF).
 * A ordem importa porque o GeoServer devolve resultados pela mesma ordem.
 * Agora respeita os "pills" de seleção LAND.
 * @returns {string} lista separada por vírgulas
 */
function visibleQueryLayers() {
  const layers = [];

  // Segmentos lineares da rede: prioridade máxima (feição mais específica no clique)
  if (map.hasLayer(networkSpanLayer)) {
    layers.push("base_sp:v_network_span_wms");
  }

  const selBairrosLand = document.getElementById("sel_bairros_land");
  if (map.hasLayer(bairrosAlvoLayer) && (!selBairrosLand || selBairrosLand.checked)) {
    layers.push("base_sp:bairros_alvo_sp");
  }
  
  if (map.hasLayer(viasAlvoLayer)) {
    layers.push("base_sp:vias_alvo_sp");
  }
  
  const selMuniLand = document.getElementById("sel_muni_land");
  const muniLandActive = (!selMuniLand || selMuniLand.checked);

  if (map.hasLayer(municipiosAlvoLayer) && muniLandActive) {
    layers.push("base_sp:municipios_alvo_sp");
  }
  
  // Condiciona o popup do municipio de fundo (municipios_sp) à mesma flag LAND
  if (map.hasLayer(municipiosLayer) && muniLandActive) {
    layers.push("base_sp:municipios_sp");
  }
  
  // UF (Estado) fica sem popup ou desativado se não houver camadas para consultar
  // Se for o único, não gera popup poluente
  
  return layers.length ? layers.join(",") : "";
}

/** Escapa caracteres HTML para exibição segura em innerHTML/popup */
function escapeHtml(s) {
  const t = s == null ? "" : String(s);
  return t
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Converte a resposta GeoJSON do GFI em tabela HTML.
 * Filtra colunas de geometria que não têm utilidade para o utilizador.
 * @param {object} json - resposta GeoJSON do GeoServer
 * @returns {string} HTML da(s) tabela(s) de atributos
 */
function gfiJsonToHtml(json) {
  if (!json.features || !json.features.length) return "";
  return json.features
    .map((feat) => {
      const p = feat.properties || {};
      const rows = Object.entries(p)
        .filter(([k]) => k !== "geometry" && k !== "boundedBy")
        .map(
          ([k, v]) =>
            `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(String(v ?? ""))}</td></tr>`
        )
        .join("");
      return `<table class="gfi-table">${rows}</table>`;
    })
    .join("<hr/>");
}

function operDetailBodyEl() {
  return document.getElementById("oper-detail-body");
}

function setOperDetailHeadTitle(text) {
  const head =
    document.getElementById("oper-detail-head") ||
    document.querySelector(".oper-detail-pane__head");
  if (!head) return;
  head.textContent =
    text ||
    uiText(
      "UI_OP_DETAIL_TITLE",
      "Circuito, Grafo da Rede Primária & Árvore (Montante / Jusante / NA)"
    );
}

function setOperDetailMapQuery(html, latlng) {
  const body = operDetailBodyEl();
  if (!body) return;
  const title = uiText("UI_OP_DETAIL_MAP_QUERY", "Consulta ao mapa (GetFeatureInfo)");
  setOperDetailHeadTitle(`${title} — Rede Primária & Feições`);
  const sub =
    latlng != null
      ? `<p class="oper-detail-meta">${escapeHtml(`${latlng.lat.toFixed(5)}, ${latlng.lng.toFixed(5)}`)}</p>`
      : "";
  const graphSection =
    esqLastDetail && typeof buildCircuitAndGraphDetailSectionHtml === "function"
      ? buildCircuitAndGraphDetailSectionHtml(esqLastDetail, null)
      : "";
  body.innerHTML = `<h4 class="oper-detail-heading">${escapeHtml(title)}</h4>${sub}<div class="oper-detail-scroll oper-detail-scroll--html" style="margin-bottom:10px;">${html}</div>${graphSection}`;
  if (typeof bindOperDetailCircuitGraphEvents === "function") {
    bindOperDetailCircuitGraphEvents(body);
  }
  bindPrimaryGraphToolbar(body);
}

/**
 * Placeholder do painel CCC conforme a guia activa (evita misturar ordem/equipa/ESQ/AUD).
 * @param {string} [tabId]
 */
function renderOperDetailPlaceholder(tabId) {
  const body = operDetailBodyEl();
  if (!body) return;
  const tab = tabId || activeOperacaoTab || "oms";
  if (tab === "esq" && esqLastDetail && typeof renderOperDetailCircuitAndGraph === "function") {
    setOperDetailHeadTitle(
      uiText(
        "UI_OP_DETAIL_TITLE",
        "Circuito, Grafo da Rede Primária & Árvore (Montante / Jusante / NA)"
      )
    );
    renderOperDetailCircuitAndGraph(esqLastDetail, null);
    return;
  }
  const byTab = {
    oms: {
      title: uiText("UI_OP_DETAIL_ORDER", "Ordem de serviço"),
      hint: uiText(
        "UI_OP_DETAIL_EMPTY_OMS",
        "Seleccione uma ordem na grelha OMS para ver o detalhe operacional neste painel."
      ),
    },
    mwm: {
      title: uiText("UI_OP_DETAIL_TEAM", "Equipa em campo"),
      hint: uiText(
        "UI_OP_DETAIL_EMPTY_MWM",
        "Seleccione uma equipa na grelha MWM para ver o detalhe e as rotas neste painel."
      ),
    },
    aud: {
      title: uiText("UI_OP_TAB_AUD", "Auditoria e conformidade"),
      hint: uiText(
        "UI_OP_DETAIL_EMPTY_AUD",
        "A guia Auditoria lista o arquivo pré-delete e o diário de eventos. O detalhe CCC fica livre para consultas ao mapa."
      ),
    },
    top: {
      title: uiText("UI_OP_TOP_TITLE", "Rede & Topologia"),
      hint: uiText(
        "UI_OP_DETAIL_EMPTY_TOP",
        "Seleccione um segmento na grelha ou use «Ver rede no mapa». Domínio filtrável por utility_domain (Energia, Água, Gás, Telecom)."
      ),
    },
    esq: {
      title: uiText(
        "UI_OP_DETAIL_TITLE",
        "Circuito, Grafo da Rede Primária & Árvore (Montante / Jusante / NA)"
      ),
      hint: uiText(
        "UI_OP_DETAIL_EMPTY",
        "Selecione um equipamento no grafo, um circuito em Caminho de rede (ESQ), uma ordem OMS ou uma feição no mapa para inspecionar o grafo da rede primária, equipamentos a montante/jusante no trecho e toda a árvore do circuito com chaves NA de fronteira."
      ),
    },
  };
  const meta =
    byTab[tab] ||
    {
      title: uiText("UI_OP_DETAIL_TITLE", "Detalhe operacional"),
      hint: uiText(
        "UI_OP_DETAIL_EMPTY_GENERIC",
        "Conteúdo desta guia no painel esquerdo. Use o mapa ou a grelha activa para inspeccionar um objecto."
      ),
    };
  setOperDetailHeadTitle(meta.title);
  body.innerHTML = `<p class="mock-hint oper-detail-empty">${escapeHtml(meta.hint)}</p>`;
}

/**
 * @param {L.LayerGroup | null | undefined} group
 * @param {boolean} on
 */
function ensureMapLayerGroup(group, on) {
  if (!group || !map) return;
  if (on) {
    if (!map.hasLayer(group)) group.addTo(map);
  } else if (map.hasLayer(group)) {
    map.removeLayer(group);
  }
}

/**
 * Isola overlays operacionais do mapa à guia activa (OMS ≠ MWM ≠ ESQ ≠ TMP/AUD…).
 * @param {string} tabId
 */
function isOperacaoPanelOpen() {
  return !!document.querySelector(".app.has-left-panel");
}

function syncOperacaoMapOverlaysForTab(tabId) {
  activeOperacaoTab = tabId || "oms";
  const panelOpen = isOperacaoPanelOpen();
  const showOms = panelOpen && activeOperacaoTab === "oms";
  const showMwm = panelOpen && activeOperacaoTab === "mwm" && mwmRoutesOverlayWanted;
  const showEsq = panelOpen && activeOperacaoTab === "esq";
  const showTop = panelOpen && activeOperacaoTab === "top";
  const showWeather = panelOpen && activeOperacaoTab === "tmp";

  ensureMapLayerGroup(workOrderMarkersGroup, showOms);
  ensureMapLayerGroup(omsAggregateMarkersGroup, showOms);
  if (!showOms) removeOmsHeatLayerFromMap();

  ensureMapLayerGroup(mwmDemoCrewRoutesGroup, showMwm);
  ensureMapLayerGroup(mwmOperationalRoutesGroup, showMwm);

  ensureMapLayerGroup(schematicCircuitMapGroup, showEsq);

  if (showTop) {
    enableNetworkDomainMapView();
  }

  if (!showWeather) {
    if (map.hasLayer(weatherOverlayGroup)) map.removeLayer(weatherOverlayGroup);
  } else {
    void syncWeatherMapOverlays();
  }

  const btn = document.getElementById("btn-toggle-mwm-routes");
  if (btn instanceof HTMLButtonElement) {
    const labelSpan = btn.querySelector("span");
    const on = mwmRoutesOverlayWanted;
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.classList.toggle("mock-btn-ir--secondary", !on);
    if (labelSpan) {
      labelSpan.textContent = on
        ? uiText("UI_OP_BTN_HIDE_TEAMS_ROUTES", "Ocultar equipes em rota")
        : uiText("UI_OP_BTN_SHOW_TEAMS", "Exibir equipes em rota");
    }
  }
}

/**
 * Troca exclusiva de painéis + overlays + detalhe CCC.
 * @param {string} id
 */
function activateOperacaoTab(id) {
  if (!id) return;
  const bar = document.querySelector(".operacao-tab-bar");
  if (bar) {
    bar.querySelectorAll(".operacao-tab").forEach((btn) => {
      const on = btn.getAttribute("data-tab") === id;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
      if (on && typeof btn.scrollIntoView === "function") {
        try {
          btn.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
        } catch (err) {
          btn.scrollIntoView(true);
        }
      }
    });
  }
  document.querySelectorAll(".operacao-panel").forEach((panel) => {
    const on = panel.getAttribute("data-panel") === id;
    panel.classList.toggle("active", on);
    if (on) {
      panel.removeAttribute("hidden");
      panel.setAttribute("aria-hidden", "false");
    } else {
      panel.setAttribute("hidden", "");
      panel.setAttribute("aria-hidden", "true");
    }
  });
  syncOperacaoMapOverlaysForTab(id);
  syncOperacaoChromeVisibility();
  if (readOperLayoutMode() === "ccc") {
    renderOperDetailPlaceholder(id);
  }
}

function renderOperDetailWorkOrder(r) {
  const body = operDetailBodyEl();
  if (!body || !r) return;
  if (activeOperacaoTab !== "oms" && activeOperacaoTab !== "esq") return;
  void loadAndRenderOperDetailWorkOrder(r);
}

/**
 * Detalhe unificado da ordem (E1/E3): ficha + equipamento + consumidores.
 * @param {Record<string, unknown>} r
 */
async function loadAndRenderOperDetailWorkOrder(r) {
  const body = operDetailBodyEl();
  if (!body || !r) return;
  const stillOmsDetail = () => activeOperacaoTab === "oms" || activeOperacaoTab === "esq";
  if (!stillOmsDetail()) return;
  const title = uiText("UI_OP_DETAIL_ORDER", "Ordem de serviço");
  const loc = [r.municipality_name, r.neighborhood_name].filter(Boolean).join(" · ") || "—";
  const lines = [
    ["Código", r.order_code || `#${r.id}`],
    ["Resumo", r.summary || "—"],
    ["Estado", orderStatusLabel(r.status)],
    ["Categoria", orderCategoryLabel(r.category)],
    ["Tipo", orderTypeLabel(r.order_type)],
    ["Alimentador", r.feeder_code || "—"],
    ["Equipa", r.team_code || "—"],
    ["Responsável", r.owner_username || "—"],
    ["Bloqueio", r.locked_by_username || "—"],
    ["Actualização", formatUpdatedCompact(r.updated_at)],
    ["Local", loc],
    ["Equipamento", r.equipment_code || "—"],
    ["Descrição", r.description ? String(r.description).slice(0, 400) : "—"],
  ];
  const rows = lines
    .map(
      ([k, v]) =>
        `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(String(v))}</td></tr>`
    )
    .join("");
  body.innerHTML = `<h4 class="oper-detail-heading">${escapeHtml(title)}</h4><table class="oper-detail-table"><tbody>${rows}</tbody></table><p class="mock-hint">${escapeHtml(
    uiText("UI_OP_STATUS_LOADING_ORDERS", "A carregar ligações…")
  )}</p>`;

  let equipmentHtml = "";
  let consumersHtml = "";
  try {
    const res = await fetch(`/api/work-orders/${r.id}/links`, {
      headers: buildSessionHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      const eq = data.equipment;
      if (eq) {
        const eqLat = eq.lat != null ? Number(eq.lat) : NaN;
        const eqLng = eq.lng != null ? Number(eq.lng) : NaN;
        const mapBtn =
          Number.isFinite(eqLat) && Number.isFinite(eqLng)
            ? `<button type="button" class="mock-btn-ir oper-detail-eq-map" data-lat="${eqLat}" data-lng="${eqLng}">${escapeHtml(
                uiText("UI_OP_GO_MAP", "Ir para")
              )}</button>`
            : "";
        const esqBtn = `<button type="button" class="mock-btn-ir oper-detail-eq-esq" data-equipment-id="${escapeHtml(
          String(eq.id)
        )}" data-equipment-code="${escapeHtml(String(eq.code || ""))}" title="Abrir diagrama unifilar / trilha focado neste ativo">${escapeHtml(
          uiText("UI_OP_OPEN_UNIFILAR", "Ver no Unifilar")
        )}</button>`;
        equipmentHtml = `
          <h4 class="oper-detail-heading" style="margin-top:12px">${escapeHtml(
            uiText("UI_OP_DETAIL_EQUIPMENT", "Equipamento GIS")
          )}</h4>
          <table class="oper-detail-table"><tbody>
            <tr><th>Código</th><td>${escapeHtml(eq.code || "—")} ${mapBtn} ${esqBtn}</td></tr>
            <tr><th>Tipo</th><td>${escapeHtml(eq.type_label_pt || eq.type_code || "—")}</td></tr>
            <tr><th>ID</th><td>${escapeHtml(String(eq.id))}</td></tr>
          </tbody></table>`;
      } else {
        equipmentHtml = `
          <h4 class="oper-detail-heading" style="margin-top:12px">${escapeHtml(
            uiText("UI_OP_DETAIL_EQUIPMENT", "Equipamento GIS")
          )}</h4>
          <p class="mock-hint">${escapeHtml(
            uiText(
              "UI_OP_DETAIL_EQUIPMENT_NONE",
              "Sem equipamento GIS ligado a este código."
            )
          )}</p>`;
      }
      const consumers = Array.isArray(data.consumers) ? data.consumers : [];
      if (consumers.length) {
        const cRows = consumers
          .map(
            (c) =>
              `<tr><td>${escapeHtml(c.account_number || "—")}</td><td>${escapeHtml(
                [c.first_name, c.last_name].filter(Boolean).join(" ") || "—"
              )}</td><td>${escapeHtml(c.location_desc || "—")}</td></tr>`
          )
          .join("");
        consumersHtml = `
          <h4 class="oper-detail-heading" style="margin-top:12px">${escapeHtml(
            uiText("UI_OP_DETAIL_CONSUMERS", "Consumidores")
          )}</h4>
          <div class="oper-detail-scroll" style="max-height:140px;overflow:auto">
            <table class="oper-detail-table"><thead><tr>
              <th>Conta</th><th>Nome</th><th>Local</th>
            </tr></thead><tbody>${cRows}</tbody></table>
          </div>`;
      } else if (eq) {
        consumersHtml = `
          <h4 class="oper-detail-heading" style="margin-top:12px">${escapeHtml(
            uiText("UI_OP_DETAIL_CONSUMERS", "Consumidores")
          )}</h4>
          <p class="mock-hint">${escapeHtml(
            uiText("UI_OP_DETAIL_CONSUMERS_NONE", "Sem consumidores neste equipamento.")
          )}</p>`;
      }
    }
  } catch (e) {
    console.error("loadAndRenderOperDetailWorkOrder links", e);
  }

  if (!stillOmsDetail()) return;

  setOperDetailHeadTitle(
    `${uiText("UI_OP_DETAIL_ORDER", "Ordem de serviço")} ${r.order_code || `#${r.id}`}`
  );

  // Contexto de rede: só unifilar da vista que contém o equipamento da OS (nunca forçar demo partilhado)
  if (!stillOmsDetail()) return;
  let matchedNode = null;
  let orderCircuitDetail = null;
  let networkContextHtml = "";
  const eqCode = String(r.equipment_code || "").trim();
  try {
    if (eqCode) {
      const resolved = await resolveSchematicViewsForOrderEquipment(eqCode);
      if (resolved && resolved.matched && Array.isArray(resolved.views) && resolved.views.length) {
          const bestView = pickBestViewForEquipment(resolved.views, eqCode) || resolved.views[0];
          const viewId = bestView.id;
          const dr = await fetch(`/api/schematic/views/${viewId}`, {
            headers: buildSessionHeaders(),
          });
          if (dr.ok) {
            orderCircuitDetail = await dr.json();
            const nodeIdHint = bestView.matched_node_id;
            matchedNode =
              (orderCircuitDetail.nodes || []).find((n) => Number(n.id) === Number(nodeIdHint)) ||
              (orderCircuitDetail.nodes || []).find(
                (n) =>
                  String(n.equipment_location_desc || "").trim().toLowerCase() ===
                  eqCode.toLowerCase()
              ) ||
              null;
            if (matchedNode) esqSelectedNodeId = Number(matchedNode.id);
            const via =
              resolved.match_mode === "ancestor" && resolved.resolved_via
                ? resolved.resolved_via
                : null;
            networkContextHtml = buildOrderNetworkContextHtml(orderCircuitDetail, matchedNode, {
              leafCode: eqCode,
              leafType: resolved.equipment && resolved.equipment.type_label,
              matchMode: resolved.match_mode || "direct",
              resolvedVia: via,
            });
          }
      } else {
          networkContextHtml = `<section class="oper-detail-network" aria-label="Contexto de rede">
            <h4 class="oper-detail-heading">${escapeHtml(
              uiText("UI_OP_DETAIL_NETWORK_CONTEXT", "Contexto de rede (unifilar)")
            )}</h4>
            <p class="mock-hint">${escapeHtml(
              uiText(
                "UI_OP_DETAIL_NETWORK_NO_VIEW",
                "Este equipamento ainda não está ligado a uma vista unifilar cadastrada. Cadastre o activo em schematic.view_node (ou use a API de cadastro) para ver a topologia correcta desta ordem — evita o diagrama demo genérico."
              )
            )}</p>
            <p class="mock-hint">${escapeHtml(
              String((resolved && resolved.hint) || "")
            )}</p>
          </section>`;
      }
    } else {
      networkContextHtml = `<section class="oper-detail-network"><p class="mock-hint">${escapeHtml(
        uiText(
          "UI_OP_DETAIL_NETWORK_NO_EQUIP",
          "Ordem sem equipment_code — não é possível resolver topologia unifilar."
        )
      )}</p></section>`;
    }
  } catch (e) {
    console.error("order network context", e);
  }

  // Rede / grafo imediatamente abaixo do detalhamento da ordem (antes de equipamento/consumidores)
  body.innerHTML = `<h4 class="oper-detail-heading">${escapeHtml(title)} (${escapeHtml(
    String(r.order_code || `#${r.id}`)
  )})</h4><table class="oper-detail-table"><tbody>${rows}</tbody></table>${networkContextHtml}${equipmentHtml}${consumersHtml}`;

  if (orderCircuitDetail) {
    esqLastDetail = orderCircuitDetail;
    if (typeof bindOperDetailCircuitGraphEvents === "function") {
      bindOperDetailCircuitGraphEvents(body);
    }
    // Toolbar do grafo só quando o <details> abre (não ocupa espaço fechado)
    body.querySelector(".oper-detail-network__advanced")?.addEventListener("toggle", (ev) => {
      if (ev.currentTarget.open) bindPrimaryGraphToolbar(body);
    });
  }
  body.querySelector(".oper-detail-open-esq")?.addEventListener("click", () => {
    const eqId = matchedNode && matchedNode.equipment_id != null ? matchedNode.equipment_id : null;
    const code = matchedNode
      ? matchedNode.equipment_location_desc || r.equipment_code
      : r.equipment_code;
    if (eqId != null || code) {
      void focusEquipmentInSchematicPanel(eqId, code);
    } else {
      activateOperacaoTab("esq");
      void loadSchematicViewList();
    }
  });

  body.querySelector(".oper-detail-eq-map")?.addEventListener("click", (ev) => {
    const btn = ev.currentTarget;
    const lat = parseFloat(btn.getAttribute("data-lat") || "");
    const lng = parseFloat(btn.getAttribute("data-lng") || "");
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      focusMapWithVias(lat, lng, MAP_FOCUS_ZOOM_ORDER);
    }
  });

  body.querySelector(".oper-detail-eq-esq")?.addEventListener("click", (ev) => {
    const btn = ev.currentTarget;
    const eqId = parseInt(btn.getAttribute("data-equipment-id") || "", 10);
    const eqCode = btn.getAttribute("data-equipment-code") || "";
    if (Number.isFinite(eqId) && eqId > 0) {
      void focusEquipmentInSchematicPanel(eqId, eqCode);
    }
  });
}

function renderOperDetailTeam(t) {
  const body = operDetailBodyEl();
  if (!body || !t) return;
  if (activeOperacaoTab !== "mwm") return;
  const title = uiText("UI_OP_DETAIL_TEAM", "Equipa em campo");
  const lines = [
    ["Equipa", t.team_code || "—"],
    ["Líder", t.leader_name || "—"],
    ["Skill", t.skill || "—"],
    ["Tipo", t.team_type || "—"],
    ["Unidade", t.owner_org || "—"],
    ["Zona", t.zone || "—"],
    ["Membros", t.member_count != null ? String(t.member_count) : "—"],
    ["Estado", teamStatusLabel(t.status)],
    ["Últ. coordenadas",
      (t.lat != null && t.lng != null)
        ? `${Number(t.lat).toFixed(5)}, ${Number(t.lng).toFixed(5)}`
        : "—"],
  ];
  const rows = lines
    .map(
      ([k, v]) =>
        `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(String(v))}</td></tr>`
    )
    .join("");
  body.innerHTML = `<h4 class="oper-detail-heading">${escapeHtml(title)}</h4><table class="oper-detail-table"><tbody>${rows}</tbody></table>`;
}

/**
 * Carrega e renderiza o detalhe L3 de uma equipa (ordens + rotas 48h + deslocamentos).
 * @param {{id?: number, team_code?: string}} t
 */
async function loadAndRenderOperDetailTeam(t) {
  const body = operDetailBodyEl();
  if (!body || !t) return;
  const teamId = Number(t.id || t.team_id || 0);
  if (!teamId) {
    renderOperDetailTeam(t);
    return;
  }
  body.innerHTML = `<h4 class="oper-detail-heading">${escapeHtml(
    uiText("UI_OP_DETAIL_TEAM", "Equipa em campo")
  )}</h4><p class="mock-hint oper-detail-empty">${escapeHtml(
    uiText("UI_OP_STATUS_LOADING_TEAMS", "A carregar detalhe da equipa…")
  )}</p>`;
  try {
    const res = await fetch(`/api/mwm/teams/${teamId}?hours=48`, {
      headers: buildSessionHeaders(),
    });
    if (isForbiddenResponse(res)) {
      body.innerHTML = `<p class="mock-hint oper-detail-empty">${escapeHtml(
        uiText(
          "UI_OP_MWM_ROUTES_48H_FORBIDDEN",
          "Sem privilégio para consultar rotas operacionais (module.mwm)."
        )
      )}</p>`;
      return;
    }
    if (!res.ok) throw new Error("team detail bad response");
    const data = await res.json();
    const team = data.team || {};
    const lines = [
      ["Equipa", team.team_code || "—"],
      ["Líder", team.leader_name || "—"],
      ["Skill", team.skill || "—"],
      ["Tipo", team.team_type || "—"],
      ["Unidade", team.owner_org || "—"],
      ["Zona", team.zone || "—"],
      ["Membros", team.member_count != null ? String(team.member_count) : "—"],
      ["Estado", teamStatusLabel(team.status)],
    ];
    const baseRows = lines
      .map(
        ([k, v]) =>
          `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(String(v))}</td></tr>`
      )
      .join("");

    const orders = Array.isArray(data.orders) ? data.orders : [];
    const orderRows = orders.length
      ? orders
          .map(
            (o) =>
              `<tr><td>${escapeHtml(o.order_code || `#${o.id}`)}</td><td>${escapeHtml(
                o.summary || "—"
              )}</td><td>${escapeHtml(o.status || "—")}</td><td>${escapeHtml(
                o.priority || "—"
              )}</td></tr>`
          )
          .join("")
      : `<tr><td colspan="4" class="mock-hint">${escapeHtml(
          uiText("UI_OP_DETAIL_TEAM_EMPTY", "Sem ordens atribuídas.")
        )}</td></tr>`;

    const routes = Array.isArray(data.routes) ? data.routes : [];
    const routeRows = routes.length
      ? routes
          .map((r) => {
            const km =
              r.length_m_approx != null
                ? `${(parseFloat(r.length_m_approx) / 1000).toFixed(2)} km`
                : "—";
            const src = r.source || "—";
            return `<tr><td>${escapeHtml(formatTs(r.window_start))}</td><td>${escapeHtml(
              formatTs(r.window_end)
            )}</td><td>${escapeHtml(km)}</td><td>${escapeHtml(src)}</td></tr>`;
          })
          .join("")
      : `<tr><td colspan="4" class="mock-hint">${escapeHtml(
          uiText(
            "UI_OP_DETAIL_TEAM_ROUTES_EMPTY",
            "Sem rotas operacionais nas últimas 48 h."
          )
        )}</td></tr>`;

    const displacements = Array.isArray(data.displacements)
      ? data.displacements
      : [];
    const dispRows = displacements.length
      ? displacements
          .map((d) => {
            const planned =
              d.planned_departure_at || d.planned_arrival_at
                ? formatTs(d.planned_departure_at)
                : "—";
            return `<tr><td>${escapeHtml(
              d.work_order_id ? `#${d.work_order_id}` : "—"
            )}</td><td>${escapeHtml(planned)}</td><td>${escapeHtml(
              formatTs(d.actual_departure_at)
            )}</td><td>${escapeHtml(d.notes || "—")}</td></tr>`;
          })
          .join("")
      : `<tr><td colspan="4" class="mock-hint">${escapeHtml(
          uiText("UI_OP_DETAIL_TEAM_EMPTY", "Sem deslocamentos.")
        )}</td></tr>`;

    const title = uiText("UI_OP_DETAIL_TEAM", "Equipa em campo");
    body.innerHTML = `
      <h4 class="oper-detail-heading">${escapeHtml(title)}</h4>
      <table class="oper-detail-table"><tbody>${baseRows}</tbody></table>
      <h4 class="oper-detail-heading" style="margin-top:12px">${escapeHtml(
        uiText("UI_OP_DETAIL_TEAM_ORDERS", "Ordens atribuídas")
      )}</h4>
      <div class="oper-detail-scroll" style="max-height:160px;overflow:auto">
        <table class="oper-detail-table"><thead><tr>
          <th>Código</th><th>Resumo</th><th>Estado</th><th>Pri.</th>
        </tr></thead><tbody>${orderRows}</tbody></table>
      </div>
      <h4 class="oper-detail-heading" style="margin-top:12px">${escapeHtml(
        uiText("UI_OP_DETAIL_TEAM_ROUTES", "Rotas (48 h)")
      )}</h4>
      <div class="oper-detail-scroll" style="max-height:140px;overflow:auto">
        <table class="oper-detail-table"><thead><tr>
          <th>Início</th><th>Fim</th><th>Km</th><th>Source</th>
        </tr></thead><tbody>${routeRows}</tbody></table>
      </div>
      <h4 class="oper-detail-heading" style="margin-top:12px">${escapeHtml(
        uiText("UI_OP_DETAIL_TEAM_DISPL", "Deslocamentos")
      )}</h4>
      <div class="oper-detail-scroll" style="max-height:140px;overflow:auto">
        <table class="oper-detail-table"><thead><tr>
          <th>Ordem</th><th>Planeado</th><th>Real</th><th>Notes</th>
        </tr></thead><tbody>${dispRows}</tbody></table>
      </div>
    `;
    const lat = Number(team.lat);
    const lng = Number(team.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      focusMapWithVias(lat, lng, MAP_FOCUS_ZOOM_TEAM);
    }
  } catch (e) {
    console.error("loadAndRenderOperDetailTeam", e);
    body.innerHTML = `<p class="mock-hint oper-detail-empty">${escapeHtml(
      uiText(
        "UI_OP_DETAIL_EMPTY",
        "Falha ao carregar detalhe da equipa. Verifique a API MWM."
      )
    )}</p>`;
  }
}

/**
 * Executa GetFeatureInfo WMS no ponto clicado.
 * Estratégia de fallback:
 *   1. Tenta JSON (mais rico e estruturado).
 *   2. Se JSON vazio ou não parsável, tenta text/html (resposta legível do GeoServer).
 * O popup abre na posição geográfica do clique, não no píxel do ecrã.
 * @param {L.LeafletMouseEvent} ev
 */
async function getFeatureInfoAtEvent(ev) {
  const queryLayers = visibleQueryLayers();
  if (!queryLayers) return; // Se não há nenhuma camada selecionável ativada, cancela o clique

  const size = map.getSize();
  const pt = map.mouseEventToContainerPoint(ev.originalEvent);
  const x = Math.floor(pt.x);
  const y = Math.floor(pt.y);
  const bbox = bbox3857String();

  function buildUrl(infoFormat) {
    const url = new URL(geoserverWms);
    url.searchParams.set("SERVICE", "WMS");
    url.searchParams.set("VERSION", "1.1.1");
    url.searchParams.set("REQUEST", "GetFeatureInfo");
    url.searchParams.set("LAYERS", queryLayers);
    url.searchParams.set("QUERY_LAYERS", queryLayers);
    url.searchParams.set("BBOX", bbox);
    url.searchParams.set("WIDTH", String(size.x));
    url.searchParams.set("HEIGHT", String(size.y));
    url.searchParams.set("X", String(x));
    url.searchParams.set("Y", String(y));
    url.searchParams.set("SRS", "EPSG:3857");
    url.searchParams.set("INFO_FORMAT", infoFormat);
    url.searchParams.set("FEATURE_COUNT", "20");
    return url.toString();
  }

  let html = "";
  try {
    // Tentativa 1: JSON estruturado
    let res = await fetch(buildUrl("application/json"));
    let text = await res.text();
    let jsonParsedOk = false;
    try {
      const json = JSON.parse(text);
      jsonParsedOk = true;
      html = gfiJsonToHtml(json);
    } catch {
      html = "";
    }
    // Só mostrar corpo bruto se *não* for JSON válido (evita FeatureCollection vazio cru no ecrã)
    if (!html && !jsonParsedOk && text.length && text.length < 4000) {
      html = `<pre>${escapeHtml(text)}</pre>`;
    }
    // Tentativa 2: text/html nativo do GeoServer
    if (!html) {
      res = await fetch(buildUrl("text/html"));
      text = await res.text();
      if (text && !text.includes("ServiceException")) html = text;
    }
  } catch (e) {
    html = `<p>${escapeHtml(
      `Falha ao consultar feição. Verifique GeoServer em ${geoserverBase} (ver docs/mds/DEPLOY.md).`
    )}</p>`;
  }
  if (!html) {
    html = `<p>${escapeHtml(uiText("UI_GFI_EMPTY_POINT", "Nenhuma feição identificada neste ponto."))}</p>`;
  }
  L.popup({ autoPanPaddingTopLeft: [0, 80] }).setLatLng(ev.latlng).setContent(html).openOn(map);
  const appEl = document.querySelector(".app");
  if (
    appEl?.classList.contains("has-left-panel") &&
    appEl.classList.contains("app--oper-layout-ccc")
  ) {
    setOperDetailMapQuery(html, ev.latlng);
  }
}

// ── Inicialização ─────────────────────────────────────────────────────────

// Função Home: visão dependente do estado do painel lateral (mesmos parâmetros que ao abrir a URL)
function setHomeView() {
  // `applyZoomPctBaselineFromCurrentView` fixa minZoom ao zoom actual; sem repor aqui, um Home
  // subsequente pode precisar de mais zoom-out do que o minZoom permite e o fit falha em silêncio.
  map.setMinZoom(MAP_ORIG_MIN_ZOOM);
  map.invalidateSize();
  const appEl = document.querySelector(".app");
  const split = appEl?.classList.contains("has-left-panel");
  const ccc = split && appEl?.classList.contains("app--oper-layout-ccc");
  requestAnimationFrame(() => {
    map.invalidateSize();
    const useLocalSat = map.hasLayer(satelliteLocalLayer) && spSatMbtilesBounds != null;
    const lonFac = useLocalSat ? HOME_LOCAL_SAT_LON_INSET_FACTOR : 1;
    if (ccc) {
      let minLon = -47.2496;
      let maxLon = -46.2513;
      if (useLocalSat) {
        const cl = clipHomeLonToSpSatMbtiles(minLon, maxLon);
        minLon = cl.minLon;
        maxLon = cl.maxLon;
      }
      fitBoundsHomeInset(
        minLon,
        -24.1088,
        maxLon,
        -23.1966,
        HOME_INSET_CCC,
        lonFac
      );
    } else if (split) {
      let minLon = -47.2496;
      let maxLon = -46.2513;
      if (useLocalSat) {
        const cl = clipHomeLonToSpSatMbtiles(minLon, maxLon);
        minLon = cl.minLon;
        maxLon = cl.maxLon;
      }
      fitBoundsHomeInset(
        minLon,
        -24.1088,
        maxLon,
        -23.1966,
        HOME_INSET_SPLIT,
        lonFac
      );
    } else {
      let minLon = -47.648;
      let maxLon = -45.918;
      if (useLocalSat) {
        const cl = clipHomeLonToSpSatMbtiles(minLon, maxLon);
        minLon = cl.minLon;
        maxLon = cl.maxLon;
      }
      fitBoundsHomeInset(
        minLon,
        -24.0674,
        maxLon,
        -23.2733,
        HOME_INSET_FULL,
        lonFac
      );
    }
    window.setTimeout(() => {
      applyZoomPctBaselineFromCurrentView();
    }, 400);
  });
}

/** Mensagem inicial só uma vez; setHomeView pode repetir-se após o contentor ganhar altura. */
let mapInitialStatusDone = false;
function runInitialMapLayout() {
  try {
    setHomeView();
  } catch (e) {
    console.error(e);
  }
  if (!mapInitialStatusDone) {
    mapInitialStatusDone = true;
    setStatus("Mapa carregado.");
  }
  setTimeout(() => {
    refreshOmsMarkersForZoom();
  }, 450);
}

try {
  if (map && typeof map.whenReady === "function") {
    map.whenReady(() => {
      requestAnimationFrame(runInitialMapLayout);
      initMapZoomPercentIndicator();
    });
  } else {
    requestAnimationFrame(runInitialMapLayout);
    initMapZoomPercentIndicator();
  }
} catch (err) {
  console.error("[TabGis] map.whenReady falhou — layout inicial em fallback.", err);
  try {
    runInitialMapLayout();
    initMapZoomPercentIndicator();
  } catch (err2) {
    console.error(err2);
  }
}

// Respaldo: contentor flex às vezes só tem altura definitiva após pintura
setTimeout(runInitialMapLayout, 400);

document.getElementById("search-municipio").addEventListener("change", (e) => onMunicipioSelected(e.target.value));
document.getElementById("search-bairro").addEventListener("change", (e) => onBairroSelected(e.target.value));
initAddressSearch();
initLayerZoomConfigUI();
initOmsHeatMapControl();
document.getElementById("btn-home").addEventListener("click", setHomeView);

// Lógica do Painel Esquerdo (Operação)
const btnOperacao = document.getElementById("btn-operacao");
const btnCloseOperacao = document.getElementById("btn-close-operacao");
const appContainer = document.querySelector(".app");

/**
 * @param {string} key
 * @param {string} fallbackPct
 */
function readCccPanePctStored(key, fallbackPct) {
  const v = localStorage.getItem(key);
  if (!v) return fallbackPct;
  const t = v.trim();
  if (!/^\d+(\.\d+)?%$/.test(t)) return fallbackPct;
  return t;
}

function applyCccPaneCssVarsFromStorage() {
  const gridEl = document.getElementById("split-main-row");
  if (!gridEl) return;
  gridEl.style.setProperty("--ccc-top-pct", readCccPanePctStored(CCC_PANE_ROW_PCT_KEY, "42%"));
  gridEl.style.setProperty("--ccc-det-pct", readCccPanePctStored(CCC_PANE_COL_DET_PCT_KEY, "46%"));
}

/**
 * @param {number} n
 * @param {number} a
 * @param {number} b
 */
function clampNumber(n, a, b) {
  return Math.min(b, Math.max(a, n));
}

function initCccPaneSplitters() {
  const rowEl = document.getElementById("oper-splitter-row");
  const colEl = document.getElementById("oper-splitter-col");
  const gridEl = document.getElementById("split-main-row");
  if (!rowEl || !colEl || !gridEl || gridEl.dataset.cccSplittersInit === "1") return;
  gridEl.dataset.cccSplittersInit = "1";

  const onRowMove = (e) => {
    const rect = gridEl.getBoundingClientRect();
    const h = rect.height || 1;
    let pct = ((e.clientY - rect.top) / h) * 100;
    pct = clampNumber(pct, 20, 72);
    gridEl.style.setProperty("--ccc-top-pct", `${pct.toFixed(1)}%`);
    map.invalidateSize();
  };
  const stopRow = () => {
    rowEl.classList.remove("is-dragging");
    const cur = gridEl.style.getPropertyValue("--ccc-top-pct");
    if (cur) localStorage.setItem(CCC_PANE_ROW_PCT_KEY, cur);
    window.removeEventListener("pointermove", onRowMove);
    window.removeEventListener("pointerup", stopRow);
    window.removeEventListener("pointercancel", stopRow);
    map.invalidateSize();
  };
  rowEl.addEventListener("pointerdown", (e) => {
    if (!appContainer.classList.contains("app--oper-layout-ccc")) return;
    if (e.button !== 0) return;
    e.preventDefault();
    try {
      rowEl.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    rowEl.classList.add("is-dragging");
    window.addEventListener("pointermove", onRowMove);
    window.addEventListener("pointerup", stopRow);
    window.addEventListener("pointercancel", stopRow);
  });

  const onColMove = (e) => {
    const rect = gridEl.getBoundingClientRect();
    const w = rect.width || 1;
    let pct = ((e.clientX - rect.left) / w) * 100;
    pct = clampNumber(pct, 24, 74);
    gridEl.style.setProperty("--ccc-det-pct", `${pct.toFixed(1)}%`);
    map.invalidateSize();
  };
  const stopCol = () => {
    colEl.classList.remove("is-dragging");
    const cur = gridEl.style.getPropertyValue("--ccc-det-pct");
    if (cur) localStorage.setItem(CCC_PANE_COL_DET_PCT_KEY, cur);
    window.removeEventListener("pointermove", onColMove);
    window.removeEventListener("pointerup", stopCol);
    window.removeEventListener("pointercancel", stopCol);
    map.invalidateSize();
  };
  colEl.addEventListener("pointerdown", (e) => {
    if (!appContainer.classList.contains("app--oper-layout-ccc")) return;
    if (e.button !== 0) return;
    e.preventDefault();
    try {
      colEl.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    colEl.classList.add("is-dragging");
    window.addEventListener("pointermove", onColMove);
    window.addEventListener("pointerup", stopCol);
    window.addEventListener("pointercancel", stopCol);
  });
}

function readOperLayoutMode() {
  const v = localStorage.getItem(OPER_LAYOUT_STORAGE_KEY);
  return v === "split" ? "split" : "ccc";
}

function writeOperLayoutMode(mode) {
  localStorage.setItem(OPER_LAYOUT_STORAGE_KEY, mode === "split" ? "split" : "ccc");
}

function applyOperLayoutClasses() {
  if (!appContainer.classList.contains("has-left-panel")) {
    appContainer.classList.remove("app--oper-layout-ccc", "app--oper-layout-split");
    return;
  }
  const mode = readOperLayoutMode();
  appContainer.classList.toggle("app--oper-layout-ccc", mode === "ccc");
  appContainer.classList.toggle("app--oper-layout-split", mode === "split");
  const operCccCb = document.getElementById("oper-layout-ccc-focus");
  if (operCccCb instanceof HTMLInputElement) operCccCb.checked = mode === "ccc";
  if (mode === "ccc") renderOperDetailPlaceholder(activeOperacaoTab);
  else {
    const body = operDetailBodyEl();
    if (body) body.innerHTML = "";
  }
  applyCccPaneCssVarsFromStorage();
}

function toggleLeftPanel() {
  const isOpening = !appContainer.classList.contains("has-left-panel");
  appContainer.classList.toggle("has-left-panel");
  if (appContainer.classList.contains("has-left-panel")) {
    applyOperLayoutClasses();
  } else {
    appContainer.classList.remove("app--oper-layout-ccc", "app--oper-layout-split");
  }
  syncOperacaoChromeVisibility();

  // Aguardar a transição CSS (300ms) para invalidar o tamanho do mapa
  setTimeout(() => {
    map.invalidateSize();
    if (isOpening) {
      setHomeView();
      if (!activeOperacaoTab) activeOperacaoTab = "oms";
      activateOperacaoTab(activeOperacaoTab);
      if (activeOperacaoTab === "oms") loadWorkOrdersFromApi();
      else if (activeOperacaoTab === "mwm") loadTeamsFromApi();
      else if (activeOperacaoTab === "tmp") loadWeatherOpenMeteo();
    } else {
      ensureMapLayerGroup(workOrderMarkersGroup, false);
      ensureMapLayerGroup(omsAggregateMarkersGroup, false);
      ensureMapLayerGroup(mwmDemoCrewRoutesGroup, false);
      ensureMapLayerGroup(mwmOperationalRoutesGroup, false);
      ensureMapLayerGroup(schematicCircuitMapGroup, false);
      removeOmsHeatLayerFromMap();
      if (map.hasLayer(weatherOverlayGroup)) map.removeLayer(weatherOverlayGroup);
    }
    syncOperacaoChromeVisibility();
  }, 300);
}

btnOperacao.addEventListener("click", toggleLeftPanel);
btnCloseOperacao.addEventListener("click", toggleLeftPanel);

/**
 * Exposto p/ E2E / consolas — abre o painel Operação se fechado e activa a guia
 * (ex. «esq») com scroll da tab-bar. Só definido após toggleLeftPanel + listeners.
 */
if (typeof window !== "undefined") {
  window.TabGisActivateOperacaoTab = function TabGisActivateOperacaoTab(id) {
    if (!id) return;
    const run = () => {
      activateOperacaoTab(id);
      if (id === "esq" && typeof loadSchematicViewList === "function") {
        void loadSchematicViewList();
      }
    };
    if (!appContainer.classList.contains("has-left-panel")) {
      toggleLeftPanel();
      setTimeout(run, 320);
    } else {
      run();
    }
  };
}

/** Atalho topbar → painel Operação na guia Clima (TMP). */
function openOperacaoWeatherTab() {
  const wasOpen = appContainer.classList.contains("has-left-panel");
  if (!wasOpen) toggleLeftPanel();
  setTimeout(() => {
    activateOperacaoTab("tmp");
    loadWeatherOpenMeteo();
    document
      .querySelector(".operacao-panel[data-panel='tmp']")
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, wasOpen ? 0 : 320);
}

document.getElementById("btn-top-weather")?.addEventListener("click", () => {
  document.querySelectorAll("details.panel-section, details.config-dropdown").forEach((d) => {
    d.removeAttribute("open");
  });
  openOperacaoWeatherTab();
});

(function initOperLayoutPicker() {
  const operCccCb = document.getElementById("oper-layout-ccc-focus");
  if (!(operCccCb instanceof HTMLInputElement)) return;
  operCccCb.checked = readOperLayoutMode() === "ccc";
  operCccCb.addEventListener("change", () => {
    writeOperLayoutMode(operCccCb.checked ? "ccc" : "split");
    applyOperLayoutClasses();
    setTimeout(() => {
      map.invalidateSize();
      setHomeView();
      refreshOmsMarkersForZoom();
    }, 320);
  });
  applyCccPaneCssVarsFromStorage();
  initCccPaneSplitters();
})();

(function initToggleMwmRoutesButton() {
  const btn = document.getElementById("btn-toggle-mwm-routes");
  if (!btn) return;
  btn.addEventListener("click", () => {
    mwmRoutesOverlayWanted = !mwmRoutesOverlayWanted;
    if (mwmRoutesOverlayWanted && activeOperacaoTab === "mwm") {
      Promise.all([loadMwmDemoFieldRoutes(), loadMwmOperationalTeamRoutes()]).then(() => {
        syncOperacaoMapOverlaysForTab("mwm");
      });
    } else {
      syncOperacaoMapOverlaysForTab(activeOperacaoTab);
    }
  });
})();

/** Preferências + colunas visíveis da grelha OMS (ver omsGridColumns.js). */
let omsGridPrefs =
  typeof TabGisOmsGrid !== "undefined" ? TabGisOmsGrid.loadPrefs() : { order: [], hidden: [] };
/** @type {Array<{id:string,minWidth:number,pinned?:boolean,sortKey?:string|null,headerKind?:string,icon?:string,i18nLabel?:string,i18nTitle?:string,defaultLabel?:string}>} */
let omsVisibleColumns = [];

function getOmsGridAvailableWidth() {
  const scroll = document.querySelector(".oms-orders-table-scroll");
  if (!scroll) return 0;
  return Math.max(0, scroll.clientWidth - 8);
}

function rebuildOmsVisibleColumns() {
  if (typeof TabGisOmsGrid === "undefined") {
    omsVisibleColumns = [];
    return;
  }
  omsVisibleColumns = TabGisOmsGrid.resolveVisibleColumns(
    getOmsGridAvailableWidth(),
    omsGridPrefs
  );
}

function omsColHeaderInner(def) {
  const label = def.i18nLabel
    ? uiText(def.i18nLabel, def.defaultLabel || def.id)
    : def.defaultLabel || def.id;
  if (def.headerKind === "map") {
    return `<span class="wo-th-map">${escapeHtml(label)}</span>`;
  }
  if (def.headerKind === "sheet") {
    return `<span class="wo-th-sheet">${escapeHtml(label)}</span>`;
  }
  if (def.headerKind === "icon" && def.icon && typeof TabGisOmsGrid !== "undefined") {
    const title = def.i18nTitle
      ? uiText(def.i18nTitle, def.defaultLabel || "")
      : def.defaultLabel || "";
    return `<span class="wo-th-ico-wrap" title="${escapeHtml(title)}">${TabGisOmsGrid.iconHtml(
      def.icon
    )}</span>`;
  }
  if (def.i18nLabel) {
    return `<span data-i18n="${escapeHtml(def.i18nLabel)}">${escapeHtml(label)}</span>`;
  }
  return escapeHtml(label);
}

function renderOmsTableHeader() {
  const row = document.getElementById("oms-orders-thead-row");
  if (!row) return;
  rebuildOmsVisibleColumns();
  let stickyLeft = 0;
  row.innerHTML = omsVisibleColumns
    .map((def) => {
      const classes = ["wo-col", `wo-col--${def.id}`];
      if (def.sortKey) classes.push("wo-sortable");
      if (def.headerKind === "icon") classes.push("wo-icon-col", "wo-th-ico");
      if (def.pinned) classes.push("wo-th-sticky");
      const titleAttr = def.i18nTitle
        ? ` data-i18n-title="${escapeHtml(def.i18nTitle)}" title="${escapeHtml(
            uiText(def.i18nTitle, def.defaultLabel || "")
          )}"`
        : "";
      const sortAttr = def.sortKey
        ? ` data-wo-sort="${escapeHtml(def.sortKey)}" tabindex="0"`
        : "";
      const stickyStyle = def.pinned
        ? ` style="left:${stickyLeft}px"`
        : "";
      if (def.pinned) stickyLeft += def.minWidth;
      return `<th class="${classes.join(" ")}" role="columnheader" data-oms-col="${escapeHtml(
        def.id
      )}"${sortAttr}${titleAttr}${stickyStyle}>${omsColHeaderInner(def)}</th>`;
    })
    .join("");
  updateOmsSortHeaderUI();
}

function hideOmsColContextMenu() {
  const menu = document.getElementById("oms-col-ctx");
  if (menu) {
    menu.hidden = true;
    menu.innerHTML = "";
  }
}

function showOmsColContextMenu(colId, clientX, clientY) {
  const menu = document.getElementById("oms-col-ctx");
  if (!menu || typeof TabGisOmsGrid === "undefined") return;
  const def = TabGisOmsGrid.DEF_BY_ID.get(colId);
  if (!def) return;
  const isPinned = !!def.pinned;
  const hiddenSet = new Set(omsGridPrefs.hidden || []);
  const label = def.i18nLabel
    ? uiText(def.i18nLabel, def.defaultLabel || colId)
    : def.i18nTitle
      ? uiText(def.i18nTitle, def.defaultLabel || colId)
      : def.defaultLabel || colId;

  const items = [];
  items.push(
    `<div class="oms-col-ctx__title">${escapeHtml(label)}</div>`
  );
  if (!isPinned) {
    items.push(
      `<button type="button" role="menuitem" data-oms-act="up">${escapeHtml(
        uiText("UI_OP_OMS_COL_MOVE_UP", "Subir prioridade")
      )}</button>`
    );
    items.push(
      `<button type="button" role="menuitem" data-oms-act="down">${escapeHtml(
        uiText("UI_OP_OMS_COL_MOVE_DOWN", "Descer prioridade")
      )}</button>`
    );
    if (hiddenSet.has(colId)) {
      items.push(
        `<button type="button" role="menuitem" data-oms-act="show">${escapeHtml(
          uiText("UI_OP_OMS_COL_SHOW", "Mostrar coluna")
        )}</button>`
      );
    } else {
      items.push(
        `<button type="button" role="menuitem" data-oms-act="hide">${escapeHtml(
          uiText("UI_OP_OMS_COL_HIDE", "Ocultar coluna")
        )}</button>`
      );
    }
  } else {
    items.push(
      `<div class="oms-col-ctx__note">${escapeHtml(
        uiText("UI_OP_OMS_COL_PINNED", "Coluna fixa (sempre visível)")
      )}</div>`
    );
  }
  items.push(`<hr class="oms-col-ctx__sep" />`);
  const flexDefs = TabGisOmsGrid.COLUMN_DEFS.filter((c) => !c.pinned);
  items.push(
    `<div class="oms-col-ctx__subtitle">${escapeHtml(
      uiText("UI_OP_OMS_COL_TOGGLE_LIST", "Visibilidade")
    )}</div>`
  );
  for (const c of flexDefs) {
    const lab = c.i18nLabel
      ? uiText(c.i18nLabel, c.defaultLabel || c.id)
      : uiText(c.i18nTitle || "", c.defaultLabel || c.id);
    const checked = !hiddenSet.has(c.id);
    items.push(
      `<label class="oms-col-ctx__check"><input type="checkbox" data-oms-toggle="${escapeHtml(
        c.id
      )}" ${checked ? "checked" : ""}/> ${escapeHtml(lab)}</label>`
    );
  }
  items.push(
    `<button type="button" role="menuitem" data-oms-act="reset" class="oms-col-ctx__reset">${escapeHtml(
      uiText("UI_OP_OMS_COL_RESET", "Repor padrão")
    )}</button>`
  );

  menu.innerHTML = items.join("");
  menu.hidden = false;
  menu.dataset.omsCol = colId;
  const pad = 8;
  const mw = menu.offsetWidth || 220;
  const mh = menu.offsetHeight || 280;
  let left = clientX;
  let top = clientY;
  if (left + mw > window.innerWidth - pad) left = window.innerWidth - mw - pad;
  if (top + mh > window.innerHeight - pad) top = window.innerHeight - mh - pad;
  menu.style.left = `${Math.max(pad, left)}px`;
  menu.style.top = `${Math.max(pad, top)}px`;
}

function refreshOmsGridLayoutAndRows() {
  renderOmsTableHeader();
  renderOmsOrderRowsToTbody(getOmsSortedRows());
  refreshOmsMarkersForZoom();
}

(function initOmsOrdersTableSort() {
  const thead = document.querySelector("#oms-orders-table thead");
  if (!thead) return;
  thead.addEventListener("click", (e) => {
    if (e.target.closest("#oms-col-ctx")) return;
    const th = e.target.closest("th[data-wo-sort]");
    if (!th || workOrdersListCache.length === 0) return;
    const key = th.getAttribute("data-wo-sort");
    if (!key) return;
    if (omsSortState.key === key) {
      omsSortState.dir = omsSortState.dir === "asc" ? "desc" : "asc";
    } else {
      omsSortState.key = key;
      omsSortState.dir = "asc";
    }
    renderOmsOrderRowsToTbody(getOmsSortedRows());
    updateOmsSortHeaderUI();
    refreshOmsMarkersForZoom();
    const lang = document.getElementById("select-language")?.value || "pt";
    loadTranslations(lang);
  });
  thead.addEventListener("contextmenu", (e) => {
    const th = e.target.closest("th[data-oms-col]");
    if (!th) return;
    e.preventDefault();
    showOmsColContextMenu(th.getAttribute("data-oms-col"), e.clientX, e.clientY);
  });
  thead.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const th = e.target.closest("th[data-wo-sort]");
    if (!th) return;
    e.preventDefault();
    th.click();
  });
})();

(function initOmsColumnContextAndResize() {
  const menu = document.getElementById("oms-col-ctx");
  if (menu) {
    menu.addEventListener("click", (e) => {
      e.stopPropagation();
      const toggle = e.target.closest("[data-oms-toggle]");
      if (toggle && typeof TabGisOmsGrid !== "undefined") {
        const id = toggle.getAttribute("data-oms-toggle");
        const hide = !toggle.checked;
        omsGridPrefs = TabGisOmsGrid.setColumnHidden(omsGridPrefs, id, hide);
        TabGisOmsGrid.savePrefs(omsGridPrefs);
        refreshOmsGridLayoutAndRows();
        showOmsColContextMenu(menu.dataset.omsCol || id, menu.getBoundingClientRect().left, menu.getBoundingClientRect().top);
        return;
      }
      const btn = e.target.closest("[data-oms-act]");
      if (!btn || typeof TabGisOmsGrid === "undefined") return;
      const act = btn.getAttribute("data-oms-act");
      const colId = menu.dataset.omsCol;
      if (act === "reset") {
        omsGridPrefs = TabGisOmsGrid.resetPrefs();
        hideOmsColContextMenu();
        refreshOmsGridLayoutAndRows();
        return;
      }
      if (!colId) return;
      if (act === "up") omsGridPrefs = TabGisOmsGrid.moveColumn(omsGridPrefs, colId, "up");
      if (act === "down") omsGridPrefs = TabGisOmsGrid.moveColumn(omsGridPrefs, colId, "down");
      if (act === "hide") omsGridPrefs = TabGisOmsGrid.setColumnHidden(omsGridPrefs, colId, true);
      if (act === "show") omsGridPrefs = TabGisOmsGrid.setColumnHidden(omsGridPrefs, colId, false);
      TabGisOmsGrid.savePrefs(omsGridPrefs);
      hideOmsColContextMenu();
      refreshOmsGridLayoutAndRows();
    });
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("#oms-col-ctx")) return;
    hideOmsColContextMenu();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hideOmsColContextMenu();
  });
  const scroll = document.querySelector(".oms-orders-table-scroll");
  if (scroll && typeof ResizeObserver !== "undefined") {
    let t = 0;
    const ro = new ResizeObserver(() => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        refreshOmsGridLayoutAndRows();
      }, 80);
    });
    ro.observe(scroll);
  }
  renderOmsTableHeader();
})();

/** Centro da previsão Open-Meteo (capital SP). */
const WEATHER_REF_LAT = -23.55052;
const WEATHER_REF_LNG = -46.633308;

let tabgisWeatherPopupHtml =
  "<p>Carregue a previsão com «Atualizar previsão» para ver o resumo no mapa.</p>";

let rainRadarCache = { urlTemplate: null, fetchedAt: 0 };

async function getRainViewerTileUrlTemplate() {
  const now = Date.now();
  if (rainRadarCache.urlTemplate && now - rainRadarCache.fetchedAt < 300000) {
    return rainRadarCache.urlTemplate;
  }
  const r = await fetch("https://api.rainviewer.com/public/weather-maps.json");
  if (!r.ok) throw new Error("RainViewer API");
  const j = await r.json();
  const past = j.radar && j.radar.past;
  if (!past || !past.length) throw new Error("RainViewer sem frames");
  const last = past[past.length - 1];
  const host = String(j.host || "https://tilecache.rainviewer.com").replace(/\/$/, "");
  const urlTemplate = `${host}${last.path}/256/{z}/{x}/{y}/2/1_1.png`;
  rainRadarCache = { urlTemplate, fetchedAt: now };
  return urlTemplate;
}

function setWeatherMapStatus(msg, show) {
  const el = document.getElementById("weather-map-map-status");
  if (!el) return;
  el.textContent = msg || "";
  el.hidden = !show;
  el.style.color = show ? "var(--danger, #f87171)" : "";
}

async function syncWeatherMapOverlays() {
  const radarCb = document.getElementById("weather-map-show-radar");
  const refCb = document.getElementById("weather-map-show-ref");
  const opacityEl = document.getElementById("weather-map-opacity");
  const wantRadar = !!(radarCb && radarCb.checked);
  const wantRef = !!(refCb && refCb.checked);
  const op = Math.min(
    0.9,
    Math.max(0.12, parseFloat(opacityEl && opacityEl.value !== "" ? opacityEl.value : "0.5"))
  );

  if (!wantRadar && !wantRef) {
    if (map.hasLayer(weatherOverlayGroup)) map.removeLayer(weatherOverlayGroup);
    weatherOverlayGroup.clearLayers();
    setWeatherMapStatus("", false);
    return;
  }

  setWeatherMapStatus("", false);
  weatherOverlayGroup.clearLayers();

  if (wantRef) {
    const circ = L.circle([WEATHER_REF_LAT, WEATHER_REF_LNG], {
      radius: 22000,
      color: "#38bdf8",
      weight: 1,
      fillColor: "#0ea5e9",
      fillOpacity: 0.07,
      pane: "overlayPane",
    });
    circ.bindPopup(
      `<div class="weather-map-popup" style="max-width:280px">${tabgisWeatherPopupHtml}</div>`,
      { maxWidth: 300 }
    );
    weatherOverlayGroup.addLayer(circ);
  }

  if (wantRadar) {
    try {
      const urlTemplate = await getRainViewerTileUrlTemplate();
      const tl = L.tileLayer(urlTemplate, {
        pane: "weatherRadar",
        opacity: op,
        maxZoom: 20,
        maxNativeZoom: 10,
        attribution:
          'Radar <a href="https://www.rainviewer.com/api.html" target="_blank" rel="noopener noreferrer">RainViewer</a>',
      });
      weatherOverlayGroup.addLayer(tl);
    } catch {
      setWeatherMapStatus("Radar RainViewer indisponível (rede ou API).", true);
    }
  }

  if (!map.hasLayer(weatherOverlayGroup)) weatherOverlayGroup.addTo(map);
}

function applyWeatherRadarOpacityOnly() {
  const opacityEl = document.getElementById("weather-map-opacity");
  const op = Math.min(
    0.9,
    Math.max(0.12, parseFloat(opacityEl && opacityEl.value !== "" ? opacityEl.value : "0.5"))
  );
  weatherOverlayGroup.eachLayer((layer) => {
    if (layer instanceof L.TileLayer) layer.setOpacity(op);
  });
}

/**
 * Clima indicativo (São Paulo centro) — Open-Meteo, sem chave API.
 * @see https://open-meteo.com/en/terms
 */
async function loadWeatherOpenMeteo() {
  const statusEl = document.getElementById("weather-panel-status");
  const body = document.getElementById("weather-panel-body");
  if (!body) return;
  const setErr = (msg) => {
    if (statusEl) {
      statusEl.textContent = msg;
      statusEl.hidden = false;
      statusEl.style.color = "var(--danger, #f87171)";
    }
  };
  const clearErr = () => {
    if (statusEl) {
      statusEl.hidden = true;
      statusEl.textContent = "";
      statusEl.style.color = "";
    }
  };
  clearErr();
  body.innerHTML = '<p class="mock-hint">A carregar dados meteorológicos…</p>';
  const q = new URLSearchParams({
    latitude: String(WEATHER_REF_LAT),
    longitude: String(WEATHER_REF_LNG),
  });
  const url = `/api/weather/open-meteo?${q.toString()}`;
  const wmoLabel = (code) => {
    const m = {
      0: "Céu limpo",
      1: "Principalmente limpo",
      2: "Parcialmente nublado",
      3: "Nublado",
      45: "Nevoeiro",
      48: "Nevoeiro com geada",
      51: "Chuvisco leve",
      61: "Chuva fraca",
      63: "Chuva moderada",
      65: "Chuva forte",
      80: "Aguaceiros",
      95: "Trovoada",
      96: "Trovoada com granizo",
    };
    return m[code] != null ? m[code] : `Condição (código WMO ${code})`;
  };
  try {
    const r = await fetch(url);
    if (!r.ok) {
      let detail = String(r.status);
      try {
        const errBody = await r.json();
        if (errBody && errBody.error) detail = `${detail}: ${errBody.error}`;
      } catch {
        /* ignore */
      }
      throw new Error(detail);
    }
    const j = await r.json();
    const c = j.current;
    if (!c) throw new Error("no current");
    const t = c.temperature_2m;
    const ap = c.apparent_temperature;
    const rh = c.relative_humidity_2m;
    const w = c.wind_speed_10m;
    const wd = c.wind_direction_10m;
    const wc = c.weather_code;
    const time = c.time || "";
    body.innerHTML = `
      <div class="weather-card weather-card--wide">
        <div class="weather-card__label">Resumo</div>
        <div class="weather-card__value" style="font-size:1rem;font-weight:500;">${escapeHtml(wmoLabel(wc))}</div>
        <div class="mock-hint" style="margin-top:6px;font-size:11px;">Observação: ${escapeHtml(time)} (America/Sao_Paulo)</div>
      </div>
      <div class="weather-card">
        <div class="weather-card__label">Temperatura</div>
        <div class="weather-card__value">${t != null ? `${Number(t).toFixed(1)} °C` : "—"}</div>
      </div>
      <div class="weather-card">
        <div class="weather-card__label">Sensação</div>
        <div class="weather-card__value">${ap != null ? `${Number(ap).toFixed(1)} °C` : "—"}</div>
      </div>
      <div class="weather-card">
        <div class="weather-card__label">Humidade</div>
        <div class="weather-card__value">${rh != null ? `${rh} %` : "—"}</div>
      </div>
      <div class="weather-card">
        <div class="weather-card__label">Vento</div>
        <div class="weather-card__value">${w != null ? `${Number(w).toFixed(0)} km/h` : "—"}</div>
        <div class="mock-hint" style="margin-top:4px;font-size:11px;">${wd != null ? `Direcção ${wd}°` : ""}</div>
      </div>`;
    tabgisWeatherPopupHtml = `<strong>Referência SP (Open-Meteo)</strong><br/>${escapeHtml(
      wmoLabel(wc)
    )}<br/><small>${escapeHtml(time)}</small><br/>Temp.: ${
      t != null ? `${Number(t).toFixed(1)} °C` : "—"
    } · Hum.: ${rh != null ? `${rh} %` : "—"}<br/>Vento: ${
      w != null ? `${Number(w).toFixed(0)} km/h` : "—"
    }${wd != null ? ` · Dir. ${wd}°` : ""}`;
    void syncWeatherMapOverlays();
  } catch (err) {
    console.error("loadWeatherOpenMeteo", err);
    setErr(
      "Falha ao obter previsão (Open-Meteo). O pedido passa pelo servidor TabGis; verifique saída Internet do contentor API ou tente mais tarde."
    );
    body.innerHTML =
      '<p class="mock-hint">Sem dados. Utilize «Atualizar previsão». Alertas oficiais (tempestade, cheias, descargas): avalie integração futura com CPTEC/INMET ou canais do operador.</p>';
  }
}

document.getElementById("btn-weather-refresh")?.addEventListener("click", () => {
  loadWeatherOpenMeteo();
});

document.getElementById("weather-map-show-radar")?.addEventListener("change", () => {
  void syncWeatherMapOverlays();
});
document.getElementById("weather-map-show-ref")?.addEventListener("change", () => {
  void syncWeatherMapOverlays();
});
document.getElementById("weather-map-opacity")?.addEventListener("input", () => {
  applyWeatherRadarOpacityOnly();
});

// Guias do painel Operação (OMS, MWM, IND, …) — exclusivas: um painel + overlays do mapa
(function initOperacaoTabs() {
  const bar = document.querySelector(".operacao-tab-bar");
  if (!bar) return;

  bar.addEventListener("click", (e) => {
    const tab = e.target.closest(".operacao-tab");
    if (!tab || !bar.contains(tab)) return;
    if (tab.classList.contains("operacao-tab--blocked")) return;

    const id = tab.getAttribute("data-tab");
    if (!id) return;

    activateOperacaoTab(id);

    if (id === "oms") {
      if (omsInnerView === "calls") loadOmsCallsFromApi();
      else {
        loadWorkOrdersFromApi();
        refreshOmsMarkersForZoom();
      }
    }
    if (id === "mwm") {
      loadTeamsFromApi();
      if (mwmRoutesOverlayWanted) {
        Promise.all([loadMwmDemoFieldRoutes(), loadMwmOperationalTeamRoutes()]).then(() => {
          syncOperacaoMapOverlaysForTab("mwm");
        });
      }
    }
    if (id === "dms") void loadDmsLivePanel();
    if (id === "ind") void loadIndLivePanel();
    if (id === "smt") void loadSmtLivePanel();
    if (id === "top") void loadTopologyDomainPanel();
    if (id === "esq") void loadSchematicViewList();
    if (id === "tmp") loadWeatherOpenMeteo();
    if (id === "aud") loadAuditArchiveFromApi();
  });

  // Estado inicial: OMS activo, overlays alinhados (tabs/filtros só após abrir Operação)
  activateOperacaoTab("oms");
  syncOperacaoChromeVisibility();
})();

(function initOperacaoFilterBars() {
  const omsScalar = ["oms-filter-start", "oms-filter-prio-from", "oms-filter-prio-to"];
  const omsMsel = ["oms-filter-org", "oms-filter-base", "oms-filter-status", "oms-filter-type"];
  omsScalar.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("change", () => refreshOmsGridFromFilters());
    el.addEventListener("input", () => refreshOmsGridFromFilters());
  });
  function confirmClearFilters() {
    return window.confirm(
      uiText(
        "UI_OP_FILTER_CLEAR_CONFIRM",
        "Limpar todos os filtros aplicados? Esta acção não pode ser anulada."
      )
    );
  }

  document.getElementById("oms-filter-clear")?.addEventListener("click", () => {
    if (!confirmClearFilters()) return;
    omsScalar.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    omsMsel.forEach((id) => {
      document.getElementById(id)?.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.checked = false;
      });
    });
    populateOmsFilterOptions(workOrdersListCache);
    refreshOmsGridFromFilters();
  });

  const mwmMsel = [
    "mwm-filter-org",
    "mwm-filter-type",
    "mwm-filter-status",
    "mwm-filter-zone",
    "mwm-filter-skill",
  ];
  document.getElementById("mwm-filter-clear")?.addEventListener("click", () => {
    if (!confirmClearFilters()) return;
    mwmMsel.forEach((id) => {
      document.getElementById(id)?.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.checked = false;
      });
    });
    populateMwmFilterOptions(teamsListCache);
    refreshMwmGridFromFilters();
  });

  document.addEventListener("click", () => {
    document.querySelectorAll(".oms-msel__panel").forEach((p) => {
      p.hidden = true;
    });
    document.querySelectorAll(".oms-msel__btn").forEach((b) => {
      b.setAttribute("aria-expanded", "false");
    });
  });

  document.querySelector(".oms-subnav")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-oms-view]");
    if (!btn) return;
    activateOmsInnerView(btn.getAttribute("data-oms-view") || "orders");
  });
})();

document.getElementById("esq-domain-filter")?.addEventListener("change", () => {
  void populateAndSelectSchematicViewByDomain();
});

document.getElementById("esq-view-select")?.addEventListener("change", (e) => {
  const t = e.target;
  if (!(t instanceof HTMLSelectElement)) return;
  const id = parseInt(t.value, 10);
  if (Number.isFinite(id)) {
    void refreshSchematicPanel(id);
  }
});

/** Modo ESQ: ladder | branches | trace (variáveis de estado declaradas junto a activeOperacaoTab). */
function setEsqDisplayMode(mode) {
  if (mode === "ladder" || mode === "branches") {
    esqDisplayMode = mode;
  } else {
    esqDisplayMode = "trace";
  }
  const btnL = document.getElementById("esq-mode-ladder");
  const btnB = document.getElementById("esq-mode-branches");
  const btnT = document.getElementById("esq-mode-trace");
  const fromSel = document.getElementById("esq-from-select");
  const toSel = document.getElementById("esq-to-select");
  const labels = document.querySelectorAll(".esq-trace-label");
  const hint = document.getElementById("esq-trace-hint");
  if (btnL) {
    btnL.classList.toggle("is-active", esqDisplayMode === "ladder");
    btnL.setAttribute("aria-pressed", esqDisplayMode === "ladder" ? "true" : "false");
  }
  if (btnB) {
    btnB.classList.toggle("is-active", esqDisplayMode === "branches");
    btnB.setAttribute("aria-pressed", esqDisplayMode === "branches" ? "true" : "false");
  }
  if (btnT) {
    btnT.classList.toggle("is-active", esqDisplayMode === "trace");
    btnT.setAttribute("aria-pressed", esqDisplayMode === "trace" ? "true" : "false");
  }
  const showTrace = esqDisplayMode === "trace";
  if (fromSel) {
    fromSel.hidden = !showTrace;
    fromSel.disabled = !showTrace;
  }
  if (toSel) {
    toSel.hidden = !showTrace;
    toSel.disabled = !showTrace;
  }
  labels.forEach((el) => {
    el.hidden = !showTrace;
  });
  if (hint) hint.hidden = !showTrace;
}

async function refreshSchematicPanel(viewId) {
  if (esqDisplayMode === "trace") {
    await loadSchematicTraceFromView(viewId);
  } else {
    await loadSchematicViewDetail(viewId);
  }
}

document.getElementById("esq-mode-ladder")?.addEventListener("click", () => {
  setEsqDisplayMode("ladder");
  const id = parseInt(document.getElementById("esq-view-select")?.value || "", 10);
  if (Number.isFinite(id)) void refreshSchematicPanel(id);
});

document.getElementById("esq-mode-branches")?.addEventListener("click", () => {
  setEsqDisplayMode("branches");
  const id = parseInt(document.getElementById("esq-view-select")?.value || "", 10);
  if (Number.isFinite(id)) void refreshSchematicPanel(id);
});

document.getElementById("esq-mode-trace")?.addEventListener("click", () => {
  setEsqDisplayMode("trace");
  const id = parseInt(document.getElementById("esq-view-select")?.value || "", 10);
  if (Number.isFinite(id)) void refreshSchematicPanel(id);
});

document.getElementById("esq-filter-abnormal")?.addEventListener("change", (ev) => {
  esqFilterAbnormalOnly = Boolean(ev.target.checked);
  const root = document.getElementById("esq-schematic-root");
  if (root) {
    root.classList.toggle("esq-schematic-root--filter-abnormal", esqFilterAbnormalOnly);
  }
});

// Arranque: Unifilar (mercado) activo; esconde selects do Caminho de rede
setEsqDisplayMode("ladder");

function onEsqTraceEndpointChange() {
  const fromId = parseInt(document.getElementById("esq-from-select")?.value || "", 10);
  const toId = parseInt(document.getElementById("esq-to-select")?.value || "", 10);
  if (Number.isFinite(fromId) && fromId > 0) esqFromEquipmentId = fromId;
  if (Number.isFinite(toId) && toId > 0) esqToEquipmentId = toId;
  if (
    Number.isFinite(esqFromEquipmentId) &&
    Number.isFinite(esqToEquipmentId) &&
    esqFromEquipmentId > 0 &&
    esqToEquipmentId > 0
  ) {
    void loadSchematicTrace(esqFromEquipmentId, esqToEquipmentId);
  }
}

document.getElementById("esq-from-select")?.addEventListener("change", onEsqTraceEndpointChange);
document.getElementById("esq-to-select")?.addEventListener("change", onEsqTraceEndpointChange);

const ORDER_CATEGORY_I18N = {
  repair: "UI_OP_CAT_REPAIR",
  complaint: "UI_OP_CAT_COMPLAINT",
  task: "UI_OP_CAT_TASK",
  event: "UI_OP_CAT_EVENT",
};

const ORDER_STATUS_I18N = {
  open: "UI_OP_ORDER_OPEN",
  in_progress: "UI_OP_ORDER_PROGRESS",
  scheduled: "UI_OP_ORDER_SCHEDULED",
  planned: "UI_OP_ORDER_PLANNED",
};

const ORDER_TYPE_I18N = {
  repair: "UI_OT_TYPE_REPAIR",
  maintenance: "UI_OT_TYPE_MAINTENANCE",
  inspection: "UI_OT_TYPE_INSPECTION",
  emergency: "UI_OT_TYPE_EMERGENCY",
  restoration: "UI_OT_TYPE_RESTORATION",
  incident: "UI_OT_TYPE_INCIDENT",
};

let selectedWorkOrderId = null;
let lockUserIdCache = null;

function orderCategoryLabel(category) {
  const key = ORDER_CATEGORY_I18N[category];
  return (key && i18nCache[key]) || category || "—";
}

function orderStatusLabel(status) {
  const key = ORDER_STATUS_I18N[status];
  return (key && i18nCache[key]) || status || "—";
}

function orderTypeLabel(orderType) {
  const t = orderType || "";
  const key = ORDER_TYPE_I18N[t];
  return (key && i18nCache[key]) || t || "—";
}

function orderStatusBadgeClass(status) {
  if (status === "open") return "mock-badge mock-badge--warn";
  if (status === "planned") return "mock-badge mock-badge--muted";
  return "mock-badge mock-badge--ok";
}

/** Severidade 0–4 para cor do marcador (prioridade, score, tipo/categoria). */
function workOrderSeverityLevel(r) {
  const ot = String(r.order_type || "").toLowerCase();
  if (ot === "emergency") return 4;
  const cat = String(r.category || "").toLowerCase();
  if (cat.includes("emergency") || cat.includes("critical")) return 4;
  const ps = r.priority_score != null ? Number(r.priority_score) : NaN;
  if (Number.isFinite(ps)) {
    if (ps >= 24000) return 4;
    if (ps >= 16000) return 3;
    if (ps >= 9000) return 2;
    if (ps >= 4000) return 1;
    if (ps > 0) return 1;
  }
  const pn = parsePriorityNumeric(r.priority);
  if (pn != null) {
    if (pn <= 1) return 4;
    if (pn === 2) return 3;
    if (pn === 3) return 2;
    if (pn <= 6) return 1;
    return 0;
  }
  if (ot === "incident") return 3;
  if (ot === "repair" || ot === "restoration") return 2;
  if (ot === "maintenance" || ot === "inspection") return 1;
  return 1;
}

/** Verde (baixa) → vermelho (alta) — ainda usado em agregados/heatmap. */
const WORK_ORDER_SEVERITY_FILLS = ["#22c55e", "#65a30d", "#eab308", "#f97316", "#dc2626"];

function workOrderSeverityFillColor(r) {
  const lv = Math.max(0, Math.min(4, workOrderSeverityLevel(r)));
  return WORK_ORDER_SEVERITY_FILLS[lv];
}

/** Interrupção (clientes afectados / incidente) → vermelho; resto «com energia» → verde. */
function workOrderIsInterruption(r) {
  const n = Number(r?.affected_customers_count);
  if (Number.isFinite(n) && n > 0) return true;
  const ot = String(r?.order_type || "").toLowerCase();
  if (["incident", "emergency", "restoration", "outage"].includes(ot)) return true;
  const cat = String(r?.category || "").toLowerCase();
  if (
    cat.includes("outage") ||
    cat.includes("interrup") ||
    cat.includes("falta") ||
    cat.includes("emergency")
  ) {
    return true;
  }
  return false;
}

function workOrderMapFillColor(r) {
  return workOrderIsInterruption(r) ? "#dc2626" : "#22c55e";
}

/**
 * @param {string} fillCss
 * @param {string} label — rótulo sob o triângulo (OMS: Nº ordem; MWM: código equipa)
 * @param {{ crew?: boolean, occurrence?: boolean, selected?: boolean }} opts
 */
function mapTriangleDivIcon(fillCss, label, opts) {
  const crew = Boolean(opts && opts.crew);
  const occurrence = Boolean(opts && opts.occurrence);
  const selected = Boolean(opts && opts.selected);
  const esc = escapeHtml(String(label ?? "—").slice(0, occurrence ? 16 : 8));
  const triH = crew ? 13 : 19;
  const ringPad = selected && occurrence ? 10 : 0;
  const pinBlock = selected && occurrence ? 28 : 0; // seta 11px + folga acima do anel
  const labelH = 17;
  const w = occurrence
    ? Math.max(40 + ringPad * 2, Math.min(112, esc.length * 7.4 + 16 + ringPad * 2))
    : 36;
  const h = pinBlock + ringPad + triH + labelH;
  // Base do triângulo assenta no ponto geográfico
  const anchorY = pinBlock + ringPad + triH;

  let html;
  if (occurrence) {
    const selCls = selected ? " map-tri-marker--selected" : "";
    const pin =
      selected
        ? '<div class="map-tri-marker__pin" aria-hidden="true"></div>'
        : "";
    html =
      `<div class="map-tri-marker map-tri-marker--occurrence map-tri-marker--point-up${selCls}" style="--map-tri-fill:${fillCss}">` +
      pin +
      `<div class="map-tri-marker__tri-wrap">` +
      `<div class="map-tri-marker__ring" aria-hidden="true"></div>` +
      `<div class="map-tri-marker__tri"></div>` +
      `<span class="map-tri-marker__bang" aria-hidden="true">!</span></div>` +
      `<span class="map-tri-marker__lbl">${esc}</span></div>`;
  } else {
    html =
      `<div class="map-tri-marker${crew ? " map-tri-marker--crew" : ""}" style="--map-tri-fill:${fillCss}">` +
      `<div class="map-tri-marker__tri"></div><span class="map-tri-marker__lbl">${esc}</span></div>`;
  }

  return L.divIcon({
    className: "map-tri-marker-wrap",
    html,
    iconSize: [w, h],
    iconAnchor: [Math.round(w / 2), anchorY],
  });
}

function workOrderTriangleDivIcon(r, selected) {
  const code = r.order_code || `#${r.id}`;
  return mapTriangleDivIcon(workOrderMapFillColor(r), code, {
    occurrence: true,
    selected: Boolean(selected),
  });
}

/** Desloca OS com o mesmo foco para não empilhar o mesmo símbolo. */
function offsetCoincidentWorkOrderLatLng(rows) {
  const groups = new Map();
  rows.forEach((r) => {
    const lat = r.focus_lat != null ? parseFloat(r.focus_lat) : NaN;
    const lng = r.focus_lng != null ? parseFloat(r.focus_lng) : NaN;
    if (Number.isNaN(lat) || Number.isNaN(lng)) return;
    const key = `${lat.toFixed(6)}|${lng.toFixed(6)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  });
  /** @type {Map<string, { lat: number, lng: number }>} */
  const byId = new Map();
  const step = 0.00012; // ~13 m
  groups.forEach((list) => {
    const n = list.length;
    list.forEach((r, i) => {
      const lat0 = parseFloat(r.focus_lat);
      const lng0 = parseFloat(r.focus_lng);
      if (n === 1) {
        byId.set(String(r.id), { lat: lat0, lng: lng0 });
        return;
      }
      const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
      const radius = step * (0.65 + Math.min(n, 6) * 0.15);
      byId.set(String(r.id), {
        lat: lat0 + Math.sin(angle) * radius,
        lng: lng0 + Math.cos(angle) * radius,
      });
    });
  });
  return byId;
}

function highlightOmsOrderRow(orderId) {
  const tbody = document.getElementById("oms-orders-tbody");
  if (!tbody) return;
  const id = orderId != null ? String(orderId) : "";
  tbody.querySelectorAll("tr.order-row-api").forEach((tr) => {
    tr.classList.toggle("is-selected", id !== "" && tr.getAttribute("data-order-id") === id);
  });
}

function selectWorkOrderFocus(orderId, lat, lng, opts) {
  const id = orderId != null ? String(orderId) : "";
  if (id) selectedWorkOrderId = id;
  highlightOmsOrderRow(selectedWorkOrderId);
  const full = selectedWorkOrderId
    ? workOrderRowsById.get(String(selectedWorkOrderId))
    : null;
  if (full) renderOperDetailWorkOrder(full);
  rebuildWorkOrderMarkers(getOmsSortedRows());
  if (opts && opts.focusMap !== false && lat != null && lng != null) {
    focusOperationalMapOnWorkOrder(lat, lng);
  }
}

function rebuildWorkOrderMarkers(rows) {
  workOrderMarkersGroup.clearLayers();
  const selectedId = selectedWorkOrderId != null ? String(selectedWorkOrderId) : "";
  const positions = offsetCoincidentWorkOrderLatLng(rows);
  rows.forEach((r) => {
    const pos = positions.get(String(r.id));
    if (!pos) return;
    const { lat, lng } = pos;
    const code = r.order_code || `#${r.id}`;
    const isSel = selectedId !== "" && String(r.id) === selectedId;
    const m = L.marker([lat, lng], {
      icon: workOrderTriangleDivIcon(r, isSel),
      zIndexOffset: isSel ? 900 : 0,
      opacity: selectedId && !isSel ? 0.55 : 1,
    });
    const energyLbl = workOrderIsInterruption(r)
      ? uiText("UI_OP_MAP_WO_OUTAGE", "Interrupção")
      : uiText("UI_OP_MAP_WO_ENERGIZED", "Com energia");
    m.bindPopup(
      `<strong>${escapeHtml(code)}</strong><br/>${escapeHtml(r.summary || "")}<br/><span class="mock-hint">${escapeHtml(
        energyLbl
      )} · ${escapeHtml(r.team_code || "")}</span>`
    );
    m.on("click", () => {
      selectWorkOrderFocus(r.id, r.focus_lat, r.focus_lng, { focusMap: false });
    });
    m.addTo(workOrderMarkersGroup);
  });
}

function mwmCrewSeverityHue(vehicleType) {
  const v = String(vehicleType || "").toUpperCase();
  if (v === "MOTO") return 18;
  if (v === "CARRINHO") return 198;
  return 152;
}

function mwmCrewTriangleColor(crewCode, vehicleType) {
  const base = mwmCrewSeverityHue(vehicleType);
  const s = String(crewCode || "");
  let salt = 0;
  for (let i = 0; i < s.length; i += 1) salt += s.charCodeAt(i);
  const h = (base + salt % 34) % 360;
  return `hsl(${h} 82% 48%)`;
}

function mwmCrewOccurrenceLabel(crewCode) {
  const s = String(crewCode || "").trim();
  const parts = s.match(/\d+/g);
  if (parts && parts.length) {
    const d = parts[parts.length - 1];
    return d.length > 5 ? d.slice(-5) : d;
  }
  if (s.length <= 5) return s || "—";
  return s.slice(-4);
}

function mwmCrewTriangleDivIcon(r) {
  const fill = mwmCrewTriangleColor(r.crew_code, r.vehicle_type);
  const label = mwmCrewOccurrenceLabel(r.crew_code);
  return mapTriangleDivIcon(fill, label, { crew: true });
}

function mwmDemoRouteColor(vehicleType) {
  const v = String(vehicleType || "").toUpperCase();
  if (v === "MOTO") return "#f97316";
  if (v === "CARRINHO") return "#0ea5e9";
  return "#22c55e";
}

/**
 * @returns {'off' | 'orders' | 'clients' | 'duration' | 'priority'}
 */
function readOmsHeatMetric() {
  const v = (localStorage.getItem(OMS_HEAT_METRIC_STORAGE_KEY) || "off").toLowerCase();
  if (v === "orders" || v === "clients" || v === "duration" || v === "priority" || v === "off") return v;
  return "off";
}

function writeOmsHeatMetric(v) {
  localStorage.setItem(OMS_HEAT_METRIC_STORAGE_KEY, v);
}

/**
 * @param {object} g
 * @param {'orders' | 'clients' | 'duration' | 'priority'} metric
 */
function omsClusterMetricValue(g, metric) {
  if (metric === "clients") return Number(g.customers_sum) || 0;
  if (metric === "duration") return Number(g.duration_hours_sum) || 0;
  if (metric === "priority") return Number(g.priority_score_sum) || 0;
  return Number(g.orders_count) || 0;
}

function removeOmsHeatLayerFromMap() {
  if (omsHeatLayer && map.hasLayer(omsHeatLayer)) {
    map.removeLayer(omsHeatLayer);
  }
  omsHeatLayer = null;
}

/**
 * @param {object[]} rows
 * @param {'orders' | 'clients' | 'duration' | 'priority'} metric
 */
function rebuildOmsHeatLayer(rows, metric) {
  removeOmsHeatLayerFromMap();
  if (typeof L.heatLayer !== "function") return;
  const vals = rows.map((g) => omsClusterMetricValue(g, metric));
  const mx = Math.max(1e-6, ...vals, 1);
  /** @type {[number, number, number][]} */
  const pts = [];
  rows.forEach((g) => {
    const lat = g.center_lat != null ? parseFloat(g.center_lat) : NaN;
    const lng = g.center_lng != null ? parseFloat(g.center_lng) : NaN;
    if (Number.isNaN(lat) || Number.isNaN(lng)) return;
    const v = omsClusterMetricValue(g, metric);
    pts.push([lat, lng, 0.12 + (v / mx) * 0.88]);
  });
  if (!pts.length) return;
  const z = map.getZoom();
  const radius = z <= 10 ? 30 : z <= 12 ? 24 : z <= 14 ? 20 : 16;
  const blur = z <= 10 ? 24 : z <= 12 ? 19 : z <= 14 ? 16 : 13;
  omsHeatLayer = L.heatLayer(pts, {
    radius,
    blur,
    max: 1,
    minOpacity: 0.22,
    gradient: {
      0: "#0c4a6e",
      0.35: "#2563eb",
      0.55: "#22c55e",
      0.72: "#eab308",
      0.88: "#ea580c",
      1: "#b91c1c",
    },
  });
  omsHeatLayer.addTo(map);
}

function omsAggregatePopupHtml(g, title, n) {
  const cs = g.customers_sum != null ? String(g.customers_sum) : "0";
  const dh =
    g.duration_hours_sum != null && Number.isFinite(Number(g.duration_hours_sum))
      ? Number(g.duration_hours_sum).toFixed(1)
      : "0";
  const ps = g.priority_score_sum != null ? String(g.priority_score_sum) : "0";
  return (
    `<strong>${escapeHtml(title)}</strong><br/>` +
    `${n} ${escapeHtml(uiText("UI_OP_AGG_ORDERS_COUNT", "ordens"))}<br/>` +
    `<span class="mock-hint">${escapeHtml(uiText("UI_OP_AGG_POPUP_CLIENTS", "Clientes afectados"))}: ${escapeHtml(cs)} · ` +
    `${escapeHtml(uiText("UI_OP_AGG_POPUP_HOURS", "Horas abertas (soma)"))}: ${escapeHtml(dh)} · ` +
    `${escapeHtml(uiText("UI_OP_AGG_POPUP_PRIORITY", "Score prioridade (soma)"))}: ${escapeHtml(ps)}</span>`
  );
}

function initOmsHeatMapControl() {
  const sel = document.getElementById("oms-heat-metric");
  if (!(sel instanceof HTMLSelectElement)) return;
  const v = readOmsHeatMetric();
  if ([...sel.options].some((o) => o.value === v)) sel.value = v;
  else sel.value = "off";
  sel.addEventListener("change", () => {
    writeOmsHeatMetric(sel.value);
    refreshOmsMarkersForZoom();
  });
}

/**
 * Recarrega marcadores OMS: zoom alto = ordens individuais; até `OMS_ZOOM_AGGREGATE_MAX` = grelha agregada + calor; ≤10 = rótulo município.
 * Só aplica overlays no mapa quando a guia OMS está activa.
 */
async function refreshOmsMarkersForZoom() {
  if (!isOperacaoPanelOpen() || activeOperacaoTab !== "oms") {
    removeOmsHeatLayerFromMap();
    return;
  }
  ensureMapLayerGroup(workOrderMarkersGroup, true);
  ensureMapLayerGroup(omsAggregateMarkersGroup, true);

  const z = map.getZoom();
  /** @type {'municipio' | 'bairro' | 'detail'} */
  let mode = "detail";
  if (z <= OMS_ZOOM_MUNICIPIO_MAX) mode = "municipio";
  else if (z <= OMS_ZOOM_AGGREGATE_MAX) mode = "bairro";

  if (mode === "detail") {
    omsAggregateMarkersGroup.clearLayers();
    removeOmsHeatLayerFromMap();
    omsMapDisplayMode = "detail";
    rebuildWorkOrderMarkers(getOmsSortedRows());
    return;
  }

  omsMapDisplayMode = mode;
  workOrderMarkersGroup.clearLayers();
  omsAggregateMarkersGroup.clearLayers();

  const token = ++omsAggregateFetchToken;
  try {
    const res = await fetch(`/api/oms/work-orders/aggregate?zoom=${encodeURIComponent(String(z))}`, {
      headers: buildSessionHeaders(),
    });
    if (isForbiddenResponse(res)) {
      setOmsStatusMessage("Sem privilégio para OMS (module.oms).", true);
      return;
    }
    if (!res.ok) throw new Error("aggregate bad response");
    const rows = await res.json();
    if (token !== omsAggregateFetchToken) return;

    const heatMetric = readOmsHeatMetric();
    const useHeat = heatMetric !== "off" && typeof L.heatLayer === "function";
    if (useHeat) {
      rebuildOmsHeatLayer(rows, heatMetric);
    } else {
      removeOmsHeatLayerFromMap();
    }

    rows.forEach((g) => {
      const lat = g.center_lat != null ? parseFloat(g.center_lat) : NaN;
      const lng = g.center_lng != null ? parseFloat(g.center_lng) : NaN;
      if (Number.isNaN(lat) || Number.isNaN(lng)) return;
      const n = parseInt(String(g.orders_count), 10) || 0;
      const rad = useHeat ? 11 : Math.min(10 + Math.sqrt(n) * 1.1, 22);
      const hint = g.area_hint != null && String(g.area_hint).trim() !== "" ? String(g.area_hint).trim() : "";
      const muni = g.municipality_name || "";
      const bai = g.neighborhood_name || "";
      const adminTitle = bai && muni ? `${bai} · ${muni}` : muni || bai;
      const title = hint || adminTitle || uiText("UI_OP_AGG_CLUSTER_FALLBACK", "Agrupamento");
      const cm = L.circleMarker([lat, lng], {
        radius: rad,
        color: "#38bdf8",
        weight: useHeat ? 1 : 2,
        fillColor: "#0284c7",
        fillOpacity: useHeat ? 0.16 : 0.78,
        opacity: useHeat ? 0.5 : 1,
      });
      cm.bindPopup(omsAggregatePopupHtml(g, title, n));
      cm.bindTooltip(`${n} — ${escapeHtml(title)}`, { direction: "top" });
      cm.addTo(omsAggregateMarkersGroup);
    });
  } catch (e) {
    if (token === omsAggregateFetchToken) {
      removeOmsHeatLayerFromMap();
      console.error("refreshOmsMarkersForZoom", e);
    }
  }
}

async function loadMwmDemoFieldRoutes() {
  try {
    const res = await fetch("/api/mwm/demo-routes", {
      headers: buildSessionHeaders(),
    });
    if (isForbiddenResponse(res)) {
      setStatus("Sem privilégio para MWM (module.mwm).");
      mwmDemoCrewRoutesGroup.clearLayers();
      return;
    }
    if (!res.ok) throw new Error("demo-routes bad response");
    const routes = await res.json();
    mwmDemoCrewRoutesGroup.clearLayers();
    routes.forEach((r) => {
      const pts = Array.isArray(r.points) ? r.points : [];
      const latlngs = pts
        .map((p) => [parseFloat(p.lat), parseFloat(p.lng)])
        .filter((ll) => ll.every((v) => Number.isFinite(v)));
      if (latlngs.length < 2) return;
      const color = mwmDemoRouteColor(r.vehicle_type);
      const lineOpts = { color, weight: 3, opacity: 0.88 };
      const todayStr = new Date().toISOString().slice(0, 10);
      if (r.route_date && String(r.route_date).slice(0, 10) !== todayStr) lineOpts.dashArray = "6 4";
      const poly = L.polyline(latlngs, lineOpts);
      poly.bindPopup(
        `<strong>${escapeHtml(r.crew_code || "")}</strong> ${escapeHtml(r.vehicle_type || "")}<br/>` +
          `${escapeHtml(r.label || "")}<br/><span class="mock-hint">${escapeHtml(String(r.route_date || "").
            slice(0, 10))}</span>`
      );
      poly.addTo(mwmDemoCrewRoutesGroup);
      const last = latlngs[latlngs.length - 1];
      const mk = L.marker(last, { icon: mwmCrewTriangleDivIcon(r) });
      mk.bindTooltip(`${escapeHtml(r.crew_code || "")} — ${escapeHtml(r.crew_name || "")}`, {
        direction: "top",
      });
      mk.addTo(mwmDemoCrewRoutesGroup);
    });
  } catch (e) {
    console.error("loadMwmDemoFieldRoutes", e);
  }
}

/**
 * Desenha `operations.team_route` (janela 48h) como MultiLineString no mapa.
 * Estilo distinto das rotas demo (traço ciano tracejado).
 */
async function loadMwmOperationalTeamRoutes() {
  try {
    const res = await fetch("/api/mwm/team-routes?hours=48", {
      headers: buildSessionHeaders(),
    });
    if (isForbiddenResponse(res)) {
      mwmOperationalRoutesGroup.clearLayers();
      return;
    }
    if (!res.ok) throw new Error("team-routes bad response");
    const data = await res.json();
    mwmOperationalRoutesGroup.clearLayers();
    const routes = Array.isArray(data.routes) ? data.routes : [];
    routes.forEach((r) => {
      const gj = r.route_geojson;
      if (!gj) return;
      const layer = L.geoJSON(gj, {
        style: {
          color: "#0e7490",
          weight: 3.5,
          opacity: 0.85,
          dashArray: "8 5",
        },
      });
      const km =
        r.length_m_approx != null ? `${(parseFloat(r.length_m_approx) / 1000).toFixed(2)} km` : "—";
      layer.bindPopup(
        `<strong>${escapeHtml(r.team_code || "")}</strong> ${escapeHtml(r.team_name || "")}<br/>` +
          `<span class="mock-hint">${escapeHtml(
            uiText("UI_OP_MWM_ROUTE_OP_POPUP", "Rota operacional (48 h)")
          )} · ${escapeHtml(km)}</span>`
      );
      layer.addTo(mwmOperationalRoutesGroup);
    });
  } catch (e) {
    console.error("loadMwmOperationalTeamRoutes", e);
  }
}

map.on("zoomend", () => {
  refreshOmsMarkersForZoom();
});

/**
 * Activa checkboxes e camadas de bairros + vias (sem validar zoom — usar após `setView` com z adequado).
 */
function enableBairrosEViasNoMapa() {
  const cbBairros = document.getElementById("bairros_alvo_sp");
  const cbVias = document.getElementById("vias_alvo_sp");
  if (cbBairros) cbBairros.checked = true;
  if (cbVias) cbVias.checked = true;
  if (!map.hasLayer(bairrosAlvoLayer)) bairrosAlvoLayer.addTo(map);
  if (!map.hasLayer(viasAlvoLayer)) viasAlvoLayer.addTo(map);
}

/**
 * Centra o mapa com zoom útil para vias (13–MAP_FOCUS_MAX_ZOOM) e garante bairros + vias visíveis.
 * @param {number} lat
 * @param {number} lng
 * @param {number} targetZoom - desejado; será clampeado e alinhado a zoomSnap
 */
function focusMapWithVias(lat, lng, targetZoom) {
  const cfg = getEffectiveLayerZoomCfg();
  const raw = Math.min(
    MAP_FOCUS_MAX_ZOOM,
    Math.max(cfg.viasEnableMin, Number(targetZoom))
  );
  const snap = map.options.zoomSnap > 0 ? map.options.zoomSnap : 1;
  const z = Math.round(raw / snap) * snap;
  map.setView([lat, lng], z);
  enableBairrosEViasNoMapa();
}

/**
 * «Ir para» a partir da ordem: centra o mapa, desliga municípios-alvo e activa bairros + vias.
 */
function focusOperationalMapOnWorkOrder(lat, lng) {
  const latNum = parseFloat(lat);
  const lngNum = parseFloat(lng);
  if (Number.isNaN(latNum) || Number.isNaN(lngNum)) {
    setStatus(uiText("UI_OP_STATUS_ORDER_MAP_NO_COORD", "Esta ordem não tem coordenadas de foco."));
    return;
  }
  focusMapWithVias(latNum, lngNum, MAP_FOCUS_ZOOM_ORDER);
  const cbMuni = document.getElementById("municipios_alvo_sp");
  if (cbMuni) cbMuni.checked = false;
  if (map.hasLayer(municipiosAlvoLayer)) map.removeLayer(municipiosAlvoLayer);
  setStatus(
    uiText(
      "UI_OP_STATUS_ORDER_MAP_FOCUS",
      "Vista operacional: bairros e vias activos; municípios-alvo desligados."
    )
  );
}

function woIconBool(titleTrue, titleFalse, value) {
  const on = !!value;
  const sym = on ? "●" : "○";
  const title = on ? titleTrue : titleFalse;
  const cls = on ? "wo-ico wo-ico--on" : "wo-ico wo-ico--off";
  return `<span class="${cls}" title="${escapeHtml(title)}">${sym}</span>`;
}

function woFlagsCell(r) {
  const tS = uiText("UI_TT_FLAG_SAFETY", "Risco de segurança");
  const tSf = uiText("UI_TT_FLAG_SAFETY_OFF", "Sem indicação de risco de segurança");
  const tC = uiText("UI_TT_FLAG_CRITICAL", "Infra-estrutura crítica");
  const tCf = uiText("UI_TT_FLAG_CRITICAL_OFF", "Fora de perfil de infra crítica");
  return `<span class="wo-flag-group">${woIconBool(tS, tSf, r.flag_safety_risk)}${woIconBool(
    tC,
    tCf,
    r.flag_critical_infra
  )}</span>`;
}

/** Valor numérico na célula (ícone fica no cabeçalho da coluna). */
function woNumericCell(value) {
  if (value == null || value === "" || Number.isNaN(Number(value))) return "—";
  return escapeHtml(String(value));
}

/** Horas desde início (API `hours_open` ou cálculo a partir de start_time / started_at / created_at). */
function workOrderHoursOpen(r) {
  const fromApi = r.hours_open;
  if (fromApi != null && fromApi !== "" && !Number.isNaN(Number(fromApi))) {
    return Math.round(Number(fromApi) * 10) / 10;
  }
  const startIso = r.start_time || r.started_at || r.created_at;
  if (startIso == null || startIso === "") return null;
  const t = Date.parse(String(startIso));
  if (!Number.isFinite(t)) return null;
  return Math.round(((Date.now() - t) / 3600000) * 10) / 10;
}

/** Prioridade tipo P1…P3 → dígito; caso contrário tenta número. */
function parsePriorityNumeric(priority) {
  if (priority == null || priority === "") return null;
  const s = String(priority).trim();
  const m = s.match(/^P\s*(\d+)$/i);
  if (m) return parseInt(m[1], 10);
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function formatStartCompact(iso) {
  if (iso == null) return "—";
  const s = String(iso).replace("T", " ").replace(/\.\d{3}Z?$/, "");
  return s.slice(5, 16).replace(" ", "\u00a0");
}

function orderTypeAbbr(orderType) {
  const t = (orderType || "").toLowerCase();
  if (!t) return "—";
  return t.slice(0, 3).toUpperCase();
}

function orderCategoryAbbr(category) {
  const t = (category || "").toLowerCase();
  if (!t) return "—";
  return t.slice(0, 3).toUpperCase();
}

/** Última actualização (grelha): dd/mm HH:mm */
function formatUpdatedCompact(iso) {
  if (iso == null) return "—";
  const s = String(iso).replace("T", " ").replace(/\.\d{3}Z?$/, "");
  if (s.length < 16) return s.slice(0, 16);
  return `${s.slice(8, 10)}/${s.slice(5, 7)} ${s.slice(11, 16)}`;
}

/** Uma linha de descrição técnica para a grelha. */
function formatDescriptionGridLine(desc, maxLen) {
  const n = maxLen != null ? maxLen : 52;
  if (desc == null || String(desc).trim() === "") return "—";
  const s = String(desc).replace(/\s+/g, " ").trim();
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function woLockCell(r) {
  const lu = r.locked_by_username;
  if (!lu) return "—";
  const short = lu.length > 9 ? `${lu.slice(0, 8)}…` : lu;
  return `<span class="wo-lock" title="${escapeHtml(lu)}"><span class="wo-lock-ic" aria-hidden="true">🔒</span>${escapeHtml(short)}</span>`;
}

async function resolvePocLockUserId() {
  if (lockUserIdCache != null) return lockUserIdCache;
  try {
    const res = await fetch("/api/users");
    if (!res.ok) return null;
    const users = await res.json();
    const activeUsers = users.filter((u) => u.is_active !== false);
    const op = activeUsers.find((u) => u.username === "operador1");
    lockUserIdCache = op ? op.id : activeUsers[0]?.id ?? null;
    return lockUserIdCache;
  } catch {
    return null;
  }
}

function setOmsStatusMessage(msg, isError) {
  const el = document.getElementById("oms-orders-status");
  if (!el) return;
  el.textContent = msg;
  el.hidden = !msg;
  el.style.color = isError ? "var(--danger, #f87171)" : "";
}

function setUsrStatusMessage(msg, isError) {
  const el = document.getElementById("usr-panel-status");
  if (!el) return;
  el.textContent = msg;
  el.hidden = !msg;
  el.style.color = isError ? "var(--danger, #f87171)" : "";
}

let securityGroupCatalog = [];
let securityPrivilegeCatalog = [];
let sessionUserId = null;
let sessionEffectiveAccess = null;

function userStatusLabel(u) {
  if (u && u.is_active === false) return "inactivo";
  const s = String((u && u.status) || "").trim();
  return s || "active";
}

async function loadSecurityCatalog() {
  const [gRes, pRes] = await Promise.all([
    fetch("/api/security/groups"),
    fetch("/api/security/privileges"),
  ]);
  if (!gRes.ok || !pRes.ok) throw new Error("catálogo security indisponível");
  securityGroupCatalog = await gRes.json();
  securityPrivilegeCatalog = await pRes.json();
}

function buildSessionHeaders(base) {
  const out = { ...(base || {}) };
  if (sessionUserId != null) {
    out["X-TabGis-User-Id"] = String(sessionUserId);
  }
  return out;
}

function canPrivilege(code) {
  if (!sessionEffectiveAccess) return true;
  if (sessionEffectiveAccess.is_active === false) return false;
  if (sessionEffectiveAccess.is_admin) return true;
  return (sessionEffectiveAccess.privilege_codes || []).includes(code);
}

function isForbiddenResponse(res) {
  return !!res && res.status === 403;
}

function setSessionUserPill() {
  const pill = document.getElementById("session-user-pill");
  if (!pill) return;
  if (!sessionEffectiveAccess) {
    pill.textContent = "Sem restrições ativas";
    return;
  }
  const g = sessionEffectiveAccess.group_name || sessionEffectiveAccess.group_code || "—";
  const st = sessionEffectiveAccess.is_active ? "ativo" : "inativo";
  pill.textContent = `${sessionEffectiveAccess.username} · ${g} · ${st}`;
}

function applyPrivilegeGuardsToUi() {
  const dmsTab = document.querySelector(".operacao-tab[data-tab='dms']");
  if (dmsTab) {
    const allow = canPrivilege("module.dms");
    dmsTab.disabled = !allow;
    dmsTab.title = allow ? dmsTab.title : "Bloqueado por privilégio: module.dms";
    dmsTab.classList.toggle("operacao-tab--blocked", !allow);
  }
  if (document.querySelector(".operacao-tab.active[data-tab='dms']") && !canPrivilege("module.dms")) {
    activateOperacaoTab("oms");
    loadWorkOrdersFromApi();
  }

  const btnRef = document.getElementById("btn-open-ref-types");
  if (btnRef) {
    const allow = canPrivilege("config.ref_types");
    btnRef.disabled = !allow;
    btnRef.title = allow ? "" : "Bloqueado por privilégio: config.ref_types";
  }

  const btnUsers = document.getElementById("btn-open-users");
  if (btnUsers) {
    btnUsers.disabled = false;
    btnUsers.title = "";
  }

  const btnTranslations = document.getElementById("btn-open-translations");
  if (btnTranslations) {
    const allow = canPrivilege("config.translations");
    btnTranslations.disabled = !allow;
    btnTranslations.title = allow ? "" : "Bloqueado por privilégio: config.translations";
  }

  const btnVisualization = document.getElementById("btn-open-visualization");
  if (btnVisualization) {
    const allow = canPrivilege("config.visualization");
    btnVisualization.disabled = !allow;
    btnVisualization.title = allow ? "" : "Bloqueado por privilégio: config.visualization";
  }
}

async function refreshSessionEffectiveAccess() {
  if (sessionUserId == null) {
    sessionEffectiveAccess = null;
    setSessionUserPill();
    applyPrivilegeGuardsToUi();
    return;
  }
  try {
    const r = await fetch(`/api/security/users/${sessionUserId}/effective-access`);
    if (!r.ok) throw new Error("access");
    sessionEffectiveAccess = await r.json();
  } catch {
    sessionEffectiveAccess = null;
  }
  setSessionUserPill();
  applyPrivilegeGuardsToUi();
}

function populateSecuritySelects() {
  const opts = securityGroupCatalog
    .map((g) => `<option value="${g.id}">${escapeHtml(g.name)} (${escapeHtml(g.code)})</option>`)
    .join("");
  const formSel = document.getElementById("new-user-group");
  if (formSel) {
    formSel.innerHTML = `<option value="">Grupo…</option>${opts}`;
  }
  const editSel = document.getElementById("security-group-select");
  if (editSel) {
    editSel.innerHTML = `<option value="">Selecione grupo…</option>${opts}`;
  }
  const sessionSel = document.getElementById("session-user-select");
  if (sessionSel) {
    const userRows = Array.from(document.querySelectorAll("#users-tbody tr"));
    const seen = new Set();
    const options = userRows
      .map((tr) => {
        const u = tr.getAttribute("data-username");
        const id = tr.getAttribute("data-user-id");
        if (!u || !id || seen.has(id)) return "";
        seen.add(id);
        return `<option value="${id}">${escapeHtml(u)}</option>`;
      })
      .join("");
    const current = sessionSel.value;
    sessionSel.innerHTML = `<option value="">Sem utilizador simulado</option>${options}`;
    if (current && seen.has(current)) sessionSel.value = current;
  }
}

function renderGroupPrivilegeEditor(groupId) {
  const root = document.getElementById("security-privileges-grid");
  const btnSave = document.getElementById("btn-security-group-save");
  if (btnSave) {
    btnSave.disabled = !canPrivilege("config.users");
  }
  if (!root) return;
  const gid = Number(groupId);
  const group = securityGroupCatalog.find((g) => Number(g.id) === gid);
  if (!group) {
    root.innerHTML = `<p class="mock-hint">Selecione um grupo para editar privilégios.</p>`;
    return;
  }
  const enabled = new Set((group.privileges || []).map((p) => p.code));
  const rows = securityPrivilegeCatalog
    .map((p) => {
      const on = enabled.has(p.code);
      const lock = group.is_admin ? "disabled" : "";
      return `<label class="wo-sheet-check" style="display:flex;align-items:center;gap:8px;padding:4px 6px;">
        <input type="checkbox" class="security-priv-cb" data-code="${escapeHtml(p.code)}" ${on ? "checked" : ""} ${lock}/>
        <span><code>${escapeHtml(p.code)}</code> — ${escapeHtml(p.label_pt || p.label_en || p.code)}</span>
      </label>`;
    })
    .join("");
  root.innerHTML = `
    <div class="mock-hint" style="margin-bottom:8px;">Grupo: <strong>${escapeHtml(group.name)}</strong>${group.is_admin ? " (ADMIN: todos os privilégios)" : ""}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;">${rows}</div>
  `;
}

function omsSortScalar(r, key) {
  switch (key) {
    case "code":
      return (r.order_code || "").toLowerCase();
    case "start":
      return Date.parse(String(r.start_time || r.created_at || "")) || 0;
    case "hours":
      return workOrderHoursOpen(r) ?? 0;
    case "type":
      return (r.order_type || "").toLowerCase();
    case "category":
      return (r.category || "").toLowerCase();
    case "feeder":
      return (r.feeder_code || "").toLowerCase();
    case "updated":
      return Date.parse(String(r.updated_at || "")) || 0;
    case "lock":
      return (r.locked_by_username || "").toLowerCase();
    case "descr":
      return (r.description || "").toLowerCase();
    case "org":
      return (r.organization_label || "").toLowerCase();
    case "loc":
      return [r.municipality_name, r.neighborhood_name].filter(Boolean).join(" ").toLowerCase();
    case "equip":
      return (r.equipment_code || "").toLowerCase();
    case "affected":
      return Number(r.affected_customers_count) || 0;
    case "complaints":
      return Number(r.complaints_linked_count) || 0;
    case "flags":
      return (!!r.flag_safety_risk ? 4 : 0) + (!!r.flag_critical_infra ? 2 : 0);
    case "priority": {
      const n = parsePriorityNumeric(r.priority);
      return n == null ? -1e9 : n;
    }
    case "pos": {
      const n = Number(r.priority_score);
      return Number.isFinite(n) ? n : -1e9;
    }
    case "cb_hum":
      return r.flag_customer_callback ? 1 : 0;
    case "cb_auto":
      return r.callback_auto ? 1 : 0;
    case "team":
      return (r.team_code || "").toLowerCase();
    case "owner":
      return (r.owner_username || "").toLowerCase();
    case "status":
      return (r.status || "").toLowerCase();
    case "summary":
      return (r.summary || "").toLowerCase();
    default:
      return "";
  }
}

function compareOmsRows(a, b, key, dir) {
  const mul = dir === "desc" ? -1 : 1;
  const va = omsSortScalar(a, key);
  const vb = omsSortScalar(b, key);
  if (typeof va === "number" && typeof vb === "number") {
    if (va !== vb) return mul * (va < vb ? -1 : 1);
  } else {
    const c = String(va).localeCompare(String(vb), "pt", { numeric: true, sensitivity: "base" });
    if (c !== 0) return mul * c;
  }
  return Number(a.id) - Number(b.id);
}

function sortWorkOrdersForDisplay(rows, key, dir) {
  if (!key || !rows.length) return rows;
  return [...rows].sort((a, b) => compareOmsRows(a, b, key, dir));
}

/** Tabs topbar + barras de filtro por ecrã (só OMS/MWM por agora). */
function syncOperacaoChromeVisibility() {
  const open = isOperacaoPanelOpen();
  const tabBar = document.getElementById("operacao-tab-bar");
  if (tabBar) tabBar.hidden = !open;

  const omsBar = document.getElementById("oms-filter-bar");
  const mwmBar = document.getElementById("mwm-filter-bar");
  if (omsBar) omsBar.hidden = !(open && activeOperacaoTab === "oms" && omsInnerView === "orders");
  if (mwmBar) mwmBar.hidden = !(open && activeOperacaoTab === "mwm");
}

/** @deprecated use syncOperacaoChromeVisibility */
function syncOmsFilterBarVisibility() {
  syncOperacaoChromeVisibility();
}

function activateOmsInnerView(view) {
  omsInnerView = view === "calls" ? "calls" : "orders";
  document.querySelectorAll(".oms-subnav__btn").forEach((btn) => {
    const on = btn.getAttribute("data-oms-view") === omsInnerView;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-selected", on ? "true" : "false");
  });
  const orders = document.getElementById("oms-view-orders");
  const calls = document.getElementById("oms-view-calls");
  if (orders) orders.hidden = omsInnerView !== "orders";
  if (calls) calls.hidden = omsInnerView !== "calls";
  syncOperacaoChromeVisibility();
  if (omsInnerView === "calls") loadOmsCallsFromApi();
  else {
    if (workOrdersListCache.length) refreshOmsGridFromFilters();
    else loadWorkOrdersFromApi();
    refreshOmsMarkersForZoom();
  }
}

function readMultiSelectValues(rootId) {
  const root = document.getElementById(rootId);
  if (!root) return [];
  return [...root.querySelectorAll('input[type="checkbox"]:checked')].map((el) => el.value);
}

function multiSelectAllows(selected, value) {
  if (!selected || !selected.length) return true;
  return selected.includes(String(value ?? ""));
}

function buildMultiSelect(rootId, values, labelFn, onChange) {
  const root = document.getElementById(rootId);
  if (!root) return;
  const prev = new Set(readMultiSelectValues(rootId));
  const kept = [...prev].filter((v) => values.map(String).includes(String(v)));
  const nSel = kept.length;
  let btnText = "—";
  if (nSel === 1) {
    btnText = labelFn ? labelFn(kept[0]) : kept[0];
  } else if (nSel > 1) {
    btnText = uiText("UI_OP_FILTER_N_SELECTED", "{n} sel.").replace("{n}", String(nSel));
  }

  root.innerHTML = `
    <button type="button" class="oms-msel__btn oms-filter__ctrl" aria-haspopup="listbox" aria-expanded="false">${escapeHtml(
      String(btnText)
    )}</button>
    <div class="oms-msel__panel" hidden role="listbox" aria-multiselectable="true">
      ${values
        .map((v) => {
          const lab = labelFn ? labelFn(v) : v;
          const checked = prev.has(String(v)) ? "checked" : "";
          return `<label class="oms-msel__opt"><input type="checkbox" value="${escapeHtml(
            String(v)
          )}" ${checked}/> <span>${escapeHtml(String(lab))}</span></label>`;
        })
        .join("")}
      ${
        values.length
          ? ""
          : `<div class="oms-msel__empty">${escapeHtml(
              uiText("UI_OP_FILTER_EMPTY", "Sem valores")
            )}</div>`
      }
    </div>`;

  const btn = root.querySelector(".oms-msel__btn");
  const panel = root.querySelector(".oms-msel__panel");
  btn?.addEventListener("click", (e) => {
    e.stopPropagation();
    document.querySelectorAll(".oms-msel__panel").forEach((p) => {
      if (p !== panel) p.hidden = true;
    });
    if (panel) {
      panel.hidden = !panel.hidden;
      btn.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
    }
  });
  panel?.addEventListener("change", () => {
    const wasOpen = panel && !panel.hidden;
    buildMultiSelect(rootId, values, labelFn, onChange);
    if (wasOpen) {
      const newPanel = document.getElementById(rootId)?.querySelector(".oms-msel__panel");
      const newBtn = document.getElementById(rootId)?.querySelector(".oms-msel__btn");
      if (newPanel) newPanel.hidden = false;
      if (newBtn) newBtn.setAttribute("aria-expanded", "true");
    }
    if (typeof onChange === "function") onChange();
  });
  panel?.addEventListener("click", (e) => e.stopPropagation());
}

function readOmsFilterState() {
  const start = document.getElementById("oms-filter-start")?.value || "";
  const pFromRaw = document.getElementById("oms-filter-prio-from")?.value;
  const pToRaw = document.getElementById("oms-filter-prio-to")?.value;
  const pFrom = pFromRaw !== "" && pFromRaw != null ? Number(pFromRaw) : null;
  const pTo = pToRaw !== "" && pToRaw != null ? Number(pToRaw) : null;
  return {
    orgs: readMultiSelectValues("oms-filter-org"),
    bases: readMultiSelectValues("oms-filter-base"),
    statuses: readMultiSelectValues("oms-filter-status"),
    types: readMultiSelectValues("oms-filter-type"),
    start,
    prioFrom: Number.isFinite(pFrom) ? pFrom : null,
    prioTo: Number.isFinite(pTo) ? pTo : null,
  };
}

function workOrderPassesOmsFilters(r, f) {
  if (!f) return true;
  if (!multiSelectAllows(f.orgs, r.organization_label)) return false;
  if (!multiSelectAllows(f.bases, r.municipality_name)) return false;
  if (!multiSelectAllows(f.statuses, r.status)) return false;
  if (!multiSelectAllows(f.types, r.order_type)) return false;
  if (f.start) {
    const iso = r.start_time || r.started_at || r.created_at;
    if (!iso) return false;
    const day = String(iso).slice(0, 10);
    if (day < f.start) return false;
  }
  const pn = parsePriorityNumeric(r.priority);
  if (f.prioFrom != null) {
    if (pn == null || pn < f.prioFrom) return false;
  }
  if (f.prioTo != null) {
    if (pn == null || pn > f.prioTo) return false;
  }
  return true;
}

function filterWorkOrdersForDisplay(rows) {
  const f = readOmsFilterState();
  return rows.filter((r) => workOrderPassesOmsFilters(r, f));
}

function uniqSorted(rows, key) {
  return [
    ...new Set(rows.map((r) => r[key]).filter((v) => v != null && String(v).trim() !== "")),
  ].sort((a, b) => String(a).localeCompare(String(b), "pt"));
}

function populateOmsFilterOptions(rows) {
  buildMultiSelect(
    "oms-filter-org",
    uniqSorted(rows, "organization_label"),
    null,
    refreshOmsGridFromFilters
  );
  buildMultiSelect(
    "oms-filter-base",
    uniqSorted(rows, "municipality_name"),
    null,
    refreshOmsGridFromFilters
  );
  buildMultiSelect(
    "oms-filter-status",
    uniqSorted(rows, "status"),
    (v) => orderStatusLabel(v),
    refreshOmsGridFromFilters
  );
  buildMultiSelect(
    "oms-filter-type",
    uniqSorted(rows, "order_type"),
    (v) => orderTypeLabel(v),
    refreshOmsGridFromFilters
  );
}

function refreshOmsGridFromFilters() {
  const filtered = getOmsSortedRows();
  renderOmsOrderRowsToTbody(filtered);
  updateOmsSortHeaderUI();
  refreshOmsMarkersForZoom();
  const total = workOrdersListCache.length;
  const n = filtered.length;
  if (total && n < total) {
    setOmsStatusMessage(
      uiText("UI_OP_FILTER_COUNT", `${n} de ${total} ordens`).replace("{n}", String(n)).replace(
        "{total}",
        String(total)
      ),
      false
    );
  } else {
    setOmsStatusMessage(total ? "" : i18nCache.UI_OP_NO_ORDERS || "Sem ordens na base.", false);
  }
}

function getOmsSortedRows() {
  const filtered = filterWorkOrdersForDisplay(workOrdersListCache);
  return sortWorkOrdersForDisplay(filtered, omsSortState.key, omsSortState.dir);
}

function updateOmsSortHeaderUI() {
  const thead = document.querySelector("#oms-orders-table thead");
  if (!thead) return;
  thead.querySelectorAll("th[data-wo-sort]").forEach((th) => {
    th.classList.remove("wo-sortable--asc", "wo-sortable--desc");
    th.removeAttribute("aria-sort");
  });
  if (!omsSortState.key) return;
  const th = thead.querySelector(`th[data-wo-sort="${omsSortState.key}"]`);
  if (!th) return;
  const asc = omsSortState.dir === "asc";
  th.classList.add(asc ? "wo-sortable--asc" : "wo-sortable--desc");
  th.setAttribute("aria-sort", asc ? "ascending" : "descending");
}

function woCallbackCell(active, kind) {
  const on = !!active;
  const icon =
    typeof TabGisOmsGrid !== "undefined"
      ? TabGisOmsGrid.iconHtml(kind === "auto" ? "phone_auto" : "operator")
      : "";
  const title =
    kind === "auto"
      ? on
        ? uiText("UI_TT_CALLBACK_AUTO", "Callback automático activo")
        : uiText("UI_TT_CALLBACK_AUTO_OFF", "Sem callback automático")
      : on
        ? uiText("UI_TT_CALLBACK_HUM", "Callback humano (telefonista)")
        : uiText("UI_TT_CALLBACK_HUM_OFF", "Sem callback humano");
  const cls = on ? "wo-cb wo-cb--on" : "wo-cb wo-cb--off";
  return `<span class="${cls}" title="${escapeHtml(title)}">${icon}</span>`;
}

function buildWorkOrderCellHtml(colId, r, ctx) {
  switch (colId) {
    case "map":
      return ctx.mapBtn;
    case "code":
      return `<td class="wo-sticky-code wo-col--code">${escapeHtml(r.order_code)}</td>`;
    case "start":
      return `<td class="wo-start">${escapeHtml(
        formatStartCompact(r.start_time || r.created_at)
      )}</td>`;
    case "hours":
      return `<td class="wo-num-cell" title="${escapeHtml(ctx.hoursTitle)}">${woNumericCell(
        workOrderHoursOpen(r)
      )}</td>`;
    case "status":
      return `<td data-col="status"></td>`;
    case "category":
      return `<td><abbr title="${escapeHtml(ctx.catTitle)}: ${escapeHtml(
        orderCategoryLabel(r.category)
      )}">${escapeHtml(orderCategoryAbbr(r.category))}</abbr></td>`;
    case "type":
      return `<td><abbr title="${escapeHtml(orderTypeLabel(r.order_type))}">${escapeHtml(
        orderTypeAbbr(r.order_type)
      )}</abbr></td>`;
    case "org":
      return `<td class="wo-ellipsis" title="${escapeHtml(r.organization_label || "")}">${escapeHtml(
        r.organization_label || "—"
      )}</td>`;
    case "loc":
      return `<td class="wo-ellipsis" title="${escapeHtml(ctx.loc)}">${escapeHtml(ctx.loc)}</td>`;
    case "equip":
      return `<td class="wo-ellipsis">${escapeHtml(r.equipment_code || "—")}</td>`;
    case "feeder":
      return `<td class="wo-ellipsis" title="${escapeHtml(r.feeder_code || "")}">${escapeHtml(
        r.feeder_code || "—"
      )}</td>`;
    case "affected":
      return `<td class="wo-num-cell" title="${escapeHtml(ctx.affTitle)}">${woNumericCell(
        r.affected_customers_count
      )}</td>`;
    case "complaints":
      return `<td class="wo-num-cell" title="${escapeHtml(ctx.compTitle)}">${woNumericCell(
        r.complaints_linked_count
      )}</td>`;
    case "flags":
      return `<td class="wo-icon-cell">${woFlagsCell(r)}</td>`;
    case "priority":
      return `<td class="wo-num-cell" title="${escapeHtml(
        uiText("UI_TT_PRIORITY_LETTER", "Prioridade operacional (P1…)")
      )}">${escapeHtml(ctx.priDisp)}</td>`;
    case "pos":
      return `<td class="wo-num-cell" title="${escapeHtml(
        uiText("UI_TT_POS_SCORE", "POS / peso numérico para triagem")
      )}">${escapeHtml(ctx.posRaw)}</td>`;
    case "cb_hum":
      return `<td class="wo-icon-cell">${woCallbackCell(r.flag_customer_callback, "hum")}</td>`;
    case "cb_auto":
      return `<td class="wo-icon-cell">${woCallbackCell(r.callback_auto, "auto")}</td>`;
    case "team":
      return `<td class="wo-ellipsis" title="${escapeHtml(ctx.teamTitle)}">${escapeHtml(
        r.team_code || "—"
      )}</td>`;
    case "owner":
      return `<td class="wo-ellipsis">${escapeHtml(r.owner_username || "—")}</td>`;
    case "updated":
      return `<td class="wo-start wo-muted" title="${escapeHtml(ctx.updTitle)}">${escapeHtml(
        formatUpdatedCompact(r.updated_at)
      )}</td>`;
    case "lock":
      return `<td class="wo-lock-cell wo-ellipsis" title="${escapeHtml(ctx.lockTitle)}">${woLockCell(
        r
      )}</td>`;
    case "descr":
      return `<td class="wo-desc-cell wo-ellipsis" title="${escapeHtml(ctx.descTitle)}">${escapeHtml(
        ctx.descLine
      )}</td>`;
    case "summary":
      return `<td class="wo-summary-cell">${escapeHtml(r.summary || "—")}</td>`;
    case "sheet":
      return `<td><button type="button" class="mock-btn-open-order" data-i18n="UI_OP_OPEN_DETAIL">${
        i18nCache.UI_OP_OPEN_DETAIL || "Folha"
      }</button></td>`;
    default:
      return "<td>—</td>";
  }
}

function buildWorkOrderTr(r) {
  const tr = document.createElement("tr");
  tr.className = "order-row-api";
  tr.setAttribute("data-order-id", String(r.id));
  tr.setAttribute("data-priority", r.priority != null ? String(r.priority) : "—");
  tr.setAttribute(
    "data-created",
    r.created_at ? String(r.created_at).replace("T", " ").slice(0, 16) : "—"
  );
  tr.setAttribute("data-team", r.team_code ? `${r.team_code} — ${r.team_name || ""}`.trim() : "—");
  tr.setAttribute("data-owner", r.owner_username || "—");
  tr.setAttribute("data-locked", r.locked_by_username || "—");
  tr.setAttribute("role", "button");
  tr.tabIndex = 0;
  const statusSpan = document.createElement("span");
  statusSpan.className = orderStatusBadgeClass(r.status);
  statusSpan.textContent = orderStatusLabel(r.status);
  const lat = r.focus_lat != null ? parseFloat(r.focus_lat) : NaN;
  const lng = r.focus_lng != null ? parseFloat(r.focus_lng) : NaN;
  const hasPos = !Number.isNaN(lat) && !Number.isNaN(lng);
  const mapLabel = uiText("UI_OP_COL_MAP_SHORT", "Mapa");
  const mapBtnInner = hasPos
    ? `<button type="button" class="mock-btn-ir mock-btn-wo-map" data-lat="${lat}" data-lng="${lng}" title="${escapeHtml(
        uiText("UI_OP_GO_MAP_ORDER", "Ir para o mapa (bairros e vias)")
      )}">${escapeHtml(mapLabel)}</button>`
    : `<span class="mock-hint">—</span>`;
  const mun = r.municipality_name || "—";
  const bai = r.neighborhood_name || "—";
  const loc = mun === "—" && bai === "—" ? "—" : `${mun} · ${bai}`;
  const priNum = parsePriorityNumeric(r.priority);
  const ctx = {
    mapBtn: `<td class="wo-col--map wo-th-sticky-cell">${mapBtnInner}</td>`,
    affTitle: uiText("UI_TT_AFFECTED", "Número de clientes afectados (decisório)"),
    compTitle: uiText("UI_TT_COMPLAINTS", "Reclamações / chamadas ligadas a esta ordem"),
    hoursTitle: uiText("UI_TT_HOURS_OPEN", "Tempo em curso (horas desde o início)"),
    catTitle: uiText("UI_TT_CATEGORY_GRID", "Categoria operacional (reclamação, reparo, …)"),
    updTitle: uiText("UI_TT_GRID_UPDATED", "Última actualização do registo"),
    lockTitle: uiText("UI_TT_GRID_LOCK", "Bloqueio de edição (outro utilizador)"),
    descTitle: uiText("UI_TT_GRID_DESC", "Descrição técnica (primeira linha)"),
    loc,
    priDisp: priNum != null ? String(priNum) : "—",
    posRaw:
      r.priority_score != null && !Number.isNaN(Number(r.priority_score))
        ? String(r.priority_score)
        : "—",
    descLine: formatDescriptionGridLine(r.description, 48),
    teamTitle: [r.team_code, r.team_name].filter(Boolean).join(" — ") || "",
  };

  if (!omsVisibleColumns.length) rebuildOmsVisibleColumns();
  let stickyLeft = 0;
  const parts = [];
  for (const col of omsVisibleColumns) {
    let html = buildWorkOrderCellHtml(col.id, r, ctx);
    if (col.pinned && html.startsWith("<td")) {
      const style = `left:${stickyLeft}px`;
      html = html.replace("<td ", `<td style="${style}" `);
      stickyLeft += col.minWidth;
    }
    parts.push(html);
  }
  tr.innerHTML = parts.join("");
  const statusTd = tr.querySelector('td[data-col="status"]');
  if (statusTd) statusTd.appendChild(statusSpan);
  return tr;
}

function renderOmsOrderRowsToTbody(rows) {
  const tbody = document.getElementById("oms-orders-tbody");
  if (!tbody) return;
  if (!omsVisibleColumns.length) renderOmsTableHeader();
  tbody.innerHTML = "";
  rows.forEach((r) => tbody.appendChild(buildWorkOrderTr(r)));
  highlightOmsOrderRow(selectedWorkOrderId);
}

async function loadWorkOrdersFromApi() {
  const tbody = document.getElementById("oms-orders-tbody");
  if (!tbody) return;
  setOmsStatusMessage(i18nCache.UI_OP_STATUS_LOADING_ORDERS || "A carregar ordens…", false);
  try {
    const res = await fetch("/api/work-orders", {
      headers: buildSessionHeaders(),
    });
    if (isForbiddenResponse(res)) throw new Error("forbidden_oms");
    if (!res.ok) throw new Error("bad response");
    const rows = await res.json();
    workOrdersListCache = rows;
    workOrderRowsById = new Map(rows.map((r) => [String(r.id), r]));
    populateOmsFilterOptions(rows);
    syncOperacaoChromeVisibility();
    refreshOmsGridFromFilters();
    const lang = document.getElementById("select-language")?.value || "pt";
    loadTranslations(lang);
  } catch (e) {
    workOrdersListCache = [];
    workOrderRowsById = new Map();
    tbody.innerHTML = "";
    updateOmsSortHeaderUI();
    refreshOmsMarkersForZoom();
    setOmsStatusMessage(
      e && e.message === "forbidden_oms"
        ? "Sem privilégio para OMS (module.oms)."
        : "Falha ao carregar ordens. Verifique o serviço API e a base de dados (ver docs/mds/DEPLOY.md).",
      true
    );
  }
}

function setOmsCallsStatusMessage(msg, isError) {
  const el = document.getElementById("oms-calls-status");
  if (!el) return;
  if (!msg) {
    el.hidden = true;
    el.textContent = "";
    el.classList.remove("mock-hint--error");
    return;
  }
  el.hidden = false;
  el.textContent = msg;
  el.classList.toggle("mock-hint--error", !!isError);
}

let omsCallsListCache = [];

function renderOmsCallsRows(rows) {
  const tbody = document.getElementById("oms-calls-tbody");
  if (!tbody) return;
  tbody.innerHTML = "";
  rows.forEach((c) => {
    const tr = document.createElement("tr");
    tr.className = "oms-call-row";
    tr.dataset.workOrderId = c.work_order_id != null ? String(c.work_order_id) : "";
    const mapBtn =
      c.focus_lat != null && c.focus_lng != null
        ? `<button type="button" class="mock-btn-ir oms-call-go-map" data-lat="${c.focus_lat}" data-lng="${c.focus_lng}" data-wo="${escapeHtml(
            String(c.work_order_id || "")
          )}">${escapeHtml(uiText("UI_OP_GO_MAP", "Ir para"))}</button>`
        : "—";
    const openBtn = c.work_order_id
      ? `<button type="button" class="mock-btn-open-order oms-call-open-wo" data-wo="${escapeHtml(
          String(c.work_order_id)
        )}">${escapeHtml(uiText("UI_OP_OPEN_DETAIL", "Folha"))}</button>`
      : "";
    tr.innerHTML = `
      <td>${escapeHtml(c.complaint_ref || "—")}</td>
      <td>${escapeHtml(c.order_code || "—")}</td>
      <td>${escapeHtml(c.channel || "—")}</td>
      <td class="wo-ellipsis" title="${escapeHtml(
        [c.caller_name, c.contact_phone].filter(Boolean).join(" · ")
      )}">${escapeHtml(c.caller_name || "—")}</td>
      <td>${escapeHtml(c.status || "—")}</td>
      <td class="wo-ellipsis" title="${escapeHtml(c.summary || "")}">${escapeHtml(
        c.summary || "—"
      )}</td>
      <td class="wo-start">${escapeHtml(formatTs(c.received_at))}</td>
      <td class="oms-call-actions">${mapBtn} ${openBtn}</td>`;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll(".oms-call-go-map").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const lat = parseFloat(btn.getAttribute("data-lat"));
      const lng = parseFloat(btn.getAttribute("data-lng"));
      const wo = btn.getAttribute("data-wo");
      if (Number.isFinite(lat) && Number.isFinite(lng) && map) {
        map.setView([lat, lng], Math.max(map.getZoom(), 16));
      }
      if (wo) {
        selectedWorkOrderId = String(wo);
        const full = workOrderRowsById.get(String(wo));
        if (full) renderOperDetailWorkOrder(full);
        highlightOmsOrderRow(selectedWorkOrderId);
        refreshOmsMarkersForZoom();
      }
    });
  });
  tbody.querySelectorAll(".oms-call-open-wo").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const wo = btn.getAttribute("data-wo");
      if (wo) void openOrderSheetModal(wo);
    });
  });
}

async function loadOmsCallsFromApi() {
  const tbody = document.getElementById("oms-calls-tbody");
  if (!tbody) return;
  setOmsCallsStatusMessage(
    uiText("UI_OP_OMS_CALLS_LOADING", "A carregar chamadas…"),
    false
  );
  try {
    const res = await fetch("/api/oms/calls", { headers: buildSessionHeaders() });
    if (isForbiddenResponse(res)) throw new Error("forbidden_oms");
    if (!res.ok) throw new Error("bad response");
    const data = await res.json();
    omsCallsListCache = Array.isArray(data.calls) ? data.calls : Array.isArray(data) ? data : [];
    renderOmsCallsRows(omsCallsListCache);
    const n = omsCallsListCache.length;
    setOmsCallsStatusMessage(
      n
        ? uiText("UI_OP_OMS_CALLS_COUNT", "{n} chamada(s)")
            .replace("{n}", String(n))
        : uiText("UI_OP_OMS_CALLS_EMPTY", "Sem chamadas/reclamações registadas."),
      false
    );
    const lang = document.getElementById("select-language")?.value || "pt";
    loadTranslations(lang);
  } catch (e) {
    omsCallsListCache = [];
    tbody.innerHTML = "";
    setOmsCallsStatusMessage(
      e && e.message === "forbidden_oms"
        ? "Sem privilégio para OMS (module.oms)."
        : uiText("UI_OP_OMS_CALLS_FAIL", "Falha ao carregar chamadas."),
      true
    );
  }
}

function formatTs(iso) {
  if (iso == null) return "—";
  return String(iso).replace("T", " ").replace(/\.\d{3}Z?$/, "").slice(0, 16);
}

function teamStatusBadgeClass(status) {
  const s = (status || "").toLowerCase();
  if (s === "active") return "mock-badge mock-badge--ok";
  if (s === "standby") return "mock-badge mock-badge--warn";
  return "mock-badge mock-badge--muted";
}

function teamStatusLabel(status) {
  const s = (status || "").toLowerCase();
  if (s === "active") return i18nCache.UI_OP_STATUS_ACTIVE || "Activa";
  if (s === "standby") return i18nCache.UI_OP_STATUS_STANDBY || "Stand-by";
  return status || "—";
}

function setTeamsStatusMessage(msg, isError) {
  const el = document.getElementById("teams-panel-status");
  if (!el) return;
  el.textContent = msg;
  el.hidden = !msg;
  el.style.color = isError ? "var(--danger, #f87171)" : "";
}

function setAuditStatusMessage(msg, isError) {
  const el = document.getElementById("audit-panel-status");
  if (!el) return;
  el.textContent = msg;
  el.hidden = !msg;
  el.style.color = isError ? "var(--danger, #f87171)" : "";
}

function setEsqStatusMessage(msg, isError) {
  const el = document.getElementById("esq-panel-status");
  if (!el) return;
  el.textContent = msg;
  el.hidden = !msg;
  el.style.color = isError ? "var(--danger, #f87171)" : "";
}

function formatSchematicPowerKw(n) {
  if (n == null) return "—";
  const x = Number(n);
  if (Number.isNaN(x)) return "—";
  if (Math.abs(x) >= 100) return String(Math.round(x));
  if (Math.abs(x) >= 1) return x.toFixed(1);
  return x.toFixed(2);
}

/**
 * Garante bairros+vias, foco padrão de elementos de rede no esquemático.
 */
function focusOperationalMapOnSchematicElement(lat, lng, opts) {
  const la = parseFloat(lat);
  const lo = parseFloat(lng);
  if (Number.isNaN(la) || Number.isNaN(lo)) {
    setStatus(
      i18nCache.UI_OP_STATUS_SCHEMATIC_NO_COORD ||
        "Este elemento não tem coordenadas de foco para o mapa."
    );
    return;
  }
  focusMapWithVias(la, lo, MAP_FOCUS_ZOOM_SCHEMATIC);
  const fromGis = opts && opts.fromGis;
  setStatus(
    fromGis
      ? i18nCache.UI_OP_STATUS_SCHEMATIC_MAP_GIS ||
          "Foco a partir da geometria do equipamento no inventário GIS (bairros e vias activos)."
      : i18nCache.UI_OP_STATUS_SCHEMATIC_MAP ||
          "Vista operacional: foco a partir do esquemático (bairros e vias activos)."
  );
}

let schematicViewList = [];

function resolveViewUtilityDomain(v) {
  const meta = (v && typeof v.metadata === "object" && v.metadata !== null) ? v.metadata : {};
  if (meta.utility_domain) return String(meta.utility_domain).toLowerCase();
  const code = String((v && v.code) || "").toLowerCase();
  if (code.includes("water")) return "water";
  if (code.includes("gas")) return "gas";
  if (code.includes("telecom") || code.includes("ftth")) return "telecom";
  return "electricity";
}

function resolveDomainTelemetryUnits(domain, metaV) {
  const d = String(domain || "electricity").toLowerCase();
  if (d === "water") {
    return {
      icon: "💧",
      domainLabel: "Água / Saneamento",
      primaryLabel: "Vazão (L/s)",
      secondaryLabel: "Pressão (mca)",
      primaryUnit: "L/s",
      secondaryUnit: "mca",
      headerMeta: metaV?.nominal_pressure_mca != null ? ` · ${metaV.nominal_pressure_mca} mca` : " · DMC/Adutora",
    };
  }
  if (d === "gas") {
    return {
      icon: "🔥",
      domainLabel: "Gás Canalizado",
      primaryLabel: "Vazão (Nm³/h)",
      secondaryLabel: "Pressão (bar)",
      primaryUnit: "Nm³/h",
      secondaryUnit: "bar",
      headerMeta: metaV?.nominal_pressure_bar != null ? ` · ${metaV.nominal_pressure_bar} bar` : " · MP/ERP",
    };
  }
  if (d === "telecom") {
    return {
      icon: "🌐",
      domainLabel: "Telecom / FTTH",
      primaryLabel: "Pot. Óptica (dBm)",
      secondaryLabel: "Atenuação (dB)",
      primaryUnit: "dBm",
      secondaryUnit: "dB",
      headerMeta: metaV?.wavelength_nm != null ? ` · ${metaV.wavelength_nm} nm GPON` : " · GPON/FTTH",
    };
  }
  return {
    icon: "⚡",
    domainLabel: "Energia Elétrica",
    primaryLabel: i18nCache.UI_OP_ESQ_P_KW || "P (kW)",
    secondaryLabel: i18nCache.UI_OP_ESQ_Q_KVAR || "Q (kVAr)",
    primaryUnit: "kW",
    secondaryUnit: "kVAr",
    headerMeta: metaV?.voltage_kv != null ? ` · ${Number(metaV.voltage_kv)} kV` : "",
  };
}

async function ensureDefaultCircuitDetailLoaded() {
  if (esqLastDetail && Array.isArray(esqLastDetail.nodes) && esqLastDetail.nodes.length) {
    return esqLastDetail;
  }
  try {
    if (!schematicViewList.length) {
      const r = await fetch("/api/schematic/views", { headers: buildSessionHeaders() });
      if (r.ok) schematicViewList = await r.json();
    }
    const preferred = pickPreferredSchematicView(schematicViewList);
    if (preferred) {
      const dr = await fetch(`/api/schematic/views/${preferred.id}`, {
        headers: buildSessionHeaders(),
      });
      if (dr.ok) {
        esqLastDetail = await dr.json();
        if (typeof renderSchematicCircuitOnMap === "function") {
          renderSchematicCircuitOnMap(esqLastDetail, null);
        }
      }
    }
  } catch (e) {
    console.error("ensureDefaultCircuitDetailLoaded", e);
  }
  return esqLastDetail;
}

async function populateAndSelectSchematicViewByDomain() {
  const sel = document.getElementById("esq-view-select");
  const root = document.getElementById("esq-schematic-root");
  if (!sel || !root) return;
  const domFilter = document.getElementById("esq-domain-filter")?.value || "all";
  const filtered =
    domFilter === "all"
      ? schematicViewList
      : schematicViewList.filter((v) => resolveViewUtilityDomain(v) === domFilter);
  if (!filtered.length) {
    sel.innerHTML = "";
    sel.disabled = true;
    root.innerHTML = `<p class="mock-hint esq-schematic-empty">Sem circuitos para o setor selecionado.</p>`;
    return;
  }
  sel.disabled = false;
  const prev = sel.value;
  sel.innerHTML = filtered
    .map(
      (v) => `<option value="${v.id}">${escapeHtml(String(v.name))} (${escapeHtml(
        String(v.view_kind)
      )})</option>`
    )
    .join("");
  if (prev && filtered.some((v) => String(v.id) === prev)) {
    sel.value = prev;
  } else {
    const preferred = pickPreferredSchematicView(filtered);
    if (preferred) sel.value = String(preferred.id);
  }
  await refreshSchematicPanel(parseInt(sel.value, 10));
}

async function loadSchematicViewList() {
  const sel = document.getElementById("esq-view-select");
  const root = document.getElementById("esq-schematic-root");
  if (!sel || !root) return;
  setEsqStatusMessage(i18nCache.UI_OP_STATUS_LOADING_SCHEMATIC || "A carregar vistas…", false);
  try {
    const r = await fetch("/api/schematic/views", {
      headers: buildSessionHeaders(),
    });
    if (isForbiddenResponse(r)) {
      setEsqStatusMessage("Sem privilégio para ESQ (module.esq).", true);
      sel.innerHTML = "";
      root.innerHTML = "";
      return;
    }
    if (!r.ok) {
      setEsqStatusMessage(
        i18nCache.UI_OP_ESQ_LOAD_FAIL || "Falha ao carregar o esquemático.",
        true
      );
      sel.innerHTML = "";
      root.innerHTML = "";
      return;
    }
    schematicViewList = await r.json();
    if (!schematicViewList.length) {
      sel.innerHTML = "";
      sel.disabled = true;
      root.innerHTML = `<p class="mock-hint esq-schematic-empty">${escapeHtml(
        i18nCache.UI_OP_ESQ_NO_VIEWS ||
          "Sem vistas esquemáticas. Aplique a migração SQL e os dados de demonstração."
      )}</p>`;
      setEsqStatusMessage("", false);
      return;
    }
    setEsqStatusMessage("", false);
    await populateAndSelectSchematicViewByDomain();
  } catch (e) {
    console.error(e);
    setEsqStatusMessage(
      i18nCache.UI_OP_ESQ_LOAD_FAIL || "Falha ao carregar o esquemático.",
      true
    );
  }
}

function findSchematicEdgeBetween(edges, a, b) {
  return (
    edges.find(
      (e) =>
        (e.from_node_id === a && e.to_node_id === b) || (e.from_node_id === b && e.to_node_id === a)
    ) || null
  );
}

/** Prioridade: `focus_lat`/`focus_lng` do nó; senão `equipment_lat`/`equipment_lng` (gis.equipment). */
function schematicNodeFocusCoords(n) {
  const fla = n.focus_lat != null && n.focus_lat !== "" ? Number(n.focus_lat) : null;
  const flo = n.focus_lng != null && n.focus_lng !== "" ? Number(n.focus_lng) : null;
  if (fla != null && flo != null && !Number.isNaN(fla) && !Number.isNaN(flo)) {
    return { lat: fla, lng: flo, source: "schematic" };
  }
  const ela = n.equipment_lat != null && n.equipment_lat !== "" ? Number(n.equipment_lat) : null;
  const elo = n.equipment_lng != null && n.equipment_lng !== "" ? Number(n.equipment_lng) : null;
  if (ela != null && elo != null && !Number.isNaN(ela) && !Number.isNaN(elo)) {
    return { lat: ela, lng: elo, source: "gis" };
  }
  return null;
}

/**
 * Fallback client-side para classificar estado operacional por fase, NA/NF e Hold Tag (LOTO),
 * garantindo funcionamento imediato mesmo antes de rebuild do contentor API.
 */
function deriveClientNodeOperationalState(n) {
  const eqId = n.equipment_id != null ? Number(n.equipment_id) : null;
  const override = eqId != null && esqClientStateOverrides.has(eqId)
    ? esqClientStateOverrides.get(eqId)
    : null;
  const props = (n && typeof n.props === "object" && n.props !== null) ? n.props : {};
  const typeCode = String(
    n.equipment_type_code || n.type_code || n.symbol_code || ""
  ).toLowerCase();
  const isTie =
    typeCode === "tie_switch_no" ||
    props.normal_state === "NO" ||
    props.branch === "tie_east_west" ||
    Boolean(n.operational_state && n.operational_state.is_tie_switch);
  const defNorm = isTie ? 2 : 1;

  const n0 = Number(n.normal_status_0 ?? props.normal_status_0 ?? defNorm);
  const n1 = Number(n.normal_status_1 ?? props.normal_status_1 ?? defNorm);
  const n2 = Number(n.normal_status_2 ?? props.normal_status_2 ?? defNorm);
  const n3 = Number(n.normal_status_3 ?? props.normal_status_3 ?? defNorm);

  let s0 = Number(override?.status_0 ?? n.status_0 ?? n0);
  let s1 = Number(override?.status_1 ?? n.status_1 ?? (props.abnormal_open_phase === "B" ? 1 : n1));
  let s2 = Number(override?.status_2 ?? n.status_2 ?? (props.abnormal_open_phase === "B" ? 2 : n2));
  let s3 = Number(override?.status_3 ?? n.status_3 ?? (props.abnormal_open_phase === "B" ? 1 : n3));
  let monId = Number(
    override?.monitoring_status_id ??
      n.monitoring_status_id ??
      (props.hold_tag ? 3 : 1)
  );

  if (n.operational_state && !override) {
    const base = n.operational_state;
    if (base.phases && !base.phases.D && !base.phases.d) {
      const dCur = Number(n.status_0 ?? s0) === 2 ? "open" : "closed";
      const dNorm = Number(n.normal_status_0 ?? n0) === 2 ? "open" : "closed";
      return {
        ...base,
        phases: {
          ...base.phases,
          D: { current: dCur, normal: dNorm, abnormal: dCur !== dNorm },
          d: Number(n.status_0 ?? s0),
          normal_d: Number(n.normal_status_0 ?? n0),
        },
        open_phases: Array.from(
          new Set([...(base.open_phases || []), ...(dCur === "open" ? ["D"] : [])])
        ),
      };
    }
    return base;
  }

  const phases = {
    A: { current: s1 === 2 ? "open" : "closed", normal: n1 === 2 ? "open" : "closed", abnormal: s1 !== n1 },
    B: { current: s2 === 2 ? "open" : "closed", normal: n2 === 2 ? "open" : "closed", abnormal: s2 !== n2 },
    C: { current: s3 === 2 ? "open" : "closed", normal: n3 === 2 ? "open" : "closed", abnormal: s3 !== n3 },
    D: { current: s0 === 2 ? "open" : "closed", normal: n0 === 2 ? "open" : "closed", abnormal: s0 !== n0 },
  };
  const openPhases = ["A", "B", "C", "D"].filter((p) => phases[p].current === "open");
  const abnormalPhases = ["A", "B", "C", "D"].filter((p) => phases[p].abnormal);
  const isFullyOpen = ["A", "B", "C"].every((p) => phases[p].current === "open") || s0 === 2;
  const isAbnormal = abnormalPhases.length > 0;
  const hasHoldTag = monId === 3;

  return {
    is_tie_switch: isTie,
    is_normally_open: isTie || (n1 === 2 && n2 === 2 && n3 === 2),
    is_fully_open: isFullyOpen,
    is_energized: !isFullyOpen,
    is_abnormal_state: isAbnormal,
    open_phases: openPhases,
    abnormal_phases: abnormalPhases,
    has_hold_tag: hasHoldTag,
    monitoring_code: hasHoldTag ? "hold_tag" : "telemetered",
    monitoring_label_pt: hasHoldTag ? "Bloqueio SCADA / Hold Tag (LOTO)" : "Telemedido (SCADA)",
    phases,
  };
}

function buildClientDidacticBadges(opState, deenergizedByUpstream, upstreamOpenPhases) {
  const badges = [];
  if (!opState) return badges;
  if (opState.has_hold_tag) {
    badges.push({ code: "HOLD_TAG", label_pt: "🔒 BLOQUEIO SCADA / LOTO", severity: "danger" });
  }
  if (opState.is_tie_switch) {
    if (opState.is_fully_open) {
      badges.push({ code: "TIE_NA_OPEN", label_pt: "NA · SOCORRO (ABERTA)", severity: "tie" });
    } else {
      badges.push({ code: "TIE_NA_CLOSED", label_pt: "🔄 SOCORRO ATIVO (FECHADA)", severity: "warn" });
    }
  } else if (opState.is_abnormal_state) {
    const ph = opState.open_phases?.length ? ` (${opState.open_phases.join(",")})` : "";
    badges.push({ code: "ABNORMAL_STATE", label_pt: `⚠️ FORA DO NORMAL${ph}`, severity: "danger" });
  } else if (opState.is_fully_open) {
    badges.push({ code: "OPEN_ISOLATED", label_pt: "ABERTA · ISOLADA", severity: "info" });
  } else {
    badges.push({ code: "NORMAL_ENERGIZED", label_pt: "NF · ENERGIZADO", severity: "ok" });
  }
  if (deenergizedByUpstream) {
    const pTxt = upstreamOpenPhases?.length ? ` [Fase ${upstreamOpenPhases.join(",")} s/ tensão]` : "";
    badges.push({ code: "DOWNSTREAM_AFFECTED", label_pt: `⚡ JUSANTE AFETADO${pTxt}`, severity: "warn" });
  }
  return badges;
}

function resolveAbcdChannelLabel(domain) {
  const d = String(domain || "electric").toLowerCase();
  if (d === "water" || d === "gas") {
    return uiText("UI_OP_ESQ_ABCD_PIPES", "Tubulações A B C D");
  }
  if (d === "telecom" || d === "ftth") {
    return uiText("UI_OP_ESQ_ABCD_FIBERS", "Canais / fibras A B C D");
  }
  return uiText("UI_OP_ESQ_ABCD_PHASES", "Fases A B C D");
}

function getPhaseEntryFromOp(phObj, letter) {
  if (!phObj) return { current: "closed", normal: "closed", abnormal: false };
  if (phObj[letter] && typeof phObj[letter] === "object") return phObj[letter];
  const low = letter.toLowerCase();
  const curVal = phObj[low];
  const normVal = phObj[`normal_${low}`] ?? 1;
  if (curVal == null) return { current: "closed", normal: "closed", abnormal: false };
  return {
    current: Number(curVal) === 2 ? "open" : "closed",
    normal: Number(normVal) === 2 ? "open" : "closed",
    abnormal: Number(curVal) !== Number(normVal),
  };
}

function renderPhasesPillsHtml(opState, domain) {
  if (!opState || !opState.phases) return "";
  const phObj = opState.phases;
  const channelTitle = resolveAbcdChannelLabel(domain);
  const pills = ["A", "B", "C", "D"].map((ph) => {
    const info = getPhaseEntryFromOp(phObj, ph);
    let cls = "esq-phase-pill--closed";
    let stTxt = "F";
    if (info.current === "open") {
      cls = info.abnormal ? "esq-phase-pill--open-abnormal" : "esq-phase-pill--open-normal";
      stTxt = "A";
    }
    return `<span class="esq-phase-pill ${cls}" title="${escapeHtml(channelTitle)} · ${ph}: ${
      info.current === "open" ? "Aberta" : "Fechada"
    } (Normal: ${info.normal === "open" ? "Aberta" : "Fechada"})">${ph}:${stTxt}</span>`;
  });
  return `<div class="esq-phases-bar" aria-label="${escapeHtml(channelTitle)}">${pills.join("")}</div>`;
}

/** Papel didático do nó — trechos/condutores (passthrough) saem do diagrama claro. */
function schematicNodeDidacticRole(n) {
  const s = String(n.symbol_code || n.equipment_type_code || n.type_code || "").toLowerCase();
  const props = n && typeof n.props === "object" && n.props !== null ? n.props : {};
  if (props.role) {
    const r = String(props.role).toLowerCase();
    if (["source", "switch", "load", "tie", "feeder", "passthrough"].includes(r)) return r;
  }
  if (/substation|source|eta|reservat|city.?gate|olt|pop/.test(s)) return "source";
  if (/tie|socorro/.test(s)) return "tie";
  if (/recloser|breaker|switch|fuse|valve|chave|religador|seccionador/.test(s)) return "switch";
  if (/trafo|transformer|consumer|carga|load|erp|vrp|cto|splitter|meter|rmu/.test(s)) return "load";
  if (/feeder|alimentador|adutora|trunk|busbar|barramento/.test(s)) return "feeder";
  if (/conductor|cable|span|trecho|pipe|duct|fiber.?span|hop/.test(s)) return "passthrough";
  return "other";
}

/**
 * Selecciona nós-chave do unifilar claro (sem cada trecho / hop de cabo).
 * Mantém fonte, manobra, carga e NA. Omite passthrough, alimentadores «limpos»
 * (nome pode constar na aresta) e "other" sem anomalia.
 */
function selectKeyNodesForClearFlow(nodes) {
  const ranked = (nodes || []).slice().sort((a, b) => Number(a.seq_no) - Number(b.seq_no));
  const filtered = ranked.filter((n) => {
    const role = schematicNodeDidacticRole(n);
    if (role === "passthrough") return false;
    if (role === "feeder") {
      const op = deriveClientNodeOperationalState(n);
      return Boolean(op.is_abnormal_state || op.has_hold_tag);
    }
    if (role === "other") {
      const op = deriveClientNodeOperationalState(n);
      return Boolean(op.is_abnormal_state || op.has_hold_tag || op.is_tie_switch);
    }
    return true;
  });
  return filtered.length ? filtered : ranked;
}

function renderAbcdFlowTracksHtml(opState, domain, deenergized) {
  const phObj = opState && opState.phases ? opState.phases : null;
  const channelTitle = resolveAbcdChannelLabel(domain);
  const tracks = ["A", "B", "C", "D"].map((ph) => {
    const info = getPhaseEntryFromOp(phObj, ph);
    let mod = "esq-flow-track--closed";
    if (deenergized || info.current === "open") {
      mod = info.abnormal ? "esq-flow-track--open-abnormal" : "esq-flow-track--open";
    } else if (info.abnormal) {
      mod = "esq-flow-track--abnormal";
    }
    return `<span class="esq-flow-track ${mod}" title="${escapeHtml(channelTitle)} ${ph}">${ph}</span>`;
  });
  return `<div class="esq-flow-tracks" aria-label="${escapeHtml(channelTitle)}">${tracks.join("")}</div>`;
}

function renderClearFlowConnectorHtml(fromNode, toNode, edge, upMap, domain, domUnits) {
  const toOp = deriveClientNodeOperationalState(toNode);
  const up = upMap.get(Number(toNode.id)) || {};
  const deenergized = Boolean(up.deenergized_by_upstream) || Boolean(toOp.is_fully_open);
  const isTie = String(edge?.edge_kind || "") === "tie_open" || toOp.is_tie_switch;
  const pLabel = domUnits?.primaryLabel || "P";
  const pUnit = domUnits?.primaryUnit || "kW";
  const pVal = edge ? formatSchematicPowerKw(edge.active_power_kw) : "—";
  const elab = edge?.label
    ? `<span class="esq-flow-edge-label">${escapeHtml(String(edge.label).slice(0, 24))}</span>`
    : "";
  return `<div class="esq-flow-link${isTie ? " esq-flow-link--tie" : ""}${
    deenergized ? " esq-flow-link--deenergized" : ""
  }" role="group" aria-label="Fluxo ${escapeHtml(String(fromNode.label || ""))} → ${escapeHtml(
    String(toNode.label || "")
  )}">
    <div class="esq-flow-arrow" aria-hidden="true">↓</div>
    <div class="esq-flow-arrow-caption">${escapeHtml(
      uiText("UI_OP_ESQ_FLOW_DIR", "Fluxo")
    )}</div>
    ${renderAbcdFlowTracksHtml(toOp, domain, deenergized)}
    <div class="esq-flow-meta">${escapeHtml(pLabel)} <strong>${escapeHtml(String(pVal))}</strong> ${escapeHtml(
      String(pUnit)
    )}${elab ? ` · ${elab}` : ""}</div>
  </div>`;
}

/**
 * Unifilar claro: Fonte → manobras → carga, seta de fluxo, faixas ABCD, só nós-chave.
 */
function renderClearFlowUnifilarHtml(keyNodes, edges, upMap, domain, domUnits) {
  if (!keyNodes.length) return `<p class="mock-hint">—</p>`;
  const parts = [];
  for (let i = 0; i < keyNodes.length; i += 1) {
    const n = keyNodes[i];
    parts.push(renderDidacticNodeCard(n, upMap.get(Number(n.id))));
    if (i < keyNodes.length - 1) {
      const next = keyNodes[i + 1];
      const e = findSchematicEdgeBetween(edges, n.id, next.id);
      parts.push(renderClearFlowConnectorHtml(n, next, e, upMap, domain, domUnits));
    }
  }
  return `<div class="esq-flow-board" role="img" aria-label="${escapeHtml(
    uiText("UI_OP_ESQ_FLOW_ARIA", "Diagrama de rede com sentido de fluxo e canais A B C D")
  )}">${parts.join("")}</div>`;
}

function renderDidacticNodeCard(n, upstreamEffect, domain) {
  const op = deriveClientNodeOperationalState(n);
  const up = upstreamEffect || n.upstream_effect || {
    deenergized_by_upstream: false,
    upstream_open_phases: [],
  };
  const viewDomain = domain || (esqLastDetail && resolveViewUtilityDomain(esqLastDetail.view)) || "electric";
  const badges = buildClientDidacticBadges(
    op,
    up.deenergized_by_upstream,
    up.upstream_open_phases
  );
  const symKey =
    (n.symbol_code && String(n.symbol_code).replace(/[^a-z0-9_-]/gi, "x").toLowerCase()) ||
    "node";
  const symTitle = escapeHtml(String(n.symbol_code || symKey));
  const fCoord = schematicNodeFocusCoords(n);
  const goMap = fCoord
    ? `<button type="button" class="mock-btn-ir esq-map-btn" data-lat="${fCoord.lat}" data-lng="${fCoord.lng}" data-map-source="${fCoord.source}" title="${escapeHtml(
        fCoord.source === "gis"
          ? i18nCache.UI_OP_ESQ_MAP_TOOLTIP_GIS || "Foco: geometria gis.equipment (inventário)."
          : i18nCache.UI_OP_ESQ_MAP_TOOLTIP || "Foco: coordenadas do nó do esquemático."
      )}">${escapeHtml(i18nCache.UI_OP_GO_MAP || "Ir para")}</button>`
    : "";

  let cardMod = "esq-node-card--ok";
  if (op.has_hold_tag) cardMod = "esq-node-card--hold";
  else if (op.is_abnormal_state) cardMod = "esq-node-card--abnormal";
  else if (op.is_tie_switch) cardMod = "esq-node-card--tie";
  else if (up.deenergized_by_upstream || op.is_fully_open) cardMod = "esq-node-card--deenergized";

  const isCleanNormal =
    !op.has_hold_tag &&
    !op.is_abnormal_state &&
    !op.is_tie_switch &&
    !up.deenergized_by_upstream &&
    !op.is_fully_open;
  const cleanClass = isCleanNormal ? " esq-node-card--normal-clean" : "";
  const selectedClass =
    esqSelectedNodeId != null && Number(esqSelectedNodeId) === Number(n.id)
      ? " esq-node-card--selected"
      : "";

  const badgesHtml = badges
    .map(
      (b) =>
        `<span class="esq-didactic-badge esq-didactic-badge--${escapeHtml(b.severity)}">${escapeHtml(
          b.label_pt
        )}</span>`
    )
    .join("");

  let eqHint = "";
  if (n.equipment_id != null) {
    const t =
      n.equipment_type_label != null && n.equipment_type_label !== ""
        ? String(n.equipment_type_label)
        : "";
    const loc =
      n.equipment_location_desc != null && n.equipment_location_desc !== ""
        ? String(n.equipment_location_desc)
        : "";
    if (t || loc) {
      eqHint = `<div class="esq-node-gis" title="gis.equipment #${escapeHtml(
        String(n.equipment_id)
      )}">${t ? `<span class="esq-node-gis-type">${escapeHtml(t)}</span>` : ""}${
        t && loc ? " · " : ""
      }${loc ? `<span class="esq-node-gis-loc">${escapeHtml(loc)}</span>` : ""}</div>`;
    } else {
      eqHint = `<span class="esq-node-meta" title="gis.equipment">eq #${escapeHtml(
        String(n.equipment_id)
      )}</span>`;
    }
  }

  const rollup = n.downstream_rollup;
  const eqCodeStr = String(n.equipment_location_desc || "").trim();
  const matchingOrders = eqCodeStr
    ? workOrdersListCache.filter(
        (wo) =>
          String(wo.equipment_code || "").trim() === eqCodeStr &&
          !["closed", "cancelled", "completed"].includes(String(wo.status || "").toLowerCase())
      )
    : [];
  const teamCodes = Array.from(
    new Set([
      ...(Array.isArray(rollup?.assigned_team_codes) ? rollup.assigned_team_codes : []),
      ...matchingOrders.map((wo) => wo.team_code).filter(Boolean),
    ])
  );
  const consTotal = rollup
    ? Number(rollup.total_consumers_downstream ?? rollup.downstream_consumers_total ?? 0)
    : 0;
  const ordTotal = Math.max(
    rollup
      ? Number(rollup.total_open_orders_downstream ?? rollup.downstream_open_orders_total ?? 0)
      : 0,
    matchingOrders.length
  );
  let rollupHtml = "";
  if (consTotal > 0 || ordTotal > 0 || teamCodes.length > 0) {
    rollupHtml = `<div class="esq-rollup-strip">
      ${
        consTotal > 0
          ? `<span class="esq-rollup-chip" title="Consumidores a jusante">👥 ${escapeHtml(
              String(consTotal)
            )} cli</span>`
          : ""
      }
      ${
        ordTotal > 0
          ? `<span class="esq-rollup-chip esq-rollup-chip--orders" title="Ordens OMS abertas no trecho">📋 ${escapeHtml(
              String(ordTotal)
            )} OS</span>`
          : ""
      }
      ${
        teamCodes.length > 0
          ? `<span class="esq-rollup-chip" style="border-color:rgba(34,197,94,0.45);color:#bbf7d0;" title="Equipa MWM atribuída">🚐 ${escapeHtml(
              teamCodes.join(", ")
            )}</span>`
          : ""
      }
    </div>`;
  }

  return `<div class="esq-node-card ${cardMod}${cleanClass}${selectedClass}" data-node-id="${
    n.id
  }" data-equipment-id="${n.equipment_id != null ? n.equipment_id : ""}">
    <div class="esq-node-sym esq-sym--${symKey}" title="${symTitle}"></div>
    <div class="esq-node-label">${escapeHtml(String(n.label))}</div>
    <div class="esq-badges-row">${badgesHtml}</div>
    ${renderPhasesPillsHtml(op, viewDomain)}
    ${eqHint}
    ${rollupHtml}
    <div class="esq-node-actions">${goMap}</div>
  </div>`;
}

function renderEsqNodeInspector(node) {
  const box = document.getElementById("esq-node-inspector");
  if (!box) return;
  if (!node) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }
  const op = deriveClientNodeOperationalState(node);
  const eqId = node.equipment_id != null ? Number(node.equipment_id) : null;
  const fCoord = schematicNodeFocusCoords(node);
  const rollup = node.downstream_rollup || null;
  const props = (node && typeof node.props === "object" && node.props !== null) ? node.props : {};

  const mapBtn = fCoord
    ? `<button type="button" class="mock-btn-ir esq-map-btn" data-lat="${fCoord.lat}" data-lng="${fCoord.lng}" data-map-source="${fCoord.source}">Ir para o Mapa</button>`
    : "";

  const canSwitch = eqId != null && eqId > 0;
  const holdLocked = Boolean(op.has_hold_tag);

  const switchControls = canSwitch
    ? `<div class="esq-inspector-actions">
        <span class="mock-hint" style="margin-right:4px;font-weight:600;">Simulador de Manobra (COI):</span>
        <button type="button" class="mock-btn-switch mock-btn-switch--danger" data-esq-switch-action="open" data-eq-id="${eqId}" ${
          holdLocked ? 'disabled title="Bloqueado por Hold Tag / LOTO"' : ""
        }>Abrir (A/B/C)</button>
        <button type="button" class="mock-btn-switch mock-btn-switch--ok" data-esq-switch-action="close" data-eq-id="${eqId}" ${
          holdLocked ? 'disabled title="Bloqueado por Hold Tag / LOTO"' : ""
        }>Fechar (A/B/C)</button>
        <button type="button" class="mock-btn-switch" data-esq-switch-action="restore_normal" data-eq-id="${eqId}" ${
          holdLocked ? 'disabled title="Bloqueado por Hold Tag / LOTO"' : ""
        }>Restaurar Normal</button>
        <button type="button" class="mock-btn-switch mock-btn-switch--warn" data-esq-switch-action="toggle_hold" data-eq-id="${eqId}" data-next-hold="${
          holdLocked ? "0" : "1"
        }">${holdLocked ? "🔓 Retirar Bloqueio LOTO" : "🔒 Aplicar Bloqueio LOTO"}</button>
      </div>`
    : "";

  const allNodes = (esqLastDetail && esqLastDetail.nodes) || [];
  const allEdges = (esqLastDetail && esqLastDetail.edges) || [];
  let isolationHint = "";
  if (allNodes.length) {
    const parentByTo = new Map();
    allEdges.forEach((e) => {
      if (String(e.edge_kind || "") !== "tie_open") {
        parentByTo.set(Number(e.to_node_id), Number(e.from_node_id));
      }
    });
    const swTypes = new Set(["recloser", "switch_nc", "breaker", "fuse"]);
    let cur = Number(node.id);
    let isoSw = null;
    for (let k = 0; k < 20 && cur; k += 1) {
      const cand = allNodes.find((x) => Number(x.id) === cur);
      const sym = String(cand?.symbol_code || cand?.equipment_type_code || "").toLowerCase();
      if (cand && swTypes.has(sym)) {
        isoSw = cand;
        break;
      }
      cur = parentByTo.get(cur);
    }
    const tieSw = allNodes.find((x) => deriveClientNodeOperationalState(x).is_tie_switch);
    if (isoSw) {
      isolationHint = `<div class="mock-hint" style="margin-bottom:6px;color:#bae6fd;">🧭 <strong>Plano de Isolamento & Socorro:</strong> Manobrar chave a montante <strong>${escapeHtml(
        String(isoSw.label)
      )}</strong>${
        tieSw
          ? ` · Fronteira de transferência disponível em <strong>${escapeHtml(
              String(tieSw.label)
            )}</strong> (NA).`
          : "."
      }</div>`;
    }
  }

  box.hidden = false;
  box.innerHTML = `
    <div class="esq-inspector-head">
      <div>
        <span class="esq-inspector-title">${escapeHtml(String(node.label || node.equipment_location_desc || "Ativo"))}</span>
        ${
          eqId
            ? `<span class="mock-hint" style="margin-left:8px;">gis.equipment #${escapeHtml(
                String(eqId)
              )} (${escapeHtml(String(node.equipment_location_desc || ""))})</span>`
            : ""
        }
      </div>
      <div style="display:flex;gap:6px;align-items:center;">
        ${mapBtn}
        <button type="button" class="mock-btn mock-btn--xs" id="esq-inspector-close" style="cursor:pointer;opacity:1;">Fechar</button>
      </div>
    </div>
    <div class="esq-inspector-grid">
      <div><strong>Estado SCADA:</strong> ${escapeHtml(op.monitoring_label_pt || "Telemedido")}</div>
      <div><strong>Configuração:</strong> ${
        op.is_tie_switch ? "Chave NA (Socorro)" : "Normalmente Fechado (NF)"
      }</div>
      <div><strong>Fases (A/B/C):</strong> ${renderPhasesPillsHtml(op)}</div>
      <div><strong>Impacto a jusante:</strong> ${
        rollup
          ? `${
              rollup.total_consumers_downstream ?? rollup.downstream_consumers_total ?? 0
            } clientes · ${
              rollup.total_open_orders_downstream ?? rollup.downstream_open_orders_total ?? 0
            } OS abertas`
          : props.kva
          ? `${props.kva} kVA`
          : "Tronco / SE"
      }</div>
    </div>
    ${isolationHint}
    ${
      holdLocked
        ? `<div class="mock-hint" style="color:#fca5a5;margin-bottom:6px;">🔒 <strong>Trava de Segurança Ativa:</strong> Este equipamento possui Bloqueio SCADA / Hold Tag (LOTO). Manobras de abertura/fecho estão impedidas até a retirada formal do bloqueio.</div>`
        : ""
    }
    ${switchControls}
  `;

  box.querySelector("#esq-inspector-close")?.addEventListener("click", () => {
    esqSelectedNodeId = null;
    renderEsqNodeInspector(null);
    if (esqLastDetail && esqDisplayMode !== "trace") {
      renderSchematicDetail(esqLastDetail);
    }
  });

  box.querySelectorAll("[data-esq-switch-action]").forEach((btn) => {
    btn.addEventListener("click", async (ev) => {
      const target = ev.currentTarget;
      const act = target.getAttribute("data-esq-switch-action");
      const targetEqId = parseInt(target.getAttribute("data-eq-id") || "", 10);
      if (!Number.isFinite(targetEqId) || targetEqId < 1) return;
      await executeEquipmentSwitchAction(targetEqId, act, target.getAttribute("data-next-hold"), node);
    });
  });
}

async function executeEquipmentSwitchAction(eqId, act, nextHoldAttr, nodeRef) {
  const payload = {};
  if (act === "toggle_hold") {
    payload.hold_tag = nextHoldAttr === "1";
  } else {
    payload.action = act;
  }
  setEsqStatusMessage("A executar manobra operacional…", false);
  try {
    const r = await fetch(`/api/equipment/${eqId}/state`, {
      method: "PATCH",
      headers: buildSessionHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
    if (r.status === 409) {
      const err = await r.json().catch(() => ({}));
      setEsqStatusMessage(
        err.error || "Manobra bloqueada: equipamento com Bloqueio SCADA / Hold Tag (LOTO).",
        true
      );
      return;
    }
    if (r.ok) {
      const updated = await r.json();
      esqClientStateOverrides.set(eqId, {
        status_0: updated.status_0,
        status_1: updated.status_1,
        status_2: updated.status_2,
        status_3: updated.status_3,
        monitoring_status_id: updated.monitoring_status_id,
      });
    } else {
      // Fallback local imediato se o contentor API ainda não foi reiniciado com a rota PATCH /state
      const curOp = deriveClientNodeOperationalState(nodeRef);
      if (curOp.has_hold_tag && act !== "toggle_hold") {
        setEsqStatusMessage(
          "Manobra bloqueada por segurança: equipamento com Bloqueio SCADA / Hold Tag (LOTO) ativo.",
          true
        );
        return;
      }
      const prev = esqClientStateOverrides.get(eqId) || {};
      const isTie = curOp.is_tie_switch;
      const normVal = isTie ? 2 : 1;
      const next = { ...prev };
      if (act === "open") {
        next.status_1 = 2;
        next.status_2 = 2;
        next.status_3 = 2;
      } else if (act === "close") {
        next.status_1 = 1;
        next.status_2 = 1;
        next.status_3 = 1;
      } else if (act === "restore_normal") {
        next.status_1 = normVal;
        next.status_2 = normVal;
        next.status_3 = normVal;
      } else if (act === "toggle_hold") {
        next.monitoring_status_id = nextHoldAttr === "1" ? 3 : 1;
      }
      esqClientStateOverrides.set(eqId, next);
    }
    setEsqStatusMessage("Estado operacional atualizado no diagrama.", false);
    if (esqLastDetail) {
      renderSchematicDetail(esqLastDetail);
      const refreshedNode = (esqLastDetail.nodes || []).find(
        (x) => Number(x.id) === Number(nodeRef.id)
      );
      if (refreshedNode) {
        renderEsqNodeInspector(refreshedNode);
        if (typeof renderOperDetailCircuitAndGraph === "function") {
          renderOperDetailCircuitAndGraph(esqLastDetail, refreshedNode);
        }
      }
      if (typeof renderSchematicCircuitOnMap === "function") {
        renderSchematicCircuitOnMap(esqLastDetail, refreshedNode || null);
      }
    }
  } catch (e) {
    console.error("executeEquipmentSwitchAction", e);
    setEsqStatusMessage("Falha ao comunicar manobra.", true);
  }
}

function computeClientUpstreamMap(nodes, edges) {
  const byId = new Map();
  const children = new Map();
  const incoming = new Set();
  nodes.forEach((n) => {
    const id = Number(n.id);
    byId.set(id, { ...n, operational_state: deriveClientNodeOperationalState(n) });
    children.set(id, []);
  });
  edges.forEach((e) => {
    const f = Number(e.from_node_id);
    const t = Number(e.to_node_id);
    const toNode = byId.get(t);
    if (
      String(e.edge_kind || "") === "tie_open" ||
      (toNode && toNode.operational_state?.is_tie_switch && toNode.operational_state?.is_fully_open)
    ) {
      return;
    }
    if (children.has(f) && byId.has(t)) {
      children.get(f).push(t);
      incoming.add(t);
    }
  });
  const roots = [];
  for (const [id, n] of byId.entries()) {
    if (!incoming.has(id) && !n.operational_state?.is_tie_switch) roots.push(id);
  }
  if (!roots.length && nodes.length) roots.push(Number(nodes[0].id));
  const upMap = new Map();
  const visited = new Set();
  function dfs(id, inheritedPhases, inheritedOpen) {
    if (visited.has(id)) return;
    visited.add(id);
    const n = byId.get(id);
    if (!n) return;
    const op = n.operational_state || {};
    const own = Array.isArray(op.open_phases) ? op.open_phases : [];
    const comb = Array.from(new Set([...inheritedPhases, ...own]));
    upMap.set(id, {
      deenergized_by_upstream: inheritedOpen || inheritedPhases.length > 0,
      upstream_open_phases: inheritedPhases,
    });
    const nextOpen = Boolean(inheritedOpen || op.is_fully_open);
    (children.get(id) || []).forEach((k) => dfs(k, comb, nextOpen));
  }
  roots.forEach((r) => dfs(r, [], false));
  return upMap;
}

function renderSchematicDetail(detail) {
  const root = document.getElementById("esq-schematic-root");
  if (!root) return;
  root.classList.toggle("esq-schematic-root--filter-abnormal", esqFilterAbnormalOnly);
  const nodes = (detail.nodes || []).slice().sort((x, y) => Number(x.seq_no) - Number(y.seq_no));
  const edges = detail.edges || [];

  if (!nodes.length) {
    root.innerHTML = `<p class="mock-hint">—</p>`;
    return;
  }

  const upMap = computeClientUpstreamMap(nodes, edges);

  const metaV = (detail.view && detail.view.metadata) || {};
  const viewDomain = resolveViewUtilityDomain(detail.view);
  const domUnits = resolveDomainTelemetryUnits(viewDomain, metaV);
  const pLabel = domUnits.primaryLabel;
  const qLabel = domUnits.secondaryLabel;
  const vkv = domUnits.headerMeta;
  const head = detail.view
    ? `<div class="esq-schematic-header"><span class="esq-schematic-name">${escapeHtml(
        String(detail.view.name)
      )}</span><span class="esq-schematic-badge">${escapeHtml(
        String(detail.view.view_kind)
      )} · ${escapeHtml(domUnits.domainLabel)}</span><span class="esq-schematic-vkv">${escapeHtml(
        String(vkv)
      )}</span></div>`
    : "";

  // Modo Galhos Ortogonais (Ramos Leste / Oeste / Socorro NA)
  if (esqDisplayMode === "branches") {
    const sourceNodes = [];
    const eastNodes = [];
    const westNodes = [];
    const tieNodes = [];
    nodes.forEach((n) => {
      const props = (n && typeof n.props === "object" && n.props !== null) ? n.props : {};
      const br = String(props.branch || "").toLowerCase();
      const op = deriveClientNodeOperationalState(n);
      if (op.is_tie_switch || br === "tie_east_west") tieNodes.push(n);
      else if (br === "east") eastNodes.push(n);
      else if (br === "west") westNodes.push(n);
      else sourceNodes.push(n);
    });

    const renderLaneCards = (arr) =>
      arr
        .map((n, idx) => {
          const card = renderDidacticNodeCard(n, upMap.get(Number(n.id)));
          if (idx < arr.length - 1) {
            const e = findSchematicEdgeBetween(edges, n.id, arr[idx + 1].id);
            const pq = e
              ? `<div class="esq-connector-pq" style="margin:2px 0;">↓ ${escapeHtml(
                  e.label || ""
                )} (${formatSchematicPowerKw(e.active_power_kw)} ${escapeHtml(
                  domUnits.primaryUnit
                )} · ${formatSchematicPowerKw(e.reactive_power_kvar)} ${escapeHtml(
                  domUnits.secondaryUnit
                )})</div>`
              : `<div class="esq-connector-pq">↓</div>`;
            return card + pq;
          }
          return card;
        })
        .join("");

    root.innerHTML =
      head +
      `<div class="esq-branches-board" role="region" aria-label="Diagrama Ortogonal em Galhos">
        <div class="esq-branch-source-box">
          <div class="esq-branch-lane-title" style="width:100%;text-align:center;">Fonte / Subestação & Barramento Tronco</div>
          ${sourceNodes.map((n) => renderDidacticNodeCard(n, upMap.get(Number(n.id)))).join("")}
        </div>
        <div class="esq-branches-columns">
          <div class="esq-branch-lane esq-branch-lane--east">
            <div class="esq-branch-lane-title">Ramal Leste (Alimentação Normal)</div>
            ${renderLaneCards(eastNodes) || '<span class="mock-hint">Sem ativos neste ramal</span>'}
          </div>
          <div class="esq-branch-lane esq-branch-lane--west">
            <div class="esq-branch-lane-title">Ramal Oeste (Inspeção / Contingência)</div>
            ${renderLaneCards(westNodes) || '<span class="mock-hint">Sem ativos neste ramal</span>'}
          </div>
          ${
            tieNodes.length
              ? `<div class="esq-branch-lane esq-branch-lane--tie">
                  <div class="esq-branch-lane-title">Fronteira / Socorro (Chave NA)</div>
                  ${renderLaneCards(tieNodes)}
                </div>`
              : ""
          }
        </div>
      </div>`;
  } else {
    // Unifilar claro: só nós-chave + seta de fluxo + faixas A B C D (sem cada trecho)
    const keyNodes = selectKeyNodesForClearFlow(nodes);
    const skipped = Math.max(0, nodes.length - keyNodes.length);
    const abcdLabel = resolveAbcdChannelLabel(viewDomain);
    root.innerHTML =
      head +
      `<div class="esq-flow-legend">
        <span class="esq-flow-legend__dir">↓ ${escapeHtml(
          uiText("UI_OP_ESQ_FLOW_DIR_HINT", "Sentido do fluxo: Fonte → Manobra → Carga")
        )}</span>
        <span class="esq-flow-legend__abcd">${escapeHtml(abcdLabel)} · F=fechado · A=aberto</span>
        ${
          skipped > 0
            ? `<span class="esq-flow-legend__skip">${escapeHtml(
                uiText(
                  "UI_OP_ESQ_FLOW_SKIP",
                  "Trechos intermédios omitidos"
                )
              )} (${skipped})</span>`
            : ""
        }
      </div>
      <p class="mock-hint esq-ladder-hint">${escapeHtml(
        uiText(
          "UI_OP_ESQ_LADDER_HINT",
          "Diagrama didático: equipamentos-chave apenas. Faixas A–D = fases (energia) ou tubulações/canais (água/gás/telecom)."
        )
      )}</p>
      <div class="esq-ladder esq-ladder--market esq-ladder--flow">${renderClearFlowUnifilarHtml(
        keyNodes,
        edges,
        upMap,
        viewDomain,
        domUnits
      )}</div>`;
  }

  root.querySelectorAll(".esq-node-card").forEach((cardEl) => {
    cardEl.addEventListener("click", (ev) => {
      if (ev.target.closest(".esq-map-btn")) return;
      const nid = parseInt(cardEl.getAttribute("data-node-id") || "", 10);
      const targetNode = nodes.find((x) => Number(x.id) === nid);
      if (targetNode) {
        selectCircuitNodeEverywhere(targetNode);
      }
    });
  });
  renderSchematicCircuitOnMap(detail, nodes.find((x) => Number(x.id) === Number(esqSelectedNodeId)) || null);
  renderOperDetailCircuitAndGraph(detail, nodes.find((x) => Number(x.id) === Number(esqSelectedNodeId)) || null);
}

// =============================================================================
// GRAFO INTERATIVO DA REDE PRIMÁRIA + TRECHO (MONTANTE / JUSANTE) + ÁRVORE COMPLETA
// =============================================================================

/**
 * Seleciona um nó/equipamento do circuito de forma sincronizada em TODAS as telas:
 * - ESQ (card selecionado + inspetor COI)
 * - Painel de Detalhes (#oper-detail-pane: Grafo SVG + Trecho Montante/Jusante + Árvore do Circuito + Chaves NA)
 * - Mapa Leaflet (destaque do nó/equipamento no grafo geográfico)
 */
function selectCircuitNodeEverywhere(targetNode, opts) {
  if (!targetNode || !esqLastDetail) return;
  esqSelectedNodeId = Number(targetNode.id);
  renderEsqNodeInspector(targetNode);
  const root = document.getElementById("esq-schematic-root");
  if (root) {
    root.querySelectorAll(".esq-node-card").forEach((c) => {
      c.classList.toggle(
        "esq-node-card--selected",
        parseInt(c.getAttribute("data-node-id") || "", 10) === Number(targetNode.id)
      );
    });
  }
  renderOperDetailCircuitAndGraph(esqLastDetail, targetNode);
  renderSchematicCircuitOnMap(esqLastDetail, targetNode);
  if (opts && opts.focusMap) {
    const fCoord = schematicNodeFocusCoords(targetNode);
    if (fCoord) {
      focusOperationalMapOnSchematicElement(fCoord.lat, fCoord.lng, {
        fromGis: fCoord.source === "gis",
      });
    }
  }
}

/**
 * Calcula para um circuito (`detail`) e um nó em foco (`targetNodeId`):
 * - Árvore completa (roots, parentMap, childrenMap)
 * - Equipamentos a Montante (upstreamPath: da Fonte até o Pai imediato)
 * - Equipamentos a Jusante (downstreamNodes: todos os filhos/descendentes no trecho)
 * - Chaves NA de fronteira / socorro (tieNodes)
 */
function computeCircuitSegmentUpstreamDownstream(detail, targetNodeId) {
  const nodes = (detail?.nodes || []).slice().sort((x, y) => Number(x.seq_no) - Number(y.seq_no));
  const edges = detail?.edges || [];
  const byId = new Map();
  const childrenMap = new Map();
  const parentMap = new Map();
  const tieEdges = [];
  const tieNodes = [];

  nodes.forEach((n) => {
    const id = Number(n.id);
    byId.set(id, n);
    childrenMap.set(id, []);
  });

  edges.forEach((e) => {
    const f = Number(e.from_node_id);
    const t = Number(e.to_node_id);
    const isTieEdge = String(e.edge_kind || "") === "tie_open";
    if (isTieEdge) {
      tieEdges.push(e);
      return;
    }
    if (byId.has(f) && byId.has(t)) {
      childrenMap.get(f).push(t);
      if (!parentMap.has(t)) parentMap.set(t, f);
    }
  });

  nodes.forEach((n) => {
    const op = deriveClientNodeOperationalState(n);
    const props = (n && typeof n.props === "object" && n.props !== null) ? n.props : {};
    if (op.is_tie_switch || String(props.branch || "").toLowerCase() === "tie_east_west") {
      tieNodes.push(n);
    }
  });

  const roots = nodes.filter((n) => !parentMap.has(Number(n.id)));
  const focusId =
    targetNodeId != null && byId.has(Number(targetNodeId))
      ? Number(targetNodeId)
      : roots[0]
      ? Number(roots[0].id)
      : nodes[0]
      ? Number(nodes[0].id)
      : null;

  const upstreamIds = [];
  const upstreamSet = new Set();
  if (focusId != null) {
    let cur = parentMap.get(focusId);
    const guard = new Set();
    while (cur != null && !guard.has(cur)) {
      guard.add(cur);
      upstreamIds.unshift(cur);
      upstreamSet.add(cur);
      cur = parentMap.get(cur);
    }
  }

  const downstreamIds = [];
  const downstreamSet = new Set();
  if (focusId != null) {
    const queue = [...(childrenMap.get(focusId) || [])];
    const guard = new Set([focusId]);
    while (queue.length) {
      const cid = queue.shift();
      if (guard.has(cid)) continue;
      guard.add(cid);
      downstreamIds.push(cid);
      downstreamSet.add(cid);
      (childrenMap.get(cid) || []).forEach((g) => queue.push(g));
    }
  }

  return {
    nodes,
    edges,
    byId,
    roots,
    parentMap,
    childrenMap,
    focusNode: focusId != null ? byId.get(focusId) : null,
    upstreamNodes: upstreamIds.map((id) => byId.get(id)).filter(Boolean),
    upstreamSet,
    downstreamNodes: downstreamIds.map((id) => byId.get(id)).filter(Boolean),
    downstreamSet,
    tieNodes,
    tieEdges,
  };
}

/**
 * Gera um Grafo SVG Direcionado Interativo de toda a Rede Primária do circuito.
 * Destaca o nó selecionado, os equipamentos a Montante (azul), a Jusante (âmbar) e as Chaves NA de Fronteira (roxo tracejado).
 */
/** Opções do grafo primário (toolbar Destacar / rede completa). */
let primaryGraphViewOpts = {
  highlight: true,
  showSecondaries: false,
  showTies: false,
  showBay: true,
  showFullNetwork: false,
  expandedIds: [],
  preferredSpineNodeId: null,
};

/** Prefere circuitos densos / realistas sobre demos curtas. */
function pickPreferredSchematicView(list) {
  const arr = Array.isArray(list) ? list : [];
  return (
    arr.find((v) => v.code === "mv_dense_circuito_norte") ||
    arr.find((v) => v.code === "mv_dense_circuito_sul") ||
    arr.find((v) => v.code === "mv_real_se_centro") ||
    arr.find((v) => v.code === "demo_tree_se") ||
    arr[0] ||
    null
  );
}

/** Entre vistas devolvidas por by-equipment, escolhe a mais específica / densa. */
function pickBestViewForEquipment(views, eqCode) {
  const list = Array.isArray(views) ? views.slice() : [];
  if (!list.length) return null;
  const code = String(eqCode || "").toUpperCase();
  if (code.startsWith("MV_D1") || code.includes("NORTE")) {
    const n = list.find((v) => v.code === "mv_dense_circuito_norte");
    if (n) return n;
  }
  if (code.startsWith("MV_D2") || code.includes("SUL")) {
    const s = list.find((v) => v.code === "mv_dense_circuito_sul");
    if (s) return s;
  }
  list.sort((a, b) => {
    const da = Number(a.ancestor_depth) || 0;
    const db = Number(b.ancestor_depth) || 0;
    if (da !== db) return da - db;
    const denseScore = (c) => (/dense|mv_d/i.test(String(c || "")) ? 0 : 1);
    return denseScore(a.code) - denseScore(b.code) || Number(a.id) - Number(b.id);
  });
  return list[0];
}
let primaryGraphLastDetail = null;
let primaryGraphLastTopo = null;

/**
 * Grafo da Rede Primária — módulo `primary-network-graph` v2
 * (unifilar vertical no caminho do foco; refs PowSyBl / ELK).
 * @see docs/mds/MODULE_PRIMARY_NETWORK_GRAPH.md
 */
function renderPrimaryNetworkSvgGraph(detail, topo, viewOpts) {
  const nodes = topo.nodes || [];
  if (!nodes.length) return "";
  primaryGraphLastDetail = detail;
  primaryGraphLastTopo = topo;
  const opts = viewOpts || primaryGraphViewOpts;
  const PNG = typeof window !== "undefined" ? window.TabGisPrimaryNetworkGraph : null;
  if (PNG && typeof PNG.renderCard === "function") {
    return PNG.renderCard(
      detail,
      topo,
      {
        escapeHtml,
        uiText,
        deriveClientNodeOperationalState,
        computeClientUpstreamMap,
        getPhaseEntryFromOp,
      },
      opts
    );
  }
  return `<p class="mock-hint">${escapeHtml(
    "Módulo primary-network-graph não carregado — verifique os scripts em index.html."
  )}</p>`;
}

/** Liga checkboxes, chips ▸ ramais, tooltips i18n e re-renderiza o grafo. */
function bindPrimaryGraphToolbar(rootEl) {
  if (!rootEl) return;
  const card = rootEl.querySelector("[data-png-root]") || rootEl.querySelector(".primary-graph-card");
  if (!card) return;
  const PNG = window.TabGisPrimaryNetworkGraph;
  if (PNG && typeof PNG.bindTooltips === "function") {
    PNG.bindTooltips(card, { uiText, escapeHtml });
  }
  if (PNG && typeof PNG.scrollToFocusOrAlert === "function") {
    // defer: layout/SVG já no DOM
    requestAnimationFrame(() => PNG.scrollToFocusOrAlert(card));
  }
  const rerender = () => {
    if (!PNG || !primaryGraphLastDetail || !primaryGraphLastTopo) return;
    const wrap = card.parentElement;
    if (!wrap) return;
    const html = renderPrimaryNetworkSvgGraph(
      primaryGraphLastDetail,
      primaryGraphLastTopo,
      primaryGraphViewOpts
    );
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    const next = tmp.firstElementChild;
    if (next) {
      card.replaceWith(next);
      bindPrimaryGraphToolbar(wrap);
      if (typeof bindOperDetailCircuitGraphEvents === "function") {
        bindOperDetailCircuitGraphEvents(rootEl.closest(".oper-detail-body") || rootEl);
      }
    }
  };
  const syncOptsFromToolbar = () => {
    if (PNG && PNG.readToolbarOpts) {
      primaryGraphViewOpts = PNG.readToolbarOpts(card, primaryGraphViewOpts);
    }
    rerender();
  };
  card.querySelector(".png-opt-highlight")?.addEventListener("change", syncOptsFromToolbar);
  card.querySelector(".png-opt-secondaries")?.addEventListener("change", syncOptsFromToolbar);
  card.querySelector(".png-opt-ties")?.addEventListener("change", syncOptsFromToolbar);
  card.querySelector(".png-opt-bay")?.addEventListener("change", syncOptsFromToolbar);
  card.querySelector(".png-opt-full")?.addEventListener("change", syncOptsFromToolbar);
  card.querySelector(".png-opt-clear-spine")?.addEventListener("click", (ev) => {
    ev.preventDefault();
    primaryGraphViewOpts = PNG && PNG.setPreferredSpine
      ? PNG.setPreferredSpine(primaryGraphViewOpts, null)
      : Object.assign({}, primaryGraphViewOpts, { preferredSpineNodeId: null });
    rerender();
  });
  if (PNG && typeof PNG.bindExpandChips === "function") {
    PNG.bindExpandChips(card, (primaryId) => {
      primaryGraphViewOpts = PNG.toggleExpandedPrimary
        ? PNG.toggleExpandedPrimary(primaryGraphViewOpts, primaryId)
        : primaryGraphViewOpts;
      rerender();
    });
  }
  if (PNG && typeof PNG.bindPromoteSpine === "function") {
    PNG.bindPromoteSpine(card, (nodeId) => {
      primaryGraphViewOpts = PNG.setPreferredSpine
        ? PNG.setPreferredSpine(primaryGraphViewOpts, nodeId)
        : Object.assign({}, primaryGraphViewOpts, {
            preferredSpineNodeId: Number(nodeId),
          });
      rerender();
    });
  }
  if (PNG && typeof PNG.bindGeoGoldenRule === "function") {
    PNG.bindGeoGoldenRule(card, { uiText, escapeHtml });
    const wrap = card.querySelector(".png-sld-wrap");
    if (wrap && !wrap.dataset.geoMapWired) {
      wrap.dataset.geoMapWired = "1";
      wrap.addEventListener("click", (ev) => {
        const btn = ev.target && ev.target.closest && ev.target.closest(".png-geo-map-btn");
        if (!btn) return;
        const lat = Number(btn.getAttribute("data-lat"));
        const lng = Number(btn.getAttribute("data-lng"));
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        focusOperationalMapOnSchematicElement(lat, lng, { fromGis: true });
      });
    }
  }
}

/**
 * Renderiza a Árvore Completa do Circuito (Pais, Filhos e Chaves NA de Fronteira).
 */
function renderCircuitFullTreeHtml(topo) {
  const focusId = topo.focusNode ? Number(topo.focusNode.id) : null;
  const visited = new Set();

  function buildNodeLi(nodeId) {
    if (visited.has(nodeId)) return "";
    visited.add(nodeId);
    const n = topo.byId.get(nodeId);
    if (!n) return "";
    const op = deriveClientNodeOperationalState(n);
    const isSel = focusId === nodeId;
    const isUp = topo.upstreamSet.has(nodeId);
    const isDown = topo.downstreamSet.has(nodeId);
    const cls = [
      "circuit-tree-row",
      isSel ? "circuit-tree-row--selected" : "",
      isUp ? "circuit-tree-row--upstream" : "",
      isDown ? "circuit-tree-row--downstream" : "",
      op.is_tie_switch ? "circuit-tree-row--tie" : "",
    ]
      .filter(Boolean)
      .join(" ");
    const tag = isSel
      ? "🎯 Em foco"
      : isUp
      ? "▲ Montante (Pai)"
      : isDown
      ? "▼ Jusante (Filho)"
      : op.is_tie_switch
      ? "🔄 Chave NA Fronteira"
      : "Ramal";
    const children = topo.childrenMap.get(nodeId) || [];
    const tieLinks = topo.tieEdges
      .filter((e) => Number(e.from_node_id) === nodeId || Number(e.to_node_id) === nodeId)
      .map((e) => {
        const otherId = Number(e.from_node_id) === nodeId ? Number(e.to_node_id) : Number(e.from_node_id);
        const other = topo.byId.get(otherId);
        return other
          ? `<li class="circuit-tree-li"><div class="circuit-tree-row circuit-tree-row--tie" data-circuit-node-id="${otherId}">
              <span><strong>🔄 Fronteira NA:</strong> ${escapeHtml(String(other.label))} <span class="mock-hint">(${escapeHtml(
              String(e.label || "Socorro")
            )})</span></span>
              <span class="mock-hint">${escapeHtml(
                deriveClientNodeOperationalState(other).is_fully_open ? "NA Aberta" : "Fechada em Socorro"
              )}</span>
            </div></li>`
          : "";
      })
      .join("");

    const childrenHtml =
      children.length || tieLinks
        ? `<ul class="circuit-tree-ul">${children.map((cid) => buildNodeLi(cid)).join("")}${tieLinks}</ul>`
        : "";

    return `<li class="circuit-tree-li">
      <div class="${cls}" data-circuit-node-id="${nodeId}">
        <span><strong>${escapeHtml(String(n.label))}</strong> <span class="mock-hint">(${escapeHtml(
      String(n.equipment_location_desc || n.symbol_code || "")
    )})</span></span>
        <span>${renderPhasesPillsHtml(op)} <span class="mock-hint">${escapeHtml(tag)}</span></span>
      </div>
      ${childrenHtml}
    </li>`;
  }

  const rootsHtml = topo.roots.map((r) => buildNodeLi(Number(r.id))).join("");
  return `<div class="circuit-tree-box">
    <div class="circuit-seg-title">🌳 Árvore Completa do Circuito (Pais, Filhos &amp; Chaves NA de Fronteira)</div>
    <ul class="circuit-tree-ul circuit-tree-root">${rootsHtml || '<li class="mock-hint">Sem nós no circuito.</li>'}</ul>
  </div>`;
}

/**
 * Unifilar compacto tipo mercado (escada Fonte → … → Foco → Jusante) para o detalhe da Ordem OMS.
 * O grafo completo fica em &lt;details&gt; fechado — a ficha da ordem vem sempre primeiro.
 * @param {object} detail
 * @param {object | null} selectedNode
 */
/**
 * Resolve vista unifilar para o activo da OS (directo ou antecessor na hierarquia).
 * Fallback cliente sobe parent_equipment_id se a API ainda só fizer match directo.
 */
async function resolveSchematicViewsForOrderEquipment(eqCode) {
  const headers = buildSessionHeaders();
  const br = await fetch(
    `/api/schematic/views/by-equipment?code=${encodeURIComponent(eqCode)}`,
    { headers }
  );
  if (!br.ok) return null;
  const resolved = await br.json();
  if (resolved.matched && Array.isArray(resolved.views) && resolved.views.length) {
    return resolved;
  }

  const leafEquipment = resolved.equipment || null;
  let eqId =
    leafEquipment && leafEquipment.id != null ? Number(leafEquipment.id) : null;
  if (!eqId) return resolved;

  for (let depth = 0; depth < 12; depth += 1) {
    const er = await fetch(`/api/equipment/${eqId}`, { headers });
    if (!er.ok) break;
    const eq = await er.json();
    const parentId =
      eq.parent_equipment_id != null ? Number(eq.parent_equipment_id) : null;
    if (!parentId) break;

    const pr = await fetch(
      `/api/schematic/views/by-equipment?equipment_id=${parentId}`,
      { headers }
    );
    if (!pr.ok) break;
    const parentResolved = await pr.json();
    if (parentResolved.matched && Array.isArray(parentResolved.views) && parentResolved.views.length) {
      const viaView = parentResolved.views[0];
      const viaCode =
        viaView.matched_equipment_code ||
        (parentResolved.equipment && parentResolved.equipment.code) ||
        eq.location_desc;
      return {
        ...parentResolved,
        matched: true,
        match_mode: "ancestor",
        equipment: leafEquipment,
        resolved_via: {
          equipment_id: viaView.matched_equipment_id || parentId,
          code: viaCode,
          type_label:
            viaView.matched_equipment_type ||
            (parentResolved.equipment && parentResolved.equipment.type_label) ||
            null,
          depth: depth + 1,
        },
        hint:
          "Matched via parent hierarchy (asset itself is not on schematic.view_node).",
      };
    }
    eqId = parentId;
  }
  return resolved;
}

function buildOrderNetworkContextHtml(detail, selectedNode, resolveMeta) {
  if (!detail || !Array.isArray(detail.nodes) || !detail.nodes.length) return "";
  const targetId = selectedNode ? Number(selectedNode.id) : esqSelectedNodeId;
  const topo = computeCircuitSegmentUpstreamDownstream(detail, targetId);
  const focus = topo.focusNode;
  if (!focus) return "";

  const viewDomain = resolveViewUtilityDomain(detail.view);
  const abcdLabel = resolveAbcdChannelLabel(viewDomain);
  const meta = resolveMeta && typeof resolveMeta === "object" ? resolveMeta : {};
  const ancestorBanner =
    meta.matchMode === "ancestor" && meta.resolvedVia
      ? `<p class="mock-hint oper-detail-network__via">${escapeHtml(
          uiText(
            "UI_OP_DETAIL_NETWORK_VIA_ANCESTOR",
            "Activo da ordem fora do unifilar — a mostrar topologia pelo montante cadastrado"
          )
        )}: <strong>${escapeHtml(String(meta.leafCode || ""))}</strong>${
          meta.leafType ? ` (${escapeHtml(String(meta.leafType))})` : ""
        } → <strong>${escapeHtml(String(meta.resolvedVia.code || meta.resolvedVia.label || ""))}</strong>${
          meta.resolvedVia.type_label
            ? ` (${escapeHtml(String(meta.resolvedVia.type_label))})`
            : ""
        }</p>`
      : meta.leafCode
      ? `<p class="mock-hint oper-detail-network__via">${escapeHtml(
          uiText("UI_OP_DETAIL_NETWORK_FOCUS_ASSET", "Activo da ordem")
        )}: <strong>${escapeHtml(String(meta.leafCode))}</strong></p>`
      : "";

  const hop = (n, role) => {
    const op = deriveClientNodeOperationalState(n);
    const roleCls =
      role === "focus"
        ? "unifilar-hop--focus"
        : role === "up"
        ? "unifilar-hop--up"
        : role === "down"
        ? "unifilar-hop--down"
        : role === "tie"
        ? "unifilar-hop--tie"
        : "";
    const state =
      op.has_hold_tag
        ? "LOTO"
        : op.is_abnormal_state
        ? "Anóm."
        : op.is_tie_switch
        ? "NA"
        : op.is_fully_open
        ? "Aberto"
        : "NF";
    const tracks = renderAbcdFlowTracksHtml(op, viewDomain, Boolean(op.is_fully_open));
    return `<button type="button" class="unifilar-hop ${roleCls}" data-circuit-node-id="${n.id}" title="${escapeHtml(
      String(n.equipment_location_desc || n.label || "")
    )}">
      <span class="unifilar-hop__role">${escapeHtml(
        role === "focus" ? "Foco" : role === "up" ? "↑ mont." : role === "down" ? "↓ jus." : "NA"
      )}</span>
      <span class="unifilar-hop__label">${escapeHtml(String(n.label || "").slice(0, 22))}</span>
      <span class="unifilar-hop__state">${escapeHtml(state)}</span>
      ${tracks}
    </button>`;
  };

  // Caminho-chave: fonte → montante → foco → jusante (máx. 2), sem trechos intermédios
  const pathToFocus = selectKeyNodesForClearFlow([...topo.upstreamNodes].reverse());
  const downLimited = selectKeyNodesForClearFlow(topo.downstreamNodes).slice(0, 2);
  const hops = [];
  pathToFocus.forEach((n) => hops.push(hop(n, "up")));
  hops.push(hop(focus, "focus"));
  downLimited.forEach((n) => hops.push(hop(n, "down")));

  const flowConn =
    '<span class="unifilar-ladder__conn unifilar-ladder__conn--flow" aria-hidden="true">↓</span>';

  const tieStrip =
    topo.tieNodes.length > 0
      ? `<div class="unifilar-ladder__ties"><span class="mock-hint">Socorro NA:</span> ${topo.tieNodes
          .slice(0, 3)
          .map((n) => hop(n, "tie"))
          .join("")}</div>`
      : "";

  // Grafo SVG + grelha: fechados por defeito (não expandir de nascença)
  const advanced = buildCircuitAndGraphDetailSectionHtml(detail, selectedNode, {
    includeSvg: true,
    includeGrid: false,
    includeTree: false,
  });

  return `<section class="oper-detail-network" aria-label="Contexto de rede">
    <div class="oper-detail-network__head">
      <h4 class="oper-detail-heading" style="margin:0;">${escapeHtml(
        uiText("UI_OP_DETAIL_NETWORK_CONTEXT", "Contexto de rede (unifilar)")
      )}</h4>
      <button type="button" class="mock-btn-ir oper-detail-open-esq">${escapeHtml(
        uiText("UI_OP_OPEN_UNIFILAR", "Ver no Unifilar")
      )}</button>
    </div>
    ${ancestorBanner}
    <p class="mock-hint" style="margin:4px 0 6px;">${escapeHtml(
      uiText(
        "UI_OP_DETAIL_NETWORK_HINT",
        "Fluxo ↓ Fonte → Montante → Foco → Jusante."
      )
    )} · ${escapeHtml(abcdLabel)}</p>
    <div class="unifilar-ladder unifilar-ladder--flow" role="list">${hops.join(flowConn)}</div>
    ${tieStrip}
    <details class="oper-detail-network__advanced">
      <summary>${escapeHtml(
        uiText(
          "UI_OP_DETAIL_NETWORK_ADVANCED",
          "Grafo da rede (montante / jusante / NA) — expandir"
        )
      )}</summary>
      <div class="oper-detail-network__advanced-body">${advanced}</div>
    </details>
  </section>`;
}

/**
 * Monta a seção Grafo + Trecho (Montante/Jusante) + Chaves NA + Árvore.
 * Usado no CCC/ESQ; no detalhe OMS preferir `buildOrderNetworkContextHtml` (compacto).
 * @param {object} detail
 * @param {object | null} selectedNode
 * @param {{ includeSvg?: boolean, includeGrid?: boolean, includeTree?: boolean }} [opts]
 */
function buildCircuitAndGraphDetailSectionHtml(detail, selectedNode, opts) {
  if (!detail || !Array.isArray(detail.nodes) || !detail.nodes.length) return "";
  const options = {
    includeSvg: true,
    includeGrid: true,
    includeTree: true,
    ...(opts || {}),
  };
  const targetId = selectedNode ? Number(selectedNode.id) : esqSelectedNodeId;
  const topo = computeCircuitSegmentUpstreamDownstream(detail, targetId);
  const focus = topo.focusNode;

  const renderSegItem = (n, extraClass = "") => {
    const fCoord = schematicNodeFocusCoords(n);
    const op = deriveClientNodeOperationalState(n);
    const mapBtn = fCoord
      ? `<button type="button" class="mock-btn-ir esq-map-btn" data-lat="${fCoord.lat}" data-lng="${fCoord.lng}" data-map-source="${fCoord.source}">Mapa</button>`
      : "";
    return `<div class="circuit-seg-item ${extraClass}" data-circuit-node-id="${n.id}">
      <div>
        <strong>${escapeHtml(String(n.label))}</strong>
        <div class="mock-hint" style="margin:0;">${escapeHtml(
          String(n.equipment_location_desc || n.equipment_type_label || "Ativo")
        )} · ${op.is_tie_switch ? "NA" : "NF"}</div>
      </div>
      <div style="display:flex;gap:4px;align-items:center;">${mapBtn}</div>
    </div>`;
  };

  const upstreamHtml = topo.upstreamNodes.length
    ? topo.upstreamNodes.map((n) => renderSegItem(n)).join("")
    : `<p class="mock-hint" style="margin:0;">Nó raiz / Fonte primária (sem equipamento a montante).</p>`;

  const downstreamHtml = topo.downstreamNodes.length
    ? topo.downstreamNodes.map((n) => renderSegItem(n)).join("")
    : `<p class="mock-hint" style="margin:0;">Fim de trecho / Sem equipamentos a jusante.</p>`;

  const tieHtml = topo.tieNodes.length
    ? topo.tieNodes.map((n) => renderSegItem(n)).join("")
    : `<p class="mock-hint" style="margin:0;">Sem chaves NA de fronteira neste circuito.</p>`;

  const focusHtml = focus ? renderSegItem(focus, "circuit-seg-item--active") : "";

  const parts = [];
  if (options.includeSvg) parts.push(renderPrimaryNetworkSvgGraph(detail, topo));
  if (options.includeGrid) {
    parts.push(`
    <div class="circuit-segment-grid">
      <div class="circuit-seg-col circuit-seg-col--upstream">
        <div class="circuit-seg-title">A Montante (até a Fonte)</div>
        ${upstreamHtml}
      </div>
      <div class="circuit-seg-col circuit-seg-col--focus">
        <div class="circuit-seg-title">Equipamento em foco</div>
        ${focusHtml}
      </div>
      <div class="circuit-seg-col circuit-seg-col--downstream">
        <div class="circuit-seg-title">A Jusante</div>
        ${downstreamHtml}
      </div>
      <div class="circuit-seg-col circuit-seg-col--tie">
        <div class="circuit-seg-title">Chaves NA / Socorro</div>
        ${tieHtml}
      </div>
    </div>`);
  }
  if (options.includeTree) parts.push(renderCircuitFullTreeHtml(topo));
  return parts.join("");
}

function bindOperDetailCircuitGraphEvents(container) {
  if (!container || !esqLastDetail) return;
  container.querySelectorAll("[data-circuit-node-id], .primary-graph-node").forEach((el) => {
    el.addEventListener("click", (ev) => {
      if (ev.target.closest(".esq-map-btn")) return;
      const rawId =
        el.getAttribute("data-circuit-node-id") || el.getAttribute("data-node-id") || "";
      const nid = parseInt(rawId, 10);
      const targetNode = (esqLastDetail.nodes || []).find((x) => Number(x.id) === nid);
      if (targetNode) {
        selectCircuitNodeEverywhere(targetNode);
      }
    });
  });
  container.querySelectorAll(".esq-map-btn").forEach((btn) => {
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const lat = parseFloat(btn.getAttribute("data-lat") || "");
      const lng = parseFloat(btn.getAttribute("data-lng") || "");
      if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
        const fromGis = btn.getAttribute("data-map-source") === "gis";
        focusOperationalMapOnSchematicElement(lat, lng, { fromGis });
      }
    });
  });
}

function renderOperDetailCircuitAndGraph(detail, selectedNode) {
  const body = operDetailBodyEl();
  if (!body || !detail) return;
  const focusName = selectedNode
    ? ` · Ativo: ${selectedNode.label || selectedNode.equipment_location_desc}`
    : "";
  setOperDetailHeadTitle(
    `Circuito & Grafo da Rede Primária — ${detail.view?.name || "Circuito"}${focusName}`
  );
  // Grelha montante/jusante primeiro; grafo SVG fechado (não expandir de nascença)
  const grid = buildCircuitAndGraphDetailSectionHtml(detail, selectedNode, {
    includeSvg: false,
    includeGrid: true,
    includeTree: false,
  });
  const svgOnly = buildCircuitAndGraphDetailSectionHtml(detail, selectedNode, {
    includeSvg: true,
    includeGrid: false,
    includeTree: false,
  });
  body.innerHTML = `${grid}
    <details class="oper-detail-network__advanced">
      <summary>${escapeHtml(
        uiText(
          "UI_OP_DETAIL_NETWORK_ADVANCED",
          "Grafo da rede (montante / jusante / NA) — expandir"
        )
      )}</summary>
      <div class="oper-detail-network__advanced-body">${svgOnly}</div>
    </details>`;
  bindOperDetailCircuitGraphEvents(body);
  body.querySelector(".oper-detail-network__advanced")?.addEventListener("toggle", (ev) => {
    if (ev.currentTarget.open) bindPrimaryGraphToolbar(body);
  });
}

/**
 * Desenha o Grafo Geográfico do Circuito ativo sobre o Mapa Leaflet (camada interativa),
 * interligando o Mapa com Caminho de rede (ESQ) e o Painel de Detalhes.
 */
function renderSchematicCircuitOnMap(detail, selectedNode) {
  if (!schematicCircuitMapGroup) return;
  schematicCircuitMapGroup.clearLayers();
  ensureMapLayerGroup(schematicCircuitMapGroup, activeOperacaoTab === "esq");
  if (!detail || !Array.isArray(detail.nodes)) return;
  const nodes = detail.nodes;
  const edges = detail.edges || [];
  const byId = new Map();
  nodes.forEach((n) => {
    const c = schematicNodeFocusCoords(n);
    if (c) byId.set(Number(n.id), { node: n, lat: c.lat, lng: c.lng });
  });

  edges.forEach((e) => {
    const a = byId.get(Number(e.from_node_id));
    const b = byId.get(Number(e.to_node_id));
    if (!a || !b) return;
    const isTie = String(e.edge_kind || "") === "tie_open";
    const poly = L.polyline(
      [
        [a.lat, a.lng],
        [b.lat, b.lng],
      ],
      {
        color: isTie ? "#c084fc" : "#38bdf8",
        weight: isTie ? 2.5 : 3.5,
        opacity: 0.85,
        dashArray: isTie ? "7 5" : null,
      }
    );
    poly.bindTooltip(
      `${escapeHtml(String(e.label || "Trecho Primário"))} (${
        isTie ? "Fronteira NA" : "Em Carga"
      })`
    );
    poly.addTo(schematicCircuitMapGroup);
  });

  const selId = selectedNode ? Number(selectedNode.id) : esqSelectedNodeId;
  byId.forEach(({ node, lat, lng }) => {
    const op = deriveClientNodeOperationalState(node);
    const isSel = selId != null && Number(node.id) === Number(selId);
    const color = op.has_hold_tag
      ? "#ef4444"
      : op.is_abnormal_state
      ? "#f97316"
      : op.is_tie_switch
      ? "#c084fc"
      : isSel
      ? "#22c55e"
      : "#38bdf8";
    const mk = L.circleMarker([lat, lng], {
      radius: isSel ? 9 : 6,
      color: isSel ? "#ffffff" : color,
      weight: isSel ? 2.5 : 1.5,
      fillColor: color,
      fillOpacity: 0.92,
    });
    mk.bindTooltip(
      `<strong>${escapeHtml(String(node.label))}</strong> (${escapeHtml(
        String(node.equipment_location_desc || node.symbol_code || "")
      )})`
    );
    mk.on("click", () => {
      selectCircuitNodeEverywhere(node);
    });
    mk.addTo(schematicCircuitMapGroup);
  });
}

/**
 * Regra de Ouro Bidirecional (Mapa / Ordem OMS → «Ver no Unifilar»):
 * Abre a guia ESQ, seleciona a vista que contém o equipamento e destaca o nó no diagrama.
 */
async function focusEquipmentInSchematicPanel(equipmentId, equipmentCode) {
  if (!appContainer.classList.contains("has-left-panel")) toggleLeftPanel();
  activateOperacaoTab("esq");
  await loadSchematicViewList();
  const sel = document.getElementById("esq-view-select");
  if (!sel) return;
  let treeView = null;
  if (equipmentCode || equipmentId) {
    try {
      const q = equipmentCode
        ? `code=${encodeURIComponent(equipmentCode)}`
        : `equipment_id=${encodeURIComponent(equipmentId)}`;
      const br = await fetch(`/api/schematic/views/by-equipment?${q}`, {
        headers: buildSessionHeaders(),
      });
      if (br.ok) {
        const resolved = await br.json();
        if (resolved.matched && resolved.views && resolved.views.length) {
          treeView = pickBestViewForEquipment(resolved.views, equipmentCode);
        }
      }
    } catch (e) {
      console.error("focusEquipmentInSchematicPanel resolve", e);
    }
  }
  if (!treeView) treeView = pickPreferredSchematicView(schematicViewList);
  if (treeView) {
    sel.value = String(treeView.id);
    setEsqDisplayMode("ladder");
    await loadSchematicViewDetail(Number(treeView.id));
    if (esqLastDetail && Array.isArray(esqLastDetail.nodes)) {
      const match =
        esqLastDetail.nodes.find((n) => Number(n.equipment_id) === Number(equipmentId)) ||
        esqLastDetail.nodes.find(
          (n) =>
            equipmentCode &&
            String(n.equipment_location_desc || "").toLowerCase() ===
              String(equipmentCode).toLowerCase()
        );
      if (match) {
        esqSelectedNodeId = Number(match.id);
        renderSchematicDetail(esqLastDetail);
        renderEsqNodeInspector(match);
        setStatus(`Ativo ${match.label} focado no Unifilar.`);
      }
    }
  }
}

function populateEsqTraceSelects(nodes) {
  const fromSel = document.getElementById("esq-from-select");
  const toSel = document.getElementById("esq-to-select");
  if (!fromSel || !toSel) return;
  const withEq = (nodes || []).filter((n) => n.equipment_id != null);
  const opts = withEq
    .map(
      (n) =>
        `<option value="${escapeHtml(String(n.equipment_id))}">${escapeHtml(
          String(n.label || n.equipment_location_desc || `#${n.equipment_id}`)
        )}</option>`
    )
    .join("");
  if (!withEq.length) {
    const empty = `<option value="">${escapeHtml(
      uiText("UI_OP_ESQ_FOCUS_EMPTY", "Sem equipamentos ligados nesta vista")
    )}</option>`;
    fromSel.innerHTML = empty;
    toSel.innerHTML = empty;
    return;
  }
  fromSel.innerHTML = opts;
  toSel.innerHTML = opts;
  const ids = withEq.map((n) => Number(n.equipment_id));
  if (!esqFromEquipmentId || !ids.includes(Number(esqFromEquipmentId))) {
    esqFromEquipmentId = ids[0];
  }
  if (!esqToEquipmentId || !ids.includes(Number(esqToEquipmentId))) {
    esqToEquipmentId = ids[ids.length - 1];
  }
  fromSel.value = String(esqFromEquipmentId);
  toSel.value = String(esqToEquipmentId);
}

function renderSchematicTrace(data) {
  const root = document.getElementById("esq-schematic-root");
  if (!root || !data) return;
  root.classList.toggle("esq-schematic-root--filter-abnormal", esqFilterAbnormalOnly);

  if (!data.reachable) {
    root.innerHTML = `<div class="esq-schematic-header">
      <span class="esq-schematic-name">${escapeHtml(
        uiText("UI_OP_ESQ_MODE_TRACE", "Trilha")
      )}</span>
      <span class="esq-schematic-badge">trace</span>
    </div>
    <p class="mock-hint">${escapeHtml(
      uiText(
        "UI_OP_ESQ_TRACE_UNREACHABLE",
        "Caminho não alcançável entre origem e destino (árvores desligadas ou equipamento em falta)."
      )
    )} <code>${escapeHtml(String(data.reason || ""))}</code></p>`;
    return;
  }

  const keys = Array.isArray(data.keys) ? data.keys : [];
  const keysHtml = keys
    .map((k) => `<span class="esq-trace-key">${escapeHtml(String(k))}</span>`)
    .join('<span class="esq-trace-key-sep" aria-hidden="true">→</span>');

  const viewNodesByEqId = new Map();
  if (esqLastDetail && Array.isArray(esqLastDetail.nodes)) {
    esqLastDetail.nodes.forEach((vn) => {
      if (vn.equipment_id != null) viewNodesByEqId.set(Number(vn.equipment_id), vn);
    });
  }

  const hops = Array.isArray(data.hops) ? data.hops : [];
  const hopParts = [];
  for (let i = 0; i < hops.length; i += 1) {
    const h = hops[i];
    const vn = viewNodesByEqId.get(Number(h.equipment_id)) || h;
    const op = h.operational_state || deriveClientNodeOperationalState(vn);
    const badges = buildClientDidacticBadges(op, false, []);
    const badgesHtml = badges
      .map(
        (b) =>
          `<span class="esq-didactic-badge esq-didactic-badge--${escapeHtml(
            b.severity
          )}">${escapeHtml(b.label_pt)}</span>`
      )
      .join("");
    const isCleanNormal = !op.has_hold_tag && !op.is_abnormal_state && !op.is_tie_switch;
    const cleanCls = isCleanNormal ? " esq-trace-hop--normal-clean" : "";

    const role = String(h.role || "transit");
    const roleLabels = {
      origin: uiText("UI_OP_ESQ_TRACE_ROLE_ORIGIN", "Origem"),
      destination: uiText("UI_OP_ESQ_TRACE_ROLE_DEST", "Destino"),
      transit: uiText("UI_OP_ESQ_TRACE_ROLE_TRANSIT", "Trânsito"),
      lca: uiText("UI_OP_ESQ_TRACE_ROLE_LCA", "Ancestral comum"),
      origin_destination: uiText("UI_OP_ESQ_TRACE_ROLE_BOTH", "Origem = destino"),
    };
    const roleLabel = roleLabels[role] || role;
    const lat = h.lat != null ? Number(h.lat) : NaN;
    const lng = h.lng != null ? Number(h.lng) : NaN;
    const mapBtn =
      Number.isFinite(lat) && Number.isFinite(lng)
        ? `<button type="button" class="mock-btn-ir esq-map-btn" data-lat="${lat}" data-lng="${lng}" data-map-source="gis">${escapeHtml(
            uiText("UI_OP_GO_MAP", "Ir para")
          )}</button>`
        : "";
    const parentTxt =
      h.parent_id != null
        ? String(h.parent_id)
        : uiText("UI_OP_ESQ_TRACE_NONE", "—");
    const childTxt =
      h.child_id != null ? String(h.child_id) : uiText("UI_OP_ESQ_TRACE_NONE", "—");
    hopParts.push(`<article class="esq-trace-hop esq-trace-hop--${escapeHtml(
      role
    )}${cleanCls}" data-equipment-id="${escapeHtml(String(h.equipment_id))}">
      <div class="esq-trace-prec" title="${escapeHtml(
        uiText("UI_OP_ESQ_TRACE_PRECEDENCE", "Precedência")
      )}">${escapeHtml(String(h.precedence))}</div>
      <div class="esq-trace-hop-body">
        <div class="esq-trace-hop-top">
          <span class="esq-trace-role">${escapeHtml(roleLabel)}</span>
          <span class="esq-trace-type">${escapeHtml(
            String(h.type_label || h.type_code || "")
          )}</span>
          ${badgesHtml}
        </div>
        <div class="esq-trace-label">${escapeHtml(
          String(h.label || h.location_desc || `#${h.equipment_id}`)
        )}</div>
        ${renderPhasesPillsHtml(op)}
        <div class="esq-trace-keys-row" title="equipamento · pai · filho">
          <span><abbr title="chave">${escapeHtml(
            uiText("UI_OP_ESQ_TRACE_KEY", "chave")
          )}</abbr> <strong>${escapeHtml(String(h.equipment_id))}</strong></span>
          <span><abbr title="pai">${escapeHtml(
            uiText("UI_OP_ESQ_TRACE_PARENT", "pai")
          )}</abbr> <strong>${escapeHtml(parentTxt)}</strong></span>
          <span><abbr title="filho">${escapeHtml(
            uiText("UI_OP_ESQ_TRACE_CHILD", "filho")
          )}</abbr> <strong>${escapeHtml(childTxt)}</strong></span>
        </div>
        <div class="esq-trace-actions">${mapBtn}</div>
      </div>
    </article>`);
    if (i < hops.length - 1) {
      hopParts.push(`<div class="esq-trace-dep" aria-hidden="true">
        <div class="esq-trace-dep-line"></div>
        <span class="esq-trace-dep-label">${escapeHtml(
          uiText("UI_OP_ESQ_TRACE_DEPENDS", "depende ↓")
        )}</span>
      </div>`);
    }
  }

  const dir = data.direction ? String(data.direction) : "";
  root.innerHTML = `
    <div class="esq-schematic-header">
      <span class="esq-schematic-name">${escapeHtml(
        uiText("UI_OP_ESQ_MODE_TRACE", "Trilha")
      )}</span>
      <span class="esq-schematic-badge">trace</span>
      <span class="esq-schematic-vkv">${escapeHtml(dir)}</span>
    </div>
    <div class="esq-trace-keys-block">
      <h5 class="esq-subheading">${escapeHtml(
        uiText("UI_OP_ESQ_TRACE_KEYS_TITLE", "Chaves no caminho")
      )}</h5>
      <div class="esq-trace-keys" role="list">${keysHtml || "—"}</div>
    </div>
    <div class="esq-trace-spine" role="list">
      ${hopParts.join("") || `<p class="mock-hint">—</p>`}
    </div>`;

  root.querySelectorAll(".esq-trace-hop").forEach((hopEl) => {
    hopEl.addEventListener("click", (ev) => {
      if (ev.target.closest(".esq-map-btn")) return;
      const eqId = parseInt(hopEl.getAttribute("data-equipment-id") || "", 10);
      const vn = viewNodesByEqId.get(eqId);
      if (vn) {
        selectCircuitNodeEverywhere(vn);
      }
    });
  });

  if (esqLastDetail) {
    const firstVn =
      (esqSelectedNodeId != null &&
        (esqLastDetail.nodes || []).find((n) => Number(n.id) === Number(esqSelectedNodeId))) ||
      (hops.length && viewNodesByEqId.get(Number(hops[0].equipment_id))) ||
      null;
    renderOperDetailCircuitAndGraph(esqLastDetail, firstVn);
    renderSchematicCircuitOnMap(esqLastDetail, firstVn);
  }
}

async function loadSchematicTrace(fromId, toId) {
  const root = document.getElementById("esq-schematic-root");
  if (root) root.innerHTML = "";
  setEsqStatusMessage(i18nCache.UI_OP_STATUS_LOADING_SCHEMATIC || "A carregar…", false);
  try {
    const r = await fetch(`/api/trace/path?from=${fromId}&to=${toId}`, {
      headers: buildSessionHeaders(),
    });
    if (isForbiddenResponse(r)) {
      setEsqStatusMessage("Sem privilégio para ESQ (module.esq).", true);
      return;
    }
    if (!r.ok && r.status !== 404) {
      setEsqStatusMessage(
        i18nCache.UI_OP_ESQ_LOAD_FAIL || "Falha ao carregar a trilha.",
        true
      );
      return;
    }
    const data = await r.json();
    setEsqStatusMessage("", false);
    renderSchematicTrace(data);
  } catch (e) {
    console.error(e);
    setEsqStatusMessage(
      i18nCache.UI_OP_ESQ_LOAD_FAIL || "Falha ao carregar a trilha.",
      true
    );
  }
}

async function loadSchematicTraceFromView(viewId) {
  setEsqStatusMessage(i18nCache.UI_OP_STATUS_LOADING_SCHEMATIC || "A carregar…", false);
  try {
    const r = await fetch(`/api/schematic/views/${viewId}`, {
      headers: buildSessionHeaders(),
    });
    if (isForbiddenResponse(r)) {
      setEsqStatusMessage("Sem privilégio para ESQ (module.esq).", true);
      return;
    }
    if (!r.ok) throw new Error("view fail");
    const detail = await r.json();
    esqLastDetail = detail;
    populateEsqTraceSelects(detail.nodes || []);
    const fromId =
      esqFromEquipmentId || Number(document.getElementById("esq-from-select")?.value);
    const toId =
      esqToEquipmentId || Number(document.getElementById("esq-to-select")?.value);
    if (!Number.isFinite(fromId) || fromId < 1 || !Number.isFinite(toId) || toId < 1) {
      renderOperDetailCircuitAndGraph(detail, null);
      renderSchematicCircuitOnMap(detail, null);
      setEsqStatusMessage(
        uiText(
          "UI_OP_ESQ_FOCUS_EMPTY",
          "Este circuito não tem equipamentos GIS ligados para o Caminho de rede."
        ),
        true
      );
      const root = document.getElementById("esq-schematic-root");
      if (root) {
        root.innerHTML = `<p class="mock-hint">${escapeHtml(
          uiText(
            "UI_OP_ESQ_FOCUS_EMPTY",
            "Sem equipamentos ligados neste circuito para montar o Caminho de rede."
          )
        )}</p>`;
      }
      return;
    }
    renderOperDetailCircuitAndGraph(detail, null);
    renderSchematicCircuitOnMap(detail, null);
    await loadSchematicTrace(fromId, toId);
  } catch (e) {
    console.error(e);
    setEsqStatusMessage(
      i18nCache.UI_OP_ESQ_LOAD_FAIL || "Falha ao carregar o esquemático.",
      true
    );
  }
}

async function loadSchematicViewDetail(id) {
  if (!id) return;
  const root = document.getElementById("esq-schematic-root");
  if (root) {
    root.innerHTML = "";
  }
  setEsqStatusMessage(i18nCache.UI_OP_STATUS_LOADING_SCHEMATIC || "A carregar…", false);
  try {
    const r = await fetch(`/api/schematic/views/${id}`, {
      headers: buildSessionHeaders(),
    });
    if (isForbiddenResponse(r)) {
      setEsqStatusMessage("Sem privilégio para ESQ (module.esq).", true);
      return;
    }
    if (!r.ok) {
      setEsqStatusMessage(
        i18nCache.UI_OP_ESQ_LOAD_FAIL || "Falha ao carregar o esquemático.",
        true
      );
      return;
    }
    const detail = await r.json();
    esqLastDetail = detail;
    populateEsqTraceSelects(detail.nodes || []);
    setEsqStatusMessage("", false);
    renderSchematicDetail(detail);
  } catch (e) {
    console.error(e);
    setEsqStatusMessage(
      i18nCache.UI_OP_ESQ_LOAD_FAIL || "Falha ao carregar o esquemático.",
      true
    );
  }
}

async function loadMwmTeamRoutesSummary() {
  const el = document.getElementById("mwm-routes-48h-summary");
  if (!el) return;
  try {
    const res = await fetch("/api/mwm/team-routes?hours=48", {
      headers: buildSessionHeaders(),
    });
    if (isForbiddenResponse(res)) {
      el.textContent =
        i18nCache.UI_OP_MWM_ROUTES_48H_FORBIDDEN ||
        "Sem privilégio para consultar rotas operacionais (module.mwm).";
      return;
    }
    if (!res.ok) throw new Error("bad response");
    const data = await res.json();
    const n = data.count || 0;
    const metres = Array.isArray(data.routes)
      ? data.routes.reduce((acc, r) => acc + (parseFloat(r.length_m_approx) || 0), 0)
      : 0;
    const tpl =
      i18nCache.UI_OP_MWM_ROUTES_48H_SUMMARY ||
      "Rotas operacionais (últimas {hours} h): {count} traçado(s), ~{km} km.";
    el.textContent = tpl
      .replace("{hours}", String(data.hours || 48))
      .replace("{count}", String(n))
      .replace("{km}", (metres / 1000).toFixed(1));
  } catch (e) {
    console.error(e);
    el.textContent =
      i18nCache.UI_OP_MWM_ROUTES_48H_FAIL ||
      "Falha ao carregar rotas 48 h. Verifique a API e docs/mds/OPERATIONS_MWM.md.";
  }
}

function readMwmFilterState() {
  return {
    orgs: readMultiSelectValues("mwm-filter-org"),
    types: readMultiSelectValues("mwm-filter-type"),
    statuses: readMultiSelectValues("mwm-filter-status"),
    zones: readMultiSelectValues("mwm-filter-zone"),
    skills: readMultiSelectValues("mwm-filter-skill"),
  };
}

function teamPassesMwmFilters(r, f) {
  if (!f) return true;
  if (!multiSelectAllows(f.orgs, r.owner_org)) return false;
  if (!multiSelectAllows(f.types, r.team_type)) return false;
  if (!multiSelectAllows(f.statuses, r.status)) return false;
  if (!multiSelectAllows(f.zones, r.zone)) return false;
  if (!multiSelectAllows(f.skills, r.skill)) return false;
  return true;
}

function populateMwmFilterOptions(rows) {
  buildMultiSelect(
    "mwm-filter-org",
    uniqSorted(rows, "owner_org"),
    null,
    refreshMwmGridFromFilters
  );
  buildMultiSelect(
    "mwm-filter-type",
    uniqSorted(rows, "team_type"),
    null,
    refreshMwmGridFromFilters
  );
  buildMultiSelect(
    "mwm-filter-status",
    uniqSorted(rows, "status"),
    (v) => teamStatusLabel(v),
    refreshMwmGridFromFilters
  );
  buildMultiSelect(
    "mwm-filter-zone",
    uniqSorted(rows, "zone"),
    null,
    refreshMwmGridFromFilters
  );
  buildMultiSelect(
    "mwm-filter-skill",
    uniqSorted(rows, "skill"),
    null,
    refreshMwmGridFromFilters
  );
}

function buildTeamTableRow(r) {
  const tr = document.createElement("tr");
  const lat = r.lat != null ? parseFloat(r.lat) : NaN;
  const lng = r.lng != null ? parseFloat(r.lng) : NaN;
  const hasPos = !Number.isNaN(lat) && !Number.isNaN(lng);
  const statusSpan = document.createElement("span");
  statusSpan.className = teamStatusBadgeClass(r.status);
  statusSpan.textContent = teamStatusLabel(r.status);
  const mapBtn = hasPos
    ? `<button type="button" class="mock-btn-ir" data-i18n="UI_OP_GO_MAP" data-lat="${lat}" data-lng="${lng}">${i18nCache.UI_OP_GO_MAP || "Ir para"}</button>`
    : `<span class="mock-hint">—</span>`;
  tr.innerHTML = `
        <td>${escapeHtml(r.team_code)}</td>
        <td>${escapeHtml(r.leader_name || "—")}</td>
        <td>${escapeHtml(r.skill || "—")}</td>
        <td>${escapeHtml(r.team_type || "—")}</td>
        <td>${escapeHtml(r.owner_org || "—")}</td>
        <td>${escapeHtml(formatTs(r.last_coordinate_at))}</td>
        <td>${escapeHtml(formatTs(r.last_updated_at))}</td>
        <td>${escapeHtml(r.zone || "—")}</td>
        <td>${escapeHtml(r.member_count != null ? String(r.member_count) : "—")}</td>
        <td></td>
        <td>${mapBtn}</td>
      `;
  tr.querySelector("td:nth-child(10)").appendChild(statusSpan);
  tr.classList.add("team-row-api");
  tr.dataset.teamId = r.id != null ? String(r.id) : "";
  tr.dataset.teamCode = r.team_code ?? "";
  tr.dataset.leaderName = r.leader_name ?? "";
  tr.dataset.skill = r.skill ?? "";
  tr.dataset.teamType = r.team_type ?? "";
  tr.dataset.ownerOrg = r.owner_org ?? "";
  tr.dataset.zone = r.zone ?? "";
  tr.dataset.memberCount =
    r.member_count != null && r.member_count !== "" ? String(r.member_count) : "";
  tr.dataset.status = r.status ?? "";
  tr.dataset.lat = hasPos ? String(lat) : "";
  tr.dataset.lng = hasPos ? String(lng) : "";
  tr.setAttribute("role", "button");
  tr.tabIndex = 0;
  return tr;
}

function refreshMwmGridFromFilters() {
  const tbody = document.getElementById("teams-tbody");
  if (!tbody) return;
  const f = readMwmFilterState();
  const filtered = teamsListCache.filter((r) => teamPassesMwmFilters(r, f));
  tbody.innerHTML = "";
  filtered.forEach((r) => tbody.appendChild(buildTeamTableRow(r)));
  const total = teamsListCache.length;
  const n = filtered.length;
  if (total && n < total) {
    setTeamsStatusMessage(
      uiText("UI_OP_FILTER_COUNT_TEAMS", "{n} de {total} equipas")
        .replace("{n}", String(n))
        .replace("{total}", String(total)),
      false
    );
  } else {
    setTeamsStatusMessage(
      total ? "" : i18nCache.UI_OP_NO_TEAMS || "Sem equipes registradas.",
      false
    );
  }
  const lang = document.getElementById("select-language")?.value || "pt";
  loadTranslations(lang);
}

async function loadTeamsFromApi() {
  const tbody = document.getElementById("teams-tbody");
  if (!tbody) return;
  setTeamsStatusMessage(i18nCache.UI_OP_STATUS_LOADING_TEAMS || "Carregando equipes…", false);
  void loadMwmTeamRoutesSummary();
  try {
    const res = await fetch("/api/teams", {
      headers: buildSessionHeaders(),
    });
    if (isForbiddenResponse(res)) throw new Error("forbidden_mwm");
    if (!res.ok) throw new Error("bad response");
    const rows = await res.json();
    teamsListCache = rows;
    populateMwmFilterOptions(rows);
    syncOperacaoChromeVisibility();
    refreshMwmGridFromFilters();
  } catch (e) {
    teamsListCache = [];
    setTeamsStatusMessage(
      e && e.message === "forbidden_mwm"
        ? "Sem privilégio para MWM (module.mwm)."
        : "Falha ao carregar equipes. Verifique o serviço API (ver docs/mds/DEPLOY.md).",
      true
    );
  }
}

async function fetchAllSchematicDetailsForDashboard() {
  const viewsRes = await fetch("/api/schematic/views", { headers: buildSessionHeaders() });
  if (!viewsRes.ok) return [];
  const views = await viewsRes.json();
  const details = await Promise.all(
    views.map(async (v) => {
      try {
        const r = await fetch(`/api/schematic/views/${v.id}`, { headers: buildSessionHeaders() });
        if (!r.ok) return null;
        return await r.json();
      } catch {
        return null;
      }
    })
  );
  return details.filter(Boolean);
}

async function loadDmsLivePanel() {
  const root = document.getElementById("dms-live-root");
  if (!root) return;
  root.innerHTML = `<p class="mock-hint">A carregar ativos telemedidos e fronteiras de manobra…</p>`;
  try {
    const details = await fetchAllSchematicDetailsForDashboard();
    const rows = [];
    const seenEq = new Set();
    details.forEach((d) => {
      const dom = resolveViewUtilityDomain(d.view);
      const domInfo = resolveDomainTelemetryUnits(dom, d.view?.metadata);
      (d.nodes || []).forEach((n) => {
        const eqKey = n.equipment_id ? `eq:${n.equipment_id}` : `node:${n.id}`;
        if (seenEq.has(eqKey)) return;
        seenEq.add(eqKey);
        const op = deriveClientNodeOperationalState(n);
        const fCoord = schematicNodeFocusCoords(n);
        rows.push({
          domIcon: domInfo.icon,
          domLabel: domInfo.domainLabel,
          viewId: d.view?.id,
          node: n,
          op,
          fCoord,
        });
      });
    });
    if (!rows.length) {
      root.innerHTML = `<p class="mock-hint">Sem dispositivos telemedidos disponíveis.</p>`;
      return;
    }
    const trs = rows
      .map(({ domIcon, domLabel, node, op, fCoord }) => {
        const badges = buildClientDidacticBadges(op, false, [])
          .map(
            (b) =>
              `<span class="esq-didactic-badge esq-didactic-badge--${escapeHtml(
                b.severity
              )}">${escapeHtml(b.label_pt)}</span>`
          )
          .join(" ");
        const mapBtn = fCoord
          ? `<button type="button" class="mock-btn-ir esq-map-btn" data-lat="${fCoord.lat}" data-lng="${fCoord.lng}" data-map-source="${fCoord.source}">Ir para</button>`
          : "";
        const esqBtn =
          node.equipment_id != null
            ? `<button type="button" class="mock-btn-ir dms-open-esq-btn" data-equipment-id="${escapeHtml(
                String(node.equipment_id)
              )}" data-equipment-code="${escapeHtml(
                String(node.equipment_location_desc || node.label || "")
              )}">Ver no Unifilar</button>`
            : "";
        return `<tr>
          <td>${domIcon} ${escapeHtml(domLabel)}</td>
          <td><strong>${escapeHtml(String(node.label))}</strong><br/><span class="mock-hint">${escapeHtml(
          String(node.equipment_location_desc || "—")
        )}</span></td>
          <td>${badges}</td>
          <td>${renderPhasesPillsHtml(op)}</td>
          <td>${escapeHtml(op.monitoring_label_pt || "Telemedido")}</td>
          <td style="white-space:nowrap;">${mapBtn} ${esqBtn}</td>
        </tr>`;
      })
      .join("");
    root.innerHTML = `
      <table class="mock-table">
        <thead>
          <tr>
            <th>Setor</th>
            <th>Equipamento / Nó</th>
            <th>Estado Operacional</th>
            <th>Fases / Vias</th>
            <th>Supervisão SCADA</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>${trs}</tbody>
      </table>
    `;
    root.querySelectorAll(".dms-open-esq-btn").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        const eqId = parseInt(ev.currentTarget.getAttribute("data-equipment-id") || "", 10);
        const eqCode = ev.currentTarget.getAttribute("data-equipment-code") || "";
        if (Number.isFinite(eqId) && eqId > 0) {
          void focusEquipmentInSchematicPanel(eqId, eqCode);
        }
      });
    });
  } catch (e) {
    console.error("loadDmsLivePanel", e);
    root.innerHTML = `<p class="mock-hint">Falha ao carregar painel de telecomando DMS.</p>`;
  }
}

async function loadIndLivePanel() {
  const root = document.getElementById("ind-live-root");
  if (!root) return;
  root.innerHTML = `<p class="mock-hint">A calcular indicadores operacionais OMS / MWM / Rede…</p>`;
  try {
    const [woRes, teamsRes, details] = await Promise.all([
      fetch("/api/work-orders", { headers: buildSessionHeaders() }),
      fetch("/api/teams", { headers: buildSessionHeaders() }),
      fetchAllSchematicDetailsForDashboard(),
    ]);
    const orders = woRes.ok ? await woRes.json() : [];
    const teams = teamsRes.ok ? await teamsRes.json() : [];
    const openOrders = orders.filter(
      (o) => !["closed", "cancelled", "completed"].includes(String(o.status || "").toLowerCase())
    );
    const affectedClients = openOrders.reduce(
      (acc, o) => acc + (Number(o.affected_customers_count) || 0),
      0
    );
    const chiTotal = openOrders.reduce((acc, o) => {
      const cli = Number(o.affected_customers_count) || 0;
      const hrs = workOrderHoursOpen(o) || 1.0;
      return acc + cli * hrs;
    }, 0);
    const activeTeams = teams.filter((t) => String(t.status || "").toLowerCase() === "active");
    let holdCount = 0;
    let abnormalCount = 0;
    let tieCount = 0;
    const seen = new Set();
    details.forEach((d) => {
      (d.nodes || []).forEach((n) => {
        const k = n.equipment_id ? `eq:${n.equipment_id}` : `node:${n.id}`;
        if (seen.has(k)) return;
        seen.add(k);
        const op = deriveClientNodeOperationalState(n);
        if (op.has_hold_tag) holdCount += 1;
        if (op.is_abnormal_state) abnormalCount += 1;
        if (op.is_tie_switch) tieCount += 1;
      });
    });

    root.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:10px;margin-bottom:12px;">
        <div class="weather-card">
          <div class="weather-card__label">Ordens OMS Abertas</div>
          <div class="weather-card__value">${openOrders.length}</div>
          <div class="mock-hint">Em curso / Despachadas</div>
        </div>
        <div class="weather-card">
          <div class="weather-card__label">Clientes Afetados</div>
          <div class="weather-card__value" style="color:#fcd34d;">${affectedClients}</div>
          <div class="mock-hint">Soma decisória OMS</div>
        </div>
        <div class="weather-card">
          <div class="weather-card__label">CHI Acumulado (Est.)</div>
          <div class="weather-card__value" style="color:#fca5a5;">${Math.round(chiTotal)} cli·h</div>
          <div class="mock-hint">Clientes × Horas Abertas</div>
        </div>
        <div class="weather-card">
          <div class="weather-card__label">Equipes MWM Ativas</div>
          <div class="weather-card__value" style="color:#86efac;">${activeTeams.length} / ${teams.length}</div>
          <div class="mock-hint">Em turno operacional</div>
        </div>
        <div class="weather-card">
          <div class="weather-card__label">Anomalias &amp; Bloqueios LOTO</div>
          <div class="weather-card__value" style="color:#f87171;">${abnormalCount} anom · ${holdCount} LOTO</div>
          <div class="mock-hint">${tieCount} fronteiras NA monitoradas</div>
        </div>
      </div>
    `;
  } catch (e) {
    console.error("loadIndLivePanel", e);
    root.innerHTML = `<p class="mock-hint">Falha ao calcular indicadores operacionais.</p>`;
  }
}

async function loadSmtLivePanel() {
  const root = document.getElementById("smt-live-root");
  if (!root) return;
  root.innerHTML = `<p class="mock-hint">A carregar leituras de telemetria Multi-Utility…</p>`;
  try {
    const details = await fetchAllSchematicDetailsForDashboard();
    const edgeRows = [];
    details.forEach((d) => {
      const dom = resolveViewUtilityDomain(d.view);
      const domInfo = resolveDomainTelemetryUnits(dom, d.view?.metadata);
      const nodeMap = new Map((d.nodes || []).map((n) => [Number(n.id), n]));
      (d.edges || []).forEach((e) => {
        const nf = nodeMap.get(Number(e.from_node_id));
        const nt = nodeMap.get(Number(e.to_node_id));
        edgeRows.push({
          domIcon: domInfo.icon,
          domLabel: domInfo.domainLabel,
          viewName: d.view?.name || "",
          label: e.label || `${nf?.label || "?"} → ${nt?.label || "?"}`,
          val1: `${formatSchematicPowerKw(e.active_power_kw)} ${domInfo.primaryUnit}`,
          val2: `${formatSchematicPowerKw(e.reactive_power_kvar)} ${domInfo.secondaryUnit}`,
          kind: e.edge_kind === "tie_open" ? "Fronteira NA (Reserva)" : "Alimentação Em Carga",
        });
      });
    });
    const trs = edgeRows
      .map(
        (r) => `<tr>
          <td>${r.domIcon} ${escapeHtml(r.domLabel)}</td>
          <td><strong>${escapeHtml(r.label)}</strong><br/><span class="mock-hint">${escapeHtml(
          r.viewName
        )}</span></td>
          <td><code>${escapeHtml(r.val1)}</code></td>
          <td><code>${escapeHtml(r.val2)}</code></td>
          <td>${escapeHtml(r.kind)}</td>
        </tr>`
      )
      .join("");
    root.innerHTML = `
      <div class="mock-hint" style="margin-bottom:8px;padding:6px 10px;border:1px solid rgba(56,189,248,0.3);border-radius:6px;background:rgba(15,23,42,0.5);">
        🔌 <strong>Ponte de Contingência Legado Ativa:</strong> Extratores Smallworld GE (EO/Water/Gas/PNI), Oracle Spatial (<code>SDO_GEOMETRY</code>) e SCADA (DNP3/ICCP/IEC 61850) disponíveis em <code>POST /api/contingency/import-network</code> e <code>POST /api/scada/telemetry-event</code>.
      </div>
      <div class="mock-table-wrap">
        <table class="mock-table">
          <thead>
            <tr>
              <th>Setor</th>
              <th>Trecho / Instalação</th>
              <th>Grandeza Primária</th>
              <th>Grandeza Secundária</th>
              <th>Regime</th>
            </tr>
          </thead>
          <tbody>${trs}</tbody>
        </table>
      </div>
    `;
  } catch (e) {
    console.error("loadSmtLivePanel", e);
    root.innerHTML = `<p class="mock-hint">Falha ao carregar telemetria SMT.</p>`;
  }
}

async function loadAuditArchiveFromApi() {
  const tbody = document.getElementById("audit-archive-tbody");
  const evTbody = document.getElementById("audit-events-tbody");
  if (!tbody) return;
  setAuditStatusMessage(i18nCache.UI_OP_STATUS_LOADING_AUDIT || "A carregar arquivo…", false);
  try {
    const [res, evRes] = await Promise.all([
      fetch("/api/audit/operations-archive?limit=50", { headers: buildSessionHeaders() }),
      fetch("/api/events?limit=25", { headers: buildSessionHeaders() }),
    ]);
    if (isForbiddenResponse(res)) throw new Error("forbidden_aud");
    if (!res.ok) throw new Error("bad response");
    const rows = await res.json();
    tbody.innerHTML = "";
    if (rows.length === 0) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td colspan="4" class="mock-hint">${escapeHtml(i18nCache.UI_OP_AUD_EMPTY || "Nenhum registo de arquivo pré-delete.")}</td>`;
      tbody.appendChild(tr);
    } else {
      rows.forEach((r) => {
        const tr = document.createElement("tr");
        const tbl = r.source_schema && r.source_table ? `${r.source_schema}.${r.source_table}` : "—";
        tr.innerHTML = `
          <td><code>${escapeHtml(tbl)}</code></td>
          <td>${escapeHtml(r.source_id)}</td>
          <td>${escapeHtml(formatTs(r.archived_at))}</td>
          <td>${escapeHtml(r.archive_reason || "—")}</td>
        `;
        tbody.appendChild(tr);
      });
    }
    if (evTbody && evRes.ok) {
      const evRows = await evRes.json();
      evTbody.innerHTML = "";
      if (!evRows.length) {
        evTbody.innerHTML = `<tr><td colspan="4" class="mock-hint">Sem eventos registados em events.event.</td></tr>`;
      } else {
        evRows.forEach((ev) => {
          const tr = document.createElement("tr");
          tr.innerHTML = `
            <td>${escapeHtml(formatTs(ev.occurred_at))}</td>
            <td><code>${escapeHtml(ev.domain || "—")}</code></td>
            <td><code>${escapeHtml(ev.event_type || "—")}</code></td>
            <td>${escapeHtml(`${ev.aggregate_type || ""} #${ev.aggregate_id || ""}`)}</td>
          `;
          evTbody.appendChild(tr);
        });
      }
    }
    setAuditStatusMessage("", false);
  } catch (e) {
    setAuditStatusMessage(
      e && e.message === "forbidden_aud"
        ? "Sem privilégio para AUD (module.aud)."
        : "Falha ao carregar arquivo de auditoria. Verifique a API (ver docs/mds/DEPLOY.md).",
      true
    );
  }
}

async function loadUsersFromApi() {
  const tbody = document.getElementById("users-tbody");
  if (!tbody) return;
  setUsrStatusMessage(i18nCache.UI_OP_STATUS_LOADING_USERS || "A carregar utilizadores…", false);
  try {
    const [resUsers] = await Promise.all([
      fetch("/api/users", { headers: buildSessionHeaders() }),
      loadSecurityCatalog(),
    ]);
    if (!resUsers.ok) throw new Error("bad response");
    const rows = await resUsers.json();
    populateSecuritySelects();
    tbody.innerHTML = "";
    rows.forEach((u) => {
      const tr = document.createElement("tr");
      tr.setAttribute("data-user-id", String(u.id));
      tr.setAttribute("data-username", String(u.username || ""));
      tr.innerHTML = `
        <td>${escapeHtml(u.username)}</td>
        <td>${escapeHtml(u.email || "—")}</td>
        <td>${escapeHtml(u.group_name || "—")}</td>
        <td>${escapeHtml(u.access_type || "—")}</td>
        <td>${escapeHtml(userStatusLabel(u))}</td>
        <td>
          <button type="button" class="mock-btn mock-btn--xs user-toggle-active" data-user-id="${u.id}" data-next-active="${u.is_active === false ? "1" : "0"}">${u.is_active === false ? "Ativar" : "Desativar"}</button>
          <select class="user-group-select" data-user-id="${u.id}" style="max-width:180px;margin-left:6px;">
            <option value="">Grupo…</option>
            ${securityGroupCatalog
              .map(
                (g) =>
                  `<option value="${g.id}" ${
                    Number(g.id) === Number(u.group_id) ? "selected" : ""
                  }>${escapeHtml(g.name)}</option>`
              )
              .join("")}
          </select>
        </td>
      `;
      tbody.appendChild(tr);
    });
    const sessionSel = document.getElementById("session-user-select");
    if (sessionSel) {
      const current = localStorage.getItem("tabgis.sessionUserId") || "";
      const opts = rows
        .map((u) => `<option value="${u.id}">${escapeHtml(u.username || `#${u.id}`)}</option>`)
        .join("");
      sessionSel.innerHTML = `<option value="">Sem utilizador simulado</option>${opts}`;
      if (current && rows.some((u) => String(u.id) === current)) {
        sessionSel.value = current;
        sessionUserId = Number(current);
      } else {
        sessionSel.value = "";
        sessionUserId = null;
      }
    }
    await refreshSessionEffectiveAccess();
    renderGroupPrivilegeEditor(document.getElementById("security-group-select")?.value || "");
    setUsrStatusMessage("", false);
  } catch {
    setUsrStatusMessage(
      'Falha ao carregar utilizadores. Verifique API (ver docs/mds/DEPLOY.md).',
      true
    );
  }
}

function setOrderSheetFetchStatus(msg, isError) {
  const el = document.getElementById("wo-sheet-fetch-status");
  if (!el) return;
  el.textContent = msg;
  el.hidden = !msg;
  el.style.color = isError ? "var(--danger, #f87171)" : "";
}

function closeOrderSheetModal() {
  const modal = document.getElementById("modal-order-sheet");
  if (!modal) return;
  modal.style.display = "none";
  modal.setAttribute("aria-hidden", "true");
}

async function openOrderSheetModal(orderId) {
  const modal = document.getElementById("modal-order-sheet");
  if (!modal) return;
  selectedWorkOrderId = String(orderId);
  modal.style.display = "flex";
  modal.setAttribute("aria-hidden", "false");
  setOrderSheetFetchStatus(i18nCache.UI_OP_STATUS_LOADING_SHEET || "A carregar folha…", false);
  const sub = document.getElementById("wo-sheet-code-sub");
  if (sub) sub.textContent = "";
  try {
    const res = await fetch(`/api/work-orders/${orderId}`);
    if (!res.ok) throw new Error("fetch fail");
    const data = await res.json();
    const o = data.order;
    if (sub) sub.textContent = o.order_code || `#${o.id}`;
    document.getElementById("wo-sheet-summary").value = o.summary || "";
    document.getElementById("wo-sheet-description").value = o.description || "";
    document.getElementById("wo-sheet-status").value = o.status || "open";
    document.getElementById("wo-sheet-priority").value = o.priority || "";
    document.getElementById("wo-sheet-order-type").value = o.order_type || "incident";
    document.getElementById("wo-sheet-org").value = o.organization_label || "";
    document.getElementById("wo-sheet-municipality").value = o.municipality_name || "";
    document.getElementById("wo-sheet-neighborhood").value = o.neighborhood_name || "";
    document.getElementById("wo-sheet-equipment").value = o.equipment_code || "";
    document.getElementById("wo-sheet-feeder").value = o.feeder_code || "";
    document.getElementById("wo-sheet-affected").value =
      o.affected_customers_count != null ? String(o.affected_customers_count) : "0";
    document.getElementById("wo-sheet-prio-score").value =
      o.priority_score != null ? String(o.priority_score) : "";
    document.getElementById("wo-sheet-lat").value = o.focus_lat != null ? String(o.focus_lat) : "";
    document.getElementById("wo-sheet-lng").value = o.focus_lng != null ? String(o.focus_lng) : "";
    document.getElementById("wo-sheet-flag-safety").checked = !!o.flag_safety_risk;
    document.getElementById("wo-sheet-flag-crit").checked = !!o.flag_critical_infra;
    document.getElementById("wo-sheet-flag-cb").checked = !!o.flag_customer_callback;
    const meta = document.getElementById("wo-sheet-readonly-meta");
    if (meta) {
      meta.textContent = `${uiText("UI_OP_SHEET_META_TEAM", "Equipa")}: ${o.team_code || "—"} · ${uiText(
        "UI_OP_DETAIL_OWNER",
        "Responsável"
      )}: ${o.owner_username || "—"} · ${uiText("UI_OP_DETAIL_LOCKED_BY", "Bloqueio")}: ${
        o.locked_by_username || "—"
      } · ${uiText("UI_OP_DETAIL_CREATED", "Criada")}: ${formatTs(o.created_at)} · ${uiText(
        "UI_OP_COL_COMPLAINTS",
        "Recl."
      )}: ${o.complaints_linked_count ?? "—"}`;
    }
    const ttbody = document.getElementById("wo-sheet-tasks-tbody");
    if (ttbody) {
      ttbody.innerHTML = "";
      (data.tasks || []).forEach((t) => {
        const tr = document.createElement("tr");
        const st = (t.status || "").toLowerCase();
        const canStart = st !== "in_progress" && st !== "completed";
        const canComplete = st === "in_progress" || st === "open" || st === "scheduled";
        const canReopen = st === "completed";
        tr.innerHTML = `
          <td>${escapeHtml(String(t.sequence_no))}</td>
          <td>${escapeHtml(t.summary || "—")}</td>
          <td>${escapeHtml(t.status || "—")}</td>
          <td>${escapeHtml(t.notes || "—")}</td>
          <td class="wo-task-actions">
            <button type="button" class="mock-btn mock-btn--xs wo-task-patch" data-task-id="${t.id}" data-new-status="in_progress" ${canStart ? "" : "disabled"}>${escapeHtml(
          i18nCache.UI_OP_TASK_START || "Em curso"
        )}</button>
            <button type="button" class="mock-btn mock-btn--xs wo-task-patch" data-task-id="${t.id}" data-new-status="completed" ${canComplete ? "" : "disabled"}>${escapeHtml(
          i18nCache.UI_OP_TASK_DONE || "Concluir"
        )}</button>
            <button type="button" class="mock-btn mock-btn--xs wo-task-patch" data-task-id="${t.id}" data-new-status="open" ${canReopen ? "" : "disabled"}>${escapeHtml(
          i18nCache.UI_OP_TASK_REOPEN || "Reabrir"
        )}</button>
          </td>`;
        ttbody.appendChild(tr);
      });
      if (!data.tasks?.length) {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td colspan="5" class="mock-hint">${escapeHtml(
          i18nCache.UI_OP_TASKS_EMPTY || "Sem tarefas registadas."
        )}</td>`;
        ttbody.appendChild(tr);
      }
    }
    const ctbody = document.getElementById("wo-sheet-complaints-tbody");
    if (ctbody) {
      ctbody.innerHTML = "";
      (data.complaints || []).forEach((c) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${escapeHtml(c.complaint_ref || "—")}</td>
          <td>${escapeHtml(c.channel || "—")}</td>
          <td>${escapeHtml(c.caller_name || "—")}</td>
          <td>${escapeHtml(c.status || "—")}</td>
          <td>${escapeHtml(c.summary || "—")}</td>
          <td>${escapeHtml(formatTs(c.received_at))}</td>`;
        ctbody.appendChild(tr);
      });
      if (!data.complaints?.length) {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td colspan="6" class="mock-hint">${escapeHtml(
          i18nCache.UI_OP_COMPLAINTS_EMPTY || "Sem reclamações ligadas."
        )}</td>`;
        ctbody.appendChild(tr);
      }
    }
    setOrderSheetFetchStatus("", false);
    const lang = document.getElementById("select-language")?.value || "pt";
    loadTranslations(lang);
  } catch {
    setOrderSheetFetchStatus(
      i18nCache.UI_OP_SHEET_LOAD_FAIL ||
        "Falha ao carregar a folha. Aplique infra/sql/06_work_order_sheet_model.sql se ainda não aplicou.",
      true
    );
  }
}

function teamRowToDetailObject(tr) {
  return {
    id: tr.dataset.teamId != null && tr.dataset.teamId !== "" ? Number(tr.dataset.teamId) : null,
    team_code: tr.dataset.teamCode || "",
    leader_name: tr.dataset.leaderName || "",
    skill: tr.dataset.skill || "",
    team_type: tr.dataset.teamType || "",
    owner_org: tr.dataset.ownerOrg || "",
    zone: tr.dataset.zone || "",
    member_count:
      tr.dataset.memberCount != null && tr.dataset.memberCount !== ""
        ? Number(tr.dataset.memberCount)
        : null,
    status: tr.dataset.status || "",
    lat: tr.dataset.lat != null && tr.dataset.lat !== "" ? Number(tr.dataset.lat) : null,
    lng: tr.dataset.lng != null && tr.dataset.lng !== "" ? Number(tr.dataset.lng) : null,
  };
}

(function initOperacaoPanelActions() {
  const panels = document.querySelector(".operacao-panels");
  if (!panels) return;

  panels.addEventListener("click", (e) => {
    const woMapBtn = e.target.closest(".mock-btn-wo-map");
    if (woMapBtn) {
      e.stopPropagation();
      const lat = parseFloat(woMapBtn.getAttribute("data-lat") || "");
      const lng = parseFloat(woMapBtn.getAttribute("data-lng") || "");
      const row = woMapBtn.closest(".order-row-api");
      const oid = row?.getAttribute("data-order-id");
      selectWorkOrderFocus(oid, lat, lng, { focusMap: true });
      return;
    }

    const esqMapBtn = e.target.closest(".esq-map-btn");
    if (esqMapBtn) {
      e.stopPropagation();
      const lat = parseFloat(esqMapBtn.getAttribute("data-lat") || "");
      const lng = parseFloat(esqMapBtn.getAttribute("data-lng") || "");
      if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
        const fromGis = esqMapBtn.getAttribute("data-map-source") === "gis";
        focusOperationalMapOnSchematicElement(lat, lng, { fromGis });
      }
      return;
    }

    const irBtn = e.target.closest(".mock-btn-ir");
    if (irBtn && !irBtn.classList.contains("mock-btn-wo-map")) {
      const lat = parseFloat(irBtn.getAttribute("data-lat") || "");
      const lng = parseFloat(irBtn.getAttribute("data-lng") || "");
      if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
        focusMapWithVias(lat, lng, MAP_FOCUS_ZOOM_TEAM);
        setStatus(
          i18nCache.UI_OP_STATUS_MAP_CENTERED ||
            "Mapa centrado na última posição conhecida da equipe."
        );
      }
      return;
    }

    const openBtn = e.target.closest(".mock-btn-open-order");
    if (openBtn) {
      e.stopPropagation();
      const row = openBtn.closest(".order-row-api");
      const id = row?.getAttribute("data-order-id");
      const full = id ? workOrderRowsById.get(String(id)) : null;
      if (full) renderOperDetailWorkOrder(full);
      if (id) openOrderSheetModal(id);
      return;
    }

    const teamRow = e.target.closest(".team-row-api");
    if (teamRow && !e.target.closest("button")) {
      loadAndRenderOperDetailTeam(teamRowToDetailObject(teamRow));
      return;
    }

    const row = e.target.closest(".order-row-api");
    if (row && !e.target.closest("button")) {
      const id = row.getAttribute("data-order-id");
      const full = id ? workOrderRowsById.get(String(id)) : null;
      if (id) {
        selectedWorkOrderId = String(id);
        highlightOmsOrderRow(id);
        rebuildWorkOrderMarkers(getOmsSortedRows());
      }
      if (full) renderOperDetailWorkOrder(full);
    }
  });

  panels.addEventListener("dblclick", (e) => {
    const row = e.target.closest(".order-row-api");
    if (!row || e.target.closest("button")) return;
    const id = row.getAttribute("data-order-id");
    if (!id) return;
    selectedWorkOrderId = String(id);
    highlightOmsOrderRow(id);
    rebuildWorkOrderMarkers(getOmsSortedRows());
    const full = workOrderRowsById.get(String(id));
    if (full) renderOperDetailWorkOrder(full);
    openOrderSheetModal(id);
  });

  panels.addEventListener("keydown", (e) => {
    const teamRow = e.target.closest?.(".team-row-api");
    if (teamRow && !e.target.closest("button")) {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      loadAndRenderOperDetailTeam(teamRowToDetailObject(teamRow));
      return;
    }
    const row = e.target.closest?.(".order-row-api");
    if (!row || e.target.closest("button")) return;
    if (e.key === "Enter" && e.ctrlKey) {
      e.preventDefault();
      const id = row.getAttribute("data-order-id");
      const full = id ? workOrderRowsById.get(String(id)) : null;
      if (full) renderOperDetailWorkOrder(full);
      if (id) openOrderSheetModal(id);
      return;
    }
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    const id = row.getAttribute("data-order-id");
    const full = id ? workOrderRowsById.get(String(id)) : null;
    if (full) renderOperDetailWorkOrder(full);
  });
})();

document.getElementById("btn-close-order-sheet")?.addEventListener("click", closeOrderSheetModal);

document.getElementById("modal-order-sheet")?.addEventListener("click", (ev) => {
  if (ev.target.id === "modal-order-sheet") closeOrderSheetModal();
});

document.getElementById("modal-order-sheet")?.addEventListener("click", async (ev) => {
  const patchBtn = ev.target.closest(".wo-task-patch");
  if (patchBtn && !patchBtn.disabled) {
    const taskId = patchBtn.getAttribute("data-task-id");
    const newStatus = patchBtn.getAttribute("data-new-status");
    if (!selectedWorkOrderId || !taskId || !newStatus) return;
    try {
      const res = await fetch(`/api/work-orders/${selectedWorkOrderId}/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("patch task");
      setStatus(i18nCache.UI_OP_TASK_STATUS_OK || "Tarefa actualizada.");
      await openOrderSheetModal(selectedWorkOrderId);
    } catch {
      setStatus("Falha ao actualizar tarefa. Verifique a API (ver docs/mds/DEPLOY.md).");
    }
    return;
  }

  if (ev.target.closest("#btn-wo-add-task")) {
    ev.preventDefault();
    const summary = document.getElementById("wo-new-task-summary")?.value?.trim() || "";
    if (!summary) {
      setStatus(i18nCache.UI_OP_TASK_SUMMARY_REQUIRED || "Indique o resumo da tarefa.");
      return;
    }
    const notes = document.getElementById("wo-new-task-notes")?.value?.trim() || null;
    const status = document.getElementById("wo-new-task-status")?.value || "open";
    if (!selectedWorkOrderId) return;
    try {
      const res = await fetch(`/api/work-orders/${selectedWorkOrderId}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary, notes, status }),
      });
      if (!res.ok) throw new Error("post task");
      document.getElementById("wo-new-task-summary").value = "";
      document.getElementById("wo-new-task-notes").value = "";
      setStatus(i18nCache.UI_OP_TASK_ADDED || "Tarefa criada.");
      await openOrderSheetModal(selectedWorkOrderId);
      await loadWorkOrdersFromApi();
    } catch {
      setStatus("Falha ao criar tarefa. Verifique a API (ver docs/mds/DEPLOY.md).");
    }
  }
});

document.getElementById("btn-order-sheet-save")?.addEventListener("click", async () => {
  if (!selectedWorkOrderId) return;
  const body = {
    summary: document.getElementById("wo-sheet-summary")?.value ?? "",
    description: document.getElementById("wo-sheet-description")?.value ?? "",
    status: document.getElementById("wo-sheet-status")?.value,
    priority: document.getElementById("wo-sheet-priority")?.value || null,
    order_type: document.getElementById("wo-sheet-order-type")?.value,
    organization_label: document.getElementById("wo-sheet-org")?.value || null,
    municipality_name: document.getElementById("wo-sheet-municipality")?.value || null,
    neighborhood_name: document.getElementById("wo-sheet-neighborhood")?.value || null,
    equipment_code: document.getElementById("wo-sheet-equipment")?.value || null,
    feeder_code: document.getElementById("wo-sheet-feeder")?.value || null,
    affected_customers_count: parseInt(document.getElementById("wo-sheet-affected")?.value || "0", 10),
    priority_score: document.getElementById("wo-sheet-prio-score")?.value
      ? parseInt(document.getElementById("wo-sheet-prio-score").value, 10)
      : null,
    flag_safety_risk: document.getElementById("wo-sheet-flag-safety")?.checked ?? false,
    flag_critical_infra: document.getElementById("wo-sheet-flag-crit")?.checked ?? false,
    flag_customer_callback: document.getElementById("wo-sheet-flag-cb")?.checked ?? false,
  };
  const latStr = document.getElementById("wo-sheet-lat")?.value?.trim();
  const lngStr = document.getElementById("wo-sheet-lng")?.value?.trim();
  if (latStr !== "") {
    const x = parseFloat(latStr);
    if (!Number.isNaN(x)) body.focus_lat = x;
  }
  if (lngStr !== "") {
    const y = parseFloat(lngStr);
    if (!Number.isNaN(y)) body.focus_lng = y;
  }
  if (body.priority_score !== null && Number.isNaN(body.priority_score)) delete body.priority_score;
  try {
    const res = await fetch(`/api/work-orders/${selectedWorkOrderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("patch fail");
    setStatus(i18nCache.UI_OP_SHEET_SAVED || "Folha guardada.");
    await loadWorkOrdersFromApi();
    await openOrderSheetModal(selectedWorkOrderId);
    const full = workOrderRowsById.get(String(selectedWorkOrderId));
    if (full) renderOperDetailWorkOrder(full);
    if (typeof loadMwmOperationalTeamRoutes === "function") {
      void loadMwmOperationalTeamRoutes();
    }
    if (typeof loadMwmTeamRoutesSummary === "function") {
      void loadMwmTeamRoutesSummary();
    }
  } catch {
    setStatus("Falha ao guardar folha. Verifique a API (ver docs/mds/DEPLOY.md).");
  }
});

document.getElementById("btn-order-sheet-assume-lock")?.addEventListener("click", async () => {
  if (!selectedWorkOrderId) return;
  const uid = await resolvePocLockUserId();
  if (uid == null) {
    setStatus(
      "Não foi possível reservar edição: crie o utilizador «operador1» ou outro perfil OPERACAO em Utilizadores."
    );
    return;
  }
  try {
    const res = await fetch(`/api/work-orders/${selectedWorkOrderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locked_by_id: uid }),
    });
    if (!res.ok) throw new Error("patch fail");
    setStatus(i18nCache.UI_OP_LOCK_OK || "Edição reservada.");
    loadWorkOrdersFromApi();
    openOrderSheetModal(selectedWorkOrderId);
  } catch {
    setStatus("Falha ao reservar edição. Verifique a API (ver docs/mds/DEPLOY.md).");
  }
});

document.getElementById("btn-order-sheet-release-lock")?.addEventListener("click", async () => {
  if (!selectedWorkOrderId) return;
  try {
    const res = await fetch(`/api/work-orders/${selectedWorkOrderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locked_by_id: null }),
    });
    if (!res.ok) throw new Error("patch fail");
    setStatus(i18nCache.UI_OP_LOCK_RELEASED || "Reserva de edição libertada.");
    loadWorkOrdersFromApi();
    openOrderSheetModal(selectedWorkOrderId);
  } catch {
    setStatus("Falha ao libertar edição. Verifique a API (ver docs/mds/DEPLOY.md).");
  }
});

document.getElementById("form-new-user")?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.target;
  const fd = new FormData(form);
  const body = {
    username: fd.get("username"),
    email: fd.get("email") || null,
    first_name: fd.get("first_name") || null,
    last_name: fd.get("last_name") || null,
    access_type: fd.get("access_type") || "CONSULTA",
    group_id: fd.get("group_id") || null,
  };
  try {
    const res = await fetch("/api/users", {
      method: "POST",
      headers: buildSessionHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("post fail");
    form.reset();
    setUsrStatusMessage(i18nCache.UI_OP_USER_CREATED || "Utilizador criado.", false);
    loadUsersFromApi();
  } catch {
    setUsrStatusMessage(
      i18nCache.UI_OP_USER_CREATE_FAIL || "Não foi possível criar (username duplicado?).",
      true
    );
  }
});

document.getElementById("users-tbody")?.addEventListener("click", async (ev) => {
  const toggle = ev.target.closest(".user-toggle-active");
  if (!toggle) return;
  const uid = Number(toggle.getAttribute("data-user-id"));
  const nextActive = toggle.getAttribute("data-next-active") === "1";
  if (!Number.isFinite(uid)) return;
  try {
    const res = await fetch(`/api/users/${uid}`, {
      method: "PATCH",
      headers: buildSessionHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ is_active: nextActive }),
    });
    if (!res.ok) throw new Error("patch user");
    setUsrStatusMessage(
      nextActive ? "Colaborador ativado." : "Colaborador desativado.",
      false
    );
    await loadUsersFromApi();
  } catch {
    setUsrStatusMessage("Falha ao alterar estado do colaborador.", true);
  }
});

document.getElementById("users-tbody")?.addEventListener("change", async (ev) => {
  const sel = ev.target.closest(".user-group-select");
  if (!sel) return;
  const uid = Number(sel.getAttribute("data-user-id"));
  const gidRaw = sel.value;
  const gid = gidRaw === "" ? null : Number(gidRaw);
  if (!Number.isFinite(uid)) return;
  try {
    const res = await fetch(`/api/users/${uid}/group`, {
      method: "PATCH",
      headers: buildSessionHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ group_id: gid }),
    });
    if (!res.ok) throw new Error("patch group");
    setUsrStatusMessage("Grupo do colaborador atualizado.", false);
    await loadUsersFromApi();
  } catch {
    setUsrStatusMessage("Falha ao atualizar grupo do colaborador.", true);
  }
});

document.getElementById("security-group-select")?.addEventListener("change", (ev) => {
  renderGroupPrivilegeEditor(ev.target.value);
});

document.getElementById("btn-security-group-save")?.addEventListener("click", async () => {
  const gid = Number(document.getElementById("security-group-select")?.value || "");
  if (!Number.isFinite(gid)) {
    setUsrStatusMessage("Selecione um grupo para guardar privilégios.", true);
    return;
  }
  const codes = Array.from(document.querySelectorAll(".security-priv-cb"))
    .filter((cb) => cb.checked)
    .map((cb) => cb.getAttribute("data-code"))
    .filter((c) => !!c);
  try {
    const res = await fetch(`/api/security/groups/${gid}/privileges`, {
      method: "PUT",
      headers: buildSessionHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ privilege_codes: codes }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "save");
    }
    setUsrStatusMessage("Privilégios do grupo guardados.", false);
    await loadUsersFromApi();
    document.getElementById("security-group-select").value = String(gid);
    renderGroupPrivilegeEditor(gid);
  } catch (e) {
    setUsrStatusMessage(e.message || "Falha ao guardar privilégios do grupo.", true);
  }
});


const REF_TYPE_SECTION_LABELS = {
  equipment_type: "Tipo de equipamento",
  network_type: "Tipo de rede",
  network_level: "Nível / instalação",
  connection_state: "Estado de ligação",
  work_order_type: "Tipo de ordem de serviço",
  task_type: "Tipo de tarefa",
  call_type: "Tipo de chamada / incidente",
};

function setRefTypesStatus(msg, isError) {
  const el = document.getElementById("ref-types-status");
  if (!el) return;
  el.textContent = msg || "";
  el.hidden = !msg;
  el.style.color = isError ? "var(--danger, #f87171)" : "";
}

function renderRefTypesToRoot(data) {
  const root = document.getElementById("ref-types-tables-root");
  if (!root) return;
  root.innerHTML = "";
  const tables = Object.keys(data).sort();
  tables.forEach((table) => {
    const rows = data[table];
    if (!Array.isArray(rows)) return;
    const sec = document.createElement("section");
    sec.className = "ref-type-block";
    const h = document.createElement("h4");
    h.textContent = REF_TYPE_SECTION_LABELS[table] || table;
    const tbl = document.createElement("table");
    tbl.className = "mock-table";
    tbl.innerHTML =
      "<thead><tr><th>code</th><th>label_en</th><th>label_pt</th></tr></thead>";
    const tb = document.createElement("tbody");
    rows.forEach((row) => {
      const tr = document.createElement("tr");
      tr.dataset.refTable = table;
      tr.dataset.refId = String(row.id);
      tr.innerHTML = `<td><code>${escapeHtml(row.code || "")}</code></td>
        <td><input type="text" class="table-input ref-lbl-en" value="${escapeHtml(row.label_en || "")}" /></td>
        <td><input type="text" class="table-input ref-lbl-pt" value="${escapeHtml(row.label_pt || "")}" /></td>`;
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    sec.appendChild(h);
    sec.appendChild(tbl);
    root.appendChild(sec);
  });
}

function readRefTypesPayloadFromDom() {
  const root = document.getElementById("ref-types-tables-root");
  if (!root) return {};
  const out = {};
  root.querySelectorAll("tbody tr[data-ref-table]").forEach((tr) => {
    const table = tr.getAttribute("data-ref-table");
    const id = Number(tr.getAttribute("data-ref-id"));
    if (!table || !Number.isFinite(id)) return;
    const label_en = tr.querySelector(".ref-lbl-en")?.value ?? "";
    const label_pt = tr.querySelector(".ref-lbl-pt")?.value ?? "";
    if (!out[table]) out[table] = [];
    out[table].push({ id, label_en, label_pt });
  });
  return out;
}

async function loadRefTypesFromApi() {
  setRefTypesStatus("A carregar tipos de domínio (ref.*)…", false);
  try {
    const res = await fetch("/api/ref/types", {
      headers: buildSessionHeaders(),
    });
    if (isForbiddenResponse(res)) {
      setRefTypesStatus("Sem privilégio para ref.* (config.ref_types).", true);
      return;
    }
    if (!res.ok) throw new Error("bad");
    const data = await res.json();
    renderRefTypesToRoot(data);
    setRefTypesStatus("", false);
  } catch {
    setRefTypesStatus("Falha ao carregar ref.* (ver API e schema 04).", true);
  }
}

async function saveRefTypesFromApi() {
  if (!canPrivilege("config.ref_types")) {
    setRefTypesStatus("Operação bloqueada: falta privilégio config.ref_types.", true);
    return;
  }
  const body = readRefTypesPayloadFromDom();
  setRefTypesStatus("A guardar…", false);
  try {
    const res = await fetch("/api/ref/types", {
      method: "PUT",
      headers: buildSessionHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || res.statusText);
    }
    setRefTypesStatus("Guardado.", false);
    await loadRefTypesFromApi();
  } catch (e) {
    setRefTypesStatus(e.message || "Falha ao guardar.", true);
  }
}

// Lógica do Modal de Traduções (Configurações)
const modalTranslations = document.getElementById("modal-translations");
const modalVisualization = document.getElementById("modal-visualization");
const modalUsers = document.getElementById("modal-users");
const modalRefTypes = document.getElementById("modal-ref-types");
const btnOpenTranslations = document.getElementById("btn-open-translations");
const btnCloseTranslations = document.getElementById("btn-close-translations");
const btnOpenVisualization = document.getElementById("btn-open-visualization");
const btnCloseVisualization = document.getElementById("btn-close-visualization");
const btnOpenUsers = document.getElementById("btn-open-users");
const btnCloseUsers = document.getElementById("btn-close-users");
const btnOpenRefTypes = document.getElementById("btn-open-ref-types");
const btnCloseRefTypes = document.getElementById("btn-close-ref-types");
const btnRefTypesReload = document.getElementById("btn-ref-types-reload");
const btnRefTypesSave = document.getElementById("btn-ref-types-save");
const configDropdown = document.querySelector(".config-dropdown");
const selectLanguage = document.getElementById("select-language");

btnOpenTranslations.addEventListener("click", () => {
  modalTranslations.style.display = "flex";
  // Fecha o dropdown quando abre a modal
  if (configDropdown) configDropdown.removeAttribute("open");
});

btnCloseTranslations.addEventListener("click", () => {
  modalTranslations.style.display = "none";
});

if (btnOpenVisualization && modalVisualization) {
  btnOpenVisualization.addEventListener("click", () => {
    modalVisualization.style.display = "flex";
    if (configDropdown) configDropdown.removeAttribute("open");
  });
}

if (btnCloseVisualization && modalVisualization) {
  btnCloseVisualization.addEventListener("click", () => {
    modalVisualization.style.display = "none";
  });
}

if (btnOpenUsers && modalUsers) {
  btnOpenUsers.addEventListener("click", () => {
    modalUsers.style.display = "flex";
    modalUsers.setAttribute("aria-hidden", "false");
    if (configDropdown) configDropdown.removeAttribute("open");
    loadUsersFromApi();
  });
}
if (btnCloseUsers && modalUsers) {
  btnCloseUsers.addEventListener("click", () => {
    modalUsers.style.display = "none";
    modalUsers.setAttribute("aria-hidden", "true");
  });
}

document.getElementById("session-user-select")?.addEventListener("change", async (ev) => {
  const raw = ev.target.value;
  if (!raw) {
    sessionUserId = null;
    localStorage.removeItem("tabgis.sessionUserId");
  } else {
    sessionUserId = Number(raw);
    localStorage.setItem("tabgis.sessionUserId", String(raw));
  }
  await refreshSessionEffectiveAccess();
});

if (btnOpenRefTypes && modalRefTypes) {
  btnOpenRefTypes.addEventListener("click", () => {
    modalRefTypes.style.display = "flex";
    modalRefTypes.setAttribute("aria-hidden", "false");
    if (configDropdown) configDropdown.removeAttribute("open");
    loadRefTypesFromApi();
  });
}
if (btnCloseRefTypes && modalRefTypes) {
  btnCloseRefTypes.addEventListener("click", () => {
    modalRefTypes.style.display = "none";
    modalRefTypes.setAttribute("aria-hidden", "true");
  });
}
btnRefTypesReload?.addEventListener("click", () => loadRefTypesFromApi());
btnRefTypesSave?.addEventListener("click", () => saveRefTypesFromApi());

const btnOpenHelp = document.getElementById("btn-open-help");
if (btnOpenHelp) {
  btnOpenHelp.addEventListener("click", () => {
    if (configDropdown) configDropdown.removeAttribute("open");
    const base = window.location.origin + (window.location.pathname.replace(/\/[^/]*$/, "") || "");
    window.open(`${base}/help.html`, "_blank", "noopener,noreferrer");
  });
}

selectLanguage.addEventListener("change", async (e) => {
  const lang = e.target.value;
  const label = e.target.options[e.target.selectedIndex].text;
  if (configDropdown) configDropdown.removeAttribute("open");

  // Mensagem só depois do fetch: evita que operações assíncronas posteriores
  // (ex.: WFS de municípios) sobrescrevam o log antes de concluir as traduções.
  const translations = await loadTranslations(lang);
  if (translations) {
    const prefix =
      translations.UI_STATUS_LANG_PREFIX || "Idioma da sessão alterado para:";
    setStatus(`${prefix} ${label}`);
  }
});

/**
 * Carrega traduções da API e aplica a elementos [data-i18n].
 * @param {string} lang código ISO (en, pt, es, it)
 * @returns {Promise<Record<string, string>|null>} mapa de chaves ou null em erro
 */
async function loadTranslations(lang) {
  try {
    const res = await fetch(`/api/translations/${lang}`);
    if (!res.ok) throw new Error("Failed to fetch translations");
    const translations = await res.json();
    i18nCache = translations;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (translations[key]) {
        el.textContent = translations[key];
      }
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (translations[key]) {
        el.setAttribute("placeholder", translations[key]);
      }
    });
    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      const key = el.getAttribute("data-i18n-title");
      if (translations[key]) {
        el.setAttribute("title", translations[key]);
      }
    });
    return translations;
  } catch (error) {
    console.error("Error loading translations:", error);
    setStatus("Falha ao carregar traduções da API.");
    return null;
  }
}

// Load initial translations based on selected language
loadTranslations(selectLanguage.value);

// Fechar os painéis e modais ao clicar fora
document.addEventListener("click", (event) => {
  const details = document.querySelectorAll("details.panel-section, details.config-dropdown");
  details.forEach((detail) => {
    if (detail.open && !detail.contains(event.target)) {
      // Ignorar cliques no próprio botão (summary) que já são tratados nativamente
      if (!event.target.closest("summary")) {
        detail.removeAttribute("open");
      }
    }
  });

  // Fechar modal ao clicar na overlay escura (fora do modal-content)
  if (event.target === modalTranslations) {
    modalTranslations.style.display = "none";
  }
  if (event.target === modalVisualization) {
    modalVisualization.style.display = "none";
  }
  if (modalUsers && event.target === modalUsers) {
    modalUsers.style.display = "none";
    modalUsers.setAttribute("aria-hidden", "true");
  }
  if (modalRefTypes && event.target === modalRefTypes) {
    modalRefTypes.style.display = "none";
    modalRefTypes.setAttribute("aria-hidden", "true");
  }
});

sessionUserId = Number(localStorage.getItem("tabgis.sessionUserId") || "") || null;
applyPrivilegeGuardsToUi();
void refreshSessionEffectiveAccess();

// Auto exibir Limite do Estado (UF) em zooms muito distantes
// Auto habilitar Bairros (e desabilitar Municípios) em zooms muito próximos
map.on("zoomend", () => {
  const zoom = map.getZoom();
  const cfg = getEffectiveLayerZoomCfg();

  maybeAutoShowBairrosEViasByZoomPercent();

  // Lógica UF (Estado)
  const temUF = map.hasLayer(ufLayer);
  if (zoom < 9 && !temUF) {
    ufLayer.addTo(map);
  } else if (zoom >= 9 && temUF) {
    map.removeLayer(ufLayer);
  }

  // Lógica Bairros vs Municípios (respeita o toggle de Bairros em zoom ≥ 12)
  const temBairros = map.hasLayer(bairrosAlvoLayer);
  const temMunicipios = map.hasLayer(municipiosAlvoLayer);
  const checkboxBairros = document.getElementById("bairros_alvo_sp");
  const checkboxMunicipios = document.getElementById("municipios_alvo_sp");
  const bairrosPretendidos = checkboxBairros && checkboxBairros.checked;

  if (zoom >= cfg.bairrosEnableMin) {
    if (bairrosPretendidos) {
      if (!temBairros) bairrosAlvoLayer.addTo(map);
      if (temMunicipios) {
        map.removeLayer(municipiosAlvoLayer);
        if (checkboxMunicipios) checkboxMunicipios.checked = false;
      }
    } else {
      if (temBairros) map.removeLayer(bairrosAlvoLayer);
      if (!temMunicipios) {
        municipiosAlvoLayer.addTo(map);
        if (checkboxMunicipios) checkboxMunicipios.checked = true;
      }
    }
  } else {
    if (zoom < cfg.bairrosDisableBelow && temBairros) {
      map.removeLayer(bairrosAlvoLayer);
      if (checkboxBairros) checkboxBairros.checked = false;
    }
    if (!temMunicipios) {
      municipiosAlvoLayer.addTo(map);
      if (checkboxMunicipios) checkboxMunicipios.checked = true;
    }
  }

  const checkboxVias = document.getElementById("vias_alvo_sp");
  const temVias = map.hasLayer(viasAlvoLayer);
  const viasMin = Math.min(cfg.viasEnableMin, cfg.viasDisableBelow);
  if (zoom < viasMin && temVias) {
    map.removeLayer(viasAlvoLayer);
  } else if (zoom >= cfg.viasEnableMin && checkboxVias?.checked && !temVias) {
    viasAlvoLayer.addTo(map);
  }
  refreshSelectedMunicipioFocusLabel();
  refreshSelectedBairroFocusLabel();
});

// Carrega municípios-alvo no arranque; CORS pode bloquear em dev :5173 — preferir :8088
loadMunicipiosAlvoWfs().catch(() => {
  setStatus(
    `Falha ao carregar municípios (WFS). Prefira http://HOST:8088 e verifique GeoServer (ver docs/mds/DEPLOY.md).`
  );
});

// Consulta de atributos ao clicar no mapa
map.on("click", (ev) => {
  // Fechar os dropdowns abertos ao clicar no mapa (pois o Leaflet pode não propagar o evento para o document)
  document.querySelectorAll("details[open]").forEach(d => d.removeAttribute("open"));

  getFeatureInfoAtEvent(ev).catch(() =>
    setStatus(
      `Falha ao consultar feição. Verifique GeoServer em ${geoserverBase} (ver docs/mds/DEPLOY.md).`
    )
  );
});

// ── Monitorização de erros de tiles ──────────────────────────────────────

// Utilitário para desenvolvedor: Copiar a BBOX atual para a clipboard (útil no DevTools)
window.copyBboxToClipboard = function() {
  const b = map.getBounds();
  const cmd = `fitBounds(${b.getWest().toFixed(4)}, ${b.getSouth().toFixed(4)}, ${b.getEast().toFixed(4)}, ${b.getNorth().toFixed(4)});`;
  
  // Em HTTP local fora de localhost o clipboard API é bloqueado, usamos prompt() de fallback
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(cmd).then(() => {
      console.log("BBOX copiada para a área de transferência: " + cmd);
      setStatus("BBOX copiada para a área de transferência!");
    }).catch(err => {
      console.error("Falha ao copiar:", err);
      console.log("A tua BBOX é:", cmd);
      prompt("Copia a BBOX abaixo (Ctrl+C):", cmd);
    });
  } else {
    console.log("A tua BBOX é:", cmd);
    prompt("Copia a BBOX abaixo (Ctrl+C):", cmd);
  }
};
console.log("Dica Dev: Usa a função copyBboxToClipboard() na consola para obteres a BBOX exata da vista atual.");

/**
 * tileerror dispara quando um tile WMS não pode ser carregado.
 * A mensagem inclui a URL base do GeoServer para diagnóstico rápido.
 * Causa mais comum: serviço GeoServer não iniciado ou camada não publicada.
 */
[ufLayer, municipiosLayer, municipiosAlvoLayer, bairrosAlvoLayer, viasAlvoLayer]
  .forEach((layer) => {
    layer.on("tileerror", () => {
      setStatus(
        `Falha ao carregar tiles WMS. Verifique GeoServer em ${geoserverBase} (ver docs/mds/DEPLOY.md).`
      );
    });
  });

/**
 * tileerror no satélite local pode ter duas causas distintas:
 *
 * 1. TileServer inacessível / MBTiles não gerado → *Confirmed=false
 *    → mostrar mensagem de remediação completa.
 *
 * 2. Tile fora da cobertura do MBTiles (bbox capital SP) → TileServer responde
 *    404 normalmente; quando *Confirmed=true este erro é silenciado
 *    pois é comportamento esperado de um pacote de área parcial.
 */
[satelliteLocalLayer, geosampaOfflineLayer].forEach((layer) => layer.on("tileerror", () => {
  const confirmed = layer === geosampaOfflineLayer
    ? geosampaOfflineConfirmed
    : satelliteLocalConfirmed;
  if (!confirmed) {
    setStatus(
      "Falha tiles MBTiles. Gere o pacote local e suba tileserver (ver docs/mds/DEPLOY.md)."
    );
  }
}));

// ── Toggles de camadas ────────────────────────────────────────────────────

/**
 * Valida o nível de zoom antes de ativar camadas densas para evitar pedidos
 * pesados e poluição visual. Reverte o toggle e avisa o utilizador se inválido.
 */
function enforceZoomValidation(event, layer, layerName, minZoom, maxZoom = map.getMaxZoom()) {
  if (event.target.checked) {
    const z = map.getZoom();
    if (z < minZoom || z > maxZoom) {
      event.target.checked = false; // reverte
      setStatus(`Zoom atual (${z}) inválido para ${layerName}. Escala permitida: ${minZoom} a ${maxZoom}.`);
      return;
    }
    layer.addTo(map);
    setStatus(`Camada ${layerName} ativada.`);
  } else {
    map.removeLayer(layer);
    setStatus(`Camada ${layerName} desativada.`);
  }
}

/**
 * Cada toggle controla uma camada WMS independente.
 * A camada é adicionada/removida do mapa mas o objecto Leaflet é reutilizado,
 * preservando o cache de tiles já descarregados.
 */
document.getElementById("municipios_sp").addEventListener("change", (event) => {
  if (event.target.checked) municipiosLayer.addTo(map);
  else map.removeLayer(municipiosLayer);
});

document.getElementById("network_span_layer").addEventListener("change", (event) => {
  if (event.target.checked) {
    applyNetworkDomainWmsFilter(readNetworkDomainFilter());
    networkSpanLayer.addTo(map);
  } else map.removeLayer(networkSpanLayer);
});

const NETWORK_DOMAIN_STORAGE_KEY = "tabgis_network_domain_filter";

/** @returns {'all' | 'electric' | 'water' | 'gas' | 'telecom'} */
function readNetworkDomainFilter() {
  const v = (localStorage.getItem(NETWORK_DOMAIN_STORAGE_KEY) || "all").toLowerCase();
  if (v === "electric" || v === "water" || v === "gas" || v === "telecom" || v === "all") return v;
  return "all";
}

function writeNetworkDomainFilter(v) {
  localStorage.setItem(NETWORK_DOMAIN_STORAGE_KEY, v);
}

/**
 * Aplica CQL_FILTER WMS por utility_domain (GeoServer).
 * @param {string} domain
 */
function applyNetworkDomainWmsFilter(domain) {
  const d = String(domain || "all").toLowerCase();
  if (d === "all" || !d) {
    if (networkSpanLayer.wmsParams) delete networkSpanLayer.wmsParams.cql_filter;
    networkSpanLayer.setParams({}, false);
  } else {
    networkSpanLayer.setParams({ cql_filter: `utility_domain='${d}'` }, false);
  }
  if (map.hasLayer(networkSpanLayer)) networkSpanLayer.redraw();
}

/** Liga vias + segmentos de rede e aplica o filtro de domínio activo. */
function enableNetworkDomainMapView() {
  const cbNet = document.getElementById("network_span_layer");
  const cbVias = document.getElementById("vias_alvo_sp");
  if (cbNet instanceof HTMLInputElement) cbNet.checked = true;
  if (cbVias instanceof HTMLInputElement) cbVias.checked = true;
  applyNetworkDomainWmsFilter(readNetworkDomainFilter());
  if (!map.hasLayer(networkSpanLayer)) networkSpanLayer.addTo(map);
  if (!map.hasLayer(viasAlvoLayer)) viasAlvoLayer.addTo(map);
  const z = map.getZoom();
  if (z < 13) map.setZoom(13);
}

function setTopologyPanelStatus(msg, isError) {
  const el = document.getElementById("topology-panel-status");
  if (!el) return;
  el.textContent = msg || "";
  el.hidden = !msg;
  el.style.color = isError ? "var(--danger, #f87171)" : "";
}

function syncNetworkDomainSelects(domain) {
  const d = domain || readNetworkDomainFilter();
  ["network-domain-filter", "topology-domain-filter"].forEach((id) => {
    const el = document.getElementById(id);
    if (el instanceof HTMLSelectElement) el.value = d;
  });
}

/**
 * Painel do domínio Rede & Topologia: meta PostGIS + lista de segmentos.
 */
async function loadTopologyDomainPanel() {
  const tbody = document.getElementById("topology-spans-tbody");
  const metaRoot = document.getElementById("topology-meta-root");
  if (!tbody) return;
  setTopologyPanelStatus(uiText("UI_OP_TOP_LOADING", "A carregar malha e topologia…"), false);
  syncNetworkDomainSelects(readNetworkDomainFilter());
  enableNetworkDomainMapView();
  const domain = readNetworkDomainFilter();
  const q =
    domain && domain !== "all"
      ? `?utility_domain=${encodeURIComponent(domain)}&limit=500`
      : "?limit=500";
  try {
    const [metaRes, spansRes] = await Promise.all([
      fetch("/api/topology/meta", { headers: buildSessionHeaders() }),
      fetch(`/api/topology/spans${q}`, { headers: buildSessionHeaders() }),
    ]);
    if (isForbiddenResponse(metaRes) || isForbiddenResponse(spansRes)) {
      setTopologyPanelStatus("Sem privilégio para topologia (module.oms).", true);
      return;
    }
    if (!spansRes.ok) throw new Error("spans");
    const spans = await spansRes.json();
    let metaHtml = "";
    if (metaRes.ok) {
      const meta = await metaRes.json();
      if (meta && meta.installed) {
        const prim = meta.primitives || {};
        const topoName =
          (meta.topology && meta.topology.name) || meta.name || "tabgis_utilities_topo";
        metaHtml = escapeHtml(
          uiText(
            "UI_OP_TOP_META",
            "Topologia {name}: {edges} arestas · {nodes} nós · {faces} faces"
          )
            .replace("{name}", String(topoName))
            .replace("{edges}", String(prim.edges ?? "—"))
            .replace("{nodes}", String(prim.nodes ?? "—"))
            .replace("{faces}", String(prim.faces ?? "—"))
        );
      } else {
        metaHtml = escapeHtml(
          uiText("UI_OP_TOP_META_MISSING", "Topologia nativa não instalada ou indisponível.")
        );
      }
    }
    if (metaRoot) metaRoot.innerHTML = metaHtml;
    tbody.innerHTML = "";
    spans.forEach((s) => {
      const tr = document.createElement("tr");
      const len = s.length_m_approx != null ? String(s.length_m_approx) : "—";
      const topo = s.has_topo_geom ? "●" : "○";
      tr.innerHTML = `
        <td>${escapeHtml(String(s.code || ""))}</td>
        <td>${escapeHtml(String(s.utility_domain || "—"))}</td>
        <td>${escapeHtml(len)}</td>
        <td title="TopoGeometry">${topo}</td>
        <td><button type="button" class="mock-btn-ir topology-span-focus" data-id="${escapeHtml(
          String(s.id)
        )}">${escapeHtml(uiText("UI_OP_GO_MAP", "Ir para"))}</button></td>`;
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll(".topology-span-focus").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-id");
        const row = spans.find((x) => String(x.id) === String(id));
        focusNetworkSpanOnMap(row);
      });
    });
    setTopologyPanelStatus(
      spans.length
        ? `${spans.length} ${uiText("UI_OP_TOP_SPANS_COUNT", "segmentos")}`
        : uiText("UI_OP_TOP_SPANS_EMPTY", "Sem segmentos para este domínio."),
      false
    );
  } catch (e) {
    console.error("loadTopologyDomainPanel", e);
    setTopologyPanelStatus(
      "Falha ao carregar Rede & Topologia. Verifique a API /api/topology/* (ver docs/mds/TOPOLOGY_NATIVE_POSTGIS.md).",
      true
    );
  }
}

/**
 * @param {object | null | undefined} span
 */
function focusNetworkSpanOnMap(span) {
  if (!span || !span.span_geojson) return;
  try {
    const gj = L.geoJSON(span.span_geojson);
    const b = gj.getBounds();
    if (b.isValid()) {
      enableNetworkDomainMapView();
      map.fitBounds(b.pad(0.15), { maxZoom: 16 });
    }
  } catch (e) {
    console.error("focusNetworkSpanOnMap", e);
  }
}

(function initNetworkDomainFilters() {
  const initial = readNetworkDomainFilter();
  syncNetworkDomainSelects(initial);
  applyNetworkDomainWmsFilter(initial);
  const onChange = (e) => {
    const t = e.target;
    if (!(t instanceof HTMLSelectElement)) return;
    writeNetworkDomainFilter(t.value);
    syncNetworkDomainSelects(t.value);
    applyNetworkDomainWmsFilter(t.value);
    if (activeOperacaoTab === "top") void loadTopologyDomainPanel();
  };
  document.getElementById("network-domain-filter")?.addEventListener("change", onChange);
  document.getElementById("topology-domain-filter")?.addEventListener("change", onChange);
  document.getElementById("topology-refresh-btn")?.addEventListener("click", () => {
    void loadTopologyDomainPanel();
  });
  document.getElementById("topology-focus-map-btn")?.addEventListener("click", () => {
    enableNetworkDomainMapView();
    // Enquadra SP centro (malha demo)
    map.fitBounds(
      [
        [-23.575, -46.665],
        [-23.538, -46.625],
      ],
      { maxZoom: 14 }
    );
  });
})();

// ── Desenho interactivo de segmentos da rede (POST /api/topology/spans) ────

const networkSpanDraw = {
  active: false,
  vertices: [],
  previewLine: null,
  vertexMarkers: [],
  saving: false,
};

function networkSpanDrawButton() {
  return document.getElementById("network_span_draw_btn");
}

function networkSpanDrawClearPreview() {
  if (networkSpanDraw.previewLine) {
    map.removeLayer(networkSpanDraw.previewLine);
    networkSpanDraw.previewLine = null;
  }
  networkSpanDraw.vertexMarkers.forEach((m) => map.removeLayer(m));
  networkSpanDraw.vertexMarkers = [];
}

function networkSpanDrawStop() {
  networkSpanDraw.active = false;
  networkSpanDraw.vertices = [];
  networkSpanDraw.saving = false;
  networkSpanDrawClearPreview();
  map.off("click", networkSpanDrawOnMapClick);
  map.off("dblclick", networkSpanDrawOnMapDblClick);
  document.removeEventListener("keydown", networkSpanDrawOnKeyDown);
  map.doubleClickZoom.enable();
  map.getContainer().style.cursor = "";
  const btn = networkSpanDrawButton();
  if (btn) {
    btn.textContent = uiText("UI_NETWORK_SPAN_DRAW_BTN", "Desenhar segmento");
    btn.classList.remove("mock-btn--active-draw");
  }
}

function networkSpanDrawOnMapClick(e) {
  if (!networkSpanDraw.active) return;
  const v = [e.latlng.lng, e.latlng.lat];
  const last = networkSpanDraw.vertices[networkSpanDraw.vertices.length - 1];
  // O duplo clique dispara também dois "click" no mesmo ponto — ignora duplicados.
  if (last && last[0] === v[0] && last[1] === v[1]) return;
  networkSpanDraw.vertices.push(v);
  const marker = L.circleMarker(e.latlng, {
    radius: 4,
    color: "#b45309",
    fillColor: "#f59e0b",
    fillOpacity: 0.9,
    weight: 1.5,
  }).addTo(map);
  networkSpanDraw.vertexMarkers.push(marker);
  const latlngs = networkSpanDraw.vertices.map(([lng, lat]) => [lat, lng]);
  if (!networkSpanDraw.previewLine) {
    networkSpanDraw.previewLine = L.polyline(latlngs, {
      color: "#d97706",
      weight: 3,
      dashArray: "6 6",
      opacity: 0.9,
    }).addTo(map);
  } else {
    networkSpanDraw.previewLine.setLatLngs(latlngs);
  }
  setStatus(
    `${uiText("UI_NETWORK_SPAN_DRAW_HINT", "Desenho de segmento: clique adiciona vértice; duplo clique ou Enter conclui; Esc cancela.")} (${networkSpanDraw.vertices.length})`
  );
}

function networkSpanDrawOnMapDblClick(e) {
  if (!networkSpanDraw.active) return;
  if (e.originalEvent) L.DomEvent.stop(e.originalEvent);
  networkSpanDrawFinish();
}

function networkSpanDrawOnKeyDown(e) {
  if (!networkSpanDraw.active) return;
  if (e.key === "Escape") {
    networkSpanDrawStop();
    setStatus(uiText("UI_NETWORK_SPAN_DRAW_CANCELLED", "Desenho de segmento cancelado."));
  } else if (e.key === "Enter") {
    networkSpanDrawFinish();
  }
}

/** Recarrega os tiles WMS da camada de rede (parâmetro fictício de cache-bust). */
function refreshNetworkSpanLayer() {
  const cb = document.getElementById("network_span_layer");
  if (cb && !cb.checked) cb.checked = true;
  if (!map.hasLayer(networkSpanLayer)) networkSpanLayer.addTo(map);
  networkSpanLayer.setParams({ _ts: String(Date.now()) });
}

async function networkSpanDrawFinish() {
  if (!networkSpanDraw.active || networkSpanDraw.saving) return;
  if (networkSpanDraw.vertices.length < 2) {
    setStatus(uiText("UI_NETWORK_SPAN_DRAW_NEED2", "São precisos pelo menos 2 vértices para gravar o segmento."));
    return;
  }
  networkSpanDraw.saving = true;
  try {
    const res = await fetch("/api/topology/spans", {
      method: "POST",
      headers: buildSessionHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        description: uiText("UI_NETWORK_SPAN_DRAW_DESC", "Segmento criado por desenho no mapa."),
        coordinates: networkSpanDraw.vertices,
        metadata: { source: "map_draw" },
      }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    networkSpanDrawStop();
    refreshNetworkSpanLayer();
    setStatus(
      `${uiText("UI_NETWORK_SPAN_DRAW_SAVED", "Segmento gravado:")} ${data.span && data.span.code ? data.span.code : ""}`
    );
  } catch (err) {
    networkSpanDraw.saving = false;
    setStatus(
      `Falha ao gravar segmento da rede. ${err && err.message ? err.message : ""} Verifique a API em /api/topology/spans (ver docs/mds/TOPOLOGY_NATIVE_POSTGIS.md).`
    );
  }
}

function networkSpanDrawStart() {
  if (networkSpanDraw.active) {
    // Segundo clique no botão cancela o desenho em curso.
    networkSpanDrawStop();
    setStatus(uiText("UI_NETWORK_SPAN_DRAW_CANCELLED", "Desenho de segmento cancelado."));
    return;
  }
  networkSpanDraw.active = true;
  networkSpanDraw.vertices = [];
  map.doubleClickZoom.disable();
  map.getContainer().style.cursor = "crosshair";
  map.on("click", networkSpanDrawOnMapClick);
  map.on("dblclick", networkSpanDrawOnMapDblClick);
  document.addEventListener("keydown", networkSpanDrawOnKeyDown);
  const btn = networkSpanDrawButton();
  if (btn) {
    btn.textContent = uiText("UI_NETWORK_SPAN_DRAW_CANCEL", "Cancelar desenho (Esc)");
    btn.classList.add("mock-btn--active-draw");
  }
  setStatus(uiText("UI_NETWORK_SPAN_DRAW_HINT", "Desenho de segmento: clique adiciona vértice; duplo clique ou Enter conclui; Esc cancela."));
}

const networkSpanDrawBtnEl = networkSpanDrawButton();
if (networkSpanDrawBtnEl) {
  networkSpanDrawBtnEl.addEventListener("click", networkSpanDrawStart);
}

document.getElementById("municipios_alvo_sp").addEventListener("change", (event) => {
  if (event.target.checked) municipiosAlvoLayer.addTo(map);
  else map.removeLayer(municipiosAlvoLayer);
  refreshSelectedMunicipioFocusLabel();
});

// Camadas com restrição de zoom
document.getElementById("bairros_alvo_sp").addEventListener("change", (event) => {
  const cfg = getEffectiveLayerZoomCfg();
  enforceZoomValidation(event, bairrosAlvoLayer, "Bairros", cfg.bairrosEnableMin);
  refreshSelectedBairroFocusLabel();
});

document.getElementById("vias_alvo_sp").addEventListener("change", (event) => {
  const cfg = getEffectiveLayerZoomCfg();
  enforceZoomValidation(event, viasAlvoLayer, "Vias", cfg.viasEnableMin);
});

// ── Botões de navegação rápida ────────────────────────────────────────────

// Os antigos botões zoom-state, zoom-capital e zoom-campinas foram removidos.
