/**
 * DZ-DENSITY-CREDIT-1 (UX-PICKS-2026-12-16): the default "Local areas (data
 * zones)" layer is coloured by people per km² from NRS small area population
 * estimates (mid-2024, on 2022 Data Zones). Strings locked by Wording & UX.
 * The boundary year comes from the manifest export, never typed at a call site.
 * Plain .mjs so Node scripts that import mapLayerRegistry.ts can resolve it.
 */

import { DZ2022_EXTRACTION_YEAR } from "./dz2022ExtractionYear.mjs";

/** Drawer source caption for the data_zones layer (locked). */
export const DATA_ZONES_SOURCE_CAPTION = `Population: National Records of Scotland, mid-2024 · Boundaries: Scottish Government, ${DZ2022_EXTRACTION_YEAR}`;

/** Short source name in the map credits sheet (locked). */
export const DATA_ZONES_SHORT_SOURCE_NAME =
  "Data zones: Scottish Government · Population: NRS";

/** Attribution piece id for the population credit (sheet-only line). */
export const DZ_POPULATION_PIECE_ID = "dz_population";

/** OGL credit line for the population estimates (locked). */
export const DZ_POPULATION_CREDIT =
  "Contains National Records of Scotland data (small area population estimates, mid-2024) © Crown copyright and database right 2026. Licensed under the Open Government Licence v3.0.";
