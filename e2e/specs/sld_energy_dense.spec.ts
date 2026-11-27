import { test, expect } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

/**
 * Regressão SLD Energia — assets v3.12.x + bay cells + VIP tip + geo + glyphs multi-utility.
 */
test.describe("TabGis — SLD Energia (massa densa)", () => {
  test("módulo primary-network-graph v3.12.x servido", async ({ request }) => {
    const index = await (await request.get("/modules/primary-network-graph/index.js")).text();
    expect(index).toMatch(/3\.12\.[0-9]+/);
    expect(index).toMatch(/setPreferredSpine/);
    expect(index).toMatch(/scrollToFocusOrAlert/);
    expect(index).toMatch(/bindGeoGoldenRule/);
    expect(index).toMatch(/showBay/);
    expect(index).toMatch(/data-tip-vip|UI_PNG_TIP_VIP/);

    const layout = await (await request.get("/modules/primary-network-graph/layout.js")).text();
    expect(layout).toMatch(/bayBus|bayExits/);
    expect(layout).toMatch(/collectBayExitChain|bay-hop|bayRootId/);
    expect(layout).toMatch(/total_critical_consumers_downstream|critical/);
    expect(layout).toMatch(/preferredSpineNodeId/);

    const classify = await (await request.get("/modules/primary-network-graph/classify.js")).text();
    expect(classify).toMatch(/collectBayExitChain/);

    const render = await (await request.get("/modules/primary-network-graph/render.js")).text();
    expect(render).toMatch(/png-promote-spine/);
    expect(render).toMatch(/png-promote-bay-btn|png-bay-actions/);
    expect(render).toMatch(/png-bay-cell|renderBayCells/);
    expect(render).toMatch(/png-tie-panel/);
    expect(render).toMatch(/png-opt-bay/);
    expect(render).toMatch(/VIP|vipTipText/);
  });

  test("vistas densas + NA tie_peer_feeder", async ({ request }) => {
    const viewsRes = await request.get("/api/schematic/views");
    if (viewsRes.status() === 401 || viewsRes.status() === 403) {
      test.info().annotations.push({ type: "note", description: "API schematic exige auth" });
      return;
    }
    expect(viewsRes.ok()).toBeTruthy();
    const views = await viewsRes.json();
    const list = Array.isArray(views) ? views : views.views || [];
    const norte = list.find((v: { code?: string }) => v.code === "mv_dense_circuito_norte");
    expect(norte).toBeTruthy();
    const detailRes = await request.get(`/api/schematic/views/${norte.id}`);
    expect(detailRes.ok()).toBeTruthy();
    const detail = await detailRes.json();
    expect((detail.nodes || []).length).toBeGreaterThanOrEqual(80);
    const na = (detail.nodes || []).filter(
      (n: { props?: { tie_peer_feeder?: string } }) => n.props && n.props.tie_peer_feeder
    );
    expect(na.length).toBeGreaterThanOrEqual(1);
    expect(na[0].props.tie_local_feeder).toBe("AL-Norte-Dense");
    expect(na[0].props.tie_peer_feeder).toBe("AL-Sul-Dense");
  });

  test("harness visual: default / expand / NA — DOM + screenshots", async ({ page }, testInfo) => {
    const outDir = path.join(testInfo.project.outputDir, "sld-shots");
    fs.mkdirSync(outDir, { recursive: true });

    async function openState(query: string) {
      await page.goto(`/sld-harness.html?view=mv_dense_circuito_norte${query}`);
      await expect(page.locator("body")).toHaveAttribute("data-sld-ready", "1", {
        timeout: 20000,
      });
      await expect(page.locator("[data-png-root]")).toBeVisible();
    }

    await openState("");
    await expect(page.locator(".png-chip").first()).toBeVisible();
    await expect(page.locator(".png-tier-primary").first()).toBeVisible();
    const primaryCount = await page.locator(".png-tier-primary").count();
    expect(primaryCount).toBeGreaterThan(5);
    const secondaryDefault = await page.locator(".png-tier-secondary").count();
    expect(secondaryDefault).toBeLessThan(40);
    await page.locator(".png-sld-wrap").screenshot({
      path: path.join(outDir, "sld-default.png"),
    });

    await openState("&expand=1");
    await expect(page.locator(".png-bay-marker, .png-tier-secondary").first()).toBeVisible({
      timeout: 10000,
    });
    await page.locator(".png-sld-wrap").screenshot({
      path: path.join(outDir, "sld-expand-one.png"),
    });

    await openState("&ties=1");
    await expect(page.locator(".png-tie-panel")).toBeVisible({ timeout: 10000 });
    await expect(page.locator(".png-tie-panel")).toContainText(/AL-Norte-Dense/);
    await expect(page.locator(".png-tie-panel")).toContainText(/AL-Sul-Dense/);
    await page.locator(".png-sld-wrap").screenshot({
      path: path.join(outDir, "sld-na-on.png"),
    });

    // Vista multi-feeder: bay chain (DJ/RL) + promote HTML button
    await page.goto("/sld-harness.html?view=mv_real_se_centro");
    await expect(page.locator("body")).toHaveAttribute("data-sld-ready", "1", {
      timeout: 20000,
    });
    await expect(page.locator(".png-tier-bay").first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator(".png-bay-selected")).toBeVisible();
    // Cadeia bay: hops DJ/RL sob saídas laterais (vista realista tem DJ no Leste)
    const bayHopCount = await page.locator(".png-tier-bay-hop").count();
    expect(bayHopCount).toBeGreaterThanOrEqual(1);

    const bayPromote = page.locator(".png-bay-actions .png-promote-bay-btn[data-promote-spine]").first();
    await expect(bayPromote).toBeVisible();
    const promoteId = await bayPromote.getAttribute("data-promote-spine");
    expect(promoteId).toBeTruthy();
    // Overlay % sob SVG escalado: hit-test Playwright pode reportar interceptação do card
    await bayPromote.evaluate((el: HTMLButtonElement) => el.click());
    await expect(page.locator("body")).toHaveAttribute("data-png-preferred", String(promoteId), {
      timeout: 10000,
    });
    await expect(page.locator(`.png-tier-primary[data-node-id="${promoteId}"]`)).toBeVisible();
    await page.locator(".png-sld-wrap").screenshot({
      path: path.join(outDir, "sld-bay-real.png"),
    });

    // VIP tip attribute na vista densa (contagem; nomes após reload API com samples)
    await page.goto("/sld-harness.html?view=mv_dense_circuito_norte");
    await expect(page.locator("body")).toHaveAttribute("data-sld-ready", "1", {
      timeout: 20000,
    });
    const vipTip = await page.locator(".png-tier-primary[data-tip-vip]").first().getAttribute("data-tip-vip");
    expect(vipTip || "").toMatch(/VIP\s+\d+/);
    expect(vipTip || "").toMatch(/Hospital|POC-VIP|VIP/);

    // Regra de ouro leve: nós primários com equipment_id no DOM
    const withEq = await page.locator(".png-tier-primary[data-equipment-id]").evaluateAll((els) =>
      els.filter((el) => (el.getAttribute("data-equipment-id") || "").trim() !== "").length
    );
    expect(withEq).toBeGreaterThan(3);
  });
});
