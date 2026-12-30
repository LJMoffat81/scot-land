/**
 * UX-PICKS-2026-12-30 batch B (draft r1, not frozen). Two CSS picks, one frontend PR after batch A.
 *   V1  VD-1230-1  desktop map tagline has a white backing; tagline, logo and search boxes do not move
 *   V2  VD-1230-2  below 900px with the place card half open, the notice column stops short of the 2D/3D button
 * Synthetic route stubs only; strict console gate via ./_fixtures. Auto-discovered under e2e/ci/.
 */
import type { Page } from "@playwright/test";
import { expect, routeManifestOverride, test } from "./_fixtures";
import {
  assertConsoleClean,
  attachConsoleGate,
  type ConsoleGate,
  openMap,
  registerOpenFreeMapFontStub,
  stubMapCardsBackend,
  waitForMap,
} from "./_mapCardsHelpers";

registerOpenFreeMapFontStub();

type Box = [number, number, number, number];
const r2 = (v: number) => Math.round(v * 100) / 100;

async function boxOf(page: Page, selector: string): Promise<Box> {
  const b = await page.locator(selector).first().boundingBox();
  expect(b, `${selector} has a box`).not.toBeNull();
  return [r2(b!.x), r2(b!.y), r2(b!.width), r2(b!.height)];
}

function lum([r, g, b]: number[]): number {
  const f = (c: number) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a: number[], b: number[]): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
function rgb(s: string): number[] {
  const m = s.match(/rgba?\(([^)]+)\)/);
  expect(m, `colour ${s}`).not.toBeNull();
  return m![1].split(",").map((v) => Number(v.trim()));
}

// Base (A tree 9fce5ad8) boxes at 1440x900 and 1280x800, measured before batch B.
const BASE_TAG: Box = [64.78, 45.08, 132.77, 13.81];
const BASE_LOGO: Box = [17.59, 22, 40, 40];
const BASE_SEARCH: Box = [211.94, 18, 544, 48];

for (const vp of [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
]) {
  test(`V1 VD-1230-1 ${vp.width}: desktop tagline sits on an opaque white backing and the tagline, logo and search boxes do not move`, async ({ page }) => {
    test.setTimeout(120_000);
    const gate = attachConsoleGate(page);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await stubMapCardsBackend(page);
    await openMap(page, "/");
    await waitForMap(page);
    const tagline = page.locator(".hud-brand .site-nav-tagline");
    await expect(tagline).toBeVisible();
    await expect(tagline).toHaveText("Land value we all create");

    expect(await boxOf(page, ".hud-brand .site-nav-tagline"), "tagline box unchanged from base").toEqual(BASE_TAG);
    const logo = await page.locator(".hud-brand .site-nav-brand img, .hud-brand .site-nav-brand svg").first().boundingBox();
    expect(logo, "logo box").not.toBeNull();
    expect([r2(logo!.x), r2(logo!.y), r2(logo!.width), r2(logo!.height)], "logo box unchanged from base").toEqual(BASE_LOGO);
    expect(await boxOf(page, ".hud-search"), "search box unchanged from base").toEqual(BASE_SEARCH);

    const bg = await page.locator(".hud-top .hud-brand .site-nav-brand").evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(bg, "brand backing is opaque white").toBe("rgb(255, 255, 255)");
    const fg = await tagline.evaluate((e) => getComputedStyle(e).color);
    expect(fg, "tagline colour unchanged").toBe("rgb(84, 101, 121)");
    const ratio = contrast(rgb(fg), rgb(bg));
    expect(Math.round(ratio * 100) / 100, `tagline contrast ${ratio.toFixed(2)}:1 on its backing, rounded to 2 decimals`).toBeGreaterThanOrEqual(5.98);

    // The backing covers the whole tagline box.
    const brand = await boxOf(page, ".hud-top .hud-brand .site-nav-brand");
    const tag = BASE_TAG;
    expect(brand[0] <= tag[0] && brand[1] <= tag[1] && brand[0] + brand[2] >= tag[0] + tag[2] && brand[1] + brand[3] >= tag[1] + tag[3], "backing covers the tagline").toBe(true);
    assertConsoleClean(gate);
  });
}

for (const vp of [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]) {
  test(`V1 VD-1230-1 ${vp.width}: phone brand is unchanged (tagline hidden, no backing)`, async ({ page }) => {
    test.setTimeout(120_000);
    const gate = attachConsoleGate(page);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await stubMapCardsBackend(page);
    await openMap(page, "/");
    await waitForMap(page);
    await expect(page.locator(".hud-brand .site-nav-tagline")).toBeHidden();
    expect(await boxOf(page, ".hud-brand .site-nav-brand"), "phone brand box unchanged").toEqual([9.59, 10, 47.19, 44]);
    const bg = await page.locator(".hud-top .hud-brand .site-nav-brand").evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(bg, "no desktop backing on phones").toBe("rgba(0, 0, 0, 0)");
    assertConsoleClean(gate);
  });
}

async function openHalfCardWithNotice(page: Page, gate: ConsoleGate) {
  await stubMapCardsBackend(page);
  // The CI fixture serves an empty tiles manifest, so fail the manifest instead:
  // the map then shows the existing notice "One layer did not load.".
  await routeManifestOverride(page, (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: "unavailable", ok: false }) }),
  );
  gate.expectError({ urlPath: "/backend/v1/tiles/manifest.json", status: 503, count: 1 });
  await openMap(page, "/?lat=55.9533&lng=-3.1883");
  await waitForMap(page);
  await expect(page.locator(".map-panel-slot--half")).toHaveCount(1, { timeout: 30_000 });
  await expect(page.getByTestId("map-notices")).toContainText("One layer did not load.", { timeout: 30_000 });
}

async function noticeVsToggle(page: Page) {
  return page.evaluate(() => {
    const e = document.querySelector(".view-3d-toggle");
    const n = document.querySelector(".map-notices");
    if (!e || !n) return null;
    const r = e.getBoundingClientRect();
    const m = n.getBoundingClientRect();
    const ox = Math.max(0, Math.min(r.right, m.right) - Math.max(r.left, m.left));
    const oy = Math.max(0, Math.min(r.bottom, m.bottom) - Math.max(r.top, m.top));
    const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    const box = (b: DOMRect) => [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 100) / 100);
    return {
      toggle: box(r),
      notice: box(m),
      overlapW: Math.round(ox * 100) / 100,
      hitsToggle: !!(t && (t === e || e.contains(t))),
      noticeRight: Math.round(m.right * 100) / 100,
      toggleLeft: Math.round(r.left * 100) / 100,
    };
  });
}

for (const vp of [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]) {
  test(`V2 VD-1230-2 ${vp.width}: with the card half open the notice stops short of the 2D/3D button`, async ({ page }) => {
    test.setTimeout(120_000);
    const gate = attachConsoleGate(page);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openHalfCardWithNotice(page, gate);
    const m = await noticeVsToggle(page);
    expect(m, "toggle and notice present").not.toBeNull();
    expect(m!.overlapW, `notice overlaps the 2D/3D button by ${m!.overlapW}px`).toBe(0);
    expect(m!.noticeRight, "notice right edge is left of the button").toBeLessThanOrEqual(m!.toggleLeft);
    expect(m!.hitsToggle, "the 2D/3D button centre is the button, not the notice").toBe(true);
    expect(m!.notice[3], "notice height unchanged (56px)").toBe(56);
    assertConsoleClean(gate);
  });
}

const DESKTOP_NOTICE: Record<number, { notice: Box; toggle: Box }> = {
  1440: { notice: [544, 88, 352, 56], toggle: [1381.61, 736, 48, 48] },
  1280: { notice: [464, 88, 352, 56], toggle: [1221.61, 556, 48, 48] },
};

for (const vp of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
]) {
  test(`V2 VD-1230-2 ${vp.width}: at 900px and wider the notice and 2D/3D button stay where they were`, async ({ page }) => {
    test.setTimeout(120_000);
    const gate = attachConsoleGate(page);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openHalfCardWithNotice(page, gate);
    const m = await noticeVsToggle(page);
    expect(m, "toggle and notice present").not.toBeNull();
    expect(m!.notice, "notice box unchanged from base").toEqual(DESKTOP_NOTICE[vp.width].notice);
    expect(m!.toggle, "2D/3D button unchanged from base").toEqual(DESKTOP_NOTICE[vp.width].toggle);
    expect(m!.overlapW, "no overlap on desktop").toBe(0);
    expect(m!.hitsToggle, "desktop 2D/3D button clickable").toBe(true);
    assertConsoleClean(gate);
  });
}
