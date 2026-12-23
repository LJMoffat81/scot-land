/**
 * UX-PICKS-2026-12-23 (draft r1, not frozen). Five XS picks, one frontend PR.
 *   W1  WHY-ESTIMATES-SHOWN-1  /why-land-value "See it for yourself" sentence
 *   W2  METHOD-FIGURES-NOW-1   /methodology opening sentence
 *   W3  ABOUT-DZ-DESC-1        /about Data Zone description
 *   R1  VD-1223-2              Retry button in the API-offline banner >= 24px tall
 *   A1  VD-1223-1              "Out at sea" card actions share one vertical middle
 * Synthetic fixtures only. Auto-discovered under e2e/ci/; strict console gate
 * via ./_fixtures. No pound glyph in this file.
 */
import type { Locator, Page, Route } from "@playwright/test";
import { expect, test } from "./_fixtures";
import {
  assertConsoleClean,
  attachConsoleGate,
  registerOpenFreeMapFontStub,
  stubMapCardsBackend,
} from "./_mapCardsHelpers";

registerOpenFreeMapFontStub();

const norm = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim();

const ALL_WIDTHS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
  { width: 320, height: 640 },
] as const;

// ---------------------------------------------------------------- W1 ----

const W1_LOCKED = "Our map shows each Data Zone in Scotland, and our roadmap shows what comes next.";

test("W1 WHY-ESTIMATES-SHOWN-1: /why-land-value sentence is the locked text and keeps both links", async ({ page }) => {
  // Content pages fetch /health for the footer stamp; stub it so no 503 reaches the strict console gate.
  await stubMapCardsBackend(page);
  await page.goto("/why-land-value");
  const copy = page.getByTestId("why-land-value-copy");
  await expect(copy).toBeVisible();
  const section = copy.locator("section").filter({ has: page.getByRole("heading", { name: "See it for yourself", exact: true }) });
  await expect(section, "W1 one 'See it for yourself' section").toHaveCount(1);
  const para = section.locator("p");
  await expect(para, "W1 one paragraph in the section").toHaveCount(1);
  expect(norm(await para.textContent()), "W1 paragraph text is exactly the locked sentence").toBe(W1_LOCKED);
  const body = norm(await page.locator("body").textContent());
  expect(body.includes("early estimates"), "W1 old phrase 'early estimates' is gone").toBe(false);
  const links = para.locator("a");
  await expect(links, "W1 paragraph keeps exactly two links").toHaveCount(2);
  const map = para.getByRole("link", { name: "map", exact: true });
  const roadmap = para.getByRole("link", { name: "roadmap", exact: true });
  await expect(map, "W1 'map' link present").toHaveCount(1);
  await expect(roadmap, "W1 'roadmap' link present").toHaveCount(1);
  expect(await map.getAttribute("href"), "W1 'map' links to /").toBe("/");
  expect(await roadmap.getAttribute("href"), "W1 'roadmap' links to /roadmap").toBe("/roadmap");
});

// ---------------------------------------------------------------- W2 ----

const W2_LOCKED = "We work at Data Zone level for now.";
const W2_REST =
  "Our aim is to value each piece of land by the square metre, year by year, built up step by step from accurate public data.";

test("W2 METHOD-FIGURES-NOW-1: /methodology opening sentence is the locked text", async ({ page }) => {
  // Content pages fetch /health for the footer stamp; stub it so no 503 reaches the strict console gate.
  await stubMapCardsBackend(page);
  await page.goto("/methodology");
  const def = page.getByTestId("methodology-agr-definition");
  await expect(def).toBeVisible();
  const para = def.locator("xpath=following-sibling::p[1]");
  await expect(para, "W2 paragraph right after the definition").toHaveCount(1);
  expect(norm(await para.textContent()), "W2 paragraph is exactly the locked sentence plus the unchanged rest").toBe(
    W2_LOCKED + " " + W2_REST,
  );
  const main = norm(await page.locator("main").textContent());
  expect(main.includes("We show figures for Data Zones for now"), "W2 old sentence is gone").toBe(false);
});

// ---------------------------------------------------------------- W3 ----

const W3_LOCKED = "For now it shows Data Zones, small areas usually home to 500\u20131,000 people.";
const W3_BEFORE =
  "Scot-LAND is a free, open map of Scotland's land, built around Annual Ground Rent, the yearly rental value of the land itself.";
const W3_AFTER = "Our aim is to value each piece of land, step by step, from accurate public data.";

test("W3 ABOUT-DZ-DESC-1: /about Data Zone description is the locked text", async ({ page }) => {
  // Content pages fetch /health for the footer stamp; stub it so no 503 reaches the strict console gate.
  await stubMapCardsBackend(page);
  await page.goto("/about");
  const mission = page.getByTestId("mission-page");
  await expect(mission).toBeVisible();
  const para = mission.locator("p").filter({ hasText: "Scot-LAND is a free, open map" });
  await expect(para, "W3 one intro paragraph").toHaveCount(1);
  const text = norm(await para.textContent());
  expect(text.startsWith(W3_BEFORE + " "), "W3 text before the sentence unchanged").toBe(true);
  expect(text.includes(W3_LOCKED), "W3 intro holds exactly the locked sentence").toBe(true);
  expect(text.includes(W3_LOCKED + " " + W3_AFTER), "W3 text after the sentence unchanged").toBe(true);
  const main = norm(await mission.textContent());
  expect(main.includes("few hundred homes"), "W3 old phrase 'few hundred homes' is gone").toBe(false);
  expect(main.includes("500-1,000"), "W3 range uses the en dash, not a hyphen").toBe(false);
});

// ---------------------------------------------------------------- R1 ----

async function openRetryBanner(page: Page) {
  const gate = attachConsoleGate(page);
  await stubMapCardsBackend(page);
  // Registered after the stubs, so it wins: the API reports not ok (no HTTP error).
  await page.route("**/health**", async (route: Route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "down" }) });
  });
  await page.goto("/");
  const retry = page.locator(".map-notices .hud-banner .api-retry");
  await expect(retry, "R1 Retry button in the API-offline banner").toBeVisible({ timeout: 30_000 });
  await expect(retry).toHaveText("Retry");
  return { retry, gate };
}

type RetryMetrics = {
  h: number;
  w: number;
  display: string;
  alignItems: string;
  justifyContent: string;
  minHeight: string;
  declaredDisplay: string | null;
  bannerH: number;
  labelDy: number;
  labelDx: number;
  borderTop: string;
  color: string;
  scrollW: number;
  innerW: number;
};

async function retryMetrics(retry: Locator): Promise<RetryMetrics> {
  return retry.evaluate((el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const t = range.getBoundingClientRect();
    let declaredDisplay: string | null = null;
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      const walk = (list: CSSRuleList) => {
        for (const rule of Array.from(list)) {
          if (rule instanceof CSSStyleRule && rule.selectorText.split(",").map((s) => s.trim()).includes(".api-retry")) {
            const d = rule.style.getPropertyValue("display");
            if (d) declaredDisplay = d;
          } else if ("cssRules" in rule && !(rule instanceof CSSMediaRule && !matchMedia(rule.conditionText).matches)) {
            walk((rule as CSSGroupingRule).cssRules);
          }
        }
      };
      walk(rules);
    }
    const banner = el.closest(".hud-banner") as HTMLElement;
    return {
      h: r.height,
      w: r.width,
      display: cs.display,
      alignItems: cs.alignItems,
      justifyContent: cs.justifyContent,
      minHeight: cs.minHeight,
      declaredDisplay,
      bannerH: banner.getBoundingClientRect().height,
      labelDy: (t.top + t.bottom) / 2 - (r.top + r.bottom) / 2,
      labelDx: (t.left + t.right) / 2 - (r.left + r.right) / 2,
      borderTop: cs.borderTopWidth + " " + cs.borderTopStyle,
      color: cs.color,
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    };
  });
}

for (const vp of ALL_WIDTHS) {
  test.describe("R1 " + vp.width + "x" + vp.height, () => {
    test.use({ viewport: vp });

    test("R1 " + vp.width + ": Retry button is at least 24px tall and centred", async ({ page }) => {
      test.setTimeout(120_000);
      const { retry, gate } = await openRetryBanner(page);
      const m = await retryMetrics(retry);
      expect(m.h, "R1 Retry height >= 24px (WCAG 2.2 AA 2.5.8)").toBeGreaterThanOrEqual(24);
      expect(m.w, "R1 Retry width >= 24px").toBeGreaterThanOrEqual(24);
      expect(m.declaredDisplay, "R1 .api-retry declares display: inline-flex").toBe("inline-flex");
      expect(m.alignItems, "R1 align-items: center").toBe("center");
      expect(m.justifyContent, "R1 justify-content: center").toBe("center");
      expect(Math.abs(m.labelDy), "R1 label vertically centred in the button").toBeLessThanOrEqual(1.5);
      expect(Math.abs(m.labelDx), "R1 label horizontally centred in the button").toBeLessThanOrEqual(1.5);
      expect(m.bannerH, "R1 banner height unchanged apart from sub-pixel growth (<= 42px)").toBeLessThanOrEqual(42);
      expect(m.borderTop, "R1 border kept").toBe("1px solid");
      expect(m.scrollW, "R1 no sideways scroll").toBeLessThanOrEqual(m.innerW);
      assertConsoleClean(gate);
    });
  });
}

// ---------------------------------------------------------------- A1 ----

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
  return { gate };
}

type ActionMetrics = {
  tag: string;
  text: string;
  declaredDisplay: string | null;
  alignItems: string;
  h: number;
  w: number;
  textMid: number;
  boxMid: number;
};

async function seaActions(page: Page) {
  return page.evaluate(() => {
    const declared = (cls: string) => {
      let found: string | null = null;
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        const walk = (list: CSSRuleList) => {
          for (const rule of Array.from(list)) {
            if (rule instanceof CSSStyleRule) {
              const sels = rule.selectorText.split(",").map((s) => s.trim());
              if (sels.includes(cls)) {
                const d = rule.style.getPropertyValue("display");
                if (d) found = d;
              }
            } else if ("cssRules" in rule && !(rule instanceof CSSMediaRule && !matchMedia(rule.conditionText).matches)) {
              walk((rule as CSSGroupingRule).cssRules);
            }
          }
        };
        walk(rules);
      }
      return found;
    };
    const info = (sel: string, cls: string) => {
      const el = document.querySelector(sel) as HTMLElement | null;
      if (!el) throw new Error("A1 missing " + sel);
      const r = el.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      const t = range.getBoundingClientRect();
      return {
        tag: el.tagName,
        text: (el.textContent ?? "").trim(),
        declaredDisplay: declared(cls),
        alignItems: getComputedStyle(el).alignItems,
        h: r.height,
        w: r.width,
        textMid: (t.top + t.bottom) / 2,
        boxMid: (r.top + r.bottom) / 2,
      };
    };
    const row = document.querySelector(".place-card-sea-actions") as HTMLElement | null;
    if (!row) throw new Error("A1 missing .place-card-sea-actions");
    return {
      button: info("[data-testid=place-card-show-scotland]", ".place-card-show-scotland"),
      link: info("[data-testid=place-card-see-roadmap]", ".place-card-see-roadmap"),
      rowH: row.getBoundingClientRect().height,
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    };
  });
}

for (const vp of ALL_WIDTHS.filter((v) => v.width !== 320)) {
  test.describe("A1 " + vp.width + "x" + vp.height, () => {
    test.use({ viewport: vp });

    test("A1 " + vp.width + ": sea card actions share one vertical middle", async ({ page }) => {
      test.setTimeout(150_000);
      const { gate } = await openSeaStub(page);
      const m = await seaActions(page);
      const b: ActionMetrics = m.button;
      const a: ActionMetrics = m.link;
      expect(b.tag, "A1 Show me Scotland is a button").toBe("BUTTON");
      expect(a.tag, "A1 See the roadmap is a link").toBe("A");
      expect(b.text).toBe("Show me Scotland");
      expect(a.text).toBe("See the roadmap");
      for (const [name, x] of [["Show me Scotland", b], ["See the roadmap", a]] as const) {
        expect(x.declaredDisplay, "A1 " + name + " declares display: inline-flex").toBe("inline-flex");
        expect(x.alignItems, "A1 " + name + " align-items: center").toBe("center");
        expect(x.h, "A1 " + name + " keeps its 44px tap target height").toBeGreaterThanOrEqual(44);
        expect(x.w, "A1 " + name + " keeps its 44px tap target width").toBeGreaterThanOrEqual(44);
        expect(Math.abs(x.textMid - x.boxMid), "A1 " + name + " label centred in its 44px box").toBeLessThanOrEqual(1.5);
      }
      expect(Math.abs(b.textMid - a.textMid), "A1 the two labels share one vertical middle (base differs by 13.14px)").toBeLessThanOrEqual(1);
      expect(Math.abs(b.boxMid - a.boxMid), "A1 the two boxes share one vertical middle").toBeLessThanOrEqual(1);
      expect(m.rowH, "A1 actions row height unchanged (44px)").toBeLessThanOrEqual(45);
      expect(m.scrollW, "A1 no sideways scroll").toBeLessThanOrEqual(m.innerW);
      assertConsoleClean(gate);
    });
  });
}
