# Atlas data

The tables in `atlas/data/` are the source for the map at `/map/`, the places and county pages, the
place links on item pages and the site search. They are edited by hand. One script reads them and
writes the dataset the site uses:

```bash
python3 pipeline/scripts/build_atlas_index.py
```

It needs only the Python standard library. It writes `_data/atlas.json` (records, places, county
accounts, item links, open questions and counts) and `assets/atlas/geo.js` (county boundaries and
traced outlines). If a table names a place the script cannot resolve, or a record or item that does
not exist, it prints every problem and writes nothing. Run it after any edit here, then rebuild the
site.

## What a pin means

Every place carries one of five levels. The map draws each level differently, and the level is shown
wherever the place is named.

| Level | Meaning | Where the coordinate comes from |
| --- | --- | --- |
| `exact` | A building or lot confirmed unmoved on its original site (currently 2: Lenox District No. 4 Schoolhouse and Clarkson Academy). | A National Register listing, architectural survey, deed or verified marker recorded in `places.csv` |
| `approximate` | A modern stand-in (road intersection proxy or relocated reuse marker such as Hillview Library), not a confirmed original lot. | A coordinate and source recorded in `places.csv` |
| `locality` | A city, village, hamlet or neighborhood a record names. | USGS Geographic Names Information System, or a Census place or city |
| `town` | A town a record names. The point marks the town, not a district boundary. | Census 2024 gazetteer, internal point of the town |
| `unresolved` | A name that cannot be pinned, with the reason. Listed and searchable, never drawn. | None |

A record can also be linked to a county only (`level` = `county`). It then appears in the county's
list and has no pin. A district can span towns and counties, so a record may link to several places,
and the county a register files a district under is not evidence of where its boundary ran.

## Tables

| File | One row is | Key columns |
| --- | --- | --- |
| `places.csv` | A place that the gazetteers cannot supply: a verified `exact` building site, an `approximate` proxy or reuse marker, or an `unresolved` name | `id, name, county, precision, lat, lon, within, coord_source, coord_source_url, note` |
| `mentions.csv` | A place named by a record | `record_id, as_written, place, county, level, role` |
| `mentions-accounts.csv` | A place named in a county account | `account, as_written, place, county, level, role` |
| `item-places.csv` | A place named on an archive item | `item, as_written, place, county, level, role, note` |
| `nysta-meetings.csv` | A New York State Teachers' Association meeting | `year, as_written, place, county, level, note, items, certainty` |
| `record-types.csv` | The kinds of event a record documents, where the default is wrong | `record_id, types, note` |
| `item-flags.csv` | A known problem with an item page | `item, flag, note` |
| `leads.csv` | An open question about a place, with where to look | `id, place, county, level, kind, question, source_label, source_url` |
| `records-2026-12.json` | Records added from December 2026 research and photo reconciliation (Monroe, Warren, Chenango, Madison, Albany, Broome, and Allegany counties) | |
| `context.json` | Records carried over from the November 2026 handoff atlas | |
| `county-accounts.json` | The written account for each county, with its numbered sources | |
| `B0494_county_page_index.csv` | Which counties each page of the B0494 register covers | |
| `B0494_SELECTED_SCAN_VERIFIED_CASES.csv` | Sixty-one register entries compared with the scan | |
| `sites.csv` | Building sites carried over from the handoff atlas | |
| `counties.geojson` | County boundaries (U.S. Census) | |
| `outlines/*.geojson` | District outlines traced from historical maps. Interpretive, not surveyed. | |

`as_written` keeps the name exactly as the source spells it. `place` and `county` say what it was
resolved to. `role` says what the source ties to the place (for example "meeting place",
"district territory", "filing county").

## Adding a place mention

1. Add a row to `mentions.csv` (or `item-places.csv` for an archive item) with the name as written,
   the modern place and county, and the level the evidence supports.
2. If the place is a town or a named locality, nothing else is needed: the script finds the
   coordinate in `atlas/gazetteer/` and records which gazetteer entry it used.
3. If it is a building, or a name no gazetteer has, add it to `places.csv` first. Give an
   `approximate` place a coordinate, a source and a note on how close it is. Give an `unresolved`
   place a note saying why it cannot be pinned.
4. Run the script. It reports any name it could not resolve.

## Kinds of event

A record carries one or more of: `vote`, `order`, `designation`, `effective`, `annulled`,
`organization`, `schoolhouse`, `instruction`, `reuse`, `local`, `association`, `state`, `record`.
The map keeps an organizing vote, a commissioner's order, an effective date, classroom use and later
reuse of a building apart, because sources often date these differently. Records from the state
(for example the 1911 Capitol fire) are context for the timeline and are never pinned to a district.

A record with no year stays in the list under "Undated". A record whose sources disagree about the
date keeps both and is drawn hatched on the date strip.

## What has been checked

- Coordinates for towns and localities come from the federal gazetteers in `atlas/gazetteer/`. Each
  place records the entry it used.
- Two building sites carry `exact` precision after verification against official National Register /
  municipal survey records: Lenox District No. 4 Schoolhouse in Clockville / Town of Lincoln (NRIS
  `#96000135`) and the 1853 brick Clarkson Academy (Town of Clarkson survey & NYS Historic Marker
  `#508`). Four `approximate` sites mark either road-junction proxies (Kinderhook District 6,
  Davenport District 14, Gregorytown District 4) or a relocated reuse site (Hillview Library in
  Diamond Point, moved c. 1899–1903, not the original schoolhouse parcel).
- The sixty-one B0494 entries were compared with the scan before this dataset was built.
- Item descriptions, titles, kinds and decades were originally assigned by a model from the
  photograph and most have not yet been checked. As of December 9, 2026, 13 items (`AG001`, `AG005`,
  `CG0011`, `S0046-18`, `S0065-002`, `S0065_003`, `S0065_004`, `S0065-7`, `S0065-0065`, `S0065_9`,
  `S0066_001`, `S0066-04`, and `s0066-5`) have been verified directly against their archival
  photographs, resolving all 7 OCR-garbled unplaced labels and recording verified notes in
  `item-flags.csv`. Flags marked "found automatically" come from a repetition check.
- A link to a scan held by another repository is a pointer, not permission to republish it.
