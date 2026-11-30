/**
 * UX-BATCH-2026-11-30 (draft r3, not frozen).
 *   P1  PLACE-PIN-CLEAR-1          phone map tap recentres on the pin (peek)
 *   D1  STORY-DESKTOP-FOOTER-BAR-1 solid bar behind Share / Close on desktop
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
  type Box,
} from "./_mapCardsHelpers";

registerOpenFreeMapFontStub();

type CameraMap = {
  isMoving(): boolean;
  once(type: string, fn: () => void): void;
  on(type: string, fn: () => void): void;
  triggerRepaint(): void;
  getZoom(): number;
};

/** Resolve once the map has no camera move pending and has rendered idle. */
async function waitForCameraSettled(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const map = (window as unknown as { __map: CameraMap }).__map;
        if (!map.isMoving()) {
          map.once("idle", () => resolve());
          map.triggerRepaint();
          return;
        }
        map.once("moveend", () => map.once("idle", () => resolve()));
      }),
  );
}

async function mapZoom(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as unknown as { __map: CameraMap }).__map.getZoom(),
  );
}

// ---------------------------------------------------------------- P1 ----
// A phone tap high on the map: the place card opens at peek and the camera
// recentres, so the pin ends between the search bar and the sheet top.

const PIN_CASES = [
  { vp: { width: 390, height: 844 }, tap: { x: 195, y: 150 } },
  { vp: { width: 390, height: 844 }, tap: { x: 195, y: 190 } },
  { vp: { width: 360, height: 780 }, tap: { x: 180, y: 150 } },
] as const;

async function tapAndCheckPin(page: Page, tap: { x: number; y: number }) {
  await stubMapCardsBackend(page);
  await page.goto("/");
  await waitForMap(page);
  await waitForCameraSettled(page);
  const zoomBefore = await mapZoom(page);
  await page.evaluate(() => {
    const w = window as unknown as { __map: CameraMap; __p1Moves: number };
    w.__p1Moves = 0;
    w.__map.on("move", () => {
      w.__p1Moves += 1;
    });
  });
  await page.locator(".maplibregl-canvas").click({ position: tap });
  await expect(page.getByTestId("place-card")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".map-panel-slot--place")).toHaveClass(
    /map-panel-slot--peek/,
  );
  const pin = page.getByRole("img", { name: "Selected place" });
  await expect(pin).toHaveCount(1);
  await waitForCameraSettled(page);
  const search = page.locator(".hud-search").first();
  const sheet = page.locator(".map-panel-slot--place").first();
  await expect
    .poll(
      async () => {
        const [p, s, h] = await Promise.all([
          pin.boundingBox(),
          search.boundingBox(),
          sheet.boundingBox(),
        ]);
        if (!p || !s || !h) return "missing box";
        const issues: string[] = [];
        if (p.y < s.y + s.height) {
          issues.push(`pin top ${p.y} above search bottom ${s.y + s.height}`);
        }
        if (p.y + p.height > h.y) {
          issues.push(`pin bottom ${p.y + p.height} below sheet top ${h.y}`);
        }
        return issues.join("; ") || "ok";
      },
      { timeout: 10_000, message: `P1 pin after tap ${tap.x},${tap.y}` },
    )
    .toBe("ok");
  expect(Math.abs((await mapZoom(page)) - zoomBefore), "P1 zoom kept").toBeLessThan(
    0.01,
  );
  return page.evaluate(
    () => (window as unknown as { __p1Moves: number }).__p1Moves,
  );
}

for (const { vp, tap } of PIN_CASES) {
  test.describe(`P1 place pin ${vp.width}x${vp.height} tap ${tap.x},${tap.y}`, () => {
    test.use({ viewport: vp });

    test("P1 pin clear of the search bar and the peek sheet, zoom kept", async ({
      page,
      gate,
    }) => {
      test.setTimeout(120_000);
      attachConsoleGate(page);
      const moves = await tapAndCheckPin(page, tap);
      // Animated (flyTo): the camera moved over many frames.
      expect(moves, "P1 animated recentre").toBeGreaterThan(5);
      assertConsoleClean(gate);
    });
  });
}

test.describe("P1-rm place pin 390x844 reduced motion", () => {
  test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });

  test("P1-rm reduced motion jumps (no animated camera), pin clear", async ({
    page,
    gate,
  }) => {
    test.setTimeout(120_000);
    attachConsoleGate(page);
    const moves = await tapAndCheckPin(page, { x: 195, y: 150 });
    // jumpTo plus the padding easeTo(duration 0): a few move events, no frames.
    expect(moves, "P1-rm camera animated under reduced motion").toBeLessThanOrEqual(3);
    assertConsoleClean(gate);
  });
});

/** Ink pixels (any channel < 235) inside clip, skipping boxes. Same method as B1. */
async function inkPixels(page: Page, clip: Box, skip: Box[]): Promise<number> {
  const png = await page.screenshot({ clip });
  return page.evaluate(
    async ({ b64, clip: c, skip: s }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const cv = document.createElement("canvas");
      cv.width = img.naturalWidth;
      cv.height = img.naturalHeight;
      const ctx = cv.getContext("2d");
      if (!ctx) throw new Error("no 2d context");
      ctx.drawImage(img, 0, 0);
      const scale = img.naturalWidth / c.width;
      const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
      let ink = 0;
      for (let y = 0; y < cv.height; y += 1) {
        for (let x = 0; x < cv.width; x += 1) {
          const px = c.x + x / scale;
          const py = c.y + y / scale;
          const skipped = s.some(
            (r) => px >= r.x && px <= r.x + r.width && py >= r.y && py <= r.y + r.height,
          );
          if (skipped) continue;
          const i = (y * cv.width + x) * 4;
          if (data[i] < 235 || data[i + 1] < 235 || data[i + 2] < 235) ink += 1;
        }
      }
      return ink;
    },
    { b64: png.toString("base64"), clip, skip },
  );
}

// ---------------------------------------------------------------- D1 ----

/** Count non-white pixels in a clip, skipping the given rects (page px). */
for (const vp of [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
] as const) {
  test.describe(`D1 story footer bar ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test("D1 Share / Close sit on a full-width solid bar, first open and mid-scroll", async ({
      page,
      gate,
    }) => {
      test.setTimeout(120_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page);
      await page.goto("/");
      await waitForMap(page);
      if (!(await page.getByTestId("layers-panel").isVisible())) {
        await page.getByTestId("hud-layers-btn").click();
      }
      await expect(page.getByTestId("layers-panel")).toBeVisible();
      const scroll = page.getByTestId("map-panel-scroll");
      for (const viewId of ["idle-land", "who-holds-scotland"] as const) {
        await scroll.evaluate((el) => {
          el.scrollTop = 0;
        });
        await page.getByTestId(`map-view-${viewId}`).click();
        await expect(page.getByTestId("map-view-detail")).toBeVisible();
        await expect(page.locator(".map-view-detail tbody tr")).toHaveCount(32);
        for (const state of ["first-open", "mid-scroll"] as const) {
          if (state === "mid-scroll") {
            await page
              .locator(".map-view-detail tbody tr:nth-child(12)")
              .evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
          }
          await page.waitForTimeout(150);
          const share = await page.getByTestId("map-view-share").boundingBox();
          const close = await page.getByTestId("map-view-close").boundingBox();
          expect(share && close, "D1 buttons").toBeTruthy();
          const port = await scroll.evaluate((el) => {
            const r = el.getBoundingClientRect();
            const slot = el.closest(".map-panel-slot");
            const radius = slot
              ? Number.parseFloat(getComputedStyle(slot).borderBottomLeftRadius) || 0
              : 0;
            return {
              x: r.left,
              width: el.clientWidth,
              bottom: r.top + el.clientHeight,
              radius,
            };
          });
          const pad = 3;
          const skip = [share!, close!].map((b) => ({
            x: b.x - pad,
            y: b.y - pad,
            width: b.width + 2 * pad,
            height: b.height + 2 * pad,
          }));
          // The panel's rounded bottom corners show the map, not text.
          const rc = port.radius + 1;
          skip.push(
            { x: port.x, y: port.bottom - rc, width: rc, height: rc },
            { x: port.x + port.width - rc, y: port.bottom - rc, width: rc, height: rc },
          );
          // Band: 6px above the buttons down to the panel's bottom edge, full
          // width (the bar's top border sits about 9px above the buttons).
          const top = Math.min(share!.y, close!.y) - 6;
          const clip = {
            x: port.x + 1,
            y: top,
            width: port.width - 2,
            height: port.bottom - top - 1,
          };
          expect(clip.height, `D1 ${viewId} ${state} band height`).toBeGreaterThan(44);
          expect(
            await inkPixels(page, clip, skip),
            `D1 ${viewId} ${state} text shows through`,
          ).toBe(0);
        }
        await page.getByTestId("map-view-close").click();
        await expect(page.getByTestId("map-view-detail")).toHaveCount(0);
      }
      assertConsoleClean(gate);
    });
  });
}
