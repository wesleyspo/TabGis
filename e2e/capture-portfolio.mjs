/**
 * Captura ecrãs TabGis → ../docs/assets/portfolio/
 * BASE: TABGIS_BASE_URL (default http://192.168.0.100:8088)
 */
import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, "../docs/assets/portfolio");
const BASE = process.env.TABGIS_BASE_URL || "http://192.168.0.100:8088";

fs.mkdirSync(OUT, { recursive: true });

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, type: "png" });
  console.log("OK", name, (fs.statSync(file).size / 1024).toFixed(0) + "KB");
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage({
    viewport: { width: 1600, height: 960 },
    deviceScaleFactor: 1,
  });

  console.log("BASE", BASE);
  await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 90000 }).catch(() =>
    page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 60000 })
  );
  await page.waitForTimeout(3500);
  await shot(page, "01-inicio-mapa");

  await page.locator("button").filter({ hasText: /Operação/i }).first().click({ timeout: 15000 });
  await page.waitForTimeout(3500);
  await shot(page, "02-operacao-oms");

  // Sessão simulada (config gear → users) se existir select na página
  const session = page.locator("#session-user-select");
  if (await session.count()) {
    const n = await session.locator("option").count();
    if (n > 1) {
      await session.selectOption({ index: 1 });
      await page.waitForTimeout(2000);
    }
  }

  await shot(page, "03-oms-ordens-filtros");

  const calls = page.locator('[data-oms-view="calls"]');
  if (await calls.count()) {
    await calls.click();
    await page.waitForTimeout(2500);
    await shot(page, "04-oms-chamadas");
    await page.locator('[data-oms-view="orders"]').click().catch(() => {});
  }

  await page.locator('.operacao-tab[data-tab="mwm"]').click();
  await page.waitForTimeout(3000);
  await shot(page, "05-mwm-equipas");

  await page.locator('.operacao-tab[data-tab="esq"]').click();
  await page.waitForTimeout(4000);
  await shot(page, "06-esq-unifilar");

  const ladder = page.locator("#esq-mode-ladder, #esq-mode-branches, button").filter({ hasText: /Galhos|Unifilar|Trilha/i });
  if (await ladder.count()) {
    await ladder.first().click().catch(() => {});
    await page.waitForTimeout(2000);
  }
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
  await page.waitForTimeout(4000);
  if (page.url().includes("sld-harness")) {
    await shot(page, "11-sld-harness");
  }

  // Fechar operação → mapa cheio
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await page.locator("#btn-layers, button").filter({ hasText: /Camadas/i }).first().click().catch(() => {});
  await page.waitForTimeout(1000);
  await shot(page, "12-camadas-mapa");

  await browser.close();
  console.log("→", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
