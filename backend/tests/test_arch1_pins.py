"""ARCH-1a static pins P1–P10 and K2 catalog credits."""

from __future__ import annotations

import csv
import hashlib
import re
import subprocess
from pathlib import Path

import pytest
import yaml

from layers.catalog_copy import (
    SCOTLAND_EXTENT_LAND_CREDIT,
    SCOTLAND_EXTENT_MARINE_CREDIT,
)

REPO = Path(__file__).resolve().parents[2]
BACKEND = REPO / "backend"
R36 = BACKEND / "certs" / "sectigo-public-server-auth-ca-dv-r36.pem"
R36_FINGERPRINT = (
    "8C:54:C3:34:B6:6B:A4:E4:26:77:2A:F4:A3:F9:13:6C:19:A1:AE:C7:29:FD:B2:8C:53:5C:07:A5:A4:EF:22:E0"
)

_TOKEN_LITERAL = re.compile(
    r"(?:token=(?![\*]{3}(?:&|\s|$))[0-9a-fA-F-]{8,})"
    r"|(?:" + "NMPI_WFS_TOKEN" + r"=\S+)"
)
_INSECURE = re.compile(r"verify\s*=\s*False|(?<!\w)-k(?!\w)|--insecure")
_BLANKET_EXCEPT = re.compile(r"except\s*(Exception|BaseException)?\s*:")
_WFS_FETCH = re.compile(
    r"msmap1\.atkinsgeospatial\.com|services-eu1\.arcgis\.com|NMPI_WFS_TOKEN\s*:"
)


def _tracked_files() -> list[Path]:
    out = subprocess.check_output(["git", "ls-files", "-z"], cwd=REPO, text=True)
    paths = [REPO / rel for rel in out.split("\0") if rel]
    # Also scan untracked ARCH-1 paths so local pre-commit mutations still bite.
    extra = [
        BACKEND / "etl" / "build_scotland_extent.py",
        BACKEND / "etl" / "run_layer.py",
        BACKEND / "layers" / "registry" / "loader.py",
        BACKEND / "etl" / "extent_sources.py",
        BACKEND / "etl" / "extent_geom.py",
        BACKEND / "etl" / "refresh_registry.py",
    ]
    for path in extra:
        if path.is_file() and path not in paths:
            paths.append(path)
    return paths


def _files_changed_vs_main() -> list[str]:
    # Needs fetch-depth 0 so origin/main is available.
    probe = subprocess.run(
        ["git", "rev-parse", "--verify", "origin/main"],
        cwd=REPO,
        capture_output=True,
        text=True,
    )
    if probe.returncode != 0:
        pytest.fail("P6: origin/main not available (shallow checkout)")
    # Unshallow if needed for a merge-base.
    subprocess.run(
        ["git", "fetch", "--unshallow", "origin"],
        cwd=REPO,
        capture_output=True,
        text=True,
    )
    subprocess.run(
        ["git", "fetch", "origin", "main"],
        cwd=REPO,
        capture_output=True,
        text=True,
    )
    diff = subprocess.check_output(
        ["git", "diff", "--name-only", "origin/main...HEAD"],
        cwd=REPO,
        text=True,
    )
    return [line for line in diff.splitlines() if line]


def test_p1_no_token_literal():
    for path in _tracked_files():
        if not path.is_file():
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except (UnicodeDecodeError, IsADirectoryError):
            continue
        if _TOKEN_LITERAL.search(text):
            rel = path.relative_to(REPO).as_posix()
            pytest.fail(f"P1: token literal in {rel}")


def test_p2_no_insecure_tls():
    targets = [
        BACKEND / "etl" / "build_scotland_extent.py",
        BACKEND / "etl" / "run_layer.py",
        BACKEND / "layers" / "registry" / "loader.py",
    ]
    for path in targets:
        if not path.is_file():
            continue
        text = path.read_text(encoding="utf-8")
        if _INSECURE.search(text):
            rel = path.relative_to(REPO).as_posix()
            pytest.fail(f"P2: insecure TLS in {rel}")


def test_p3_r36_fingerprint():
    assert R36.is_file()
    subject = subprocess.check_output(
        ["openssl", "x509", "-in", str(R36), "-noout", "-subject"], text=True
    )
    fp = subprocess.check_output(
        ["openssl", "x509", "-in", str(R36), "-noout", "-fingerprint", "-sha256"],
        text=True,
    )
    assert "Sectigo Public Server Authentication CA DV R36" in subject
    got = fp.strip().split("=", 1)[-1].strip().upper()
    if got != R36_FINGERPRINT:
        pytest.fail("P3: R36 fingerprint mismatch")


def test_p4_one_extent_matches_manifest():
    matches = [
        p
        for p in _tracked_files()
        if p.name.startswith("scotland_extent.")
        and p.suffix in {".geojson", ".fgb", ".json"}
    ]
    if not matches:
        matches = list((REPO / "data" / "processed" / "gis").glob("scotland_extent.*"))
    assert len(matches) == 1, f"P4: expected one scotland_extent.* got {matches}"
    path = matches[0]
    actual = hashlib.sha256(path.read_bytes()).hexdigest()
    manifest = REPO / "data" / "processed" / "gis" / "manifest.csv"
    rows = list(csv.DictReader(manifest.open(encoding="utf-8")))
    row = next((r for r in rows if (r.get("file") or "") == path.name), None)
    assert row is not None, f"P4: no manifest row for {path.name}"
    if (row.get("sha256") or "").lower() != actual:
        pytest.fail("P4: extent sha256 != manifest")


# Exact OPTIONAL_ROUTERS registration authorised by ARCH-2a_4ca4ba1c §5/§8.
# P6 still fails on any other change to backend/api/main.py.
_ARCH2A_TILES_ROUTER_LINE = '    ("api.tiles_routes", "router"),\n'

# Literal P6 exemptions for ARCH-2b-r3a harness files only (no globs).
_ARCH2B_R3A_FRONTEND_ALLOW = frozenset(
    [
        # ARCH-2b-r3a d555ca98 (A1)
        "frontend/e2e/ci/_fixtures.ts",
        # ARCH-2b-r3a d555ca98 (A1)
        "frontend/e2e/ci/arch2b-a1-g1.spec.ts",
        # ARCH-2b-r3a d555ca98 (A1)
        "frontend/e2e/ci/fixtures/tiles-manifest-empty.json",
        # ARCH-2b-r3a d555ca98 (A2)
        "frontend/e2e/build-key/esri-key-build.spec.ts",
        # ARCH-2b-r3a d555ca98 (A3′)
        "frontend/e2e/ci/sw-036-desktop-layout.spec.ts",
        # ARCH-2b-r3a d555ca98 (ci:local)
        "frontend/package.json",
    ]
)

# ARCH-2b-r3b 7fc93d8f — literal frontend allow-list (§7); unioned with r3a.
_ARCH2B_R3B_FRONTEND_ALLOW = frozenset(
    [
        # ARCH-2b-r3b 7fc93d8f
        "frontend/lib/tileLayerFactory.ts",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/scripts/test-tile-layer-factory.mjs",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/e2e/ci/arch2b-tiles.spec.ts",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/e2e/fixtures/arch2b/dz2022.mvt",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/e2e/fixtures/arch2b/oil-fields.mvt",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/e2e/fixtures/arch2b/platforms.mvt",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/e2e/fixtures/arch2b/pipelines.mvt",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/e2e/fixtures/arch2b/make_fixtures.py",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/components/ScotlandMap.tsx",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/lib/contextLayers.ts",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/app/backend/[...path]/route.ts",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/package.json",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/e2e/ci/layers-perf-1.spec.ts",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/e2e/ci/layers-perf-3.spec.ts",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/e2e/ci/layers-fix-1.spec.ts",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/scripts/test-proxy-null-body.mjs",
        # ARCH-2b-r3b 7fc93d8f
        "frontend/e2e/ci/_fixtures.ts",
    ]
)

# SRC-B §2a — literal P6 allow-list entry for built-up credit string site.
_SRC_B_FRONTEND_ALLOW = frozenset(
    [
        # SRC-B
        "frontend/lib/layerCatalog.ts",
    ]
)

# SRC-C 63ab45e1 — literal P6 allow-list (§6 + W-1 site-watch pin bookkeeping).
_SRC_C_FRONTEND_ALLOW = frozenset(
    [
        # SRC-C 63ab45e1
        "frontend/lib/mapLayerRegistry.ts",
        # SRC-C 63ab45e1
        "frontend/lib/tileAsOf.ts",
        # SRC-C 63ab45e1
        "frontend/components/MapLayersDrawer.tsx",
        # SRC-C 63ab45e1
        "frontend/e2e/ci/src-c.spec.ts",
        # SRC-C bookkeeping: retarget site-watch pin to locked W-1 credit
        "frontend/scripts/test-site-watch-pr-b.mjs",
    ]
)

# SEA-EXTENT-2 13b4bc11 — literal frontend allow-list (§3 P6); unioned with prior sets.
_SEA_EXTENT_2_FRONTEND_ALLOW = frozenset(
    [
        # SEA-EXTENT-2 13b4bc11
        "frontend/lib/contextLayers.ts",
        # SEA-EXTENT-2 13b4bc11
        "frontend/lib/mapAttributionLine.ts",
        # SEA-EXTENT-2 13b4bc11
        "frontend/components/ScotlandMap.tsx",
        # SEA-EXTENT-2 13b4bc11
        "frontend/e2e/ci/sea-extent-2.spec.ts",
        # SEA-EXTENT-2 13b4bc11
        "frontend/e2e/fixtures/sea-extent-2/scotland-extent.mvt",
        # SEA-EXTENT-2 13b4bc11
        "frontend/e2e/fixtures/sea-extent-2/make_fixture.py",
    ]
)

# ARCH-5a 9340649f — literal P6 allow-list (§5); unioned with prior sets.
_ARCH5A_FRONTEND_ALLOW = frozenset(
    [
        "frontend/components/MapCreditLine.tsx",
        "frontend/components/MapLayersDrawer.tsx",
        "frontend/components/ScotlandMap.tsx",
        "frontend/lib/mapAttributionLine.ts",
        "frontend/lib/mapLayerRegistry.ts",
        "frontend/lib/tileAsOf.ts",
        "frontend/e2e/ci/arch5a.spec.ts",
    ]
)

# LAYERS-CARD-1 ce9beb28 — literal P6 allow-list (§5); unioned with prior sets.
_LAYERS_CARD_1_FRONTEND_ALLOW = frozenset(
    [
        # LAYERS-CARD-1 ce9beb28
        "frontend/components/MapLayersDrawer.tsx",
        # LAYERS-CARD-1 ce9beb28
        "frontend/components/ScotlandMap.tsx",
        # LAYERS-CARD-1 ce9beb28
        "frontend/lib/mapLayerRegistry.ts",
        # LAYERS-CARD-1 ce9beb28
        "frontend/scripts/test-gbp-live-v1.mjs",
        # LAYERS-CARD-1 ce9beb28
        "frontend/scripts/test-map-layer-registry.mjs",
        # LAYERS-CARD-1 ce9beb28
        "frontend/scripts/test-map-legend-wording.mjs",
        # LAYERS-CARD-1 ce9beb28
        "frontend/e2e/ci/a11y-names-landmarks.spec.ts",
        # LAYERS-CARD-1 ce9beb28
        "frontend/e2e/ci/arch2b-tiles.spec.ts",
        # LAYERS-CARD-1 ce9beb28
        "frontend/e2e/ci/frontend-batch-1.spec.ts",
        # LAYERS-CARD-1 ce9beb28
        "frontend/e2e/ci/frontend-batch-3.spec.ts",
        # LAYERS-CARD-1 ce9beb28
        "frontend/e2e/ci/frontend-batch-4.spec.ts",
        # LAYERS-CARD-1 ce9beb28
        "frontend/e2e/ci/layers-card-1.spec.ts",
        # LAYERS-CARD-1 ce9beb28
        "frontend/e2e/ci/layers-fix-1.spec.ts",
        # LAYERS-CARD-1 ce9beb28
        "frontend/e2e/ci/layers-nav-1.spec.ts",
        # LAYERS-CARD-1 ce9beb28
        "frontend/e2e/ci/map-cards-addendum-1.spec.ts",
        # LAYERS-CARD-1 ce9beb28
        "frontend/e2e/ci/map-cards-redesign-gis.spec.ts",
        # LAYERS-CARD-1 ce9beb28
        "frontend/e2e/ci/sw-045-046-legend.spec.ts",
    ]
)

# SRC-B-SETTLEMENTS 827f8433 — literal P6 allow-list; unioned after LAYERS-CARD-1.
_SRC_B_SETTLEMENTS_FRONTEND_ALLOW = frozenset(
    [
        # SRC-B-SETTLEMENTS 827f8433
        "frontend/components/ScotlandMap.tsx",
        # SRC-B-SETTLEMENTS 827f8433
        "frontend/lib/layerCatalog.ts",
        # SRC-B-SETTLEMENTS 827f8433
        "frontend/lib/mapAttributionLine.ts",
        # SRC-B-SETTLEMENTS 827f8433
        "frontend/e2e/ci/frontend-batch-2-r6.spec.ts",
    ]
)

# ARCH-5b 5423bf0e — literal P6 allow-list (§4); unioned with prior sets.
_ARCH5B_FRONTEND_ALLOW = frozenset(
    [
        # ARCH-5b 5423bf0e
        "frontend/lib/layersAddRegistry.ts",
        # ARCH-5b 5423bf0e
        "frontend/lib/layersAddMapPaint.ts",
        # ARCH-5b 5423bf0e
        "frontend/lib/mapLayerRegistry.ts",
        # ARCH-5b 5423bf0e
        "frontend/e2e/ci/arch5b.spec.ts",
        # ARCH-5b 5423bf0e
        "frontend/e2e/ci/layers-fix-1.spec.ts",
        # ARCH-5b 5423bf0e
        "frontend/e2e/ci/map-cards-redesign-gis.spec.ts",
    ]
)

# ARCH-5c — literal P6 allow-list (§4); unioned with prior sets.

_ARCH5C_FRONTEND_ALLOW = frozenset(
    [
        # ARCH-5c 64d9b0d3
        "frontend/app/globals.css",
        # ARCH-5c 64d9b0d3
        "frontend/components/PlaceCard.tsx",
        # ARCH-5c 64d9b0d3
        "frontend/components/PlaceCardStub.tsx",
        # ARCH-5c 64d9b0d3
        "frontend/components/ScotlandMap.tsx",
        # ARCH-5c 64d9b0d3
        "frontend/lib/levelLadder.ts",
        # ARCH-5c 64d9b0d3
        "frontend/lib/placeCard.ts",
        # ARCH-5c 64d9b0d3
        "frontend/e2e/ci/arch5c.spec.ts",
    ]
)

_ARCH6_FRONTEND_ALLOW = frozenset(
    [
        # ARCH-6: pin ci.yml weekly schedule + workflow_dispatch triggers
        "frontend/e2e/ci-meta/ci-dedup-1a.test.mjs",
    ]
)

_MAP_VISION_1A_FRONTEND_ALLOW = frozenset(
    [
        "frontend/lib/mapVisionTokens.ts",
        "frontend/e2e/ci/map-vision-1a.spec.ts",
        # §2.3 ScotlandMap wiring (MV-04/05/06/11/20) — pin bookkeeping
        "frontend/components/ScotlandMap.tsx",
    ]
)

_MAP_VISION_1B_FRONTEND_ALLOW = frozenset(
    [
        "frontend/lib/mapUrlState.ts",
        "frontend/e2e/ci/map-cards-redesign-wording.spec.ts",
        "frontend/e2e/ci/map-vision-1b.spec.ts",
        # Default-ON data_zones bookkeeping (toggle + credit fallthrough)
        "frontend/e2e/ci/basemap-err-1.spec.ts",
        "frontend/e2e/ci/frontend-batch-2-r6.spec.ts",
    ]
)

_DEFAULT_3D_VIEW_FRONTEND_ALLOW = frozenset(
    [
        "frontend/package.json",
        "frontend/package-lock.json",
        "frontend/app/map-chrome.css",
        "frontend/lib/default3dView.ts",
        "frontend/e2e/ci/default-3d-view.spec.ts",
    ]
)

_UX_POLISH_28OCT_1_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/map-chrome.css",
        "frontend/components/MapCreditLine.tsx",
        "frontend/components/ScotlandMap.tsx",
        "frontend/lib/api.ts",
        "frontend/lib/mapColourRamps.ts",
        "frontend/lib/siteNav.ts",
        "frontend/scripts/test-site-rewrite-pr2.mjs",
        "frontend/e2e/ci/frontend-batch-4.spec.ts",
        "frontend/e2e/ci/mapref-fix.spec.ts",
        "frontend/e2e/ci/post-share-1.spec.ts",
        "frontend/e2e/ci/squares-shell-search.spec.ts",
        "frontend/e2e/ci/ui-fix-4.spec.ts",
        "frontend/e2e/ci/ux-polish-28oct-1.spec.ts",
    ]
)

# CARD-CLARITY-31OCT-1A — literal P6 allow-list; unioned with prior sets.
_CARD_CLARITY_31OCT_1A_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/developers/glossary/page.tsx",
        "frontend/app/developers/layout.tsx",
        "frontend/app/developers/page.tsx",
        "frontend/app/downloads/layout.tsx",
        "frontend/app/how-we-built-this/page.tsx",
        "frontend/app/map-chrome.css",
        "frontend/components/MapCreditLine.tsx",
        "frontend/components/MapPanelSlot.tsx",
        "frontend/components/MethodologyContent.tsx",
        "frontend/components/ScotlandMap.tsx",
        "frontend/components/SiteNav.tsx",
        "frontend/lib/bng.ts",
        "frontend/lib/mapBasemap.ts",
        "frontend/lib/siteNav.ts",
        "frontend/e2e/ci/_mapCardsHelpers.ts",
        "frontend/e2e/ci/card-clarity-31oct-1a.spec.ts",
        "frontend/e2e/ci/arch5a.spec.ts",
        "frontend/e2e/ci/frontend-batch-2-r6.spec.ts",
        "frontend/e2e/ci/frontend-batch-2.spec.ts",
        "frontend/e2e/ci/frontend-batch-4.spec.ts",
        "frontend/e2e/ci/grid-base.spec.ts",
        "frontend/e2e/ci/how-we-built-this.spec.ts",
        "frontend/e2e/ci/mapref-fix.spec.ts",
        "frontend/e2e/ci/post-share-1.spec.ts",
        "frontend/e2e/ci/sea-extent-2.spec.ts",
        "frontend/e2e/ci/site-nav-banner.spec.ts",
        "frontend/e2e/ci/squares-shell-search.spec.ts",
        "frontend/e2e/ci/ui-batch-4.spec.ts",
        "frontend/e2e/ci/ux-polish-28oct-1.spec.ts",
        "frontend/scripts/test-site-rewrite-pr1.mjs",
        # Test-only bookkeeping: SEARCH_PLACEHOLDER wiring (frozen 1A Files
        # omitted this path; required so unit script stays green).
        "frontend/scripts/test-site-rewrite-pr2.mjs",
    ]
)

# CARD-CLARITY-31OCT-1B — literal P6 allow-list; unioned with prior sets.
_CARD_CLARITY_31OCT_1B_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/map-chrome.css",
        "frontend/components/MapLayersDrawer.tsx",
        "frontend/components/PlaceCard.tsx",
        "frontend/components/PlaceCardStub.tsx",
        "frontend/components/ScotlandMap.tsx",
        "frontend/lib/aimToCover.ts",
        "frontend/lib/layersAddRegistry.ts",
        "frontend/lib/mapLayerRegistry.ts",
        "frontend/lib/placeNearby.ts",
        "frontend/e2e/ci/_mapCardsHelpers.ts",
        "frontend/e2e/ci/card-clarity-31oct-1b.spec.ts",
        "frontend/e2e/ci/dz-hierarchy.spec.ts",
        "frontend/e2e/ci/layers-card-1.spec.ts",
        "frontend/e2e/ci/layers-nav-1.spec.ts",
        "frontend/e2e/ci/map-cards-redesign-wording.spec.ts",
        "frontend/e2e/ci/peek-reach-1.spec.ts",
        "frontend/e2e/ci/roadmap-aim-cover.spec.ts",
        "frontend/e2e/ci/ui-tweaks-2.spec.ts",
        "frontend/e2e/ci/ux10-1-place-card.spec.ts",
        "frontend/e2e/ci/word-area-1.spec.ts",
        "frontend/e2e/ci/wording-batch-1.spec.ts",
        "frontend/scripts/test-map-layer-registry.mjs",
        "frontend/scripts/test-site-rewrite-pr2.mjs",
        "frontend/scripts/test-site-watch-pr-b.mjs",
        # Test-only bookkeeping: Limits regroup moves contaminated_land /
        # designations / flood drawer accordion keys to "limits"
        # (registry group keys unchanged).
        "frontend/e2e/ci/arch5b.spec.ts",
        "frontend/e2e/ci/layers-add.spec.ts",
        "frontend/e2e/ci/layers-fix-1.spec.ts",
        "frontend/e2e/ci/layers-perf-1.spec.ts",
        "frontend/e2e/ci/layers-perf-2.spec.ts",
        "frontend/e2e/ci/layers-perf-3.spec.ts",
        "frontend/e2e/ci/sepa-flood-dz.spec.ts",
        # Test-only bookkeeping: disclaimer now sits under the answer
        # (CARD-CLARITY-31OCT-1B); empty-pad check retargets to after how link.
        "frontend/e2e/ci/ui-fix-3.spec.ts",
    ]
)


def _assert_main_py_only_arch2a_tiles_registration() -> None:
    """HEAD main.py must equal origin/main plus exactly the ARCH-2a tiles line."""
    head = (BACKEND / "api" / "main.py").read_text(encoding="utf-8")
    base = subprocess.check_output(
        ["git", "show", "origin/main:backend/api/main.py"],
        cwd=REPO,
        text=True,
    )
    if head.count(_ARCH2A_TILES_ROUTER_LINE) != 1:
        pytest.fail("P6: forbidden file changed: backend/api/main.py")
    stripped = head.replace(_ARCH2A_TILES_ROUTER_LINE, "", 1)
    if stripped != base:
        pytest.fail("P6: forbidden file changed: backend/api/main.py")


_VIEWS_1A_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/map-chrome.css",
        "frontend/components/MapLayersDrawer.tsx",
        "frontend/components/ScotlandMap.tsx",
        "frontend/lib/mapUrlState.ts",
        "frontend/lib/mapViews.ts",
        "frontend/package.json",
        "frontend/scripts/test-map-views.mjs",
        "frontend/e2e/ci/views-1a.spec.ts",
    ]
)

# VIEWS-1a-ii — outline-only 3 m grid (Laurie 2 Nov 2026).
_VIEWS_1A_II_FRONTEND_ALLOW = frozenset(
    [
        "frontend/components/ScotlandMap.tsx",
        "frontend/lib/grid3Map.ts",
        "frontend/lib/grid3Runtime.ts",
        "frontend/lib/mapLayerRegistry.ts",
        "frontend/e2e/ci/grid-base.spec.ts",
    ]
)

# UX picks 4 Nov 2026 (NOTICE-STACK, SEARCH-HINT-SPACING, OPENING-3D-FRAMING).
_UX_PICKS_4NOV_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/globals.css",
        "frontend/app/map-chrome.css",
        "frontend/components/ScotlandMap.tsx",
        "frontend/lib/pitchedFit.ts",
        "frontend/e2e/ci/ux-picks-4nov.spec.ts",
    ]
)

# DZ-HEATMAP PR-B: estimate-status fill + key on the dz2011 tileset.
_DZ_HEATMAP_B_FRONTEND_ALLOW = frozenset(
    [
        "frontend/lib/dzStatusLayer.ts",
        "frontend/components/DzStatusKey.tsx",
        "frontend/components/MapLayersDrawer.tsx",
        "frontend/components/ScotlandMap.tsx",
        "frontend/e2e/ci/dz-heatmap-b.spec.ts",
    ]
)

# M4 story-view framework (charter v2 M4): explainer rows on view presets.
_M4_STORY_VIEWS_FRONTEND_ALLOW = frozenset(
    [
        "frontend/lib/mapViews.ts",
        "frontend/components/MapLayersDrawer.tsx",
        "frontend/scripts/test-map-views.mjs",
        "frontend/e2e/ci/m4-story-views.spec.ts",
    ]
)

# M5 Who holds Scotland (charter v2 Q4): council-level community ownership view.
_M5_WHO_HOLDS_FRONTEND_ALLOW = frozenset(
    [
        "frontend/lib/mapViews.ts",
        "frontend/lib/mapLayerRegistry.ts",
        "frontend/lib/whoHolds.ts",
        "frontend/lib/idleLand.ts",
        "frontend/lib/landWorthCividis.mjs",
        "frontend/lib/mapActiveLegend.ts",
        "frontend/lib/mapDrawerLicenceDisplay.ts",
        "frontend/scripts/test-map-views.mjs",
        "frontend/scripts/test-map-layer-registry.mjs",
        "frontend/components/MapLayersDrawer.tsx",
        "frontend/components/ScotlandMap.tsx",
        "frontend/e2e/ci/m4-story-views.spec.ts",
        "frontend/e2e/ci/m5-who-holds.spec.ts",
        "frontend/e2e/ci/m2-idle-land.spec.ts",
        "frontend/e2e/ci/m6-carbon.spec.ts",
        "frontend/e2e/ci/views-1a.spec.ts",
        "frontend/e2e/ci/layers-card-1.spec.ts",
        "frontend/e2e/ci/layers-nav-1.spec.ts",
        "frontend/e2e/ci/_mapCardsHelpers.ts",
    ]
)

# E2E-FLAKE-1 — stabilize three flaky e2e tests.
_E2E_FLAKE_1_FRONTEND_ALLOW = frozenset(
    [
        "frontend/components/ScotlandMap.tsx",
        "frontend/e2e/ci/frontend-batch-4.spec.ts",
        "frontend/e2e/ci/ui-fix-1.spec.ts",
        "frontend/e2e/ci/basemap-switcher.spec.ts",
    ]
)

# LOOKUP-DEADLINES-1a — per-request lookup deadlines and the locked error line.
_LOOKUP_DEADLINES_1A_FRONTEND_ALLOW = frozenset(
    [
        "frontend/lib/api.ts",
        "frontend/lib/placeCard.ts",
        "frontend/components/ScotlandMap.tsx",
        "frontend/components/PlaceCard.tsx",
        "frontend/components/PlaceCardStub.tsx",
        "frontend/components/RetryState.tsx",
        "frontend/app/globals.css",
        "frontend/scripts/test-lookup-deadlines-1a.mjs",
        "frontend/e2e/ci/lookup-deadlines-1a.spec.ts",
        "frontend/package.json",
    ]
)

# UX-PICKS-11NOV-1 — map load-fail, layers status, story drawer, tap targets,
# search focus ring, MV-06 poll. Add-only allow-set.
_UX_PICKS_11NOV_1_FRONTEND_ALLOW = frozenset(
    [
        "frontend/components/ScotlandMap.tsx",
        "frontend/components/MapLayersDrawer.tsx",
        "frontend/lib/mapBasemap.ts",
        "frontend/app/map-chrome.css",
        "frontend/e2e/ci/map-vision-1a.spec.ts",
        "frontend/e2e/ci/ux-picks-11nov-1.spec.ts",
    ]
)

# SCHEDULE-DETECT-BASE-1 — --no-changes flag on the paths gate (bookkeeping only).
_SCHEDULE_DETECT_BASE_1_FRONTEND_ALLOW = frozenset(
    [
        "frontend/scripts/ci-paths-gate.mjs",
    ]
)

# UX-BATCH-2026-11-20 — site card, card footer, story bar, search hint,
# nav 44px. Add-only allow-set (bookkeeping; listed in the PR body).
_UX_BATCH_2026_11_20_FRONTEND_ALLOW = frozenset(
    [
        "frontend/components/ScotlandMap.tsx",
        "frontend/components/SiteCard.tsx",
        "frontend/lib/siteCard.ts",
        "frontend/app/globals.css",
        "frontend/app/map-chrome.css",
        "frontend/e2e/ci/ux-batch-2026-11-20.spec.ts",
    ]
)

# YET-WORDING-1 — banner, /methodology banner and three place-card strings
# (W&UX 20 Nov text) plus the exact-literal pins for those strings only.
# Add-only allow-set (bookkeeping; listed in the PR body).
_YET_WORDING_1_FRONTEND_ALLOW = frozenset(
    [
        "frontend/e2e/ci/_mapCardsHelpers.ts",
        "frontend/e2e/ci/frontend-batch-4.spec.ts",
        "frontend/e2e/ci/gbp-live-v1.spec.ts",
        "frontend/e2e/ci/gbp-live-v1b.spec.ts",
        "frontend/e2e/ci/gbp-live-v1c.spec.ts",
        "frontend/e2e/ci/map-cards-redesign-wording.spec.ts",
        "frontend/e2e/ci/research-banner-strip.spec.ts",
        "frontend/e2e/ci/site-nav-banner.spec.ts",
        "frontend/e2e/ci/squares-shell-search.spec.ts",
        "frontend/e2e/ci/ux10-1-place-card.spec.ts",
        "frontend/e2e/ci/wording-batch-1.spec.ts",
        "frontend/e2e/ci/yet-wording-1.spec.ts",
        "frontend/e2e/place-card.spec.ts",
        "frontend/lib/placeCard.ts",
        "frontend/lib/siteNav.ts",
        "frontend/scripts/test-gbp-live-v1.mjs",
        "frontend/scripts/test-methodology-nits.mjs",
        "frontend/scripts/test-site-rewrite-pr1.mjs",
        "frontend/scripts/test-site-rewrite-pr2.mjs",
        "frontend/scripts/test-site-watch-pr-c.mjs",
    ]
)


# UX-PICKS-2026-12-09 batch B — Data Zone legend cue, /why-land-value
# value-source section and title, plus the stale title pin and the e2e spec.
# Add-only allow-set (bookkeeping; PR body).
_UX_PICKS_2026_12_09_B_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/why-land-value/page.tsx",
        "frontend/components/MapLayersDrawer.tsx",
        "frontend/lib/mapColourRamps.ts",
        "frontend/lib/whyLandValueCopy.ts",
        "frontend/e2e/ci/why-land-value.spec.ts",
        "frontend/e2e/ci/ux-picks-2026-12-09-b.spec.ts",
    ]
)


# UX-PICKS-2026-12-02 batch B — not-found page, empty search submit line, plus
# its e2e spec and the named AGR-on pin. Add-only allow-set (bookkeeping; PR body).
_UX_PICKS_2026_12_02_B_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/globals.css",
        "frontend/app/not-found.tsx",
        "frontend/components/ScotlandMap.tsx",
        "frontend/lib/notFoundCopy.ts",
        "frontend/e2e/ci/lookup-deadlines-1a.spec.ts",
        "frontend/e2e/ci/ux-picks-2026-12-02-b.spec.ts",
    ]
)


# UX-BATCH-2026-11-30 — place pin recentre (peek) and desktop story bar,
# plus their e2e spec. Add-only allow-set (bookkeeping; listed in the PR body).
_UX_BATCH_2026_11_30_FRONTEND_ALLOW = frozenset(
    [
        "frontend/components/ScotlandMap.tsx",
        "frontend/app/map-chrome.css",
        "frontend/e2e/ci/ux-batch-2026-11-30.spec.ts",
    ]
)


# UX-PICKS-2026-12-02 batch A — place card Share/Close, DERIVED tag contrast,
# skip links, plus their e2e spec. Add-only allow-set (bookkeeping; PR body).
_UX_PICKS_2026_12_02_A_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/globals.css",
        "frontend/app/map-chrome.css",
        "frontend/components/MapCreditLine.tsx",
        "frontend/components/ScotlandMap.tsx",
        "frontend/components/SiteNav.tsx",
        "frontend/lib/siteNav.ts",
        "frontend/e2e/ci/ux-picks-2026-12-02-a.spec.ts",
    ]
)


# UX-PICKS-2026-12-09 batch A — skip-link ring, zoom focus ring, place card
# focus ring, Layers switch off outline, Modelled chip text, plus their e2e
# spec. Add-only allow-set (bookkeeping; PR body).
_UX_PICKS_2026_12_09_A_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/globals.css",
        "frontend/app/map-chrome.css",
        "frontend/e2e/ci/ux-picks-2026-12-09-a.spec.ts",
    ]
)


# UX-PICKS-2026-12-16 batch A: data zones population credit, desktop place
# card scroll, brand and Share names, arrow-free map links, plus the stale
# pins and the e2e spec. Add-only allow-set (bookkeeping; PR body).
_UX_PICKS_2026_12_16_A_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/globals.css",
        "frontend/app/map-chrome.css",
        "frontend/components/MapLayersDrawer.tsx",
        "frontend/components/SiteNav.tsx",
        "frontend/e2e/ci/card-clarity-31oct-1b.spec.ts",
        "frontend/e2e/ci/dz-hierarchy.spec.ts",
        "frontend/e2e/ci/layers-nav-1.spec.ts",
        "frontend/e2e/ci/logo-h2.spec.ts",
        "frontend/e2e/ci/logo-size-1.spec.ts",
        "frontend/e2e/ci/map-brand-1.spec.ts",
        "frontend/e2e/ci/ux-picks-2026-12-16-a.spec.ts",
        "frontend/e2e/ci/ux10-1-place-card.spec.ts",
        "frontend/lib/dzPopulationCredit.mjs",
        "frontend/lib/mapAttributionLine.ts",
        "frontend/lib/mapLayerRegistry.ts",
        "frontend/lib/placeCard.ts",
        "frontend/lib/siteNav.ts",
    ]
)


# UX-PICKS-2026-12-16 batch B: Layers switches in forced colours and the
# sea card phone corners, plus their e2e spec. Add-only allow-set
# (bookkeeping; PR body).
_UX_PICKS_2026_12_16_B_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/globals.css",
        "frontend/e2e/ci/ux-picks-2026-12-16-b.spec.ts",
    ]
)


# UX-PICKS-2026-12-23: three wording fixes (/why-land-value, /methodology,
# /about), the Retry button target height and the sea card action alignment,
# plus their e2e spec. Add-only allow-set (bookkeeping; PR body).
_UX_PICKS_2026_12_23_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/globals.css",
        "frontend/app/why-land-value/page.tsx",
        "frontend/components/MethodologyContent.tsx",
        "frontend/components/MissionContent.tsx",
        "frontend/e2e/ci/ux-picks-2026-12-23.spec.ts",
    ]
)


# UX-PICKS-2026-12-30 batch A: land click no longer shows "Out at sea" while
# loading or after a failed lookup, the Carbon and land colour explanation,
# and the inline postcode status under search, plus their e2e spec.
# Add-only allow-set (bookkeeping; PR body).
_UX_PICKS_2026_12_30_A_FRONTEND_ALLOW = frozenset(
    [
        "frontend/components/MapLayersDrawer.tsx",
        "frontend/components/PlaceCard.tsx",
        "frontend/components/PlaceCardStub.tsx",
        "frontend/components/ScotlandMap.tsx",
        "frontend/e2e/ci/m6-carbon.spec.ts",
        "frontend/e2e/ci/ux-picks-2026-12-30-a.spec.ts",
        "frontend/lib/mapViews.ts",
        "frontend/lib/placeCard.ts",
        "frontend/scripts/test-map-views.mjs",
    ]
)

# UX-PICKS-2026-12-30 batch B — VD-1230-1 tagline backing, VD-1230-2 notice
# column. Add-only allow-set (bookkeeping; listed in the PR body).
_UX_PICKS_2026_12_30_B_FRONTEND_ALLOW = frozenset(
    [
        "frontend/app/map-chrome.css",
        "frontend/e2e/ci/ux-picks-2026-12-30-b.spec.ts",
    ]
)


def test_p6_no_forbidden_frontend_or_shallow():
    changed = _files_changed_vs_main()
    for rel in changed:
        if rel.startswith("frontend/"):
            if rel not in (
                _ARCH2B_R3A_FRONTEND_ALLOW
                | _UX_PICKS_2026_12_09_B_FRONTEND_ALLOW
                | _UX_PICKS_2026_12_02_B_FRONTEND_ALLOW
                | _ARCH2B_R3B_FRONTEND_ALLOW
                | _SRC_B_FRONTEND_ALLOW
                | _SRC_C_FRONTEND_ALLOW
                | _SEA_EXTENT_2_FRONTEND_ALLOW
                | _ARCH5A_FRONTEND_ALLOW
                | _LAYERS_CARD_1_FRONTEND_ALLOW
                | _SRC_B_SETTLEMENTS_FRONTEND_ALLOW
                | _ARCH5B_FRONTEND_ALLOW
                | _ARCH5C_FRONTEND_ALLOW
                | _ARCH6_FRONTEND_ALLOW
                | _MAP_VISION_1A_FRONTEND_ALLOW
                | _MAP_VISION_1B_FRONTEND_ALLOW
                | _DEFAULT_3D_VIEW_FRONTEND_ALLOW
                | _UX_POLISH_28OCT_1_FRONTEND_ALLOW
                | _CARD_CLARITY_31OCT_1A_FRONTEND_ALLOW
                | _CARD_CLARITY_31OCT_1B_FRONTEND_ALLOW
                | _VIEWS_1A_FRONTEND_ALLOW
                | _VIEWS_1A_II_FRONTEND_ALLOW
                | _UX_PICKS_4NOV_FRONTEND_ALLOW
                | _DZ_HEATMAP_B_FRONTEND_ALLOW
                | _M4_STORY_VIEWS_FRONTEND_ALLOW
                | _M5_WHO_HOLDS_FRONTEND_ALLOW
                | _E2E_FLAKE_1_FRONTEND_ALLOW
                | _LOOKUP_DEADLINES_1A_FRONTEND_ALLOW
                | _UX_PICKS_11NOV_1_FRONTEND_ALLOW
                | _SCHEDULE_DETECT_BASE_1_FRONTEND_ALLOW
                | _UX_BATCH_2026_11_20_FRONTEND_ALLOW
                | _YET_WORDING_1_FRONTEND_ALLOW
                | _UX_BATCH_2026_11_30_FRONTEND_ALLOW
                | _UX_PICKS_2026_12_02_A_FRONTEND_ALLOW
                | _UX_PICKS_2026_12_09_A_FRONTEND_ALLOW
                | _UX_PICKS_2026_12_16_A_FRONTEND_ALLOW
                | _UX_PICKS_2026_12_16_B_FRONTEND_ALLOW
                | _UX_PICKS_2026_12_23_FRONTEND_ALLOW
                | _UX_PICKS_2026_12_30_A_FRONTEND_ALLOW
                | _UX_PICKS_2026_12_30_B_FRONTEND_ALLOW
            ):
                pytest.fail(f"P6: frontend file changed: {rel}")
            continue
        if rel in {"AGENTS.md", "backend/main.py"}:
            pytest.fail(f"P6: forbidden file changed: {rel}")
        if rel == "backend/api/main.py":
            _assert_main_py_only_arch2a_tiles_registration()


def test_p7_no_pound_in_changed_files():
    """Fail if this PR *introduces* a pound glyph (pre-existing main lines OK)."""
    pound = "\u00a3"  # do not embed the glyph in this file (P7 self-scan)
    probe = subprocess.run(
        ["git", "rev-parse", "--verify", "origin/main"],
        cwd=REPO,
        capture_output=True,
        text=True,
    )
    if probe.returncode != 0:
        pytest.fail("P6: origin/main not available (shallow checkout)")
    diff = subprocess.check_output(
        ["git", "diff", "-U0", "origin/main...HEAD"],
        cwd=REPO,
        text=True,
    )
    # Also include unstaged/untracked additions for local pre-commit runs.
    diff += subprocess.check_output(
        ["git", "diff", "-U0", "HEAD"],
        cwd=REPO,
        text=True,
    )
    for line in diff.splitlines():
        if line.startswith("+") and not line.startswith("+++") and pound in line:
            pytest.fail(f"P7: {pound} in changed file")


def test_p8_workflow_does_not_fetch_wfs():
    workflow = REPO / ".github" / "workflows" / "ci.yml"
    text = workflow.read_text(encoding="utf-8")
    if _WFS_FETCH.search(text):
        pytest.fail("P8: workflow fetches WFS")
    if "NMPI_WFS_TOKEN" in text:
        pytest.fail("P8: workflow fetches WFS")


def test_p9_no_blanket_except():
    """P9 watches ARCH-1 pipeline modules; context_tiles only when this PR edits it."""
    watched = [
        BACKEND / "etl" / "run_layer.py",
        BACKEND / "etl" / "build_scotland_extent.py",
        BACKEND / "layers" / "registry" / "loader.py",
        # ARCH-2a P-T4 additions
        BACKEND / "tiles" / "build.py",
        BACKEND / "tiles" / "storage.py",
        BACKEND / "tiles" / "measure.py",
        BACKEND / "tiles" / "profiles.py",
        BACKEND / "etl" / "adapters" / "postgis_table.py",
        BACKEND / "api" / "tiles_routes.py",
        # SRC-A P9 add-only
        BACKEND / "etl" / "extent_sources.py",
        BACKEND / "etl" / "extent_geom.py",
        # ARCH-6 P9
        BACKEND / "etl" / "refresh_registry.py",
        # M1 P9
        BACKEND / "layers" / "registry" / "admission.py",
        # ARCH-4a P9
        BACKEND / "etl" / "load_unit_hierarchy.py",
        BACKEND / "layers" / "parked_check.py",
        BACKEND / "georgist" / "v14_check4_route.py",
        # PLANNING-PUBLISH-1 P9 add-only
        BACKEND / "layers" / "registry" / "publish.py",
    ]
    changed = set(_files_changed_vs_main())
    ctx = BACKEND / "spatial" / "context_tiles.py"
    if "backend/spatial/context_tiles.py" in changed and ctx.is_file():
        watched.append(ctx)

    for path in watched:
        if not path.is_file():
            continue
        lines = path.read_text(encoding="utf-8").splitlines()
        if path.name == "context_tiles.py":
            # Only the fetch_context_geojson body is in scope (ARCH-1 §6 P9).
            start = next(
                (i for i, ln in enumerate(lines) if ln.startswith("def fetch_context_geojson")),
                None,
            )
            if start is None:
                continue
            end = start + 1
            while end < len(lines) and not (
                lines[end].startswith("def ") and end > start
            ):
                end += 1
            scan = list(enumerate(lines[start:end], start=start + 1))
        else:
            scan = list(enumerate(lines, start=1))
        for i, line in scan:
            if _BLANKET_EXCEPT.search(line):
                rel = path.relative_to(REPO).as_posix()
                pytest.fail(f"P9: blanket except in {rel}:{i}")


def test_p10_token_env_is_name_only():
    registry = BACKEND / "layers" / "registry"
    for path in sorted(registry.glob("*.yaml")):
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
        token_env = (data.get("source") or {}).get("token_env")
        if token_env is None:
            continue
        if not re.fullmatch(r"[A-Z_]+", str(token_env)):
            pytest.fail(f"P10: token value in registry {path.stem}")
    workflow = (REPO / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    if re.search(r"NMPI_WFS_TOKEN\s*:", workflow):
        pytest.fail("P10: token value in registry workflow")


def test_k2_catalog_credits():
    assert "Open Government Licence v3.0" in SCOTLAND_EXTENT_MARINE_CREDIT
    assert SCOTLAND_EXTENT_MARINE_CREDIT == (
        "Contains public sector information, licensed under the Open Government "
        "Licence v3.0, from UK Hydrographic Office."
    )
    assert SCOTLAND_EXTENT_LAND_CREDIT == (
        "Contains OS data © Crown copyright and database right 2026."
    )
    assert "Crown copyright" in SCOTLAND_EXTENT_LAND_CREDIT
