/**
 * UX-PICKS-2026-12-16 batch B (draft r1, not frozen). Items 5 and 6.
 *   F1  VD-1216-2 Layers switches stay visible in forced colours (contrast themes)
 *   S1  CARD-SEA-STUB-RADIUS-1 "Out at sea" card corners match its focus wrapper
 * Synthetic fixtures only. Auto-discovered under e2e/ci/; strict console gate
 * via ./_fixtures. No pound glyph in this file.
 */
import type { Locator, Page, Route } from "@playwright/test";
import { expect, test } from "./_fixtures";
import {
  assertConsoleClean,
  attachConsoleGate,
  ensureLayersGroupOpen,
  openLayers,
  openMap,
  registerOpenFreeMapFontStub,
  stubMapCardsBackend,
  waitForMap,
} from "./_mapCardsHelpers";

registerOpenFreeMapFontStub();

const ALL_WIDTHS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
] as const;

type Rgb = [number, number, number];

function parseColour(css: string): Rgb {
  const rgb = css.match(/^rgba?\((\d+), (\d+), (\d+)/);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  const srgb = css.match(/^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/);
  if (srgb) return [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255];
  throw new Error("unparsed colour: " + css);
}

function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: string, b: string): number {
  const la = luminance(parseColour(a));
  const lb = luminance(parseColour(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// ---------------------------------------------------------------- F1 ----

type SwitchPaint = {
  adjust: string;
  bg: string;
  outlineStyle: string;
  outlineWidth: string;
  outlineColor: string;
  thumbBg: string;
  thumbLeft: number;
  trackLeft: number;
  trackWidth: number;
  canvas: string;
};

async function switchPaint(track: Locator): Promise<SwitchPaint> {
  return track.evaluate((el) => {
    const cs = getComputedStyle(el);
    const after = getComputedStyle(el, "::after");
    const r = el.getBoundingClientRect();
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;width:1px;height:1px;background:Canvas;forced-color-adjust:none";
    document.body.appendChild(probe);
    const canvas = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return {
      adjust: (cs as unknown as { forcedColorAdjust: string }).forcedColorAdjust,
      bg: cs.backgroundColor,
      outlineStyle: cs.outlineStyle,
      outlineWidth: cs.outlineWidth,
      outlineColor: cs.outlineColor,
      thumbBg: after.backgroundColor,
      thumbLeft: parseFloat(after.left),
      trackLeft: r.left,
      trackWidth: r.width,
      canvas,
    };
  });
}

for (const vp of ALL_WIDTHS) {
  test.describe("F1 " + vp.width + "x" + vp.height, () => {
    test.use({ viewport: vp, forcedColors: "active" });

    test("F1 " + vp.width + ": on and off switches are drawn in forced colours", async ({ page, gate }) => {
      test.setTimeout(150_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page, { gbpLive: false });
      await openMap(page, "/");
      await waitForMap(page);
      expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches), "F1 forced colours active").toBe(true);
      await openLayers(page);
      await ensureLayersGroupOpen(page, "places");

      const onBtn = page.getByTestId("layer-toggle-data_zones");
      await expect(onBtn).toHaveAttribute("aria-checked", "true");
      const offId = await page.locator("[role=switch][aria-checked=false]").first().getAttribute("data-testid");
      expect(offId, "F1 an off switch with a test id").toMatch(/^layer-toggle-/);
      const offBtn = page.getByTestId(offId as string);
      await expect(offBtn).toHaveCount(1);
      const onTrack = onBtn.locator(".layers-panel-switch-track");
      const offTrack = offBtn.locator(".layers-panel-switch-track");
      await expect(onTrack).toHaveClass(/\bon\b/);
      await expect(offTrack).not.toHaveClass(/\bon\b/);

      const on = await switchPaint(onTrack);
      const off = await switchPaint(offTrack);
      for (const [name, p] of [["on", on], ["off", off]] as const) {
        expect(p.adjust, "F1 " + name + " track keeps its own colours").toBe("none");
        expect(p.outlineStyle, "F1 " + name + " track outline").toBe("solid");
        expect(p.outlineWidth, "F1 " + name + " outline width").toBe("2px");
        expect(contrast(p.thumbBg, p.bg), "F1 " + name + " thumb vs track >= 3:1").toBeGreaterThanOrEqual(3);
      }
      expect(off.bg, "F1 off track is the page colour").toBe(off.canvas);
      expect(contrast(off.outlineColor, off.canvas), "F1 off outline vs page >= 3:1").toBeGreaterThanOrEqual(3);
      expect(contrast(on.bg, on.canvas), "F1 on track vs page >= 3:1").toBeGreaterThanOrEqual(3);
      expect(on.bg, "F1 on and off tracks differ").not.toBe(off.bg);
      expect(on.thumbBg, "F1 on and off thumbs differ").not.toBe(off.thumbBg);
      expect(on.thumbLeft, "F1 on thumb sits to the right").toBeGreaterThan(off.thumbLeft + 4);

      // Toggling flips the paint (the state is not only in aria-checked).
      await offBtn.click();
      await expect(offBtn).toHaveAttribute("aria-checked", "true");
      const flipped = await switchPaint(offTrack);
      expect(flipped.bg, "F1 toggled track takes the on colour").toBe(on.bg);
      expect(flipped.thumbBg, "F1 toggled thumb takes the on colour").toBe(on.thumbBg);
      assertConsoleClean(gate);
    });
  });
}

test.describe("F1-N normal colours unchanged", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("F1-N: without forced colours the switch keeps its normal paint", async ({ page, gate }) => {
    test.setTimeout(150_000);
    attachConsoleGate(page);
    await stubMapCardsBackend(page, { gbpLive: false });
    await openMap(page, "/");
    await waitForMap(page);
    expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(false);
    await openLayers(page);
    await ensureLayersGroupOpen(page, "places");
    const offTrack = page.locator("[role=switch][aria-checked=false] .layers-panel-switch-track").first();
    const p = await switchPaint(offTrack);
    expect(p.adjust).toBe("auto");
    expect(p.outlineStyle, "F1-N no forced-colours outline in normal mode").toBe("none");
    const shadow = await offTrack.evaluate((el) => getComputedStyle(el).boxShadow);
    expect(shadow, "F1-N off outline stays the inset shadow").toBe("rgb(107, 118, 132) 0px 0px 0px 2px inset");
    assertConsoleClean(gate);
  });
});

// ---------------------------------------------------------------- S1 ----

const OUTSIDE_LAT = 59.66616;
const OUTSIDE_LNG = -9.196485;
const OUTSIDE_DETAIL = "Coordinates appear to be outside Scotland.";

async function openSeaStub(page: Page) {
  const gate = attachConsoleGate(page);
  gate.expectError({ urlPath: "/backend/layers/context/data-zones/at", status: 400, count: 1 });
  gate.expectError({ urlPath: "/backend/platform/place", status: 400, count: 1 });
  await stubMapCardsBackend(page, { gbpLive: false });
  const miss = (route: Route) =>
    route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ detail: OUTSIDE_DETAIL }) });
  await page.route("**/layers/context/data-zones/at**", miss);
  await page.route("**/platform/place**", miss);
  await page.route("**/api/place.json**", miss);
  await page.goto("/?lat=" + OUTSIDE_LAT + "&lng=" + OUTSIDE_LNG);
  await page.locator(".maplibregl-canvas").waitFor();
  await expect(page.getByTestId("place-card-out-of-scotland")).toBeVisible({ timeout: 30_000 });
  const card = page.getByTestId("place-card");
  await expect(card).toHaveClass(/place-card-sea-miss/);
  await expect(card).toHaveClass(/place-card-stub/);
  return { card, gate };
}

async function corners(page: Page) {
  return page.evaluate(() => {
    const card = document.querySelector("[data-testid=place-card]") as HTMLElement;
    const wrap = card.closest(".map-panel-slot-focus") as HTMLElement | null;
    if (!wrap) throw new Error("S1 no focus wrapper around the card");
    const r = (el: HTMLElement) => {
      const cs = getComputedStyle(el);
      return [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius];
    };
    const cb = card.getBoundingClientRect();
    const wb = wrap.getBoundingClientRect();
    return { card: r(card), wrap: r(wrap), sameBox: Math.abs(cb.left - wb.left) < 1 && Math.abs(cb.right - wb.right) < 1 && Math.abs(cb.bottom - wb.bottom) < 1 };
  });
}

for (const vp of ALL_WIDTHS) {
  test.describe("S1 " + vp.width + "x" + vp.height, () => {
    test.use({ viewport: vp });

    test("S1 " + vp.width + ": sea card corners match its focus wrapper", async ({ page }) => {
      test.setTimeout(150_000);
      const { gate } = await openSeaStub(page);
      const c = await corners(page);
      expect(c.sameBox, "S1 card fills its wrapper").toBe(true);
      expect(c.card, "S1 card corners equal the wrapper corners").toEqual(c.wrap);
      if (vp.width <= 900) {
        expect(c.card, "S1 phone sheet corners").toEqual(["16px", "16px", "0px", "0px"]);
      } else {
        expect(c.card, "S1 desktop corners unchanged").toEqual(["18px", "18px", "18px", "18px"]);
      }
      assertConsoleClean(gate);
    });
  });
}
