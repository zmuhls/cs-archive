# Common School Archive data export

This snapshot adds a row-preserving CSV of the historical school inventory and a source-linked Monroe and Warren location research layer. It does not alter the site's atlas, pins, or data bundle.

- `school-inventory.csv` preserves all 181 nonblank rows and the 15 populated legacy field columns from [LIST_common-schools.xlsx](../../../csv/old/LIST_common-schools.xlsx). Two added fields preserve the original row number and identify its type. One repeated header and one standalone source pointer remain labeled. These are not 181 unique schoolhouses. Legacy catalog session links were omitted from this CSV; the original workbook is retained separately.
- `schoolhouse_locations.csv` and `schoolhouse_locations.geojson` record 17 building, locality, survey, and boundary leads, including unnamed sites and reused buildings. The only point is the present Hillview Library historic marker, not the historical schoolhouse parcel. Null geometries are intentional.
- [Atlas sources](../atlas/data/) and the [archive manifest](../../../_data/manifest.json) already live alongside this export. The [Albany source workbook](../../../csv/old/Selected%20Items%20(Albany).xlsx) is preserved in the repository.
- The linked evidence remains at each holding institution. This export does not duplicate digitized scans, archival OCR, or the working Drive workbook.

For Wheatland District 10, School Papers vol. 22, PDF pages 342–345, establish that the district extended into Chili and that the schoolhouse stood in Wheatland. The report is dated January 1, 1843, and endorsed as filed February 21. It does not give the split date or parcel. Pages 409–413 contain the distinct dates for a December 1844 transfer from District 5 to 7; that is a separate case.
