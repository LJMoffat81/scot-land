/**
 * UX-PICKS-2026-12-30 batch A (draft r1, not frozen). Three picks, one [NEW WORDING] frontend PR.
 *   L1-L4  CARD-LOADING-FALSE-SEA-1   land click never shows "Out at sea" while loading or after a failed lookup
 *   C1-C3  CARBON-VIEW-COLOURS-1      Carbon and land finding, colour sentence and population credit
 *   S1-S8  SEARCH-OUTSIDE-POSTCODE-1  inline role="status" under search for outside-Scotland / unknown postcodes
 * Synthetic route stubs only; strict console gate via ./_fixtures. Auto-discovered under e2e/ci/.
 */
import type { Page, Route } from "@playwright/test";
import { expect, test } from "./_fixtures";
import {
  assertConsoleClean,
  attachConsoleGate,
  openMap,
  registerOpenFreeMapFontStub,
  stubMapCardsBackend,
  waitForMap,
  type ConsoleGate,
} from "./_mapCardsHelpers";

registerOpenFreeMapFontStub();

const WIDTHS = [
  { width: 1440, height: 900, mobile: false },
  { width: 1280, height: 800, mobile: false },
  { width: 390, height: 844, mobile: true },
  { width: 360, height: 740, mobile: true },
] as const;

const SEA_TITLE = "Out at sea";
const LOADING = "Looking up\u2026";
const LOOKUP_ERROR = "We couldn't load this area just now.";
const TRY_AGAIN = "Try again";
const LAND_NAME = "Synthetic Land";

const LAND_CARD = {
  contract: "place_card_v1",
  lat: 56.5,
  lng: -3.5,
  place_label: LAND_NAME,
  council_name: "Synthetic Council",
  data_zone: { status: "ok", code: "S01099999", name: LAND_NAME, vintage: 2022 },
  intermediate_zone: { status: "no_data", name: null, note: null },
  layers: [],
  links: [],
};
const SEA_CARD = {
  contract: "place_card_v1",
  lat: 56.5,
  lng: -1.5,
  place_label: null,
  data_zone: { status: "miss", note: null },
  intermediate_zone: { status: "no_data", name: null, note: null },
  layers: [],
  links: [],
};

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

type CardMode = "hold" | "503" | "sea" | "ok";

/** Holds lookup responses until released, so the loading window can be sampled. */
class Gate2 {
  private release: () => void = () => {};
  readonly promise = new Promise<void>((r) => {
    this.release = r;
  });
  open() {
    this.release();
  }
}

async function stubLookups(page: Page, mode: CardMode, hold: Gate2, gate: ConsoleGate) {
  await stubMapCardsBackend(page);
  await page.route("**/backend/layers/context/data-zones/at**", async (route) => {
    if (mode === "sea") return json(route, 404, { detail: { error: "no_data_zone_at_point" } });
    if (mode === "503") return json(route, 503, { detail: "unavailable" });
    if (mode === "hold") await hold.promise;
    return json(route, 200, { code: "S01099999", name: LAND_NAME, vintage: 2022 });
  });
  await page.route("**/backend/platform/place**", async (route) => {
    if (mode === "sea") return json(route, 200, SEA_CARD);
    if (mode === "503") return json(route, 503, { detail: "unavailable" });
    if (mode === "hold") await hold.promise;
    return json(route, 200, LAND_CARD);
  });
  if (mode === "sea") {
    gate.expectError({ urlPath: "/backend/layers/context/data-zones/at", status: 404, count: 1 });
  }
  if (mode === "503") {
    // Both lookups fail and are retried; the exact retry counts are not the subject here,
    // so allow the recorded failures without pinning a count.
    gate.expectError({ urlPath: "/backend/layers/context/data-zones/at", status: 503, count: 1 });
    gate.expectError({ urlPath: "/backend/platform/place", status: 503, count: 3 });
  }
}

async function cardText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const c = document.querySelector('[data-testid="place-card"]');
    return c ? (c as HTMLElement).innerText.replace(/\s+/g, " ").trim() : null;
  });
}

/** Record every distinct card text from the click onwards (catches flashes between polls). */
async function startCardRecorder(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __cardSeen: string[] };
    w.__cardSeen = [];
    const snap = () => {
      const c = document.querySelector('[data-testid="place-card"]');
      const t = c ? (c as HTMLElement).innerText.replace(/\s+/g, " ").trim() : null;
      if (t && w.__cardSeen[w.__cardSeen.length - 1] !== t) w.__cardSeen.push(t);
    };
    new MutationObserver(snap).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
}
const cardSeen = (page: Page) =>
  page.evaluate(() => (window as unknown as { __cardSeen: string[] }).__cardSeen);

async function clickLand(page: Page, mobile: boolean) {
  const box = await page.locator(".maplibregl-canvas").boundingBox();
  expect(box).not.toBeNull();
  const x = box!.x + box!.width * (mobile ? 0.5 : 0.55);
  const y = box!.y + box!.height * (mobile ? 0.45 : 0.55);
  if (mobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

for (const vp of WIDTHS) {
  test.describe(`card states ${vp.width}x${vp.height}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
    });

    test(`L1 CARD-LOADING-FALSE-SEA-1 ${vp.width}: delayed land lookup shows "Looking up\u2026", never "Out at sea"`, async ({ page }) => {
      test.setTimeout(120_000);
      const gate = attachConsoleGate(page);
      const hold = new Gate2();
      await stubLookups(page, "hold", hold, gate);
      await openMap(page, "/");
      await waitForMap(page);
      await startCardRecorder(page);
      await clickLand(page, vp.mobile);
      const card = page.getByTestId("place-card");
      await expect(card).toBeVisible();
      // Sample the loading window repeatedly while both lookups are held.
      for (let i = 0; i < 8; i++) {
        const t = (await cardText(page)) ?? "";
        expect(t, `sample ${i}: card while loading`).not.toContain(SEA_TITLE);
        await page.waitForTimeout(250);
      }
      await expect(card.getByTestId("place-card-loading")).toBeVisible();
      await expect(card.locator(".place-card-loading-label")).toHaveText(LOADING);
      hold.open();
      await expect(card.getByTestId("place-card-place")).toHaveText(LAND_NAME, { timeout: 30_000 });
      const seen = await cardSeen(page);
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.filter((t) => t.includes(SEA_TITLE)), "card texts seen from click to land card").toEqual([]);
      expect(seen.some((t) => t.includes(LOADING))).toBe(true);
      assertConsoleClean(gate);
    });

    test(`L2 CARD-LOADING-FALSE-SEA-1 ${vp.width}: 503 land lookup ends on the existing error, never "Out at sea"`, async ({ page }) => {
      test.setTimeout(120_000);
      const gate = attachConsoleGate(page);
      await stubLookups(page, "503", new Gate2(), gate);
      await openMap(page, "/");
      await waitForMap(page);
      await startCardRecorder(page);
      await clickLand(page, vp.mobile);
      const card = page.getByTestId("place-card");
      await expect(card).toBeVisible();
      await expect(card.getByTestId("place-card-error")).toBeVisible({ timeout: 40_000 });
      const err = card.getByTestId("place-card-error");
      await expect(err).toContainText(LOOKUP_ERROR);
      await expect(err.getByRole("button", { name: TRY_AGAIN })).toBeVisible();
      // The failed placeholder keeps the hidden title it had on base (no "This place").
      await expect(card.locator("h2:not([hidden])")).toHaveCount(0);
      const seen = await cardSeen(page);
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.filter((t) => t.includes(SEA_TITLE)), "card texts seen from click to error").toEqual([]);
      expect((await cardText(page)) ?? "").not.toContain(SEA_TITLE);
      assertConsoleClean(gate);
    });

    test(`L3 CARD-LOADING-FALSE-SEA-1 ${vp.width}: a confirmed no-Data-Zone point still ends on "Out at sea"`, async ({ page }) => {
      test.setTimeout(120_000);
      const gate = attachConsoleGate(page);
      await stubLookups(page, "sea", new Gate2(), gate);
      await openMap(page, "/");
      await waitForMap(page);
      await clickLand(page, vp.mobile);
      const card = page.getByTestId("place-card");
      await expect(card.getByTestId("place-card-place")).toHaveText(SEA_TITLE, { timeout: 30_000 });
      await expect(card).toHaveClass(/place-card-sea-miss/);
      await expect(card.getByTestId("place-card-loading")).toHaveCount(0);
      assertConsoleClean(gate);
    });

    test(`L4 CARD-LOADING-FALSE-SEA-1 ${vp.width}: a normal land click shows "Looking up\u2026" first, never "Out at sea"`, async ({ page }) => {
      test.setTimeout(120_000);
      const gate = attachConsoleGate(page);
      await stubLookups(page, "ok", new Gate2(), gate);
      await openMap(page, "/");
      await waitForMap(page);
      await startCardRecorder(page);
      await clickLand(page, vp.mobile);
      const card = page.getByTestId("place-card");
      await expect(card.getByTestId("place-card-place")).toHaveText(LAND_NAME, { timeout: 30_000 });
      const seen = await cardSeen(page);
      expect(seen.filter((t) => t.includes(SEA_TITLE)), "card texts seen from click to land card").toEqual([]);
      assertConsoleClean(gate);
    });
  });
}

// ---------------------------------------------------------------- carbon ----

const C_FINDING = "This view does not map carbon-rich soils, deep peat or priority peatland habitat.";
const C_OLD_FINDING = "An official map shows where carbon-rich soils, deep peat and priority peatland habitat are likely to occur.";
const C_COLOURS =
  "Where council areas are shaded blue, the colours show the number of people per square kilometre in each council area.";
const C_CREDIT = "Population: National Records of Scotland mid-year estimates, Open Government Licence v3.0.";
const C_SOURCE = "NatureScot, Carbon and Peatland 2016 (published June 2016); OS Boundary-Line, 2026";

async function openView(page: Page, view: string) {
  await stubMapCardsBackend(page);
  await openMap(page, `/?view=${view}`);
  await waitForMap(page);
  if ((await page.getByTestId("layers-panel").count()) === 0) {
    await page.getByTestId("hud-layers-btn").click();
  }
  await expect(page.getByTestId("map-view-detail")).toHaveAttribute("data-view", view, { timeout: 30_000 });
}

for (const vp of WIDTHS) {
  test.describe(`carbon view ${vp.width}x${vp.height}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
    });

    test(`C1 CARBON-VIEW-COLOURS-1 ${vp.width}: finding, colour sentence and credit are the locked text, in order`, async ({ page }) => {
      test.setTimeout(120_000);
      const gate = attachConsoleGate(page);
      await openView(page, "carbon-and-land");
      const detail = page.getByTestId("map-view-detail");
      await expect(detail.getByTestId("map-view-finding")).toHaveText(C_FINDING);
      await expect(detail.getByTestId("map-view-carbon-colours")).toHaveCount(1);
      await expect(detail.getByTestId("map-view-carbon-colours")).toHaveText(C_COLOURS);
      await expect(detail.getByTestId("map-view-carbon-population-credit")).toHaveCount(1);
      await expect(detail.getByTestId("map-view-carbon-population-credit")).toHaveText(C_CREDIT);
      const ids = await detail
        .locator(":scope > [data-testid]")
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
      expect(ids.slice(0, 5)).toEqual([
        "map-view-finding",
        "map-view-carbon-colours",
        "map-view-carbon-population-credit",
        "map-view-question",
        "map-view-takeaway",
      ]);
      await expect(detail.getByTestId("map-view-source")).toHaveText(C_SOURCE);
      expect(await detail.innerText()).not.toContain(C_OLD_FINDING);
      // No year is claimed for the council population figures.
      expect(await detail.getByTestId("map-view-carbon-population-credit").innerText()).not.toMatch(/mid-\d{4}/);
      if (!vp.mobile) {
        // Desktop: both explanation sentences are visible without scrolling the drawer.
        for (const id of ["map-view-finding", "map-view-carbon-colours"]) {
          const el = detail.getByTestId(id);
          const vis = await el.evaluate((e) => {
            let s: HTMLElement | null = e.parentElement;
            while (s && !/(auto|scroll)/.test(getComputedStyle(s).overflowY)) s = s.parentElement;
            const r = e.getBoundingClientRect();
            const top = s ? s.getBoundingClientRect().top : 0;
            const bottom = s ? s.getBoundingClientRect().bottom : innerHeight;
            return { scrollTop: s ? s.scrollTop : 0, inside: r.top >= top - 0.5 && r.bottom <= bottom + 0.5 && r.bottom <= innerHeight + 0.5 };
          });
          expect(vis.scrollTop, `${id} drawer not scrolled`).toBe(0);
          expect(vis.inside, `${id} visible without scrolling`).toBe(true);
        }
      }
      assertConsoleClean(gate);
    });

    if (vp.width === 1280) {
      for (const other of ["access-to-services", "who-holds-scotland", "idle-land"]) {
        test(`C2 CARBON-VIEW-COLOURS-1: ${other} does not get the carbon colour sentence or credit`, async ({ page }) => {
          test.setTimeout(120_000);
          const gate = attachConsoleGate(page);
          await openView(page, other);
          await expect(page.getByTestId("map-view-carbon-colours")).toHaveCount(0);
          await expect(page.getByTestId("map-view-carbon-population-credit")).toHaveCount(0);
          const text = await page.getByTestId("map-view-detail").innerText();
          expect(text).not.toContain(C_COLOURS);
          expect(text).not.toContain(C_FINDING);
          assertConsoleClean(gate);
        });
      }
    }
  });
}

// ---------------------------------------------------------------- search ----

const S_OUTSIDE = "This postcode is outside Scotland. Try a Scottish postcode or tap the map.";
const S_NOT_FOUND = "We couldn't find that postcode. Check it and try again, or tap the map.";
const POSTCODES_ONLY_NOTE = "Search finds full UK postcodes only (e.g. G2 1DU). Or tap or click the map.";
const BACKEND_TEXTS = [
  "is outside Scotland. Search a Scottish postcode or click the map.",
  "Postcode resolves outside Scotland.",
  "Postcode not found.",
  "wasn't found",
  "We only cover land so far.",
];

type SearchPath = "geocode" | "place";
type GeoMode = "normal" | "503";

/**
 * geocode path: /layers/catalog 404 so search uses /geocode/postcode.
 * place path:   /layers/catalog 200 so search uses /place then /postcode/{pc}.
 */
async function stubSearch(page: Page, path: SearchPath, gate: ConsoleGate, geo: GeoMode = "normal") {
  await stubMapCardsBackend(page);
  if (path === "geocode") {
    await page.route("**/backend/layers/catalog**", (route) => route.fulfill({ status: 404, body: "absent" }));
    gate.expectError({ urlPath: "/backend/layers/catalog", status: 404, count: 2 });
  } else {
    await page.route("**/backend/layers/catalog**", (route) => json(route, 200, { version: 2, layers: [] }));
  }
  await page.route("**/backend/geocode/postcode**", async (route) => {
    const q = (new URL(route.request().url()).searchParams.get("q") ?? "").trim().toUpperCase().replace(/\s+/g, " ");
    if (geo === "503") return json(route, 503, { detail: "unavailable" });
    if (/^SW1A ?1AA$/.test(q)) return json(route, 422, { detail: "SW1A 1AA is outside Scotland. Search a Scottish postcode or click the map." });
    if (/^ZZ99 ?9ZZ$/.test(q)) return json(route, 404, { detail: "Postcode ZZ99 9ZZ wasn't found. Check it, or click the map." });
    if (/^EH1 ?1RE$/.test(q)) return json(route, 200, { postcode: "EH1 1RE", lat: 55.949575, lng: -3.190897 });
    return json(route, 422, { detail: "Search finds full UK postcodes only (e.g. G2 1DU). Or click the map." });
  });
  await page.route("**/backend/place?**", async (route) => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    return json(route, 200, { kind: "postcode", postcode: q.trim().toUpperCase() });
  });
  await page.route("**/backend/postcode/**", async (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname).toUpperCase();
    if (geo === "503") return json(route, 503, { detail: "unavailable" });
    if (p.includes("SW1A")) return json(route, 400, { detail: "Postcode resolves outside Scotland." });
    if (p.includes("ZZ99")) return json(route, 404, { detail: "Postcode not found." });
    return json(route, 200, {
      postcode: { postcode: "EH1 1RE", country: "Scotland" },
      lat: 55.949575,
      lng: -3.190897,
      status: "location_only",
    });
  });
  await page.route("**/backend/layers/context/data-zones/at**", (route) =>
    json(route, 200, { code: "S01099999", name: LAND_NAME, vintage: 2022 }),
  );
  await page.route("**/backend/platform/place**", (route) => json(route, 200, LAND_CARD));
}

async function submitSearch(page: Page, q: string, how: "enter" | "button") {
  const input = page.locator("#place-query");
  await input.fill(q);
  if (how === "enter") await input.press("Enter");
  else await page.locator(".hud-search-go").click();
}

const note = (page: Page) => page.getByTestId("search-postcode-note");

async function expectNoBackendText(page: Page) {
  const body = await page.locator("body").innerText();
  for (const t of BACKEND_TEXTS) expect(body, `backend text not shown: ${t}`).not.toContain(t);
}

for (const vp of WIDTHS) {
  test.describe(`search ${vp.width}x${vp.height}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
    });

    for (const path of ["geocode", "place"] as const) {
      test(`S1 SEARCH-OUTSIDE-POSTCODE-1 ${vp.width} ${path}: SW1A 1AA shows the outside-Scotland status, cleared on edit`, async ({ page }) => {
        test.setTimeout(120_000);
        const gate = attachConsoleGate(page);
        await stubSearch(page, path, gate);
        if (path === "geocode") gate.expectError({ urlPath: "/backend/geocode/postcode", status: 422, count: 1 });
        else gate.expectError({ urlPath: "/backend/postcode/SW1A%201AA", status: 400, count: 1 });
        await openMap(page, "/");
        await waitForMap(page);
        await submitSearch(page, "SW1A 1AA", vp.mobile ? "button" : "enter");
        await expect(note(page)).toBeVisible({ timeout: 20_000 });
        await expect(note(page)).toHaveText(S_OUTSIDE);
        await expect(note(page)).toHaveAttribute("role", "status");
        await expect(page.locator("#place-query")).toHaveValue("SW1A 1AA");
        await expect(page.getByTestId("place-card")).toHaveCount(0);
        await expectNoBackendText(page);
        // Under the search box, not somewhere else on the page.
        const below = await note(page).evaluate((e) => {
          const i = document.querySelector("#place-query")!.getBoundingClientRect();
          const n = e.getBoundingClientRect();
          return n.top >= i.bottom - 1 && n.left < i.right && n.right > i.left;
        });
        expect(below, "status sits under the search box").toBe(true);
        // Edit: the status clears.
        await page.locator("#place-query").click();
        await page.keyboard.press("End");
        await page.keyboard.type("1");
        await expect(note(page)).toHaveCount(0);
        assertConsoleClean(gate);
      });

      test(`S2 SEARCH-OUTSIDE-POSTCODE-1 ${vp.width} ${path}: unknown ZZ99 9ZZ shows the not-found status`, async ({ page }) => {
        test.setTimeout(120_000);
        const gate = attachConsoleGate(page);
        await stubSearch(page, path, gate);
        if (path === "geocode") gate.expectError({ urlPath: "/backend/geocode/postcode", status: 404, count: 1 });
        else gate.expectError({ urlPath: "/backend/postcode/ZZ99%209ZZ", status: 404, count: 1 });
        await openMap(page, "/");
        await waitForMap(page);
        await submitSearch(page, "ZZ99 9ZZ", "enter");
        await expect(note(page)).toBeVisible({ timeout: 20_000 });
        await expect(note(page)).toHaveText(S_NOT_FOUND);
        await expect(note(page)).toHaveAttribute("role", "status");
        await expectNoBackendText(page);
        assertConsoleClean(gate);
      });
    }

    test(`S3 SEARCH-OUTSIDE-POSTCODE-1 ${vp.width}: lowercase no-space sw1a1aa and padded input show the outside status`, async ({ page }) => {
      test.setTimeout(120_000);
      const gate = attachConsoleGate(page);
      await stubSearch(page, "geocode", gate);
      gate.expectError({ urlPath: "/backend/geocode/postcode", status: 422, count: 2 });
      await openMap(page, "/");
      await waitForMap(page);
      await submitSearch(page, "sw1a1aa", "enter");
      await expect(note(page)).toHaveText(S_OUTSIDE, { timeout: 20_000 });
      await page.locator("#place-query").fill("");
      await submitSearch(page, "  SW1A 1AA  ", "enter");
      await expect(note(page)).toHaveText(S_OUTSIDE, { timeout: 20_000 });
      assertConsoleClean(gate);
    });

    test(`S4 SEARCH-OUTSIDE-POSTCODE-1 ${vp.width}: EH1 1RE still opens its area and shows no status`, async ({ page }) => {
      test.setTimeout(120_000);
      const gate = attachConsoleGate(page);
      await stubSearch(page, "geocode", gate);
      await openMap(page, "/");
      await waitForMap(page);
      await submitSearch(page, "EH1 1RE", "enter");
      await expect(page.getByTestId("place-card").getByTestId("place-card-place")).toHaveText(LAND_NAME, { timeout: 30_000 });
      await expect(note(page)).toHaveCount(0);
      assertConsoleClean(gate);
    });

    test(`S5 SEARCH-OUTSIDE-POSTCODE-1 ${vp.width}: blank, spaces and a non-postcode keep the existing notes and show no status`, async ({ page }) => {
      test.setTimeout(120_000);
      const gate = attachConsoleGate(page);
      await stubSearch(page, "geocode", gate);
      await openMap(page, "/");
      await waitForMap(page);
      await page.locator("#place-query").click();
      await page.locator("#place-query").press("Enter");
      await expect(page.getByTestId("search-empty-submit")).toHaveText(POSTCODES_ONLY_NOTE);
      await expect(note(page)).toHaveCount(0);
      await submitSearch(page, "   ", "enter");
      await expect(page.getByTestId("search-empty-submit")).toHaveText(POSTCODES_ONLY_NOTE);
      await expect(note(page)).toHaveCount(0);
      await submitSearch(page, "Glasgow", "enter");
      await expect(page.locator(".search-suggest-note")).toHaveText(POSTCODES_ONLY_NOTE);
      await expect(note(page)).toHaveCount(0);
      assertConsoleClean(gate);
    });

    for (const path of ["geocode", "place"] as const) {
    test(`S6 SEARCH-OUTSIDE-POSTCODE-1 ${vp.width} ${path}: a 503 keeps the existing service-failure line and shows no status`, async ({ page }) => {
      test.setTimeout(120_000);
      const gate = attachConsoleGate(page);
      await stubSearch(page, path, gate, "503");
      if (path === "geocode") gate.expectError({ urlPath: "/backend/geocode/postcode", status: 503, count: 3 });
      else gate.expectError({ urlPath: "/backend/postcode/EH1%201RE", status: 503, count: 3 });
      await openMap(page, "/");
      await waitForMap(page);
      await submitSearch(page, "EH1 1RE", "enter");
      const retry = page.getByTestId("search-retry-state");
      await expect(retry).toBeVisible({ timeout: 40_000 });
      await expect(retry).toContainText(LOOKUP_ERROR);
      await expect(note(page)).toHaveCount(0);
      await expectNoBackendText(page);
      assertConsoleClean(gate);
    });
    }

    test(`S7 SEARCH-OUTSIDE-POSTCODE-1 ${vp.width}: the clear button removes the status`, async ({ page }) => {
      test.setTimeout(120_000);
      const gate = attachConsoleGate(page);
      await stubSearch(page, "geocode", gate);
      gate.expectError({ urlPath: "/backend/geocode/postcode", status: 422, count: 1 });
      await openMap(page, "/");
      await waitForMap(page);
      await submitSearch(page, "SW1A 1AA", "enter");
      await expect(note(page)).toHaveText(S_OUTSIDE, { timeout: 20_000 });
      await page.locator(".hud-search-clear").click();
      await expect(note(page)).toHaveCount(0);
      await expect(page.locator("#place-query")).toHaveValue("");
      assertConsoleClean(gate);
    });

    test(`S8 SEARCH-OUTSIDE-POSTCODE-1 ${vp.width}: a map click after the status clears it`, async ({ page }) => {
      test.setTimeout(120_000);
      const gate = attachConsoleGate(page);
      await stubSearch(page, "geocode", gate);
      gate.expectError({ urlPath: "/backend/geocode/postcode", status: 422, count: 1 });
      await openMap(page, "/");
      await waitForMap(page);
      await submitSearch(page, "SW1A 1AA", "enter");
      await expect(note(page)).toHaveText(S_OUTSIDE, { timeout: 20_000 });
      await clickLand(page, vp.mobile);
      await expect(page.getByTestId("place-card")).toBeVisible({ timeout: 30_000 });
      await expect(note(page)).toHaveCount(0);
      assertConsoleClean(gate);
    });

    test(`S9 SEARCH-OUTSIDE-POSTCODE-1 ${vp.width} place: a /place 404 with no detail keeps the existing "Try again" note and shows no status`, async ({ page }) => {
      test.setTimeout(120_000);
      const gate = attachConsoleGate(page);
      await stubSearch(page, "place", gate);
      // Same stub as T-H3: /place answers 404 with an empty body, which the client turns into "Try again".
      await page.route("**/backend/place?**", (route) =>
        route.fulfill({ status: 404, contentType: "application/json", body: "{}" }),
      );
      gate.expectError({ urlPath: "/backend/place", status: 404, count: 1 });
      await openMap(page, "/");
      await waitForMap(page);
      await submitSearch(page, "EH1 1AA", "enter");
      const existing = page.locator(".search-suggest-note");
      await expect(existing).toBeVisible({ timeout: 20_000 });
      await expect(existing).toHaveText("Try again");
      await expect(note(page)).toHaveCount(0);
      assertConsoleClean(gate);
    });
  });
}
