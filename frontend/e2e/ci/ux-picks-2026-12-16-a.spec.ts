/**
 * UX-PICKS-2026-12-16 batch A (draft r1, not frozen). Items 1-4.
 *   N1  DZ-DENSITY-CREDIT-1 NRS mid-2024 population credit on the data zones layer
 *   C1  VD-1216-1 desktop place card scrolls and never clips at laptop heights
 *   L1  LABEL-IN-NAME-1 brand and Share accessible names contain the visible text
 *   A1  MAP-ARROW-GLYPH-1 no U+2192 in the card link and the two drawer links
 * Synthetic fixtures only. Auto-discovered under e2e/ci/; strict console gate
 * via ./_fixtures. No pound glyph or arrow glyph typed in this file (code points).
 */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./_fixtures";
import {
  assertConsoleClean,
  attachConsoleGate,
  ensureLayersGroupOpen,
  openLayers,
  openMap,
  openPlaceViaCoords,
  readCreditShortNames,
  registerOpenFreeMapFontStub,
  stubMapCardsBackend,
  waitForMap,
} from "./_mapCardsHelpers";
import {
  DATA_ZONES_SHORT_SOURCE_NAME,
  DATA_ZONES_SOURCE_CAPTION,
  DZ_POPULATION_CREDIT,
  DZ_POPULATION_PIECE_ID,
} from "../../lib/dzPopulationCredit.mjs";
import { buildMapAttributionPieces, shortLayerSourceName } from "../../lib/mapAttributionLine";
import { getMapLayer } from "../../lib/mapLayerRegistry";
import {
  PLACE_CARD_HOW_WE_WORK_LABEL,
  PLACE_CARD_SHARE_ARIA_LABEL,
  PLACE_CARD_SHARE_LABEL,
} from "../../lib/placeCard";
import {
  BRAND_ACCESSIBLE_NAME,
  BRAND_HIDDEN_SUFFIX,
  BRAND_TAGLINE,
  BRAND_WORDMARK,
} from "../../lib/siteNav";

registerOpenFreeMapFontStub();

const ALL_WIDTHS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
] as const;

const POUND = "\u00a3";
const ARROW = "\u2192";

// Locked strings, typed once here (byte-exact to the 16 Dec backlog lock).
const CAPTION =
  "Population: National Records of Scotland, mid-2024 \u00b7 Boundaries: Scottish Government, 2022";
const SHORT = "Data zones: Scottish Government \u00b7 Population: NRS";
const CREDIT =
  "Contains National Records of Scotland data (small area population estimates, mid-2024) \u00a9 Crown copyright and database right 2026. Licensed under the Open Government Licence v3.0.";
const BRAND_NAME = "Scot-LAND Land value we all create (home page)";
const SHARE_NAME = "Share: copy a link to this place";
const HOW = "How we work this out";
const ROADMAP = "What's coming next";
const LICENCES = "Sources and licences";

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const count = (hay: string, needle: string) => hay.split(needle).length - 1;

async function sourcesCount(page: Page): Promise<number> {
  const text = norm((await page.getByTestId("map-all-sources").textContent()) ?? "");
  const m = text.match(/^Sources \((\d+)\)$/);
  if (!m) throw new Error("unexpected Sources label: " + text);
  return Number(m[1]);
}

async function sheetText(page: Page): Promise<string> {
  await page.getByTestId("map-credit-info").click();
  const sheet = page.getByTestId("map-credit-sheet");
  await expect(sheet).toBeVisible();
  const text = norm((await sheet.textContent()) ?? "");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  return text;
}

async function closeLayers(page: Page) {
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("layers-panel")).toHaveCount(0);
}

// ---------------------------------------------------------------- N1 ----

test("N1-U: data zones population credit constants and pieces are exact", () => {
  expect(DATA_ZONES_SOURCE_CAPTION).toBe(CAPTION);
  expect(DATA_ZONES_SHORT_SOURCE_NAME).toBe(SHORT);
  expect(DZ_POPULATION_CREDIT).toBe(CREDIT);
  expect(getMapLayer("data_zones")?.sourceCaption, "registry caption").toBe(CAPTION);

  const on = buildMapAttributionPieces(["data_zones"]);
  const ids = on.map((p) => p.id);
  expect(ids.filter((id) => id === DZ_POPULATION_PIECE_ID), "one population piece").toHaveLength(1);
  expect(ids.indexOf(DZ_POPULATION_PIECE_ID), "population piece follows the boundaries piece").toBe(
    ids.indexOf("data_zones") + 1,
  );
  expect(on.find((p) => p.id === DZ_POPULATION_PIECE_ID)?.text).toBe(CREDIT);
  expect(shortLayerSourceName({ id: "data_zones", text: "x" })).toBe(SHORT);
  expect(shortLayerSourceName({ id: DZ_POPULATION_PIECE_ID, text: CREDIT })).toBeNull();
  // The alias resolves to the same layer and credit.
  expect(buildMapAttributionPieces(["dz2022"]).map((p) => p.id)).toContain(DZ_POPULATION_PIECE_ID);

  for (const off of [[], ["vdl"], ["builtup_mask", "scotland-extent"]]) {
    const pieces = buildMapAttributionPieces(off);
    expect(pieces.map((p) => p.id), "no population credit without data zones: " + off.join(",")).not.toContain(
      DZ_POPULATION_PIECE_ID,
    );
    expect(pieces.map((p) => p.text).join(" ")).not.toContain("small area population estimates, mid-2024");
  }
  for (const s of [CAPTION, SHORT, CREDIT]) {
    expect(s).not.toContain(POUND);
    expect(s).not.toContain(ARROW);
  }
});

for (const vp of ALL_WIDTHS) {
  test.describe("N1 " + vp.width + "x" + vp.height, () => {
    test.use({ viewport: vp });

    test("N1 " + vp.width + ": caption, short name and OGL line show only while data zones is on", async ({
      page,
      gate,
    }) => {
      test.setTimeout(150_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page, { gbpLive: false });
      // The synthetic manifest has no dz2022 tiles, so the layer is credited
      // only when asked for in the URL (as a visitor's shared link would).
      await openMap(page, "/?layers=data_zones");
      await waitForMap(page);

      const nOn = await sourcesCount(page);
      const sheetOn = await sheetText(page);
      expect(count(sheetOn, CREDIT), "N1 OGL line once in the sheet").toBe(1);
      const shortOn = await readCreditShortNames(page);
      expect(count(shortOn, SHORT), "N1 short name once").toBe(1);
      expect(sheetOn).not.toContain(POUND);

      await openLayers(page);
      await ensureLayersGroupOpen(page, "places");
      const toggle = page.getByTestId("layer-toggle-data_zones");
      await expect(toggle).toHaveAttribute("aria-checked", "true");
      const caption = page.getByTestId("layer-source-caption-data_zones");
      await expect(caption).toBeVisible({ timeout: 45_000 });
      const lead = await caption.evaluate((el) =>
        [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join(""),
      );
      expect(lead, "N1 caption text is the locked string").toBe(CAPTION);
      const full = norm((await caption.textContent()) ?? "");
      expect(full === CAPTION || full.startsWith(CAPTION + " \u00b7 "), "N1 caption starts with the lock: " + full).toBe(true);

      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-checked", "false");
      await expect(page.getByTestId("layer-source-caption-data_zones")).toHaveCount(0);
      await closeLayers(page);
      await expect.poll(() => sourcesCount(page), { message: "N1 two pieces leave with the layer" }).toBe(nOn - 2);
      const sheetOff = await sheetText(page);
      expect(sheetOff, "N1 OGL line gone when the layer is off").not.toContain(CREDIT);
      expect(sheetOff).not.toContain("small area population estimates, mid-2024");
      expect(await readCreditShortNames(page), "N1 short name gone when off").not.toContain(SHORT);
      assertConsoleClean(gate);
    });
  });
}

// ---------------------------------------------------------------- C1 ----
// 1024x576 = a 1280x720 laptop at 125% zoom: the synthetic card is taller than
// the panel there. 1280x800 and 1440x900: the card fits, nothing changes.

const C1_SIZES = [
  { width: 1024, height: 576, overflow: true },
  { width: 1280, height: 800, overflow: false },
  { width: 1440, height: 900, overflow: false },
] as const;

type ScrollState = {
  st: number;
  sh: number;
  ch: number;
  oy: string;
  boxTop: number;
  boxBottom: number;
  cardBottom: number;
  linkTop: number;
  linkBottom: number;
  footerBottom: number;
  hit: boolean;
  vh: number;
};

async function scrollState(page: Page): Promise<ScrollState> {
  return page.evaluate(() => {
    const s = document.querySelector("[data-testid=map-panel-scroll]") as HTMLElement | null;
    const card = document.querySelector("[data-testid=place-card]") as HTMLElement | null;
    const link = document.querySelector("[data-testid=place-card-methodology-link]") as HTMLElement | null;
    const footer = document.querySelector(".place-card-experimental-footer") as HTMLElement | null;
    if (!s || !card || !link || !footer) throw new Error("C1 missing scroll, card, link or footer");
    const sr = s.getBoundingClientRect();
    const lr = link.getBoundingClientRect();
    const el = document.elementFromPoint(lr.left + Math.min(20, lr.width / 2), lr.top + lr.height / 2);
    return {
      st: s.scrollTop,
      sh: s.scrollHeight,
      ch: s.clientHeight,
      oy: getComputedStyle(s).overflowY,
      boxTop: sr.top,
      boxBottom: sr.bottom,
      cardBottom: card.getBoundingClientRect().bottom,
      linkTop: lr.top,
      linkBottom: lr.bottom,
      footerBottom: footer.getBoundingClientRect().bottom,
      hit: Boolean(el && el.closest("[data-testid=place-card-methodology-link]")),
      vh: window.innerHeight,
    };
  });
}

for (const vp of C1_SIZES) {
  test.describe("C1 " + vp.width + "x" + vp.height, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("C1 " + vp.width + "x" + vp.height + ": desktop card wheel-scrolls and nothing is clipped", async ({
      page,
      gate,
    }) => {
      test.setTimeout(150_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page, { gbpLive: false });
      const card = await openPlaceViaCoords(page);
      await expect(card.getByTestId("place-card-methodology-link")).toBeVisible();
      await page.waitForTimeout(800);
      const s0 = await scrollState(page);
      expect(s0.oy, "C1 panel scroll area scrolls vertically").toBe("auto");
      expect(s0.boxBottom, "C1 panel stays on screen").toBeLessThanOrEqual(s0.vh + 0.5);
      if (vp.overflow) {
        expect(s0.sh, "C1 precondition: the synthetic card is taller than the panel").toBeGreaterThan(s0.ch + 20);
        const cb = await card.boundingBox();
        if (!cb) throw new Error("C1 no card box");
        await page.mouse.move(cb.x + 60, cb.y + Math.min(cb.height / 2, 150));
        await page.mouse.wheel(0, 2000);
        await expect.poll(async () => (await scrollState(page)).st, { message: "C1 wheel scrolls the card" }).toBeGreaterThan(0);
        await expect
          .poll(async () => {
            const s = await scrollState(page);
            return s.sh - s.ch - s.st;
          }, { message: "C1 wheel reaches the end" })
          .toBeLessThanOrEqual(1);
      } else {
        expect(s0.sh - s0.ch, "C1 card fits: no scroll range").toBeLessThanOrEqual(1);
      }
      const s1 = await scrollState(page);
      expect(s1.cardBottom, "C1 card bottom is inside the panel (not clipped)").toBeLessThanOrEqual(s1.boxBottom + 1);
      expect(s1.footerBottom, "C1 disclaimer is inside the panel").toBeLessThanOrEqual(s1.boxBottom + 1);
      expect(s1.linkTop, "C1 link top inside the panel").toBeGreaterThanOrEqual(s1.boxTop - 1);
      expect(s1.linkBottom, "C1 link bottom inside the panel").toBeLessThanOrEqual(s1.boxBottom + 1);
      expect(s1.hit, "C1 the link is the element under the pointer").toBe(true);
      assertConsoleClean(gate);
    });
  });
}

// ---------------------------------------------------------------- L1 ----

test("L1-U: brand and Share names are locked and contain the visible text", () => {
  expect(BRAND_ACCESSIBLE_NAME).toBe(BRAND_NAME);
  expect(BRAND_HIDDEN_SUFFIX).toBe("(home page)");
  expect([BRAND_WORDMARK, BRAND_TAGLINE, BRAND_HIDDEN_SUFFIX].join(" ")).toBe(BRAND_NAME);
  expect(PLACE_CARD_SHARE_ARIA_LABEL).toBe(SHARE_NAME);
  expect(PLACE_CARD_SHARE_LABEL).toBe("Share");
  expect(SHARE_NAME.toLowerCase().startsWith(PLACE_CARD_SHARE_LABEL.toLowerCase())).toBe(true);
});

for (const vp of ALL_WIDTHS) {
  test.describe("L1 " + vp.width + "x" + vp.height, () => {
    test.use({ viewport: vp });

    test("L1 " + vp.width + ": brand and Share names contain what is shown", async ({ page, gate }) => {
      test.setTimeout(150_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page, { gbpLive: false });
      for (const path of ["/about", "/"]) {
        await page.goto(path);
        if (path === "/") await waitForMap(page);
        const brand = page.getByTestId("site-nav-brand");
        await expect(brand).toHaveCount(1);
        await expect(brand, "L1 brand name " + path).toHaveAccessibleName(BRAND_NAME);
        await expect(brand, "L1 no aria-label overrides the text " + path).not.toHaveAttribute("aria-label", /.*/);
        await expect(brand).toHaveAttribute("href", "/");
        const shown = await brand.evaluate((a) => {
          const parts = [...a.querySelectorAll(".site-nav-wordmark, .site-nav-tagline")]
            .filter((el) => getComputedStyle(el).display !== "none")
            .map((el) => (el.textContent ?? "").trim());
          return parts.join(" ");
        });
        if (vp.width > 480) expect(shown, "L1 lockup text is shown " + path).toBe(BRAND_WORDMARK + " " + BRAND_TAGLINE);
        else expect(shown, "L1 mark only on phones " + path).toBe("");
        expect(BRAND_NAME.toLowerCase(), "L1 name contains the shown text").toContain(shown.toLowerCase());
        const axe = await new AxeBuilder({ page })
          .include("[data-testid=site-nav-brand]")
          .withRules(["label-content-name-mismatch", "link-name"])
          .analyze();
        expect(axe.violations.map((v) => v.id), "L1 axe brand " + path).toEqual([]);
      }

      const card = await openPlaceViaCoords(page);
      const share = card.getByTestId("place-card-share");
      await expect(share).toBeVisible();
      await expect(share).toHaveText(PLACE_CARD_SHARE_LABEL);
      await expect(share, "L1 Share name").toHaveAccessibleName(SHARE_NAME);
      await expect(share).toHaveAttribute("aria-label", SHARE_NAME);
      const axeShare = await new AxeBuilder({ page })
        .include("[data-testid=place-card-share]")
        .withRules(["label-content-name-mismatch"])
        .analyze();
      expect(axeShare.violations.map((v) => v.id), "L1 axe Share").toEqual([]);
      assertConsoleClean(gate);
    });
  });
}

// ---------------------------------------------------------------- A1 ----

test("A1-U: card link label is exact and arrow-free", () => {
  expect(PLACE_CARD_HOW_WE_WORK_LABEL).toBe(HOW);
  expect(PLACE_CARD_HOW_WE_WORK_LABEL).not.toContain(ARROW);
  expect(PLACE_CARD_HOW_WE_WORK_LABEL).toBe(PLACE_CARD_HOW_WE_WORK_LABEL.trim());
  expect(PLACE_CARD_HOW_WE_WORK_LABEL).toMatch(/[a-z]$/);
});

for (const vp of ALL_WIDTHS) {
  test.describe("A1 " + vp.width + "x" + vp.height, () => {
    test.use({ viewport: vp });

    test("A1 " + vp.width + ": card and drawer links carry no arrow glyph", async ({ page, gate }) => {
      test.setTimeout(150_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page, { gbpLive: false });
      const card = await openPlaceViaCoords(page);
      const how = card.getByTestId("place-card-methodology-link");
      await expect(how).toHaveCount(1);
      expect(await how.textContent(), "A1 card link text").toBe(HOW);
      await expect(how).toHaveAccessibleName(HOW);
      await expect(how).toHaveAttribute("href", "/methodology");
      const cardText = (await card.textContent()) ?? "";
      expect(cardText, "A1 no arrow anywhere on the card").not.toContain(ARROW);
      expect(await card.innerHTML()).not.toContain("&rarr;");

      await page.goto("/");
      await waitForMap(page);
      await openLayers(page);
      const roadmap = page.getByTestId("map-layers-roadmap-link").locator("a");
      const licences = page.getByTestId("map-layers-sources-licences").locator("a");
      await expect(roadmap).toHaveCount(1);
      await expect(licences).toHaveCount(1);
      expect(await roadmap.textContent(), "A1 roadmap link text").toBe(ROADMAP);
      expect(await licences.textContent(), "A1 licences link text").toBe(LICENCES);
      await expect(roadmap).toHaveAccessibleName(ROADMAP);
      await expect(licences).toHaveAccessibleName(LICENCES);
      await expect(roadmap).toHaveAttribute("href", "/roadmap#map-layers");
      await expect(licences).toHaveAttribute("href", "/data#licences");
      const footer = page.locator(".layers-panel-footer");
      await expect(footer).toHaveCount(1);
      expect((await footer.textContent()) ?? "", "A1 no arrow in the drawer footer").not.toContain(ARROW);
      expect(await footer.innerHTML()).not.toContain("&rarr;");
      assertConsoleClean(gate);
    });
  });
}
