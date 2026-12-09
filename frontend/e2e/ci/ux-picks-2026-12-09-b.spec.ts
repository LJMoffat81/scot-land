/**
 * UX-PICKS-2026-12-09 batch B (draft r2, not frozen; PL rulings Q1/Q3). Content items 2, 3.
 *   D1  DATA-ZONE-CUE-1 line in the Data Zone layer's own legend, only while it is drawn
 *   E1  VALUE-SOURCE-EXPLAINER-1 + TITLE-WHY-LAND-VALUE-1 on /why-land-value
 * Synthetic fixtures only. Auto-discovered under e2e/ci/; strict console gate
 * via ./_fixtures. No pound glyph in this file (built from a code point).
 */
import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";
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
import { DATA_ZONE_LEGEND_CUE, POP_DENSITY_LEGEND_SOURCE } from "../../lib/mapColourRamps";
import {
  VALUE_SOURCE_HEADING,
  VALUE_SOURCE_LINK_HREF,
  VALUE_SOURCE_LINK_LABEL,
  VALUE_SOURCE_PARAGRAPHS,
  WHY_LAND_VALUE_TITLE,
} from "../../lib/whyLandValueCopy";

registerOpenFreeMapFontStub();

const ALL_WIDTHS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
] as const;

const POUND = "\u00a3";

// ---------------------------------------------------------------- D1 ----
// DATA-ZONE-CUE-1 (PL ruling Q1): the locked line sits in the Data Zone layer's
// OWN inline legend, only while that layer is drawn, and never on the
// people-per-km2 (council areas) key.

const CUE = "Each colour is for a whole Data Zone, not a single plot.";
const DZ_CLASS_LABELS = [
  "Up to 10 people per km\u00b2",
  "10\u2013100 people per km\u00b2",
  "100\u2013500 people per km\u00b2",
  "500\u20131,500 people per km\u00b2",
  "1,500\u20133,000+ people per km\u00b2",
  "No value",
];

const COUNCIL_FC = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { name: "Synthetic North", population_density_per_km2: 3520 },
      geometry: {
        type: "Polygon",
        coordinates: [[[-4.32, 55.82], [-4.18, 55.82], [-4.18, 55.9], [-4.32, 55.9], [-4.32, 55.82]]],
      },
    },
    {
      type: "Feature",
      properties: { name: "Synthetic South", population_density_per_km2: 9 },
      geometry: {
        type: "Polygon",
        coordinates: [[[-5.2, 57.0], [-4.6, 57.0], [-4.6, 57.5], [-5.2, 57.5], [-5.2, 57.0]]],
      },
    },
  ],
} as const;

async function stubCouncils(page: Page) {
  const body = JSON.stringify(COUNCIL_FC);
  await page.route("**/layers/councils**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body }),
  );
  await page.route("**/boundaries/councils**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body }),
  );
}

async function jumpToZoom(page: Page, zoom: number) {
  await page.evaluate(async (z) => {
    const map = (window as unknown as {
      __map?: { once(e: string, cb: () => void): void; jumpTo(o: { zoom: number; center: [number, number] }): void };
    }).__map;
    if (!map) throw new Error("window.__map missing");
    await new Promise<void>((resolve) => {
      map.once("idle", () => resolve());
      map.jumpTo({ zoom: z, center: [-4.2, 56.8] });
    });
  }, zoom);
}

async function councilFillVisibility(page: Page): Promise<string> {
  return page.evaluate(() => {
    const map = (window as unknown as { __map?: { getLayoutProperty(id: string, p: string): unknown } }).__map;
    return String(map?.getLayoutProperty("council-fill", "visibility"));
  });
}

/** Map-side state of the Data Zone fill: "absent" when the synthetic manifest has no dz2022 tiles. */
async function dzFillVisibility(page: Page): Promise<string> {
  return page.evaluate(() => {
    const map = (window as unknown as {
      __map?: { getLayer(id: string): unknown; getLayoutProperty(id: string, p: string): unknown };
    }).__map;
    if (!map?.getLayer("tile-dz2022-fill")) return "absent";
    return String(map.getLayoutProperty("tile-dz2022-fill", "visibility"));
  });
}

const cueCount = (page: Page) => page.getByText(CUE, { exact: true }).count();

async function openPlaces(page: Page) {
  await openLayers(page);
  await ensureLayersGroupOpen(page, "places");
}

for (const vp of ALL_WIDTHS) {
  test.describe(`D1 data zone cue ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test(`D1 ${vp.width}: cue is in the Data Zone legend exactly while the layer is drawn`, async ({
      page,
      gate,
    }) => {
      test.setTimeout(150_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page, { gbpLive: false });
      await openMap(page, "/");
      await waitForMap(page);
      await openPlaces(page);
      const toggle = page.getByTestId("layer-toggle-data_zones");
      await expect(toggle).toHaveAttribute("aria-checked", "true");
      const legend = page.getByTestId("layer-inline-legend-data_zones");
      await expect(legend).toBeVisible({ timeout: 45_000 });
      const cue = legend.getByTestId("data-zone-legend-cue");
      await expect(cue).toBeVisible({ timeout: 15_000 });
      await cue.scrollIntoViewIfNeeded({ timeout: 5_000 });
      await expect(cue).toHaveText(CUE);
      expect(DATA_ZONE_LEGEND_CUE).toBe(CUE);
      expect(await cueCount(page), "D1 cue appears exactly once on the page").toBe(1);
      await expect(page.getByTestId("data-zone-legend-cue")).toHaveCount(1);
      const dzOn = await dzFillVisibility(page);
      expect(["absent", "visible"], "D1 fill is visible when the cue shows").toContain(dzOn);

      const layout = await legend.evaluate((root) => {
        const cueEl = root.querySelector("[data-testid='data-zone-legend-cue']") as HTMLElement;
        const list = root.querySelector("ul.layer-legend") as HTMLElement;
        const others = [...root.querySelectorAll("p, li")].filter((el) => el !== cueEl);
        const c = cueEl.getBoundingClientRect();
        const hits = others
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ r }) => !(r.right <= c.left || c.right <= r.left || r.bottom <= c.top || c.bottom <= r.top))
          .map(({ el }) => el.textContent);
        const lr = (root as HTMLElement).getBoundingClientRect();
        return {
          beforeList: cueEl.nextElementSibling === list || Boolean(cueEl.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING),
          overlaps: hits,
          overflowX: (root as HTMLElement).scrollWidth - (root as HTMLElement).clientWidth,
          clipped: cueEl.scrollWidth - cueEl.clientWidth,
          inside: c.left >= lr.left - 0.5 && c.right <= lr.right + 0.5,
          classes: [...list.querySelectorAll("li")].map((el) => (el.textContent ?? "").trim()),
          texts: [...root.querySelectorAll("p")].map((el) => (el.textContent ?? "").trim()),
        };
      });
      expect(layout.beforeList, "D1 cue sits above the colour list").toBe(true);
      expect(layout.overlaps, "D1 cue overlaps legend rows").toEqual([]);
      expect(layout.overflowX, "D1 legend horizontal overflow").toBe(0);
      expect(layout.clipped, "D1 cue clipped").toBe(0);
      expect(layout.inside, "D1 cue inside the legend box").toBe(true);
      // No other copy change in this legend.
      expect(layout.classes).toEqual(DZ_CLASS_LABELS);
      expect(layout.texts.filter((t) => t === CUE)).toHaveLength(1);
      expect(layout.texts.join(" ")).not.toContain(POUND);

      // Layer off: legend and cue gone, fill hidden.
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-checked", "false");
      await expect(page.getByTestId("layer-inline-legend-data_zones")).toHaveCount(0);
      expect(await cueCount(page), "D1 absent when the layer is off").toBe(0);
      await expect(page.getByTestId("data-zone-legend-cue")).toHaveCount(0);
      expect(["absent", "none"]).toContain(await dzFillVisibility(page));
      // Back on: cue returns.
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-checked", "true");
      await expect(page.getByTestId("data-zone-legend-cue")).toHaveCount(1);
      expect(await cueCount(page)).toBe(1);
      assertConsoleClean(gate);
    });

    test(`D1 ${vp.width}: cue never appears on the people-per-km2 key`, async ({ page, gate }) => {
      test.setTimeout(150_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page, { gbpLive: false });
      await stubCouncils(page);
      await openMap(page, "/?layers=councils");
      await waitForMap(page);
      await jumpToZoom(page, 6);
      await expect.poll(() => councilFillVisibility(page), { timeout: 30_000 }).toBe("visible");
      await openPlaces(page);
      const key = page.getByTestId("map-layer-pop-density-key");
      await expect(key).toBeVisible({ timeout: 45_000 });
      const dz = page.getByTestId("layer-toggle-data_zones");

      // Council colours drawn, Data Zone layer OFF: no cue anywhere.
      if ((await dz.getAttribute("aria-checked")) === "true") await dz.click();
      await expect(dz).toHaveAttribute("aria-checked", "false");
      await expect(key).toBeVisible();
      expect(await cueCount(page), "D1 no cue with only the council key drawn").toBe(0);
      await expect(page.getByTestId("data-zone-legend-cue")).toHaveCount(0);
      await expect(page.getByTestId("map-range-legend-blurb")).toHaveCount(0);

      // Both drawn: the cue is in the Data Zone legend only, never in the key.
      await dz.click();
      await expect(dz).toHaveAttribute("aria-checked", "true");
      await expect(page.getByTestId("layer-inline-legend-data_zones").getByTestId("data-zone-legend-cue")).toHaveText(CUE);
      expect(await cueCount(page)).toBe(1);
      await expect(key.getByText(CUE)).toHaveCount(0);
      await expect(key.getByTestId("data-zone-legend-cue")).toHaveCount(0);
      expect(await key.innerText()).not.toContain(CUE);
      await expect(page.getByTestId("map-range-legend-blurb")).toHaveCount(0);
      // The key's own title and source line are untouched.
      await expect(key.getByTestId("map-range-legend-title")).toHaveText("People per km\u00b2");
      const keyTexts = await key.locator("p, li").allTextContents();
      expect(keyTexts[keyTexts.length - 1].trim()).toBe(POP_DENSITY_LEGEND_SOURCE);
      expect(keyTexts.join(" ")).not.toContain(POUND);

      // Zoomed out of the council colours (z9): still no cue on the key.
      await jumpToZoom(page, 9);
      await expect.poll(() => councilFillVisibility(page), { timeout: 30_000 }).toBe("none");
      await expect(key.getByText(CUE)).toHaveCount(0);
      assertConsoleClean(gate);
    });
  });
}

// ---------------------------------------------------------------- E1 ----
// VALUE-SOURCE-EXPLAINER-1 + TITLE-WHY-LAND-VALUE-1.

const E_LOCKED = {
  title: "Why land value? | Scot-LAND",
  h2: "Where does property value come from?",
  p: [
    "A home's price has two parts: the building and the land under it.",
    "A building wears out and can be rebuilt. The land does not wear out. What it is worth depends on where it is: how close it is to jobs, transport, schools and shops, and what the council allows to be built there.",
    "That is why Scot-LAND shows land value by area, not by house.",
    "Annual Ground Rent is the yearly rental value of the land alone. Scot-LAND estimates it for each Data Zone from public Scottish data. Our figures are estimates.",
  ],
  link: "How we work this out",
} as const;

test("E1-U locked constants are byte-exact", () => {
  expect(WHY_LAND_VALUE_TITLE).toBe(E_LOCKED.title);
  expect(VALUE_SOURCE_HEADING).toBe(E_LOCKED.h2);
  expect([...VALUE_SOURCE_PARAGRAPHS]).toEqual([...E_LOCKED.p]);
  expect(VALUE_SOURCE_LINK_LABEL).toBe(E_LOCKED.link);
  expect(VALUE_SOURCE_LINK_LABEL).toBe("How we work this out");
  expect(VALUE_SOURCE_LINK_LABEL).not.toContain("\u2192");
  expect(VALUE_SOURCE_LINK_LABEL).not.toMatch(/[.,;:!?\u2026\s]$/);
  expect(VALUE_SOURCE_LINK_HREF).toBe("/methodology");
  for (const s of [E_LOCKED.title, E_LOCKED.h2, ...E_LOCKED.p]) {
    expect(s).not.toContain(POUND);
    expect(s).not.toMatch(/\d/);
  }
});

for (const vp of ALL_WIDTHS) {
  test.describe(`E1 /why-land-value ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test(`E1 ${vp.width}: new section in place, exact strings, title + og:title, axe 0`, async ({
      page,
      gate,
    }) => {
      test.setTimeout(90_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page);
      await page.goto("/why-land-value");
      await expect(page).toHaveTitle(E_LOCKED.title);
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", E_LOCKED.title);
      await expect(page.locator("title")).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Why land value?");
      const copy = page.getByTestId("why-land-value-copy");
      const h2s = await copy.locator("h2").allTextContents();
      expect(h2s, "E1 section order").toEqual([
        "How we tax today",
        "Who makes land valuable?",
        "Where does property value come from?",
        "A gradual shift",
        "See it for yourself",
      ]);
      const section = page.getByTestId("value-source-explainer");
      await expect(section).toHaveCount(1);
      await expect(section.locator("h2")).toHaveText(E_LOCKED.h2);
      const paras = await section.locator("p").allTextContents();
      expect(paras, "E1 P1-P4 then the link").toEqual([...E_LOCKED.p, E_LOCKED.link]);
      const link = section.getByRole("link", { name: E_LOCKED.link, exact: true });
      await expect(link).toHaveAttribute("href", "/methodology");
      expect(await link.textContent(), "E1 link text is exactly the locked label").toBe("How we work this out");
      await expect(section.getByRole("link")).toHaveCount(1);
      await expect(page.getByTestId("research-banner")).toHaveCount(1);
      const body = await page.locator("body").innerText();
      expect(body.includes(POUND), "E1 no pound glyph on the page").toBe(false);
      expect(body.includes("\u2192"), "E1 no arrow glyph on the page text").toBe(false);
      expect((await page.content()).includes("\u2192"), "E1 no arrow glyph in the page HTML").toBe(false);
      expect((await page.content()).includes("&rarr;"), "E1 no arrow entity in the page HTML").toBe(false);
      await expect(
        page.getByTestId("content-page-footer").getByRole("link", { name: "Why land value?", exact: true }),
      ).toHaveCount(1);
      const geom = await page.evaluate(() => {
        const secs = [...document.querySelectorAll("[data-testid='why-land-value-copy'] section")].map((s) => {
          const r = s.getBoundingClientRect();
          return { x: r.x, w: r.width };
        });
        return {
          secs,
          overflow: (document.scrollingElement ?? document.documentElement).scrollWidth - window.innerWidth,
        };
      });
      expect(geom.overflow, "E1 horizontal overflow").toBeLessThanOrEqual(0);
      for (const s of geom.secs) {
        expect(s.x, "E1 section left edge matches the others").toBe(geom.secs[0].x);
        expect(s.w, "E1 section width matches the others").toBe(geom.secs[0].w);
      }
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(axe.violations.map((v) => v.id), "E1 axe").toEqual([]);
      assertConsoleClean(gate);
    });
  });
}
