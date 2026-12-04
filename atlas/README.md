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
| `exact` | A building or lot whose site has been confirmed. None yet. | A survey, deed or map reading recorded in `places.csv` |
| `approximate` | A building placed near its likely site, not confirmed. | A coordinate and source recorded in `places.csv` |
| `locality` | A city, village, hamlet or neighborhood a record names. | USGS Geographic Names Information System, or a Census place or city |
| `town` | A town a record names. The point marks the town, not a district boundary. | Census 2024 gazetteer, internal point of the town |
| `unresolved` | A name that cannot be pinned, with the reason. Listed and searchable, never drawn. | None |

A record can also be linked to a county only (`level` = `county`). It then appears in the county's
list and has no pin. A district can span towns and counties, so a record may link to several places,
and the county a register files a district under is not evidence of where its boundary ran.

## Tables

| File | One row is | Key columns |
| --- | --- | --- |
| `places.csv` | A place that the gazetteers cannot supply: an approximate site, or a name that cannot be pinned | `id, name, county, precision, lat, lon, within, coord_source, coord_source_url, note` |
| `mentions.csv` | A place named by a record | `record_id, as_written, place, county, level, role` |
| `mentions-accounts.csv` | A place named in a county account | `account, as_written, place, county, level, role` |
| `item-places.csv` | A place named on an archive item | `item, as_written, place, county, level, role, note` |
| `nysta-meetings.csv` | A New York State Teachers' Association meeting | `year, as_written, place, county, level, note, items, certainty` |
| `record-types.csv` | The kinds of event a record documents, where the default is wrong | `record_id, types, note` |
| `item-flags.csv` | A known problem with an item page | `item, flag, note` |
| `leads.csv` | An open question about a place, with where to look | `id, place, county, level, kind, question, source_label, source_url` |
| `records-2026-12.json` | Records added from the December 2026 research on Monroe and Chenango counties | |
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
- The sixty-one B0494 entries were compared with the scan before this dataset was built.
- Item descriptions, titles, kinds and decades were assigned by a model from the photograph and
  have not been checked. Item text is machine-read. Flags in `item-flags.csv` come from a reading
  against the photograph; flags marked "found automatically" come from a repetition check.
- A link to a scan held by another repository is a pointer, not permission to republish it.
