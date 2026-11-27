/**
 * Captura ecrãs do TabGis em :8088 para docs/assets/portfolio/
 * Uso: node capture-portfolio-screenshots.mjs
 * (ou via Docker Playwright — ver scripts/docs/capture-portfolio-screenshots.sh)
 */
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "docs/assets/portfolio");
const BASE = process.env.TABGIS_BASE_URL || "http://127.0.0.1:8088";

fs.mkdirSync(OUT, { recursive: true });

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  console.log("OK", name, fs.statSync(file).size);
}

async function clickTab(page, labelOrData) {
  const byData = page.locator(`.operacao-tab[data-tab="${labelOrData}"]`);
  if ((await byData.count()) > 0) {
    await byData.first().click({ timeout: 5000 });
    return;
  }
  await page.getByRole("button", { name: labelOrData, exact: false }).first().click({ timeout: 5000 });
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });

  await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(2500);
  await shot(page, "01-home-mapa");

  // Abrir Operação
  const opBtn = page.locator("#btn-operacao, button:has-text('Operação'), [data-i18n='UI_MENU_OPERATION']").first();
  await opBtn.click({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, "02-operacao-oms-ordens");

  // Seleccionar utilizador com privilégios se existir
  const session = page.locator("#session-user-select");
  if ((await session.count()) > 0) {
    const opts = await session.locator("option").allTextContents();
    const adminIdx = opts.findIndex((t) => /admin|wesley|oper|oms/i.test(t));
    if (adminIdx > 0) {
      await session.selectOption({ index: adminIdx });
      await page.waitForTimeout(1500);
    }
  }

  // Multi-select / filtros visíveis
  await shot(page, "03-oms-grelha-filtros");

  // Chamadas
  const callsBtn = page.locator('[data-oms-view="calls"]');
  if ((await callsBtn.count()) > 0) {
    await callsBtn.click();
    await page.waitForTimeout(2000);
    await shot(page, "04-oms-chamadas");
    await page.locator('[data-oms-view="orders"]').click().catch(() => {});
    await page.waitForTimeout(800);
  }

  // MWM
  await clickTab(page, "mwm").catch(() => clickTab(page, "MWM"));
  await page.waitForTimeout(2500);
  await shot(page, "05-mwm-equipas");

  // ESQ
  await clickTab(page, "esq").catch(() => clickTab(page, "ESQ"));
  await page.waitForTimeout(3000);
  await shot(page, "06-esq-unifilar");

  // Tentar modo galhos / grafo
  const branches = page.locator("#esq-mode-branches, [data-i18n='UI_ESQ_MODE_BRANCHES']");
  if ((await branches.count()) > 0) {
    await branches.first().click().catch(() => {});
    await page.waitForTimeout(2000);
    await shot(page, "07-esq-galhos");
  }

  // TOP
  await clickTab(page, "top").catch(() => clickTab(page, "TOP"));
  await page.waitForTimeout(2500);
  await shot(page, "08-topologia-rede");

  // TMP
  await clickTab(page, "tmp").catch(() => clickTab(page, "TMP"));
  await page.waitForTimeout(2500);
  await shot(page, "09-clima-tmp");

  // AUD
  await clickTab(page, "aud").catch(() => clickTab(page, "AUD"));
  await page.waitForTimeout(2000);
  await shot(page, "10-auditoria");

  // SLD harness se existir
  await page.goto(BASE + "/sld-harness.html", { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(3500);
  if (!page.url().includes("about:blank")) {
    await shot(page, "11-sld-harness");
  }

  await browser.close();
  console.log("Done →", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
