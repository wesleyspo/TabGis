/**
 * Captura comparação satélite online (Esri) vs offline (MBTiles) + ESQ detalhado.
 * TABGIS_BASE_URL=http://192.168.0.100:8088
 */
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, "../docs/assets/portfolio");
const BASE = process.env.TABGIS_BASE_URL || "http://192.168.0.100:8088";
fs.mkdirSync(OUT, { recursive: true });

async function shot(page, name, clip) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, type: "png", ...(clip ? { clip } : {}) });
  console.log("OK", name, (fs.statSync(file).size / 1024).toFixed(0) + "KB");
}

async function setToggle(page, id, on) {
  const el = page.locator(`#${id}`);
  if (!(await el.count())) return;
  if ((await el.isChecked()) === on) return;
  const sw = page.locator(`label.toggle-switch:has(#${id})`);
  if (await sw.count()) await sw.click({ force: true });
  else await el.click({ force: true });
  await page.waitForTimeout(600);
}

async function openLayers(page) {
  const d = page.locator("details.panel-section").filter({ hasText: /Camadas/i }).first();
  const open = await d.getAttribute("open");
  if (open == null) await d.locator("summary").click();
  await page.waitForTimeout(400);
}

async function closeLayers(page) {
  const d = page.locator("details.panel-section[open]").filter({ hasText: /Camadas/i }).first();
  if (await d.count()) await d.locator("summary").click().catch(() => {});
}

async function zoom(page, lat, lng, z) {
  await page.evaluate(({ lat, lng, z }) => {
    if (window.__tabgisMap) window.__tabgisMap.setView([lat, lng], z);
  }, { lat, lng, z });
}

async function closeUsers(page) {
  await page.locator("#btn-close-users").click({ timeout: 2000 }).catch(() => {});
  await page.locator("#modal-users").evaluate((el) => {
    el.style.display = "none";
    el.setAttribute("aria-hidden", "true");
  }).catch(() => {});
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(3000);

  // session admin
  await page.locator("details.config-dropdown > summary").click().catch(() => {});
  await page.locator("#btn-open-users").click().catch(() => {});
  await page.waitForTimeout(600);
  const session = page.locator("#session-user-select");
  if (await session.count()) {
    const texts = await session.locator("option").allTextContents();
    const i = texts.findIndex((t) => /admin/i.test(t));
    if (i > 0) await session.selectOption({ index: i });
  }
  await closeUsers(page);

  await zoom(page, -23.55, -46.63, 14);
  await page.waitForTimeout(1000);

  // —— OFFLINE (MBTiles local)
  await openLayers(page);
  await setToggle(page, "satellite_online", false);
  await setToggle(page, "satellite_local", true);
  await setToggle(page, "geosampa_offline", false);
  await setToggle(page, "vias_alvo_sp", true);
  await setToggle(page, "network_span_layer", false);
  await page.waitForTimeout(3500);
  await shot(page, "20-mapa-satelite-offline-mbtiles");
  await closeLayers(page);
  await page.waitForTimeout(400);
  await shot(page, "21-mapa-satelite-offline-cheio");

  // —— ONLINE (Esri)
  await openLayers(page);
  await setToggle(page, "satellite_local", false);
  await setToggle(page, "satellite_online", true);
  await page.waitForTimeout(4500);
  await shot(page, "22-mapa-satelite-online-esri");
  await closeLayers(page);
  await page.waitForTimeout(400);
  await shot(page, "23-mapa-satelite-online-cheio");

  // —— GeoSampa offline
  await openLayers(page);
  await setToggle(page, "satellite_online", false);
  await setToggle(page, "satellite_local", false);
  await setToggle(page, "geosampa_offline", true);
  await page.waitForTimeout(3500);
  await shot(page, "24-mapa-geosampa-offline");
  await closeLayers(page);

  // —— ESQ unifilar detalhado
  await page.locator("#btn-operacao").click();
  await page.waitForTimeout(2000);
  await page.locator('.operacao-tab[data-tab="esq"]').click();
  await page.waitForTimeout(4000);
  // Preferir vista densa
  const viewSel = page.locator("#esq-view-select, select").filter({ has: page.locator("option") }).first();
  // try domain + view
  const domain = page.locator("#esq-domain-filter");
  if (await domain.count()) await domain.selectOption("electric").catch(() => {});
  await page.waitForTimeout(800);
  const views = page.locator("#esq-view-select");
  if (await views.count()) {
    const opts = await views.locator("option").allTextContents();
    const dense = opts.findIndex((t) => /dense|Norte|unifilar|SE Centro/i.test(t));
    if (dense >= 0) await views.selectOption({ index: dense });
    await page.waitForTimeout(3500);
  }
  await page.locator("#esq-mode-ladder").click().catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, "25-esq-unifilar-detalhe");
  await page.locator("#esq-mode-branches").click().catch(() => {});
  await page.waitForTimeout(2500);
  await shot(page, "26-esq-galhos-detalhe");
  await page.locator("#esq-mode-trace, button").filter({ hasText: /Trilha/i }).first().click().catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, "27-esq-trilha");

  // SLD harness close-up
  await page.goto(BASE + "/sld-harness.html", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4500);
  await page.locator('input[type="checkbox"]').first().check().catch(() => {});
  await page.waitForTimeout(1500);
  await shot(page, "28-sld-unifilar-profissional");

  await browser.close();
  console.log("→", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
