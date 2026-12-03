/**
 * UX-PICKS-2026-12-02 batch A (draft r1, not frozen).
 *   C1  PLACE-CARD-SHARE-CLOSE-1  desktop place card: Share clear of Close
 *   Q1  QUALITY-TAG-CONTRAST-1    /developers DERIVED tag >= 4.5:1
 *   K1  SKIP-LINK-1               skip link is the first Tab stop
 * Synthetic fixtures only. Auto-discovered under e2e/ci/; strict console gate
 * via ./_fixtures. No pound glyph in this file (P7 scans the diff).
 */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./_fixtures";
import {
  assertConsoleClean,
  attachConsoleGate,
  openPlaceViaCoords,
  registerOpenFreeMapFontStub,
  stubMapCardsBackend,
  waitForMap,
} from "./_mapCardsHelpers";
import { SKIP_TO_CONTENT_LABEL, SKIP_TO_SEARCH_LABEL } from "../../lib/siteNav";

registerOpenFreeMapFontStub();

// ---------------------------------------------------------------- C1 ----

for (const vp of [
  { width: 900, height: 700 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
] as const) {
  test.describe(`C1 place card Share / Close ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test("C1 Share and Close do not intersect; every point of Share hits Share", async ({
      page,
      gate,
    }) => {
      test.setTimeout(120_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page);
      const card = await openPlaceViaCoords(page);
      const share = card.getByTestId("place-card-share");
      const close = card.getByTestId("place-card-close");
      await expect(share).toBeVisible({ timeout: 30_000 });
      await expect(close).toBeVisible();
      const r = await page.evaluate(() => {
        const s = document.querySelector<HTMLElement>("[data-testid='place-card-share']");
        const c = document.querySelector<HTMLElement>("[data-testid='place-card-close']");
        if (!s || !c) return null;
        const a = s.getBoundingClientRect();
        const b = c.getBoundingClientRect();
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        const misses: string[] = [];
        // 11 columns x 3 rows across the Share box (1px inside its edges).
        for (let i = 0; i <= 10; i += 1) {
          for (const fy of [0.2, 0.5, 0.8]) {
            const x = a.left + 1 + ((a.width - 2) * i) / 10;
            const y = a.top + a.height * fy;
            const hit = document.elementFromPoint(x, y);
            if (!hit || !(hit === s || s.contains(hit))) {
              const what = hit === c || (hit && c.contains(hit)) ? "Close" : hit?.tagName;
              misses.push(`${x.toFixed(1)},${y.toFixed(1)}=${what}`);
            }
          }
        }
        return {
          intersects: overlapX > 0 && overlapY > 0,
          overlap: `${overlapX.toFixed(1)}x${overlapY.toFixed(1)}`,
          shareW: a.width,
          shareH: a.height,
          misses,
        };
      });
      expect(r, "C1 boxes").not.toBeNull();
      expect(r!.intersects, `C1 Share/Close overlap ${r!.overlap}`).toBe(false);
      expect(r!.misses, "C1 elementFromPoint across Share").toEqual([]);
      expect(r!.shareW, "C1 Share width").toBeGreaterThanOrEqual(44);
      expect(r!.shareH, "C1 Share height").toBeGreaterThanOrEqual(44);
      assertConsoleClean(gate);
    });
  });
}

// Phones keep the old council row: the desktop rule must not leak below 900.
for (const vp of [
  { width: 390, height: 844 },
  { width: 360, height: 780 },
] as const) {
  test.describe(`C1-m place card council row ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test("C1-m council row padding unchanged on phones", async ({ page, gate }) => {
      test.setTimeout(120_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page);
      const card = await openPlaceViaCoords(page);
      const council = card.locator(".place-card-council");
      await expect(council).toHaveCount(1, { timeout: 30_000 });
      expect(
        await council.evaluate((el) => getComputedStyle(el).paddingRight),
        "C1-m phone council padding-right",
      ).toBe("0px");
      assertConsoleClean(gate);
    });
  });
}

// ---------------------------------------------------------------- Q1 ----

function parseRgb(css: string): [number, number, number] {
  const m = css.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  const s = css.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (s) return [Number(s[1]) * 255, Number(s[2]) * 255, Number(s[3]) * 255];
  throw new Error(`Q1 unparsed colour: ${css}`);
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(fg: string, bg: string): number {
  const a = luminance(parseRgb(fg));
  const b = luminance(parseRgb(bg));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const QUALITY_TOKENS_UNCHANGED = {
  "--quality-live": "#0b6e4f",
  "--quality-modelled": "#8a5a00",
  "--quality-placeholder": "#5f656c",
  "--rugby-sky": "#0076d3",
} as const;

for (const vp of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
] as const) {
  test.describe(`Q1 DERIVED quality tag ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test("Q1 DERIVED tag contrast is at least 4.5:1; other tokens and label unchanged", async ({
      page,
      gate,
    }) => {
      test.setTimeout(90_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page);
      await page.goto("/developers");
      const tag = page
        .getByTestId("quality-tag-inline")
        .locator("[data-testid='quality-tag'][data-quality='derived']");
      await expect(tag).toHaveCount(1);
      await expect(tag).toHaveText("derived");
      const s = await tag.evaluate((el) => {
        const cs = getComputedStyle(el);
        const root = getComputedStyle(document.documentElement);
        return {
          color: cs.color,
          background: cs.backgroundColor,
          token: root.getPropertyValue("--quality-derived").trim(),
          tokens: {
            "--quality-live": root.getPropertyValue("--quality-live").trim(),
            "--quality-modelled": root.getPropertyValue("--quality-modelled").trim(),
            "--quality-placeholder": root.getPropertyValue("--quality-placeholder").trim(),
            "--rugby-sky": root.getPropertyValue("--rugby-sky").trim(),
          },
        };
      });
      expect(s.token, "Q1 --quality-derived").toBe("#0062b3");
      expect(s.tokens, "Q1 other tokens unchanged").toEqual(QUALITY_TOKENS_UNCHANGED);
      const ratio = contrast(s.color, s.background);
      expect(ratio, `Q1 contrast ${s.color} on ${s.background}`).toBeGreaterThanOrEqual(4.5);
      const axe = await new AxeBuilder({ page })
        .include("[data-testid='quality-tag-inline']")
        .withRules(["color-contrast"])
        .analyze();
      expect(
        axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`),
        "Q1 axe color-contrast on the quality tags",
      ).toEqual([]);
      assertConsoleClean(gate);
    });
  });
}

// ---------------------------------------------------------------- K1 ----

type FocusInfo = {
  testid: string | null;
  tag: string;
  id: string;
  text: string;
  inNav: boolean;
  inMain: boolean;
  isCanvas: boolean;
  box: { x: number; y: number; width: number; height: number };
  topHit: boolean;
};

async function focused(page: Page): Promise<FocusInfo> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) {
      return {
        testid: null,
        tag: "BODY",
        id: "",
        text: "",
        inNav: false,
        inMain: false,
        isCanvas: false,
        box: { x: 0, y: 0, width: 0, height: 0 },
        topHit: false,
      };
    }
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      testid: el.getAttribute("data-testid"),
      tag: el.tagName,
      id: el.id,
      text: (el.textContent || "").trim(),
      inNav: Boolean(el.closest("nav")),
      inMain: Boolean(el.closest("main")),
      isCanvas: el.classList.contains("maplibregl-canvas"),
      box: { x: r.left, y: r.top, width: r.width, height: r.height },
      topHit: hit === el || (hit !== null && el.contains(hit)),
    };
  });
}

function expectVisibleInViewport(f: FocusInfo, vp: { width: number; height: number }, what: string) {
  expect(f.box.width, `${what} width`).toBeGreaterThanOrEqual(44);
  expect(f.box.height, `${what} height`).toBeGreaterThanOrEqual(44);
  expect(f.box.x, `${what} left`).toBeGreaterThanOrEqual(0);
  expect(f.box.y, `${what} top`).toBeGreaterThanOrEqual(0);
  expect(f.box.x + f.box.width, `${what} right`).toBeLessThanOrEqual(vp.width);
  expect(f.box.y + f.box.height, `${what} bottom`).toBeLessThanOrEqual(vp.height);
  expect(f.topHit, `${what} is on top (not covered)`).toBe(true);
}

async function skipLinkHiddenBeforeFocus(page: Page) {
  const link = page.getByTestId("skip-link");
  await expect(link).toHaveCount(1);
  const box = await link.boundingBox();
  // Off screen until focused: no part of it inside the viewport.
  expect(box, "K1 skip link box").not.toBeNull();
  expect(box!.y + box!.height, "K1 skip link hidden before focus").toBeLessThanOrEqual(0);
}

test.describe("K1 skip link, content page 1440x900", () => {
  const vp = { width: 1440, height: 900 };
  test.use({ viewport: vp });

  test("K1 /about: first Tab is 'Skip to content', visible; Enter moves past the nav into <main>", async ({
    page,
    gate,
  }) => {
    test.setTimeout(90_000);
    attachConsoleGate(page);
    await stubMapCardsBackend(page);
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("About Scot-LAND");
    await skipLinkHiddenBeforeFocus(page);
    await page.keyboard.press("Tab");
    const first = await focused(page);
    expect(first.testid, "K1 first Tab stop").toBe("skip-link");
    expect(first.text).toBe("Skip to content");
    expect(SKIP_TO_CONTENT_LABEL).toBe("Skip to content");
    expectVisibleInViewport(first, vp, "K1 skip link");
    await page.keyboard.press("Enter");
    const target = await focused(page);
    expect(target.id, "K1 focus after Enter").toBe("site-content");
    expect(target.inMain, "K1 target inside <main>").toBe(true);
    expect(target.inNav, "K1 target not in the nav").toBe(false);
    const afterNav = await page.evaluate(() => {
      const nav = document.querySelector("main nav[data-testid='site-nav']");
      const t = document.getElementById("site-content");
      const h1 = document.querySelector("main h1");
      if (!nav || !t || !h1) return "missing";
      const navBefore = Boolean(nav.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING);
      const beforeH1 = Boolean(t.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING);
      return navBefore && beforeH1 ? "ok" : `navBefore=${navBefore} beforeH1=${beforeH1}`;
    });
    expect(afterNav, "K1 target between the nav and the h1").toBe("ok");
    await page.keyboard.press("Tab");
    const next = await focused(page);
    expect(next.inNav, `K1 next Tab left the nav (${next.tag} ${next.text})`).toBe(false);
    expect(next.testid, "K1 next Tab is not the logo").not.toBe("site-nav-brand");
    expect(next.inMain, "K1 next Tab is page content").toBe(true);
    assertConsoleClean(gate);
  });

  for (const path of ["/developers", "/data", "/methodology", "/roadmap"] as const) {
    test(`K1 ${path}: first Tab is the one 'Skip to content' link`, async ({ page, gate }) => {
      test.setTimeout(90_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page);
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await skipLinkHiddenBeforeFocus(page);
      await page.keyboard.press("Tab");
      const first = await focused(page);
      expect(first.testid, `K1 ${path} first Tab stop`).toBe("skip-link");
      expect(first.text).toBe("Skip to content");
      expectVisibleInViewport(first, vp, `K1 ${path} skip link`);
      await expect(page.locator("#site-content")).toHaveCount(1);
      assertConsoleClean(gate);
    });
  }
});

test.describe("K1 skip link, map 1440x900", () => {
  const vp = { width: 1440, height: 900 };
  test.use({ viewport: vp });

  test("K1 map: first Tab is 'Skip to search' (not the canvas), visible; Enter focuses the search box", async ({
    page,
    gate,
  }) => {
    test.setTimeout(120_000);
    attachConsoleGate(page);
    await stubMapCardsBackend(page);
    await page.goto("/");
    await waitForMap(page);
    await expect(page.locator(".maplibregl-canvas")).toHaveAttribute("tabindex", "0");
    await expect(page.getByTestId("map-credit-info")).toBeVisible();
    // Nothing takes focus on load (the credit button used to grab it).
    expect((await focused(page)).tag, "K1 map focus on load").toBe("BODY");
    await skipLinkHiddenBeforeFocus(page);
    await page.keyboard.press("Tab");
    const first = await focused(page);
    expect(first.isCanvas, "K1 map canvas is not the first Tab stop").toBe(false);
    expect(first.testid, "K1 map first Tab stop").toBe("skip-link");
    expect(first.text).toBe("Skip to search");
    expect(SKIP_TO_SEARCH_LABEL).toBe("Skip to search");
    expectVisibleInViewport(first, vp, "K1 map skip link");
    await page.keyboard.press("Enter");
    await expect(page.locator("#place-query")).toBeFocused();
    expect(new URL(page.url()).hash, "K1 map URL keeps no skip hash").toBe("");
    assertConsoleClean(gate);
  });
});
