/**
 * Capturas de portfólio TabGis → ../docs/assets/portfolio/
 * Prefira TABGIS_BASE_URL=http://<IP-do-servidor>:8088 (ex. 192.168.0.100)
 */
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, "../docs/assets/portfolio");
const BASE = process.env.TABGIS_BASE_URL || "http://192.168.0.100:8088";

fs.mkdirSync(OUT, { recursive: true });

async function shot(page, name, opts = {}) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, type: "png", ...opts });
  console.log("OK", name, (fs.statSync(file).size / 1024).toFixed(0) + "KB");
}

async function shotEl(page, selector, name) {
  const loc = page.locator(selector).first();
  if ((await loc.count()) === 0) {
    console.warn("SKIP", name, selector);
    return false;
  }
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  const box = await loc.boundingBox();
  if (!box || box.width < 40 || box.height < 40) {
    console.warn("SKIP-small", name, box);
    return false;
  }
  // Clip da página (melhor que element screenshot com overflow/scroll)
  const clip = {
    x: Math.max(0, Math.floor(box.x)),
    y: Math.max(0, Math.floor(box.y)),
    width: Math.min(Math.ceil(box.width), 1920),
    height: Math.min(Math.ceil(box.height), 900),
  };
  await page.screenshot({ path: path.join(OUT, `${name}.png`), type: "png", clip });
  console.log("OK", name, `${clip.width}x${clip.height}`);
  return true;
}

async function ensureSessionUser(page) {
  await page.locator("details.config-dropdown > summary").click({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
  await page.locator("#btn-open-users").click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(800);
  const session = page.locator("#session-user-select");
  if ((await session.count()) === 0) {
    await page.locator("#btn-close-users").click().catch(() => {});
    return;
  }
  const texts = await session.locator("option").allTextContents();
  const prefer = texts.findIndex((t) => /admin|operador|wesley|oms|despacho/i.test(t));
  const idx = prefer > 0 ? prefer : texts.length > 1 ? 1 : -1;
  if (idx > 0) {
    await session.selectOption({ index: idx });
    console.log("session →", texts[idx]);
    await page.waitForTimeout(1500);
  }
  await page.locator("#btn-close-users").click({ timeout: 5000 });
  await page.waitForTimeout(500);
  // Garantir overlay fechado
  await page.locator("#modal-users").evaluate((el) => {
    el.style.display = "none";
    el.setAttribute("aria-hidden", "true");
  }).catch(() => {});
}

async function zoomMap(page, lat, lng, zoom) {
  await page.evaluate(
    ({ lat, lng, zoom }) => {
      const el = document.getElementById("map");
      if (!el || !window.L) return false;
      // Leaflet guarda a instância em el._leaflet_map em alguns builds; fallback pelo id interno
      let mapInst = el._leaflet_map;
      if (!mapInst && el._leaflet_id != null) {
        // Percorrer layers do DOM leaflet
        const panes = el.querySelector(".leaflet-map-pane");
        if (panes) {
          // Hook: botões de zoom + pan via API pública inexistente → simular setView inject
        }
      }
      if (!mapInst && typeof window.__tabgisMap === "object") mapInst = window.__tabgisMap;
      if (mapInst && typeof mapInst.setView === "function") {
        mapInst.setView([lat, lng], zoom);
        return true;
      }
      return false;
    },
    { lat, lng, zoom }
  );
}

async function openLayers(page) {
  const details = page.locator("details.panel-section").filter({ hasText: /Camadas/i }).first();
  await details.locator("summary").click({ timeout: 8000 });
  await page.waitForTimeout(500);
  return details;
}

async function setChecked(page, id, on = true) {
  const el = page.locator(`#${id}`);
  if ((await el.count()) === 0) return;
  const checked = await el.isChecked();
  if (checked === on) return;
  // Clicar no label.toggle-switch pai (dispara handlers Leaflet da UI)
  const sw = page.locator(`label.toggle-switch:has(#${id})`);
  if (await sw.count()) await sw.click({ force: true });
  else await el.click({ force: true });
  await page.waitForTimeout(400);
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });

  console.log("BASE", BASE);
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(4000);

  await ensureSessionUser(page);

  // —— 01 Início: município SP + zoom
  await page.locator("details.panel-section").filter({ hasText: /Busca/i }).locator("summary").click().catch(() => {});
  await page.waitForTimeout(400);
  const mun = page.locator("#search-municipio");
  if (await mun.count()) {
    const opts = await mun.locator("option").allTextContents();
    const sp = opts.findIndex((t) => /^São Paulo$/i.test(t.trim()) || /São Paulo/i.test(t));
    if (sp > 0) {
      await mun.selectOption({ index: sp });
      await page.waitForTimeout(2000);
    }
  }
  await zoomMap(page, -23.55, -46.63, 12);
  await page.waitForTimeout(2000);
  await shot(page, "01-inicio-mapa");

  // —— Camadas com satélite + vias + rede (mapa cheio, painel aberto)
  await openLayers(page);
  await setChecked(page, "satellite_local", true);
  await setChecked(page, "satellite_online", false);
  await setChecked(page, "vias_alvo_sp", true);
  await setChecked(page, "network_span_layer", true);
  await setChecked(page, "geosampa_offline", false);
  await page.locator("#oms-heat-metric").selectOption("orders").catch(() => {});
  await page.locator("#network-domain-filter").selectOption("electric").catch(() => {});
  await zoomMap(page, -23.55, -46.63, 13);
  await page.waitForTimeout(3500);
  await shot(page, "12-camadas-mapa");
  await shot(page, "13-mapa-camadas-satelite-rede");

  await zoomMap(page, -23.548, -46.638, 15);
  await page.waitForTimeout(3000);
  await shot(page, "14-mapa-zoom-rede-vias");

  // Fechar painel camadas
  await page.locator("details.panel-section[open] summary").first().click().catch(() => {});

  // —— Operação / OMS
  await page.locator("#btn-operacao").click({ timeout: 10000 });
  await page.waitForTimeout(4000);
  await page.locator('.operacao-tab[data-tab="oms"]').click().catch(() => {});
  await page.locator('[data-oms-view="orders"]').click().catch(() => {});
  await page.waitForTimeout(2500);

  // Esperar linhas de ordem
  await page.waitForSelector("#oms-orders-tbody tr.order-row-api, #oms-orders-tbody tr", {
    timeout: 20000,
  }).catch(() => {});
  await page.waitForTimeout(1500);

  await shot(page, "02-operacao-oms");
  await shot(page, "03-oms-ordens-filtros");

  // Grelha em destaque: área superior do CCC (filtros + tabela)
  await shotEl(page, "#left-panel, aside#left-panel, .operacao-panels", "15-oms-grelha-ordens-detalhe");
  await shotEl(page, ".oms-orders-table-scroll", "15b-oms-tabela-scroll");
  await shotEl(page, "#oms-filter-bar", "16-oms-barra-filtros");
  // Crop da metade superior (grelha dominante)
  await page.screenshot({
    path: path.join(OUT, "15c-oms-ordens-metade-superior.png"),
    type: "png",
    clip: { x: 0, y: 0, width: 1920, height: 520 },
  });
  console.log("OK 15c-oms-ordens-metade-superior");

  // Seleccionar primeira ordem + mapa
  const firstRow = page.locator("#oms-orders-tbody tr").first();
  if (await firstRow.count()) {
    await firstRow.click();
    await page.waitForTimeout(1200);
    const mapBtn = firstRow.locator("button.mock-btn-wo-map, button").filter({ hasText: /Mapa/i }).first();
    if (await mapBtn.count()) {
      await mapBtn.click();
      await page.waitForTimeout(2000);
    }
    await shot(page, "17-oms-ordem-seleccionada-mapa");
    await shotEl(page, "#map, .leaflet-container, #map-container", "18-oms-mapa-marcadores").catch(() => {});
  }

  // Chamadas
  const calls = page.locator('[data-oms-view="calls"]');
  if (await calls.count()) {
    await calls.click();
    await page.waitForTimeout(2500);
    await shot(page, "04-oms-chamadas");
    await shotEl(page, "#oms-view-calls", "19-oms-chamadas-tabela");
    await page.locator('[data-oms-view="orders"]').click().catch(() => {});
  }

  // MWM / ESQ / etc.
  await page.locator('.operacao-tab[data-tab="mwm"]').click();
  await page.waitForTimeout(3000);
  await shot(page, "05-mwm-equipas");

  await page.locator('.operacao-tab[data-tab="esq"]').click();
  await page.waitForTimeout(4500);
  await shot(page, "06-esq-unifilar");
  await shot(page, "07-esq-diagrama");

  await page.locator('.operacao-tab[data-tab="top"]').click();
  await page.waitForTimeout(3000);
  await shot(page, "08-topologia");

  await page.locator('.operacao-tab[data-tab="tmp"]').click();
  await page.waitForTimeout(3500);
  await shot(page, "09-clima-tmp");

  await page.locator('.operacao-tab[data-tab="aud"]').click();
  await page.waitForTimeout(2500);
  await shot(page, "10-auditoria");

  await page.goto(BASE + "/sld-harness.html", { waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => null);
  await page.waitForTimeout(4500);
  if (page.url().includes("sld-harness")) await shot(page, "11-sld-harness");

  await browser.close();
  console.log("→", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
