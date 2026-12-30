"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import ConfidenceTag from "@/components/ConfidenceTag";
import MapRangeLegend from "@/components/MapRangeLegend";
import RetryState from "@/components/RetryState";
import DzStatusKey from "@/components/DzStatusKey";
import { DZ_STATUS_KEY_TITLE, DZ_STATUS_LAYER_ID } from "@/lib/dzStatusLayer";
import {
  buildInlineLegendFromRegistry,
  getMapLayer,
  manifestLegendsForDrawerLayer,
  MAP_LAYER_GROUP_NOTES,
  TENURE_LABEL,
  type InlineLegendView,
  type MapLayerGroupKey,
  type MapLayerLegendClass,
} from "@/lib/mapLayerRegistry";
import {
  mapDrawerLayersByGroup,
  type MapDrawerLayer,
} from "@/lib/mapLayerGroups";
import { popDensityLegendProps } from "@/lib/popDensityLegend";
import { DATA_ZONE_LEGEND_CUE } from "@/lib/mapColourRamps";
import { PLACE_CARD_TRY_AGAIN_LABEL } from "@/lib/placeCard";
import {
  LAYERS_FAIL_COPY,
  LAYERS_LOADING_COPY,
} from "@/lib/mapBasemap";
import { getApiBaseUrl } from "@/lib/api";
import {
  fetchWhoHolds,
  formatWhoHoldsHectares,
  WHO_HOLDS_COL_ASSETS,
  WHO_HOLDS_COL_COUNCIL,
  WHO_HOLDS_COL_HECTARES,
  WHO_HOLDS_TABLE_HEADING,
  type WhoHoldsPayload,
} from "@/lib/whoHolds";
import {
  fetchIdleLand,
  formatIdleLandHectares,
  IDLE_LAND_COL_COUNCIL,
  IDLE_LAND_COL_HECTARES,
  IDLE_LAND_COL_SITES,
  IDLE_LAND_TABLE_HEADING,
  type IdleLandPayload,
} from "@/lib/idleLand";
import {
  ALL_LAYERS_HEADING,
  availableViews,
  CARBON_LAND_COLOURS_LINE,
  CARBON_LAND_POPULATION_CREDIT,
  VIEW_CLOSE_LABEL,
  VIEW_DOES_NOT_SHOW_PREFIX,
  VIEW_ESTIMATE_BADGE,
  VIEW_SHARE_COPIED_LABEL,
  VIEW_SHARE_LABEL,
  viewHref,
  viewExplainerRows,
  viewIsEstimate,
  viewLayerIds,
  VIEWS_HEADING,
  VIEWS_INTRO,
  type MapViewPreset,
} from "@/lib/mapViews";

const LAND_HEADER = "LAND";
const LAND_SUBTITLE = "Everything nature provides and no one made";
const PLACES_HEADER = "PLACES AND BOUNDARIES";

/** Display-only Limits group — registry `group` keys stay unchanged. */
export const LIMITS_ON_USE_LAYER_IDS = [
  "flood",
  "contaminated_land",
  "designations",
  "crofting",
] as const;

export const LIMITS_ON_USE_LABEL = "Limits on use";

export const LIMITS_ON_USE_NOTE =
  "These can limit what land is used for. They add no value and are not a rent.";

const LIMITS_ON_USE_ID_SET: ReadonlySet<string> = new Set(
  LIMITS_ON_USE_LAYER_IDS,
);

type LandSubgroupKey = "land" | "tenure" | "resources" | "nature";

type DrawerGroupKey = MapLayerGroupKey | "limits";

const LAND_SUBGROUP_LABEL: Record<LandSubgroupKey, string> = {
  land: "Sites",
  tenure: TENURE_LABEL,
  resources: "Natural resources",
  nature: "Nature",
};

const LAND_SUBGROUP_ORDER: readonly LandSubgroupKey[] = [
  "land",
  "tenure",
  "resources",
  "nature",
];

export type MapLayerToggleState = Record<string, boolean>;

export type MapLayersDrawerProps = {
  enabled?: MapLayerToggleState;
  onEnabledChange?: (next: MapLayerToggleState) => void;
  /**
   * Layer ids to omit from the panel (tiles unavailable / not ingested).
   * Unavailable layers are not listed at all (roadmap handles deferred layers).
   */
  unavailableIds?: ReadonlySet<string> | ReadonlyArray<string>;
  /**
   * Improvement Service extracts present in the tile manifest.
   * Null or omitted hides those rows (skip when the extract is absent).
   */
  spatialHubPresent?: Record<string, boolean> | null;
  /** True when sepa_flood_dz has rows. The flood switch stays hidden until then. */
  floodDzLoaded?: boolean;
  floodKind?: "river" | "coastal" | "surface";
  onFloodKindChange?: (kind: "river" | "coastal" | "surface") => void;
  /** Current map zoom for inline legend zoom gates. */
  mapZoom?: number;
  /**
   * People/km² fill ready (councils on, AGR off, context loaded).
   * When true, show the NRS key row under Council areas (SW-086).
   */
  popDensityKeyVisible?: boolean;
  /** Close control — parent owns open state (opening must not change layers). */
  onClose?: () => void;
  className?: string;
  title?: string;
  /**
   * SRC-C C3 — per drawer-layer-id as-of date strings (e.g. "1 Oct 2026"),
   * already parsed from the tile manifest version.
   */
  tileAsOf?: Record<string, string>;
  /**
   * ARCH-5a — tileset id → legend classes from the tile manifest.
   */
  tileLegends?: Readonly<
    Record<string, readonly { label: string; color: string }[]>
  >;
  /** PLANNING-PUBLISH-1 PR-B — tileset id → manifest vintage line. */
  tileVintage?: Readonly<Record<string, string>>;
  /** VIEWS-1a — active story view slug, or null. */
  activeViewId?: string | null;
  /** VIEWS-1a — pick a view (sets its layers) or null to clear it. */
  onSelectView?: (id: string | null) => void;
  /**
   * DZ-HEATMAP PR-B — estimate-status switch. Null/omitted hides the row
   * (dz2011 tiles not built). showKey only for a validated payload.
   */
  dzStatus?: { on: boolean; onToggle: () => void; showKey: boolean } | null;
  /**
   * LAYERS-EMPTY-STATE-1. Omitted means ready, so /layers-panel previews
   * stay unchanged.
   */
  layersStatus?: "loading" | "failed" | "ready";
  /** Remount the map (and re-fetch the manifest) from the drawer Try again. */
  onRetryLayers?: () => void;
};

function asUnavailableSet(
  unavailableIds?: ReadonlySet<string> | ReadonlyArray<string>,
): Set<string> {
  if (!unavailableIds) return new Set();
  if (unavailableIds instanceof Set) return unavailableIds;
  return new Set(unavailableIds);
}

function chipLabel(
  tag: MapDrawerLayer["tag"],
): "Market" | "Modelled" | "Estimate" | null {
  if (tag === "market") return "Market";
  if (tag === "proxy") return "Modelled";
  if (tag === "shadow") return "Estimate";
  return null;
}

function initialOpenGroups(
  groups: ReadonlyArray<{
    key: DrawerGroupKey;
    layers: ReadonlyArray<{ id: string }>;
  }>,
  enabled: MapLayerToggleState,
): Set<DrawerGroupKey> {
  const open = new Set<DrawerGroupKey>();
  for (const { key, layers } of groups) {
    if (layers.some((layer) => Boolean(enabled[layer.id]))) {
      open.add(key);
    }
  }
  return open;
}

function layersForLandSubgroup(
  groups: ReadonlyArray<{
    key: MapLayerGroupKey;
    layers: ReadonlyArray<MapDrawerLayer>;
  }>,
  key: LandSubgroupKey,
): MapDrawerLayer[] {
  const group = groups.find((entry) => entry.key === key);
  return (group?.layers ?? []).filter(
    (layer) => !LIMITS_ON_USE_ID_SET.has(layer.id),
  );
}

function limitsOnUseLayers(
  groups: ReadonlyArray<{
    key: MapLayerGroupKey;
    layers: ReadonlyArray<MapDrawerLayer>;
  }>,
): MapDrawerLayer[] {
  const byId = new Map<string, MapDrawerLayer>();
  for (const { layers } of groups) {
    for (const layer of layers) {
      if (LIMITS_ON_USE_ID_SET.has(layer.id)) byId.set(layer.id, layer);
    }
  }
  return LIMITS_ON_USE_LAYER_IDS.map((id) => byId.get(id)).filter(
    (layer): layer is MapDrawerLayer => Boolean(layer),
  );
}

/**
 * Map layers drawer — themed accordion groups with inline legends.
 * Opening the panel never changes layer toggle state.
 */
export default function MapLayersDrawer({
  enabled = {},
  onEnabledChange,
  unavailableIds,
  spatialHubPresent = null,
  floodDzLoaded = false,
  floodKind = "river",
  onFloodKindChange,
  mapZoom,
  popDensityKeyVisible = false,
  onClose,
  className,
  title = "Map layers",
  tileAsOf,
  tileVintage,
  tileLegends,
  activeViewId = null,
  onSelectView,
  dzStatus = null,
  layersStatus = "ready",
  onRetryLayers,
}: MapLayersDrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const retryLayers = () => {
    const retryButton = document.querySelector(
      '[data-testid="layers-try-again"]',
    );
    if (
      retryButton instanceof HTMLElement &&
      document.activeElement === retryButton
    ) {
      panelRef.current?.focus({ preventScroll: true });
    }
    onRetryLayers?.();
  };
  const unavailable = asUnavailableSet(unavailableIds);
  const views = availableViews(unavailable);
  const activeView = views.find((v) => v.id === activeViewId) ?? null;
  const groups = mapDrawerLayersByGroup({
    spatialHubPresent,
    floodLoaded: floodDzLoaded,
  }).map(({ key, layers }) => ({
      key,
      layers: layers.filter((layer) => !unavailable.has(layer.id)),
    }),
  );

  const limitsLayers = limitsOnUseLayers(groups);
  const landSubgroups = LAND_SUBGROUP_ORDER.map((key) => ({
    key,
    layers: layersForLandSubgroup(groups, key),
  })).filter((entry) => entry.layers.length > 0);

  const drawerGroupsForOpen: ReadonlyArray<{
    key: DrawerGroupKey;
    layers: ReadonlyArray<{ id: string }>;
  }> = [
    ...landSubgroups,
    ...(limitsLayers.length > 0
      ? [{ key: "limits" as const, layers: limitsLayers }]
      : []),
    {
      key: "places",
      layers: groups.find((entry) => entry.key === "places")?.layers ?? [],
    },
  ];

  const [openGroups, setOpenGroups] = useState<Set<DrawerGroupKey>>(() =>
    initialOpenGroups(drawerGroupsForOpen, enabled),
  );

  // Stable serialization — groups is rebuilt each render; only reopen when an
  // enabled layer appears (GBP-LIVE / default boot). §3.4: group with an
  // active layer starts open.
  const enabledGroupKeys = drawerGroupsForOpen
    .filter(({ layers }) => layers.some((layer) => Boolean(enabled[layer.id])))
    .map(({ key }) => key)
    .join(",");

  useEffect(() => {
    if (!enabledGroupKeys) return;
    const keys = enabledGroupKeys.split(",") as DrawerGroupKey[];
    setOpenGroups((prev) => {
      const next = new Set(prev);
      let changed = false;
      for (const key of keys) {
        if (!next.has(key)) {
          next.add(key);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [enabledGroupKeys]);

  const placesLayers =
    groups.find((entry) => entry.key === "places")?.layers ?? [];

  const setEnabled = (id: string, on: boolean) => {
    onEnabledChange?.({ ...enabled, [id]: on });
  };

  const toggleGroup = (key: DrawerGroupKey) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div
      ref={panelRef}
      className={["map-layers-drawer", "layers-panel", className]
        .filter(Boolean)
        .join(" ")}
      data-testid="layers-panel"
      data-drawer="map-layers"
      role="region"
      aria-label={title}
      tabIndex={-1}
    >
      <div className="layers-panel-header">
        <p className="hud-tools-title">{title}</p>
        {onClose ? (
          <button
            type="button"
            className="layers-panel-close"
            aria-label="Close map layers"
            data-testid="layers-panel-close"
            onClick={onClose}
          >
            ×
          </button>
        ) : null}
      </div>

      {layersStatus === "loading" ? (
        <p
          className="layers-status-line"
          role="status"
          aria-live="polite"
          data-testid="layers-status-loading"
        >
          {LAYERS_LOADING_COPY}
        </p>
      ) : null}
      {layersStatus === "failed" ? (
        <RetryState
          testIdPrefix="layers"
          message={LAYERS_FAIL_COPY}
          retryLabel={PLACE_CARD_TRY_AGAIN_LABEL}
          onRetry={retryLayers}
          buttonTestId="layers-try-again"
        />
      ) : null}

      {views.length > 0 ? (
        <section className="map-views" data-testid="map-views" aria-label={VIEWS_HEADING}>
          <p className="layers-nav-header" data-testid="map-views-heading">
            {VIEWS_HEADING}
          </p>
          <p className="layer-meta" data-testid="map-views-intro">
            {VIEWS_INTRO}
          </p>
          <ul className="map-views-list">
            {views.map((view) => (
              <li key={view.id}>
                <button
                  type="button"
                  className="map-view-button"
                  data-testid={`map-view-${view.id}`}
                  aria-pressed={activeView?.id === view.id}
                  onClick={() => onSelectView?.(view.id)}
                >
                  {view.title}
                </button>
              </li>
            ))}
          </ul>
          {activeView ? (
            <ViewDetail
              view={activeView}
              onClear={() => onSelectView?.(null)}
            />
          ) : null}
        </section>
      ) : null}

      <p
        className="layers-nav-header"
        data-testid="layers-all-heading"
      >
        {ALL_LAYERS_HEADING}
      </p>

      <p className="layer-meta" data-testid="map-layers-labels-link">
        <a href="/methodology#glossary-tags">What the labels mean</a>
      </p>

      <section data-testid="layers-nav-land">
        <p className="layers-nav-header" data-testid="layers-nav-header">
          {LAND_HEADER}
        </p>
        <p className="layers-nav-subtitle" data-testid="layers-nav-land-subtitle">
          {LAND_SUBTITLE}
        </p>
        {landSubgroups.map(({ key, layers }) => (
          <LayersAccordion
            key={key}
            groupKey={key}
            label={LAND_SUBGROUP_LABEL[key]}
            subgroup
            expanded={openGroups.has(key)}
            onToggle={() => toggleGroup(key)}
            note={MAP_LAYER_GROUP_NOTES[key]}
          >
            {layers.map((layer) => (
              <DrawerLayerRow
                key={layer.id}
                layer={layer}
                on={Boolean(enabled[layer.id])}
                mapZoom={mapZoom}
                floodKind={floodKind}
                onFloodKindChange={onFloodKindChange}
                onToggle={() => setEnabled(layer.id, !enabled[layer.id])}
                asOfDate={tileAsOf?.[layer.id]}
                vintage={tileVintage?.[layer.id]}
                manifestClasses={manifestLegendsForDrawerLayer(
                  layer.id,
                  tileLegends,
                )}
              />
            ))}
          </LayersAccordion>
        ))}
        {limitsLayers.length > 0 ? (
          <LayersAccordion
            groupKey="limits"
            label={LIMITS_ON_USE_LABEL}
            subgroup
            expanded={openGroups.has("limits")}
            onToggle={() => toggleGroup("limits")}
            note={LIMITS_ON_USE_NOTE}
          >
            {limitsLayers.map((layer) => (
              <DrawerLayerRow
                key={layer.id}
                layer={layer}
                on={Boolean(enabled[layer.id])}
                mapZoom={mapZoom}
                floodKind={floodKind}
                onFloodKindChange={onFloodKindChange}
                onToggle={() => setEnabled(layer.id, !enabled[layer.id])}
                asOfDate={tileAsOf?.[layer.id]}
                vintage={tileVintage?.[layer.id]}
                manifestClasses={manifestLegendsForDrawerLayer(
                  layer.id,
                  tileLegends,
                )}
              />
            ))}
          </LayersAccordion>
        ) : null}
      </section>

      <section data-testid="layers-nav-places">
        <LayersAccordion
          groupKey="places"
          label={PLACES_HEADER}
          header
          expanded={openGroups.has("places")}
          onToggle={() => toggleGroup("places")}
          note={MAP_LAYER_GROUP_NOTES.places}
        >
          {placesLayers.map((layer) => {
            const densityKey =
              layer.id === "councils" && popDensityKeyVisible
                ? popDensityLegendProps()
                : null;
            return (
              <Fragment key={layer.id}>
                <DrawerLayerRow
                  layer={layer}
                  on={Boolean(enabled[layer.id])}
                  mapZoom={mapZoom}
                  onToggle={() => setEnabled(layer.id, !enabled[layer.id])}
                  asOfDate={tileAsOf?.[layer.id]}
                  manifestClasses={manifestLegendsForDrawerLayer(
                    layer.id,
                    tileLegends,
                  )}
                />
                {densityKey ? (
                  <li
                    className="layers-panel-row"
                    data-testid="map-layer-pop-density-key"
                  >
                    <MapRangeLegend
                      title={densityKey.title}
                      ranges={densityKey.ranges}
                      showNoData={densityKey.showNoData}
                      mode={densityKey.mode}
                      layerId={densityKey.layerId}
                      source={densityKey.source}
                    />
                  </li>
                ) : null}
              </Fragment>
            );
          })}
          {dzStatus ? (
            <li
              className="layers-panel-row"
              data-testid={`map-layer-${DZ_STATUS_LAYER_ID}`}
            >
              <button
                type="button"
                role="switch"
                className="layers-panel-switch"
                data-testid={`layer-toggle-${DZ_STATUS_LAYER_ID}`}
                aria-checked={dzStatus.on}
                aria-label={DZ_STATUS_KEY_TITLE}
                onClick={dzStatus.onToggle}
              >
                <span className="layers-panel-switch-label">
                  {DZ_STATUS_KEY_TITLE}
                </span>
                <span
                  className={
                    dzStatus.on
                      ? "layers-panel-switch-track on"
                      : "layers-panel-switch-track"
                  }
                  aria-hidden="true"
                />
              </button>
            </li>
          ) : null}
          {dzStatus?.showKey ? <DzStatusKey /> : null}
        </LayersAccordion>
      </section>

      <div className="layers-panel-footer">
        <p className="layer-meta" data-testid="map-layers-roadmap-link">
          <a href="/roadmap#map-layers">{"What's coming next"}</a>
        </p>
        <p className="layer-meta" data-testid="map-layers-sources-licences">
          <a href="/data#licences">Sources and licences</a>
        </p>
      </div>
    </div>
  );
}



function IdleLandTable() {
  const [payload, setPayload] = useState<IdleLandPayload | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    void fetchIdleLand(getApiBaseUrl(), ac.signal).then(setPayload);
    return () => ac.abort();
  }, []);
  if (!payload) return null;
  return (
    <section
      data-testid="map-view-idle-land-table"
      aria-label={IDLE_LAND_TABLE_HEADING}
    >
      <p className="layers-nav-header">{IDLE_LAND_TABLE_HEADING}</p>
      <table className="map-view-idle-land">
        <thead>
          <tr>
            <th>{IDLE_LAND_COL_COUNCIL}</th>
            <th>{IDLE_LAND_COL_SITES}</th>
            <th>{IDLE_LAND_COL_HECTARES}</th>
          </tr>
        </thead>
        <tbody>
          {payload.councils.map((row) => (
            <tr key={row.code}>
              <td>{row.name}</td>
              <td>{row.site_count}</td>
              <td>{formatIdleLandHectares(row.area_ha)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function WhoHoldsTable() {
  const [payload, setPayload] = useState<WhoHoldsPayload | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    void fetchWhoHolds(getApiBaseUrl(), ac.signal).then(setPayload);
    return () => ac.abort();
  }, []);
  if (!payload) return null;
  return (
    <section
      data-testid="map-view-who-holds-table"
      aria-label={WHO_HOLDS_TABLE_HEADING}
    >
      <p className="layers-nav-header">{WHO_HOLDS_TABLE_HEADING}</p>
      <table className="map-view-who-holds">
        <thead>
          <tr>
            <th>{WHO_HOLDS_COL_COUNCIL}</th>
            <th>{WHO_HOLDS_COL_ASSETS}</th>
            <th>{WHO_HOLDS_COL_HECTARES}</th>
          </tr>
        </thead>
        <tbody>
          {payload.councils.map((row) => (
            <tr key={row.code}>
              <td>{row.name}</td>
              <td>{row.asset_count}</td>
              <td>{formatWhoHoldsHectares(row.area_ha)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function ViewDetail({
  view,
  onClear,
}: {
  view: MapViewPreset;
  onClear: () => void;
}) {
  // Same pattern as the place card Share button: "Copied" for 2 s.
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timerRef.current != null) clearTimeout(timerRef.current);
    },
    [],
  );
  const onShare = () => {
    const url = `${window.location.origin}${viewHref(view)}`;
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      if (timerRef.current != null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 2000);
    });
  };
  return (
    <div className="map-view-detail" data-testid="map-view-detail" data-view={view.id}>
      {viewIsEstimate(view) ? (
        <p className="map-view-badge" data-testid="map-view-estimate">
          {VIEW_ESTIMATE_BADGE}
        </p>
      ) : null}
      <p className="map-view-finding" data-testid="map-view-finding">
        {view.finding}
      </p>
      {view.id === "carbon-and-land" ? (
        <>
          <p className="map-view-finding" data-testid="map-view-carbon-colours">
            {CARBON_LAND_COLOURS_LINE}
          </p>
          <p className="layer-meta" data-testid="map-view-carbon-population-credit">
            {CARBON_LAND_POPULATION_CREDIT}
          </p>
        </>
      ) : null}
      {viewExplainerRows(view).map((row) => {
        if (row.kind === "question") {
          return (
            <p key="question" className="layer-meta" data-testid="map-view-question">
              {row.text}
            </p>
          );
        }
        if (row.kind === "takeaway") {
          return (
            <section key="takeaway" data-testid="map-view-takeaway" aria-label={row.heading}>
              <p className="layers-nav-header">{row.heading}</p>
              <p className="map-view-finding">{row.text}</p>
            </section>
          );
        }
        return (
          <section key="gaps" data-testid="map-view-gaps" aria-label={row.heading}>
            <p className="layers-nav-header">{row.heading}</p>
            <ul className="map-view-gaps-list">
              {row.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        );
      })}
      {view.id === "who-holds-scotland" ? <WhoHoldsTable /> : null}
      {view.id === "idle-land" ? <IdleLandTable /> : null}
      <div data-testid="map-view-key">
        {viewLayerIds(view).map((id) => {
          const entry = getMapLayer(id);
          if (!entry) return null;
          return (
            <ul
              key={id}
              className="layer-legend"
              aria-label={`${entry.label} key`}
              data-testid={`map-view-key-${id}`}
            >
              {entry.classes.map((row) => (
                <li key={`${id}-${row.label}-${row.color}`}>
                  <span
                    className={
                      row.striped
                        ? "layer-legend-swatch striped"
                        : "layer-legend-swatch"
                    }
                    style={{ backgroundColor: row.color }}
                  />
                  <span>{row.label}</span>
                </li>
              ))}
            </ul>
          );
        })}
      </div>
      <p className="layer-meta" data-testid="map-view-source">
        {view.sourceLine}
      </p>
      <p className="layer-meta" data-testid="map-view-does-not-show">
        {VIEW_DOES_NOT_SHOW_PREFIX}
        {view.doesNotShow}
      </p>
      <button
        type="button"
        className="map-view-action"
        data-testid="map-view-share"
        data-href={viewHref(view)}
        onClick={onShare}
      >
        {copied ? VIEW_SHARE_COPIED_LABEL : VIEW_SHARE_LABEL}
      </button>
      <button
        type="button"
        className="map-view-action"
        data-testid="map-view-close"
        onClick={onClear}
      >
        {VIEW_CLOSE_LABEL}
      </button>
    </div>
  );
}

function LayersAccordion({
  groupKey,
  label,
  expanded,
  onToggle,
  subgroup,
  header,
  note,
  children,
}: {
  groupKey: DrawerGroupKey;
  label: string;
  expanded: boolean;
  onToggle: () => void;
  subgroup?: boolean;
  header?: boolean;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section
      className="layers-panel-group"
      aria-label={label}
      data-testid={`layers-group-${groupKey}`}
    >
      <button
        type="button"
        className="layers-panel-accordion"
        aria-expanded={expanded}
        data-testid={`layers-group-toggle-${groupKey}`}
        onClick={onToggle}
      >
        <span
          className={
            header
              ? "layer-select-label layers-nav-header"
              : "layers-nav-subgroup"
          }
          data-testid={
            header ? "layers-nav-header" : subgroup ? "layers-nav-subgroup" : undefined
          }
        >
          {label}
        </span>
        <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
      </button>
      {note ? (
        <p
          className="layer-meta layers-nav-note"
          data-testid={
            groupKey === "nature"
              ? "layers-nature-note"
              : `layers-group-note-${groupKey}`
          }
        >
          {note}
        </p>
      ) : null}
      {expanded ? <ul className="layers-panel-list">{children}</ul> : null}
    </section>
  );
}

const FLOOD_KINDS = [
  { id: "river", label: "River" },
  { id: "coastal", label: "Coastal" },
  { id: "surface", label: "Surface water" },
] as const;

function DrawerLayerRow({
  layer,
  on,
  onToggle,
  mapZoom,
  floodKind,
  onFloodKindChange,
  asOfDate,
  vintage,
  manifestClasses,
}: {
  layer: MapDrawerLayer;
  on: boolean;
  onToggle: () => void;
  mapZoom?: number;
  floodKind?: "river" | "coastal" | "surface";
  onFloodKindChange?: (kind: "river" | "coastal" | "surface") => void;
  asOfDate?: string;
  vintage?: string;
  manifestClasses?: readonly MapLayerLegendClass[] | null;
}) {
  const registry = getMapLayer(layer.id);
  const shownAsOf = registry?.extractAsOf ?? asOfDate;
  const legend: InlineLegendView | null =
    on && registry
      ? buildInlineLegendFromRegistry(registry, { mapZoom, manifestClasses })
      : null;
  const badge = legend ? chipLabel(legend.chip) : null;

  return (
    <li
      className="layers-panel-row"
      data-testid={`map-layer-${layer.id}`}
      data-coming-soon="false"
      data-minzoom={registry?.minzoom ?? layer.minzoom}
      data-maxzoom={registry?.maxzoom ?? layer.maxzoom}
      data-zoom-out-above={
        registry?.zoomOutAbove != null ? String(registry.zoomOutAbove) : ""
      }
      data-paint-layers={(registry?.paintLayerIds ?? []).join(" ")}
    >
      <button
        type="button"
        role="switch"
        className="layers-panel-switch"
        data-testid={`layer-toggle-${layer.id}`}
        aria-checked={on}
        aria-label={layer.label}
        aria-describedby={
          layer.subline ? `layer-desc-${layer.id}` : undefined
        }
        onClick={onToggle}
      >
        <span className="layers-panel-switch-label">{layer.label}</span>
        <span
          className={
            on ? "layers-panel-switch-track on" : "layers-panel-switch-track"
          }
          aria-hidden="true"
        />
      </button>
      {layer.id === "flood" && onFloodKindChange ? (
        <div
          className="flood-kind"
          role="radiogroup"
          aria-label="Flood source"
          data-testid="flood-kind"
        >
          {FLOOD_KINDS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              className="flood-kind-option"
              aria-checked={floodKind === item.id}
              data-testid={`flood-kind-${item.id}`}
              onClick={() => onFloodKindChange(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      {layer.subline ? (
        <p
          id={`layer-desc-${layer.id}`}
          className="layer-meta"
          data-testid={`layer-desc-${layer.id}`}
        >
          {layer.subline}
        </p>
      ) : null}

      {legend ? (
        <div
          className="layers-inline-legend"
          data-testid={`layer-inline-legend-${layer.id}`}
        >
          {badge ? (
            <div className="layers-inline-legend-chip">
              <ConfidenceTag kind={legend.chip!} />
            </div>
          ) : null}
          {legend.nonCommercial ? (
            <p
              className="layer-meta"
              data-testid={`layer-non-commercial-${layer.id}`}
            >
              Non-commercial
            </p>
          ) : null}
          {legend.zoomGated ? (
            <p
              className="layer-meta"
              data-testid={`layer-zoom-gate-${layer.id}`}
              aria-live="polite"
            >
              {legend.zoomHint}
            </p>
          ) : legend.zoomOut && legend.zoomOutHint ? (
            <p
              className="layer-meta"
              data-testid={`layer-zoom-gate-${layer.id}`}
              aria-live="polite"
            >
              {legend.zoomOutHint}
            </p>
          ) : null}
          {/* DATA-ZONE-CUE-1: the Data Zone layer's own legend, only while it is drawn. */}
          {layer.id === "data_zones" && !legend.zoomGated && !legend.zoomOut ? (
            <p className="layer-meta" data-testid="data-zone-legend-cue">
              {DATA_ZONE_LEGEND_CUE}
            </p>
          ) : null}
          {/* Class key stays visible while zoom-gated so toggles still show Vacant/Derelict etc. */}
          {legend.rampScale ? (
            <p className="layers-inline-legend-scale">{legend.rampScale}</p>
          ) : null}
          <ul className="layer-legend" aria-label={`${layer.label} key`}>
            {legend.classes.map((row) => (
              <li key={`${layer.id}-${row.label}-${row.color}`}>
                <span
                  className={
                    row.striped
                      ? "layer-legend-swatch striped"
                      : "layer-legend-swatch"
                  }
                  style={{ backgroundColor: row.color }}
                />
                <span>{row.label}</span>
              </li>
            ))}
          </ul>
          {registry?.legendNote ? (
            <p
              className="layer-meta"
              data-testid={`layer-legend-note-${layer.id}`}
            >
              {registry.legendNote}
            </p>
          ) : null}
          <p
            className="layer-meta layers-source-caption"
            data-testid={`layer-source-caption-${layer.id}`}
          >
            {legend.sourceCaption}
            {shownAsOf ? (
              <span data-testid={`layer-asof-${layer.id}`}>
                {` · ${registry?.asOfLabel ?? "Data as of"} ${shownAsOf}`}
              </span>
            ) : null}
          </p>
          {vintage ? (
            <p className="layer-meta" data-testid={`layer-vintage-${layer.id}`}>
              {vintage}
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
