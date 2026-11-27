import { test, expect } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

/**
 * Smoke multi-domínio (qa-water / qa-gas / qa-telecom + electric demo).
 * Se a vista não existir → skip justificado (matriz domain-qa-testers).
 */

type ViewRow = {
  id?: string | number;
  code?: string;
  name?: string;
  metadata?: { utility_domain?: string; domain?: string };
};

const DOMAIN_VIEWS: {
  domain: string;
  codes: string[];
  nameRe: RegExp;
  kindRe: RegExp;
  forbidElectricBreakerLabel: boolean;
}[] = [
  {
    domain: "water",
    codes: ["demo_water_adutora"],
    nameRe: /ETA|Válvula|VRP|Adutora|DMC/i,
    kindRe: /Válvula|ETA|Reservat|Fonte|Carga|Alimentador|NA/i,
    forbidElectricBreakerLabel: true,
  },
  {
    domain: "gas",
    codes: ["demo_gas_citygate"],
    nameRe: /City Gate|Válvula|ERP|Bypass|Coletor/i,
    kindRe: /Válvula|Regulador|ERP|City Gate|Fonte|Carga|NA|Alimentador/i,
    forbidElectricBreakerLabel: true,
  },
  {
    domain: "telecom",
    codes: ["demo_telecom_ftth"],
    nameRe: /OLT|CTO|Splitter|CEO|POP|DIO|Anel/i,
    kindRe: /Splitter|CTO|OLT|Emenda|Fonte|Carga|NA|Alimentador/i,
    forbidElectricBreakerLabel: true,
  },
];

async function findView(
  request: { get: (url: string) => Promise<{ ok: () => boolean; status: () => number; json: () => Promise<unknown> }> },
  codes: string[]
): Promise<ViewRow | null> {
  const res = await request.get("/api/schematic/views");
  if (res.status() === 401 || res.status() === 403) return null;
  if (!res.ok()) return null;
  const body = await res.json();
  const list = (Array.isArray(body) ? body : (body as { views?: ViewRow[] }).views || []) as ViewRow[];
  for (const code of codes) {
    const hit = list.find((v) => v.code === code);
    if (hit) return hit;
  }
  return null;
}

test.describe("TabGis — SLD smoke multi-domínio", () => {
  for (const entry of DOMAIN_VIEWS) {
    test(`domínio ${entry.domain}: harness + nós`, async ({ page, request }, testInfo) => {
      const view = await findView(request, entry.codes);
      if (!view || view.id == null) {
        testInfo.annotations.push({
          type: "note",
          description: `Vista ausente para ${entry.domain} (${entry.codes.join(",")}) — SKIP`,
        });
        test.skip(true, `Sem vista schematic para ${entry.domain}`);
        return;
      }

      const detailRes = await request.get(`/api/schematic/views/${view.id}`);
      expect(detailRes.ok()).toBeTruthy();
      const detail = await detailRes.json();
      const nodeCount = (detail.nodes || []).length;
      expect(nodeCount).toBeGreaterThan(0);

      const outDir = path.join(testInfo.project.outputDir, "sld-domain");
      fs.mkdirSync(outDir, { recursive: true });

      await page.goto(`/sld-harness.html?view=${encodeURIComponent(String(view.code))}`);
      await expect(page.locator("body")).toHaveAttribute("data-sld-ready", "1", {
        timeout: 20000,
      });
      await expect(page.locator("[data-png-root]")).toBeVisible();
      const primaryOrAny = page.locator(".png-tier-primary, .png-sld-node").first();
      await expect(primaryOrAny).toBeVisible({ timeout: 10000 });

      // Simbologia / vocabulário de domínio (não só “não crasha”)
      const names = await page.locator(".png-sld-node").evaluateAll((els) =>
        els.map((el) => el.getAttribute("data-tip-name") || "")
      );
      const kinds = await page.locator(".png-sld-node").evaluateAll((els) =>
        els.map((el) => el.getAttribute("data-tip-kind") || "")
      );
      expect(names.some((n) => entry.nameRe.test(n))).toBeTruthy();
      expect(kinds.some((k) => entry.kindRe.test(k))).toBeTruthy();
      if (entry.forbidElectricBreakerLabel) {
        expect(kinds.filter((k) => /Disjuntor/i.test(k)).length).toBe(0);
      }
      // kinds canónicos no data-kind
      const dataKinds = await page.locator(".png-sld-node[data-kind]").evaluateAll((els) =>
        els.map((el) => el.getAttribute("data-kind") || "")
      );
      if (entry.domain === "water") {
        expect(dataKinds.some((k) => k === "valve" || k === "eta" || k === "source")).toBeTruthy();
        await expect(page.locator(".png-sym-legend[data-utility-domain='water']")).toBeVisible();
        expect(await page.locator(".png-sym--source, .png-sym--valve").count()).toBeGreaterThan(0);
      }
      if (entry.domain === "gas") {
        expect(
          dataKinds.some((k) => k === "valve" || k === "regulator" || k === "citygate" || k === "source")
        ).toBeTruthy();
        await expect(page.locator(".png-sym-legend[data-utility-domain='gas']")).toBeVisible();
        expect(
          await page.locator(".png-sym--regulator, .png-sym--source, .png-sym--valve").count()
        ).toBeGreaterThan(0);
      }
      if (entry.domain === "telecom") {
        expect(
          dataKinds.some(
            (k) => k === "cto" || k === "splitter" || k === "splice" || k === "olt" || k === "source"
          )
        ).toBeTruthy();
        await expect(page.locator(".png-sym-legend[data-utility-domain='telecom']")).toBeVisible();
        expect(
          await page.locator(".png-sym--olt, .png-sym--cto, .png-sym--source").count()
        ).toBeGreaterThan(0);
      }

      await page.locator(".png-sld-wrap").screenshot({
        path: path.join(outDir, `sld-${entry.domain}.png`),
      });
    });
  }

  test("electric bay cells + voltage_kv em mv_real_se_centro", async ({ page }) => {
    await page.goto("/sld-harness.html?view=mv_real_se_centro");
    await expect(page.locator("body")).toHaveAttribute("data-sld-ready", "1", {
      timeout: 20000,
    });
    await expect(page.locator(".png-bay-cell").first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator(".png-bay-cell--active")).toHaveCount(1);
    const cells = await page.locator(".png-bay-cell").count();
    expect(cells).toBeGreaterThanOrEqual(2);
    await expect(page.locator(".png-bay-cell").first()).toContainText(/13[,.]8\s*kV/i);
  });
});
