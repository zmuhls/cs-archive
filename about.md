---
layout: single
title: About the archive
description: What the archive holds, how records are tied to places, and what has and has not been checked.
permalink: /about/
---
{% assign c = site.data.atlas.counts %}
The Common School Archive gathers primary sources on New York's public school districts from the 1810s to the 1950s: district minutes, the state's register of district consolidations, teachers' association papers, and the local histories and newspapers that fill the gaps between them.

## What the map shows

[The map]({{ '/map/' | relative_url }}) has {{ c.records }} records. A record is one thing a source says happened or one body of papers: a district vote, a commissioner's order, a schoolhouse built, a page range in the state register. Every record carries its source, a link to the scan or publication, and a note on what was checked.

Each record is tied to the places it names, {{ c.places }} in all. A pin says only as much as the source does.

<div class="table-scroll" markdown="1">

| How a place is pinned | Places | What the pin means |
|---|---|---|
{% for p in site.data.atlas.precisions %}| {{ p.label }} | {{ c.places_by_precision[p.key] }} | {{ p.help }} |
{% endfor %}

</div>

Town and village points come from the U.S. Census Bureau's 2024 gazetteer and the U.S. Geological Survey's Geographic Names Information System. Each place on the [places page]({{ '/places/' | relative_url }}) names the source of its pin. A district often covered parts of several towns, and the county a record was filed under is not the district's boundary, so the map never draws one. The single outline on the map, Clarkson District 4, is traced from an 1887 map and labeled as an interpretation.

Dates work the same way. The map separates an organizing vote from a commissioner's order, a designation, an effective date, classes kept or closed, and the later use of a building, because sources often give one and not the others. Where sources disagree, the record says so and keeps both dates.

## What has been checked, and what has not

- **Records on the map** were read against their sources. Each says what was checked.
- **Building sites and location research** separate three levels of evidence: **verified exact sites** are intact schoolhouses confirmed unmoved on their original lots through National Register nominations, municipal surveys, or historic markers; **approximate proxies** use a road junction or modern stand-in when an original lot has not been surveyed; and **relocated reuse markers** (such as the Hillview Library marker at Diamond Point in Warren County) mark where a moved schoolhouse stands today rather than its original schoolhouse parcel. See the [December 2026 Monroe and Warren location discovery export](https://github.com/{{ site.repository }}/blob/main/research/common-school-handoff/exports/README.md) for the row-preserving school inventory CSV and source-linked location leads.
- **County accounts** are short histories with numbered sources, {{ c.account_sources }} across {{ c.accounts }} counties. They give context. They are not a transcription of the state register.
- **The state register** (New York State Archives series B0494) survives here as a {{ c.ledger_pages }}-page excerpt covering {{ c.ledger_counties }} counties, Broome through Onondaga. Sixty-one entries have been compared with the scan. The rest of each page is indexed by county but not transcribed.
- **Item pages** hold {{ c.items }} photographed items. A model wrote each title, description and text from the photograph. That text is shown behind a control and marked as unchecked; {{ c.items_flagged }} items carry a specific warning, such as a passage that repeats or a title that does not match the text.
- **Collection pages** for Amityville, South Kortright, the notecards and the register are machine-read in full and say so at the top.

A match in [search]({{ '/search/' | relative_url }}) tells you where to look. Read the scan before citing it.

## Putting the map on another page

The map has a version sized for embedding. It keeps the date strip and links back to the full map.

```html
<iframe src="https://zmuhls.github.io/cs-archive/map/embed/"
        title="Common School Archive map" width="100%" height="560"
        style="border:1px solid #c9bea7" loading="lazy"></iframe>
```

Add a county or a span of years to the address to open it there, for example `/map/embed/#county=Monroe` or `/map/embed/#from=1925&to=1946`.

## How it is made

Scans were photographed or downloaded from the New York State Archives (series A4456, A4645, B0494 and B0594) and other repositories. A vision model (Qwen VL Plus) classified each image and produced the machine-read text. People then read selected entries against the scans, wrote the county accounts from published sources, and tied records to places by hand.

The map's data lives in plain tables in the [atlas folder on GitHub](https://github.com/{{ site.repository }}/tree/main/atlas): one table of records, one of places, and tables linking them, with the name as written in the source and the role the place plays. A script checks the tables and builds the map from them. The [November 2026 research report](https://github.com/{{ site.repository }}/blob/main/research/common-school-handoff/REPORT.md) describes the register audit and what remains to be retrieved, and the [December 2026 Monroe and Warren location discovery export](https://github.com/{{ site.repository }}/blob/main/research/common-school-handoff/exports/README.md) publishes the legacy school inventory CSV and source-linked location research layer.

A link from this site to a scan held by another institution is a citation. It is not permission to republish the scan.

## Contact

To report an error or suggest a source, [open an issue on GitHub](https://github.com/{{ site.repository }}/issues).
