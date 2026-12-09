/**
 * UX-PICKS-2026-12-09 batch A (draft r1, not frozen). CSS items 1, 4, 5.
 *   R1  FOCUS-RING-BUNDLE (a) skip-link ring: yellow 3px, navy 2px, white 2px
 *   Z1  FOCUS-RING-BUNDLE (b) ZOOM-FOCUS-CLIP-1: whole ring inside + and -
 *   C1  FOCUS-RING-BUNDLE (c) CARD-FOCUS-CORNERS-1: card ring, no corner ticks
 *   W1  LAYER-SWITCH-OFF-CONTRAST-1 off switch outline 4.62:1
 *   K1  CONFIDENCE-CHIP-CONTRAST-1 Modelled chip text >= 4.5:1 on both stripes
 * Synthetic fixtures only. Auto-discovered under e2e/ci/; strict console gate
 * via ./_fixtures. Keyboard-only focus paths. No pound glyph in this file.
 */
import AxeBuilder from "@axe-core/playwright";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./_fixtures";
import {
  assertConsoleClean,
  attachConsoleGate,
  openLayers,
  openMap,
  openPlaceViaCoords,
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
const TWO_WIDTHS = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
] as const;

const YELLOW = "255,221,0";
const NAVY = "11,30,58";
const WHITE = "255,255,255";

// ------------------------------------------------------------ helpers ----

type Rgb = [number, number, number];

function parseColour(css: string): Rgb {
  const rgb = css.match(/^rgba?\((\d+), (\d+), (\d+)/);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  const srgb = css.match(/^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/);
  if (srgb) return [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255];
  const csv = css.match(/^(\d+),(\d+),(\d+)$/);
  if (csv) return [Number(csv[1]), Number(csv[2]), Number(csv[3])];
  throw new Error(`unparsed colour: ${css}`);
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

const two = (n: number) => n.toFixed(2);
const tenth = (n: number) => Math.round(n * 10) / 10;

/** Decode a viewport screenshot on a blank page and read single pixels. */
async function samplePixels(
  context: BrowserContext,
  png: Buffer,
  points: ReadonlyArray<readonly [number, number]>,
): Promise<string[]> {
  const blank = await context.newPage();
  try {
    return await blank.evaluate(
      async ({ b64, pts }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const g = canvas.getContext("2d");
        if (!g) throw new Error("no 2d context");
        g.drawImage(img, 0, 0);
        return pts.map(([x, y]) =>
          Array.from(g.getImageData(Math.floor(x), Math.floor(y), 1, 1).data.slice(0, 3)).join(","),
        );
      },
      { b64: png.toString("base64"), pts: points.map((p) => [p[0], p[1]]) },
    );
  } finally {
    await blank.close();
  }
}

type FocusBox = { x: number; y: number; w: number; h: number };

async function activeBox(page: Page): Promise<FocusBox & { testid: string | null; cls: string; fv: boolean }> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) throw new Error("no active element");
    const r = el.getBoundingClientRect();
    return {
      x: r.x,
      y: r.y,
      w: r.width,
      h: r.height,
      testid: el.getAttribute("data-testid"),
      cls: el.className,
      fv: el.matches(":focus-visible"),
    };
  });
}

/** Keyboard only: Tab until the active element matches, max `limit` presses. */
async function tabTo(page: Page, selector: string, limit = 80): Promise<void> {
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    const hit = await page.evaluate(
      (sel) => Boolean(document.activeElement?.matches(sel)),
      selector,
    );
    if (hit) return;
  }
  throw new Error(`tabTo: ${selector} not reached in ${limit} Tab presses`);
}

// ---------------------------------------------------------------- R1 ----
// FOCUS-RING-BUNDLE (a): skip link ring on one content page and the map.

for (const vp of ALL_WIDTHS) {
  for (const path of ["/about", "/"] as const) {
    test.describe(`R1 skip-link ring ${path} ${vp.width}x${vp.height}`, () => {
      test.use({ viewport: vp });

      test(`R1 ${path} ${vp.width}: yellow 3px, navy 2px, white 2px; outer edge not clipped`, async ({
        page,
        context,
        gate,
      }) => {
        test.setTimeout(120_000);
        attachConsoleGate(page);
        await stubMapCardsBackend(page);
        if (path === "/") {
          await openMap(page, "/");
          await waitForMap(page);
        } else {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toHaveText("About Scot-LAND");
        }
        await page.keyboard.press("Tab");
        const box = await activeBox(page);
        expect(box.testid, "R1 first Tab stop").toBe("skip-link");
        const style = await page.evaluate(() => {
          const s = getComputedStyle(document.activeElement as HTMLElement);
          return {
            outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`,
            offset: s.outlineOffset,
            shadow: s.boxShadow,
          };
        });
        expect(style.outline, "R1 outline").toBe("solid 3px rgb(255, 221, 0)");
        expect(style.offset, "R1 outline-offset").toBe("0px");
        expect(style.shadow, "R1 navy band + white halo").toBe(
          "rgb(11, 30, 58) 0px 0px 0px 5px, rgb(255, 255, 255) 0px 0px 0px 7px",
        );
        // Outer edge (7px out) inside the viewport on every side.
        expect(box.x - 7, "R1 left edge clipped").toBeGreaterThanOrEqual(0);
        expect(box.y - 7, "R1 top edge clipped").toBeGreaterThanOrEqual(0);
        expect(box.x + box.w + 7, "R1 right edge clipped").toBeLessThanOrEqual(vp.width);

        const png = await page.screenshot();
        const L = box.x;
        const T = box.y;
        const R = box.x + box.w;
        const B = box.y + box.h;
        const mx = box.x + box.w / 2;
        const my = box.y + box.h / 2;
        // depth 1.5 = yellow (0-3), 4 = navy (3-5), 6 = white (5-7), 9 = backdrop.
        const pts = [
          [L - 1.5, my], [L - 4, my], [L - 6, my],
          [R + 1.5, my], [R + 4, my], [R + 6, my],
          [mx, T - 1.5], [mx, T - 4], [mx, T - 6],
          [mx, B + 1.5], [mx, B + 4], [mx, B + 6],
          [mx, B + 9],
        ] as const;
        const px = await samplePixels(context, png, pts);
        for (const side of [0, 1, 2, 3]) {
          const name = ["left", "right", "top", "bottom"][side];
          expect(px[side * 3], `R1 ${name} yellow band`).toBe(YELLOW);
          expect(px[side * 3 + 1], `R1 ${name} navy band`).toBe(NAVY);
          expect(px[side * 3 + 2], `R1 ${name} white halo`).toBe(WHITE);
        }
        expect(two(contrast(px[1], px[2])), "R1 navy band vs white halo").toBe("16.65");
        expect(two(contrast(px[0], px[1])), "R1 yellow vs navy band").toBe("12.37");
        const backdrop = px[12];
        if (path === "/about") {
          // Content page background #f2f5f8: navy band >= 15:1 (VD 15.22).
          // Below the link: page #f2f5f8 (15.22:1) or the white nav bar (16.65:1).
          expect(["242,245,248", WHITE], "R1 /about backdrop").toContain(backdrop);
          expect(contrast(NAVY, backdrop), "R1 navy vs page").toBeGreaterThanOrEqual(15);
        }
        // Any backdrop: the ring's best band meets 3:1 non-text contrast.
        const best = Math.max(contrast(NAVY, backdrop), contrast(WHITE, backdrop));
        expect(best, `R1 ring vs backdrop ${backdrop}`).toBeGreaterThanOrEqual(3);
        if (luminance(parseColour(backdrop)) < 0.5) {
          expect(contrast(WHITE, backdrop), `R1 white halo vs dark ${backdrop}`).toBeGreaterThanOrEqual(11.8);
        }
        if (path === "/about") {
          const axe = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
            .analyze();
          expect(axe.violations.map((v) => v.id), "R1 axe /about with the skip link focused").toEqual([]);
        }
        assertConsoleClean(gate);
      });
    });
  }
}

// ---------------------------------------------------------------- Z1 ----
// FOCUS-RING-BUNDLE (b): whole ring inside Zoom + and Zoom -, group still clips.

const ZOOM_IN = ".maplibregl-ctrl-bottom-right .maplibregl-ctrl-zoom-in";
const ZOOM_OUT = ".maplibregl-ctrl-bottom-right .maplibregl-ctrl-zoom-out";

for (const vp of ALL_WIDTHS) {
  test.describe(`Z1 zoom focus ring ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test(`Z1 ${vp.width}: Zoom + and Zoom - each show a whole yellow + navy ring`, async ({
      page,
      context,
      gate,
    }) => {
      test.setTimeout(150_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page);
      await openMap(page, "/");
      await waitForMap(page);
      const group = await page.locator(".maplibregl-ctrl-bottom-right .maplibregl-ctrl-group").evaluate((el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return { overflow: s.overflow, radius: s.borderRadius, x: r.x, y: r.y, w: r.width, h: r.height };
      });
      expect(group.overflow, "Z1 group keeps overflow:hidden").toBe("hidden");
      expect(group.radius).toBe("24px");

      for (const which of ["in", "out"] as const) {
        const sel = which === "in" ? ZOOM_IN : ZOOM_OUT;
        if (which === "in") await tabTo(page, sel);
        else await page.keyboard.press("Tab");
        const box = await activeBox(page);
        expect(box.cls, `Z1 keyboard focus on zoom-${which}`).toContain(`maplibregl-ctrl-zoom-${which}`);
        expect(box.fv, `Z1 zoom-${which} :focus-visible`).toBe(true);
        const s = await page.evaluate(() => {
          const c = getComputedStyle(document.activeElement as HTMLElement);
          return {
            outline: `${c.outlineStyle} ${c.outlineWidth} ${c.outlineColor}`,
            offset: c.outlineOffset,
            shadow: c.boxShadow,
            radius: c.borderRadius,
          };
        });
        expect(s.outline, `Z1 zoom-${which} outline`).toBe("solid 3px rgb(255, 221, 0)");
        expect(s.offset, `Z1 zoom-${which} outline inside the button`).toBe("-5px");
        expect(s.shadow, `Z1 zoom-${which} navy band inside`).toBe("rgb(11, 30, 58) 0px 0px 0px 7px inset");
        expect(s.radius, `Z1 zoom-${which} ring follows the pill`).toBe(
          which === "in" ? "24px 24px 0px 0px" : "0px 0px 24px 24px",
        );

        const png = await page.screenshot();
        const L = box.x;
        const R = box.x + box.w;
        const T = box.y;
        const B = box.y + box.h;
        const mx = box.x + box.w / 2;
        // Side samples on the straight half (the other half is the pill's round end).
        const my = which === "in" ? box.y + 36 : box.y + 12;
        // Rounded end of this button (top for +, bottom for -), 45 degrees in.
        const cx = box.x + 24;
        const cy = which === "in" ? box.y + 24 : box.y + box.h - 24;
        const k = (24 - 3.5) * Math.SQRT1_2;
        const sy = which === "in" ? -1 : 1;
        const pts = [
          [L + 3.5, my], [R - 3.5, my], [mx, T + 3.5], [mx, B - 3.5],
          [L + 6, my], [R - 6, my], [mx, T + 6], [mx, B - 6],
          [cx - k, cy + sy * k], [cx + k, cy + sy * k],
          // the other button must show no yellow
          (which === "in" ? [mx, B + 48 - 3.5] : [mx, T - 48 + 3.5]) as [number, number],
        ] as const;
        const px = await samplePixels(context, png, pts);
        const sides = ["left", "right", "top", "bottom"];
        const roundEnd = which === "in" ? 2 : 3;
        for (let i = 0; i < 4; i += 1) {
          expect(px[i], `Z1 zoom-${which} ${sides[i]} yellow band`).toBe(YELLOW);
          if (i === roundEnd) {
            // Mid-point of the pill's round end: arc anti-aliasing, still navy.
            expect(contrast(px[i + 4], WHITE), `Z1 zoom-${which} ${sides[i]} navy band (${px[i + 4]})`).toBeGreaterThanOrEqual(15);
          } else {
            expect(px[i + 4], `Z1 zoom-${which} ${sides[i]} navy band`).toBe(NAVY);
          }
        }
        for (const i of [8, 9]) {
          const [r, g, b] = parseColour(px[i]);
          // Anti-aliased arc: measured tolerance, still unmistakably yellow.
          expect(r >= 230 && g >= 190 && b <= 60, `Z1 zoom-${which} rounded corner yellow (${px[i]})`).toBe(true);
        }
        expect(px[10], `Z1 only zoom-${which} shows the ring`).not.toBe(YELLOW);
        expect(two(contrast(NAVY, WHITE)), "Z1 navy vs white button").toBe("16.65");
      }
      assertConsoleClean(gate);
    });
  });
}

// ---------------------------------------------------------------- C1 ----
// FOCUS-RING-BUNDLE (c): the place card ring follows the card's corners.

for (const vp of ALL_WIDTHS) {
  test.describe(`C1 place card focus corners ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test(`C1 ${vp.width}: keyboard focus on the card shows no corner ticks; ring complete`, async ({
      page,
      context,
      gate,
    }) => {
      test.setTimeout(150_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page);
      await openPlaceViaCoords(page);
      await page.locator("#place-query").focus();
      await tabTo(page, ".map-panel-slot--place .map-panel-slot-focus", 40);
      const box = await activeBox(page);
      expect(box.fv, "C1 :focus-visible").toBe(true);
      const s = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const card = el.querySelector(":scope > .place-card") as HTMLElement | null;
        const c = getComputedStyle(el);
        const k = card ? getComputedStyle(card) : null;
        return {
          radius: c.borderRadius,
          cardRadius: k ? k.borderRadius : "missing",
          outline: `${c.outlineStyle} ${c.outlineWidth} ${c.outlineColor}`,
          offset: c.outlineOffset,
          shadow: c.boxShadow,
          cardOutline: k ? `${k.outlineStyle} ${k.outlineWidth} ${k.outlineColor} ${k.outlineOffset}` : "missing",
        };
      });
      const expected = vp.width > 900 ? "18px" : "16px 16px 0px 0px";
      expect(s.cardRadius, "C1 place card radius (unchanged)").toBe(expected);
      expect(s.radius, "C1 wrapper radius follows the card").toBe(expected);
      expect(s.outline, "C1 wrapper ring colour/width unchanged").toBe("solid 2px rgb(11, 30, 58)");
      expect(s.offset, "C1 wrapper ring offset unchanged").toBe("-2px");
      expect(s.shadow, "C1 wrapper inset shadow unchanged").toBe("rgba(11, 30, 58, 0.35) 0px 0px 0px 2px inset");
      expect(s.cardOutline, "C1 ring drawn on the card").toBe("solid 2px rgb(11, 30, 58) -2px");

      const R0 = vp.width > 900 ? 18 : 16;
      const png = await page.screenshot();
      const L = box.x;
      const T = box.y;
      const R = box.x + box.w;
      const pts = [
        // ring present on the straight edges (depth 1.5)
        [L + 1.5, T + 60], [R - 1.5, T + 60], [box.x + box.w / 2, T + 1.5],
        // card face just inside the ring (depth 6)
        [box.x + box.w / 2, T + 6],
        // inside the ring band but outside the card's rounded corner
        [L + 1.5, T + R0 * 0.45], [R - 1.5, T + R0 * 0.45],
      ] as const;
      const px = await samplePixels(context, png, pts);
      expect(px[0], "C1 left ring").toBe(NAVY);
      expect(px[1], "C1 right ring").toBe(NAVY);
      expect(px[2], "C1 top ring").toBe(NAVY);
      expect(contrast(px[2], px[3]), `C1 ring vs card ${px[3]}`).toBeGreaterThanOrEqual(3);
      expect(contrast(px[2], px[3]), "C1 ring vs card face (navy on white)").toBeGreaterThanOrEqual(15);
      for (const i of [4, 5]) {
        expect(luminance(parseColour(px[i])), `C1 corner tick at sample ${i} (${px[i]})`).toBeGreaterThan(0.5);
      }
      assertConsoleClean(gate);
    });
  });
}

// ---------------------------------------------------------------- W1 ----
// LAYER-SWITCH-OFF-CONTRAST-1.

for (const vp of TWO_WIDTHS) {
  test.describe(`W1 Layers switch off outline ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test(`W1 ${vp.width}: off switch outline 4.62:1 on the panel; on state, size, row and aria unchanged`, async ({
      page,
      gate,
    }) => {
      test.setTimeout(120_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page);
      await openMap(page, "/");
      await waitForMap(page);
      await openLayers(page);
      const toggle = page.getByTestId("layer-toggle-access_services");
      await expect(toggle).toHaveAttribute("aria-checked", "false");
      const read = () =>
        page.evaluate(() =>
          [...document.querySelectorAll("button.layers-panel-switch")].map((btn) => {
            const t = btn.querySelector(".layers-panel-switch-track") as HTMLElement;
            const s = getComputedStyle(t);
            let el: HTMLElement | null = btn.parentElement;
            let panelBg = "";
            while (el) {
              const b = getComputedStyle(el).backgroundColor;
              if (b !== "rgba(0, 0, 0, 0)") {
                panelBg = b;
                break;
              }
              el = el.parentElement;
            }
            const r = t.getBoundingClientRect();
            return {
              id: btn.getAttribute("data-testid"),
              on: t.classList.contains("on"),
              aria: btn.getAttribute("aria-checked"),
              role: btn.getAttribute("role"),
              shadow: s.boxShadow,
              after: getComputedStyle(t, "::after").boxShadow,
              bg: s.backgroundColor,
              panelBg,
              w: r.width,
              h: r.height,
              btnH: (btn as HTMLElement).getBoundingClientRect().height,
            };
          }),
        );
      const before = await read();
      const offs = before.filter((sw) => !sw.on);
      expect(offs.length, "W1 off switches rendered").toBeGreaterThanOrEqual(4);
      for (const sw of before) {
        expect(sw.role).toBe("switch");
        expect(sw.aria).toBe(sw.on ? "true" : "false");
        expect(tenth(sw.w), "W1 switch width").toBe(38.4);
        expect(tenth(sw.h), "W1 switch height").toBe(21.6);
        expect(sw.btnH, "W1 row hit area").toBe(48);
        if (sw.on) {
          expect(sw.shadow, `W1 ${sw.id} on track has no outline`).toBe("none");
          continue;
        }
        expect(sw.shadow, `W1 ${sw.id} off outline`).toBe("rgb(107, 118, 132) 0px 0px 0px 2px inset");
        expect(sw.after, `W1 ${sw.id} off knob ring`).toBe("rgb(107, 118, 132) 0px 0px 0px 1px");
        expect(sw.panelBg, "W1 panel is white").toBe("rgb(255, 255, 255)");
        expect(two(contrast("rgb(107, 118, 132)", sw.panelBg)), `W1 ${sw.id} outline vs panel`).toBe("4.62");
      }
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-checked", "true");
      const after = await read();
      const on = after.find((s) => s.id === "layer-toggle-access_services")!;
      expect(on.on).toBe(true);
      expect(on.shadow, "W1 on track has no outline").toBe("none");
      expect(on.after, "W1 on knob ring unchanged").toBe("color(srgb 0.0431373 0.117647 0.227451 / 0.2) 0px 0px 0px 1px");
      expect(two(contrast(on.bg, on.panelBg)), "W1 on track vs panel unchanged").toBe("8.40");
      expect(tenth(on.w)).toBe(38.4);
      expect(tenth(on.h)).toBe(21.6);
      expect(on.btnH).toBe(48);
      assertConsoleClean(gate);
    });
  });
}

// ---------------------------------------------------------------- K1 ----
// CONFIDENCE-CHIP-CONTRAST-1.

for (const vp of TWO_WIDTHS) {
  test.describe(`K1 Modelled chip ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test(`K1 ${vp.width}: Modelled text >= 4.5:1 on both stripes; box, stripes and other chips unchanged`, async ({
      page,
      gate,
    }) => {
      test.setTimeout(120_000);
      attachConsoleGate(page);
      await stubMapCardsBackend(page);
      await openMap(page, "/");
      await waitForMap(page);
      await openLayers(page);
      await page.getByTestId("layer-toggle-access_services").click();
      const chip = page.getByTestId("layer-inline-legend-access_services").getByTestId("confidence-tag");
      await expect(chip).toBeVisible();
      await expect(chip).toHaveText("Modelled");
      const s = await chip.evaluate((el) => {
        const c = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const mk = (kind: string) => {
          const span = document.createElement("span");
          span.className = `confidence-tag tone-${kind}`;
          span.textContent = "Synthetic";
          el.parentElement!.appendChild(span);
          const k = getComputedStyle(span);
          const out = `${k.color} | ${k.backgroundColor} | ${k.backgroundImage} | ${k.borderTopWidth} ${k.borderTopStyle} ${k.borderTopColor}`;
          span.remove();
          return out;
        };
        return {
          color: c.color,
          border: c.borderTopColor,
          image: c.backgroundImage,
          w: r.width,
          h: r.height,
          market: mk("market"),
          shadow: mk("shadow"),
        };
      });
      expect(s.color, "K1 text colour is --quality-modelled").toBe("rgb(138, 90, 0)");
      expect(s.border, "K1 border unchanged").toBe("rgb(196, 122, 0)");
      expect(s.image, "K1 stripes unchanged").toBe(
        "repeating-linear-gradient(-45deg, color(srgb 0.949098 0.885255 0.78), color(srgb 0.949098 0.885255 0.78) 3px, color(srgb 0.98149 0.958275 0.92) 3px, color(srgb 0.98149 0.958275 0.92) 6px)",
      );
      const stripes = [...s.image.matchAll(/color\(srgb [\d.]+ [\d.]+ [\d.]+\)/g)].map((m) => m[0]);
      const dark = stripes[0];
      const light = stripes[2];
      expect(two(contrast(s.color, dark)), "K1 text vs dark stripe").toBe("4.64");
      expect(two(contrast(s.color, light)), "K1 text vs light stripe").toBe("5.43");
      expect(tenth(s.w), "K1 chip width").toBe(88.4);
      expect(tenth(s.h), "K1 chip height").toBe(21.6);
      expect(s.market, "K1 Market chip unchanged").toBe(
        "rgb(255, 255, 255) | rgb(26, 95, 158) | none | 1px solid rgb(26, 95, 158)",
      );
      expect(s.shadow, "K1 Estimate chip unchanged").toBe(
        "rgb(31, 122, 74) | rgba(0, 0, 0, 0) | none | 2px solid rgb(31, 122, 74)",
      );
      assertConsoleClean(gate);
    });
  });
}
