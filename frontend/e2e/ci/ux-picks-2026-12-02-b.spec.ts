/**
 * UX-PICKS-2026-12-02 batch B (draft r1, not frozen).
 *   N1  404-WORDING-1        custom not-found page in content-page chrome
 *   E1  SEARCH-EMPTY-COPY-1  empty search submit line (AGR on / off)
 * Synthetic fixtures only. Auto-discovered under e2e/ci/; strict console gate
 * via ./_fixtures. No pound glyph in this file (P7 scans the diff).
 */
import type { Page } from "@playwright/test";
import { expect, test } from "./_fixtures";
import {
  assertConsoleClean,
  attachConsoleGate,
  registerOpenFreeMapFontStub,
  stubMapCardsBackend,
  waitForMap,
} from "./_mapCardsHelpers";
import { POSTCODES_ONLY } from "../../lib/api";
import {
  NOT_FOUND_BODY,
  NOT_FOUND_HEADING,
  NOT_FOUND_LINK,
  NOT_FOUND_TITLE,
} from "../../lib/notFoundCopy";
import {
  RESEARCH_BANNER_BODY,
  SEARCH_HINT_SR,
  SEARCH_PLACEHOLDER,
} from "../../lib/siteNav";

registerOpenFreeMapFontStub();

// ---------------------------------------------------------------- N1 ----

const MISSING = "/ux-picks-e2e-no-such-page";

test("N1-U locked not-found wording", () => {
  expect(NOT_FOUND_TITLE).toBe("Page not found | Scot-LAND");
  expect(NOT_FOUND_HEADING).toBe("This page is not on Scot-LAND");
  expect(NOT_FOUND_BODY).toBe("The link may be out of date.");
  expect(NOT_FOUND_LINK).toBe("Back to the map");
});

for (const vp of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const) {
  test.describe(`N1 not-found page ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test("N1 unknown URL: HTTP 404, locked wording, content chrome, 44px way back to /", async ({
      page,
      gate,
    }) => {
      test.setTimeout(90_000);
      attachConsoleGate(page);
      gate.expectError({ urlPath: MISSING, status: 404, count: 1 });
      await stubMapCardsBackend(page);
      const response = await page.goto(MISSING);
      expect(response?.status(), "N1 HTTP status").toBe(404);
      await expect(page).toHaveTitle("Page not found | Scot-LAND");
      const h1 = page.getByRole("heading", { level: 1 });
      await expect(h1).toHaveCount(1);
      await expect(h1).toHaveText("This page is not on Scot-LAND");
      await expect(page.getByTestId("not-found-body")).toHaveText(
        "The link may be out of date.",
      );
      const back = page.getByRole("link", { name: "Back to the map", exact: true });
      await expect(back).toHaveCount(1);
      await expect(back).toHaveAttribute("href", "/");
      const box = await back.boundingBox();
      expect(box, "N1 back link box").not.toBeNull();
      expect(box!.width, "N1 back link width").toBeGreaterThanOrEqual(44);
      expect(box!.height, "N1 back link height").toBeGreaterThanOrEqual(44);
      // Content-page chrome: page nav, one standard banner, the footer.
      await expect(page.locator("main [data-testid='site-nav'][data-variant='page']")).toHaveCount(1);
      const banner = page.getByTestId("research-banner");
      await expect(banner).toHaveCount(1);
      await expect(banner).toHaveAttribute("data-banner-variant", "default");
      if (vp.width > 768) {
        await expect(banner).toContainText(RESEARCH_BANNER_BODY);
      }
      await expect(banner).not.toContainText("experimental");
      await expect(page.getByTestId("content-page-footer")).toHaveCount(1);
      // Not the bare framework page, and not the map title.
      await expect(page.getByText("This page could not be found.")).toHaveCount(0);
      await expect(page).not.toHaveTitle("Map | Scot-LAND");
      assertConsoleClean(gate);
    });
  });
}

test.describe("N1-r known page is not the not-found page", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("N1-r /about is HTTP 200 without the not-found page", async ({ page, gate }) => {
    test.setTimeout(60_000);
    attachConsoleGate(page);
    await stubMapCardsBackend(page);
    const response = await page.goto("/about");
    expect(response?.status()).toBe(200);
    await expect(page.getByTestId("not-found-page")).toHaveCount(0);
    await expect(page).toHaveTitle("About | Scot-LAND");
    assertConsoleClean(gate);
  });
});

// ---------------------------------------------------------------- E1 ----

type EmptyLine = {
  count: number;
  text: string;
  role: string | null;
  live: string | null;
  inListbox: boolean;
  listboxCount: number;
  goDisabled: boolean;
  placeholder: string | null;
};

async function readEmptyLine(page: Page): Promise<EmptyLine> {
  return page.evaluate(() => {
    const lines = document.querySelectorAll("[data-testid='search-empty-submit']");
    const el = lines[0] as HTMLElement | undefined;
    const go = document.querySelector<HTMLButtonElement>(".hud-search-go");
    return {
      count: lines.length,
      text: (el?.textContent || "").trim(),
      role: el?.getAttribute("role") ?? null,
      live: el?.getAttribute("aria-live") ?? null,
      inListbox: Boolean(el?.closest("[role='listbox']")),
      listboxCount: document.querySelectorAll("#place-suggestions").length,
      goDisabled: Boolean(go?.disabled),
      placeholder: document.querySelector("#place-query")?.getAttribute("placeholder") ?? null,
    };
  });
}

/** Count place / postcode lookups (an empty submit must send none). */
function countLookups(page: Page) {
  const seen = { place: 0, geocode: 0 };
  page.on("request", (req) => {
    const path = new URL(req.url()).pathname;
    if (path === "/backend/place") seen.place += 1;
    if (path === "/backend/geocode/postcode") seen.geocode += 1;
  });
  return seen;
}

async function emptySubmit(page: Page, value: "" | "   ") {
  const input = page.locator("#place-query");
  await input.fill(value);
  await input.focus();
  await input.press("Enter");
}

test.describe("E1 empty search submit 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const value of ["", "   "] as const) {
    test(`E1 AGR on: empty submit ${JSON.stringify(value)} shows the search hint on a status line`, async ({
      page,
      gate,
    }) => {
      test.setTimeout(90_000);
      attachConsoleGate(page);
      // Catalog 200: the map's AGR capability probe is on (place search).
      await stubMapCardsBackend(page);
      const lookups = countLookups(page);
      await page.goto("/");
      await waitForMap(page);
      await emptySubmit(page, value);
      await expect(page.getByTestId("search-empty-submit")).toBeVisible();
      const line = await readEmptyLine(page);
      expect(line).toEqual({
        count: 1,
        text: "Type a postcode or place name, or tap the map.",
        role: "status",
        live: "polite",
        inListbox: false,
        listboxCount: 0,
        goDisabled: true,
        placeholder: "Search a postcode, or tap the map",
      });
      expect(SEARCH_HINT_SR).toBe("Type a postcode or place name, or tap the map.");
      expect(SEARCH_PLACEHOLDER).toBe("Search a postcode, or tap the map");
      await expect(page.getByText(POSTCODES_ONLY, { exact: true })).toHaveCount(0);
      expect(lookups, "E1 no lookup for an empty submit").toEqual({ place: 0, geocode: 0 });
      // Typing clears the line.
      await page.locator("#place-query").fill("E");
      await expect(page.getByTestId("search-empty-submit")).toHaveCount(0);
      assertConsoleClean(gate);
    });
  }

  test("E1 AGR off: empty submit keeps POSTCODES_ONLY, on a status line", async ({
    page,
    gate,
  }) => {
    test.setTimeout(90_000);
    attachConsoleGate(page);
    gate.expectError({ urlPath: "/backend/layers/catalog", status: 404, count: 2 });
    await stubMapCardsBackend(page);
    // Catalog 404: AGR place search absent (postcode-only search).
    await page.route("**/backend/layers/catalog**", async (route) => {
      await route.fulfill({ status: 404, body: "absent" });
    });
    const lookups = countLookups(page);
    await page.goto("/");
    await waitForMap(page);
    await emptySubmit(page, "");
    await expect(page.getByTestId("search-empty-submit")).toBeVisible();
    const line = await readEmptyLine(page);
    expect(line).toEqual({
      count: 1,
      text: "Search finds full UK postcodes only (e.g. G2 1DU). Or tap or click the map.",
      role: "status",
      live: "polite",
      inListbox: false,
      listboxCount: 0,
      goDisabled: true,
      placeholder: "Search a postcode, or tap the map",
    });
    // The hint text stays only in the sr-only input description.
    const hint = page.getByText("Type a postcode or place name, or tap the map.", {
      exact: true,
    });
    await expect(hint).toHaveCount(1);
    await expect(hint).toHaveAttribute("id", "search-hint");
    expect(lookups, "E1 no lookup for an empty submit").toEqual({ place: 0, geocode: 0 });
    assertConsoleClean(gate);
  });
});
