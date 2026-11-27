import { test, expect } from "@playwright/test";
import { BRIDGE_PATH } from "../helpers/leafletOfflineStub";

/**
 * Regra de ouro: Unifilar → geo (harness) + API by-equipment (Mapa → vista).
 */
test.describe("TabGis — Regra de ouro geo ↔ unifilar", () => {
  test("API by-equipment resolve vista para SE Centro", async ({ request }) => {
    const res = await request.get("/api/schematic/views/by-equipment?equipment_id=549");
    if (res.status() === 401 || res.status() === 403) {
      test.skip(true, "API exige auth");
      return;
    }
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.matched || (body.views && body.views.length)).toBeTruthy();
    const views = body.views || [];
    expect(views.length).toBeGreaterThan(0);
    const codes = views.map((v: { code?: string }) => v.code);
    expect(codes.some((c: string) => /mv_real|mv_dense|demo_/.test(String(c)))).toBeTruthy();
  });

  test("harness: clique nó geo → Ir para o Mapa", async ({ page }) => {
    await page.goto("/sld-harness.html?view=mv_real_se_centro");
    await expect(page.locator("body")).toHaveAttribute("data-sld-ready", "1", {
      timeout: 20000,
    });
    const geoNode = page.locator(".png-sld-node.png-node--geo").first();
    await expect(geoNode).toBeVisible({ timeout: 10000 });
    await geoNode.evaluate((el: SVGElement) => {
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
    });
    await expect(page.locator(".png-geo-bar")).toBeVisible({ timeout: 5000 });
    await expect(page.locator("body")).toHaveAttribute("data-map-lat", /.+/);
    await expect(page.locator("body")).toHaveAttribute("data-map-lng", /.+/);
    await page.locator(".png-geo-map-btn").click();
    await expect(page.locator("body")).toHaveAttribute("data-map-nav", "1");
  });

  test("OMS: TabGisActivateOperacaoTab(esq) + Ir para o Mapa", async ({ page }) => {
    test.setTimeout(60000);
    // CDN Leaflet (unpkg) falha em ambientes sem DNS → bridge antes dos scripts da página
    await page.addInitScript({ path: BRIDGE_PATH });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    // Esperar main.js (listeners + helper) ANTES de clicar Operação
    await page.waitForFunction(
      () =>
        typeof (window as unknown as { TabGisActivateOperacaoTab?: unknown })
          .TabGisActivateOperacaoTab === "function",
      null,
      { timeout: 25000 }
    );
    await page.evaluate(() => {
      (
        window as unknown as { TabGisActivateOperacaoTab: (id: string) => void }
      ).TabGisActivateOperacaoTab("esq");
    });
    await expect(page.locator(".app.has-left-panel")).toBeVisible({ timeout: 10000 });
    const esqTab = page.locator('.operacao-tab[data-tab="esq"]');
    await expect(esqTab).toHaveClass(/active/, { timeout: 10000 });
    await esqTab.evaluate((el) => {
      el.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" as ScrollBehavior });
    });
    await expect(esqTab).toBeInViewport({ timeout: 8000 });
    await expect(page.locator('.operacao-panel[data-panel="esq"]')).toBeVisible({
      timeout: 8000,
    });
    await expect(page.locator("#esq-view-select option")).not.toHaveCount(0, {
      timeout: 20000,
    });

    await page.evaluate(() => {
      const sel = document.getElementById("esq-view-select") as HTMLSelectElement | null;
      if (!sel) return;
      const prefer = Array.from(sel.options).find((o) =>
        /dense|mv_real|centro/i.test(o.textContent || o.value)
      );
      if (prefer) {
        sel.value = prefer.value;
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });

    const geoNode = page.locator(".png-sld-node.png-node--geo").first();
    const ladder = page.locator(".esq-ladder");
    await Promise.race([
      geoNode.waitFor({ state: "visible", timeout: 25000 }).catch(() => null),
      ladder.waitFor({ state: "visible", timeout: 25000 }).catch(() => null),
    ]);

    if ((await geoNode.count()) > 0) {
      await geoNode.evaluate((el: SVGElement) => {
        el.dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true, view: window })
        );
      });
      await expect(page.locator(".png-geo-bar")).toBeVisible({ timeout: 8000 });
      await page.locator(".png-geo-map-btn").click();
      await expect(page.locator("body")).toHaveAttribute("data-map-nav", "1");
      await expect(page.locator("#map, .leaflet-container").first()).toBeVisible();
    } else {
      await expect(ladder).toBeVisible();
    }
  });
});
