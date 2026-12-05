# Reference gazetteers

Three public-domain federal tables, cut down to New York State. `pipeline/scripts/build_atlas_index.py`
looks up town and locality coordinates here, so every pin on the map can be traced to a numbered
entry. Retrieved December 4, 2026.

| File | Rows | Source | Coordinate |
| --- | --- | --- | --- |
| `ny-towns-census-2024.csv` | 1,023 | U.S. Census Bureau, 2024 Gazetteer Files, county subdivisions | Internal point of the town, city, borough or reservation |
| `ny-places-census-2024.csv` | 1,293 | U.S. Census Bureau, 2024 Gazetteer Files, places | Internal point of the city, village or census-designated place |
| `ny-localities-gnis.csv` | 6,748 | U.S. Geological Survey, Geographic Names Information System, populated places | The point GNIS records for the named place |

Census gazetteer files: <https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html>.
A GNIS entry can be opened at `https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/<gnis_id>`.

Columns are `geoid` or `gnis_id`, `name`, `kind` or `class`, `county`, `lat`, `lon`. Names were
trimmed of the Census suffix ("town", "village", "CDP"), which is kept in `kind`.

These are modern points. A town's internal point is a label position for the town as it is bounded
today. It is not the site of any schoolhouse and not the extent of any historical district.
