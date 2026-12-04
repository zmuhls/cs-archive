#!/usr/bin/env python3
"""
Build the place and record index that drives the map, timeline, place pages
and item-page cross-links.

Reads the curated tables in atlas/data/ and the reference gazetteers in
atlas/gazetteer/, resolves every place mention to a coordinate at the most
precise level the evidence supports, validates the result, and writes:

    _data/atlas.json        records, places, county accounts, item links
    assets/atlas/geo.js     county boundaries and interpretive outlines

Usage (from the repository root):

    python3 pipeline/scripts/build_atlas_index.py

Standard library only. See atlas/README.md for the data model.
"""

import csv
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))

import cleanup_artifact_repetitions as repetitions  # noqa: E402  (existing helpers)
from cleanup_artifact_repetitions import (  # noqa: E402
    extract_content_after_frontmatter,
    find_repeated_phrases,
)

# The cleanup script looks for short loops to delete. A flag shown to readers
# needs a higher bar: a passage of twelve words that appears three times.
repetitions.MIN_PHRASE_WORDS = 12
repetitions.MIN_REPETITIONS = 3

DATA = PROJECT_ROOT / "atlas" / "data"
GAZ = PROJECT_ROOT / "atlas" / "gazetteer"
ARTIFACTS_DIR = PROJECT_ROOT / "_artifacts"
OUT_JSON = PROJECT_ROOT / "_data" / "atlas.json"
OUT_GEO = PROJECT_ROOT / "assets" / "atlas" / "geo.js"

SCAN_BASE = "https://media.githubusercontent.com/media/zmuhls/cs-archive/main/raw/scans/NYS%20Archives/"
B0494_SCAN = SCAN_BASE + "B0494/District-Consolidation-Data_100-116.pdf"
SITE_HOST = "https://zmuhls.github.io/cs-archive"

# The scan PDFs are large Git LFS files that GitHub serves as downloads, so a "#page=N" link
# cannot open at the page. Each volume also has one image per PDF page and a collection page
# with an anchor per page; records link to those and keep the PDF as the full copy.
RAW_HOST = "https://raw.githubusercontent.com/zmuhls/cs-archive/main/"
LFS_HOST = "https://media.githubusercontent.com/media/zmuhls/cs-archive/main/"
PAGE_IMAGES = {
    "B0494/District-Consolidation-Data_100-116.pdf": (
        RAW_HOST + "output/ocr/tables/images/District-Consolidation-Data_100-116_page_{n}.jpg",
        "/collections/district-consolidation-data/#page-{n}"),
    "A4645/South-Kortright-Roll-13.pdf": (
        LFS_HOST + "tinker-cookbook/data/nys_archives/images/South-Kortright-Roll-13/page_{n}.png",
        "/collections/south-kortright-records/#page-{n}"),
    "A4456/Amityville-Records.pdf": (
        LFS_HOST + "tinker-cookbook/data/nys_archives/images/Amityville-Records/page_{n}.png",
        "/collections/amityville-records/#page-{n}"),
}


def scan_page_links(url: str) -> dict:
    """For a scan PDF link with a page number, return the page image and the site page for it."""
    match = re.match(re.escape(SCAN_BASE) + r"(.+\.pdf)#page=(\d+)$", url)
    if not match or match.group(1) not in PAGE_IMAGES:
        return {}
    image, page = PAGE_IMAGES[match.group(1)]
    n = match.group(2)
    return {"scan_page": int(n), "scan_page_url": image.format(n=n), "text_path": page.format(n=n)}
CENSUS_URL = "https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html"
GNIS_URL = "https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/{}"

ERAS = [
    {"key": "common", "label": "Early common schools", "start": 1812, "end": 1852},
    {"key": "union", "label": "Union free schools", "start": 1853, "end": 1910},
    {"key": "fire", "label": "Fire and reconstruction", "start": 1911, "end": 1924},
    {"key": "aid", "label": "Centralization expands", "start": 1925, "end": 1946},
    {"key": "plan", "label": "Statewide planning", "start": 1947, "end": 1954},
]

# Event types, in the order the legend lists them.
TYPES = [
    ("vote", "Organizing vote or meeting"),
    ("order", "Order or layout"),
    ("designation", "Designation"),
    ("effective", "Effective date"),
    ("annulled", "Order set aside"),
    ("organization", "District change, step not stated"),
    ("schoolhouse", "Schoolhouse or site"),
    ("instruction", "Classes kept or closed"),
    ("reuse", "Later use of a building"),
    ("local", "District business"),
    ("association", "Teachers' meeting"),
    ("state", "Statewide law or event"),
    ("record", "Archival record"),
]

COLLECTIONS = [
    ("ledger", "State district register (B0494)"),
    ("archive", "Collections held in this archive"),
    ("nysta", "Teachers' association meetings"),
    ("outside", "Local histories and newspapers"),
    ("state", "State law and context"),
]

PRECISIONS = [
    ("exact", "Verified site", "A building or lot located from a survey, deed or map and checked."),
    ("approximate", "Approximate site", "A modern stand-in, such as a road junction, for a site that is described but not surveyed."),
    ("locality", "City, village or hamlet", "The record names a community. The pin marks the community, not a building."),
    ("town", "Town", "The record names a town. The pin marks the town, not a district boundary or building."),
    ("unresolved", "Named but not placed", "The record names a place that cannot yet be given a point."),
]

KIND_TYPES = {
    "State context": ["state"],
    "Archive guide": ["record"],
    "Archival collection": ["record"],
    "Schoolhouse construction": ["schoolhouse"],
    "School construction": ["schoolhouse"],
    "Schoolhouse use begins": ["schoolhouse"],
    "School relocation": ["schoolhouse"],
    "School land transfer": ["schoolhouse"],
    "Schoolhouse": ["schoolhouse"],
}

problems: list[str] = []
notes: list[str] = []


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower().replace("'", "").replace("’", "")).strip("-")


def norm(name: str) -> str:
    """Gazetteer key: 'De Witt' and 'DeWitt' are the same town."""
    return re.sub(r"[^a-z]", "", name.lower())


def read_csv(path: Path) -> list[dict]:
    with path.open(newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def check_url(url: str, where: str) -> None:
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.netloc or parsed.username:
        problems.append(f"{where}: not a plain https link: {url}")


# --------------------------------------------------------------------------
# Gazetteers
# --------------------------------------------------------------------------

class Gazetteer:
    """Town, village and community lookups keyed by (county, name)."""

    def __init__(self) -> None:
        self.towns = defaultdict(list)
        self.places = defaultdict(list)
        self.gnis = defaultdict(list)
        self.town_names = defaultdict(list)
        for row in read_csv(GAZ / "ny-towns-census-2024.csv"):
            self.towns[(row["county"], norm(row["name"]))].append(row)
            self.town_names[norm(row["name"])].append(row)
        for row in read_csv(GAZ / "ny-places-census-2024.csv"):
            self.places[(row["county"], norm(row["name"]))].append(row)
        for row in read_csv(GAZ / "ny-localities-gnis.csv"):
            self.gnis[(row["county"], norm(row["name"]))].append(row)

    def town(self, county: str, name: str):
        rows = self.towns.get((county, norm(name)), [])
        rows = sorted(rows, key=lambda r: r["kind"] != "town")
        return rows[0] if rows else None

    def locality(self, county: str, name: str):
        """Return (gnis_row, census_place_row); either may be None."""
        census = (self.places.get((county, norm(name))) or [None])[0]
        points = self.gnis.get((county, norm(name)), [])
        if len(points) > 1 and census:
            lat, lon = float(census["lat"]), float(census["lon"])
            points = sorted(points, key=lambda r: (float(r["lat"]) - lat) ** 2 + (float(r["lon"]) - lon) ** 2)
        elif len(points) > 1:
            notes.append(f"{name}, {county}: {len(points)} communities share this name; used GNIS {points[0]['gnis_id']}")
        return (points[0] if points else None), census


class PlaceIndex:
    """Collects places as mentions are resolved."""

    def __init__(self, gaz: Gazetteer, overrides: list[dict]) -> None:
        self.gaz = gaz
        self.places: dict[str, dict] = {}
        self.fallbacks: list[str] = []
        for row in overrides:
            place = {
                "id": row["id"], "name": row["name"], "county": row["county"],
                "precision": row["precision"], "kind": "Site" if row["precision"] in ("exact", "approximate") else "Named place",
                "note": row["note"], "within": row["within"],
            }
            if row["lat"]:
                place["lat"], place["lon"] = round(float(row["lat"]), 6), round(float(row["lon"]), 6)
                place["coord_source"] = row["coord_source"]
                place["coord_source_url"] = row["coord_source_url"]
                check_url(row["coord_source_url"], f"places.csv {row['id']}")
            elif row["precision"] != "unresolved":
                problems.append(f"places.csv {row['id']}: {row['precision']} place has no coordinates")
            if row["precision"] == "unresolved" and not row["note"]:
                problems.append(f"places.csv {row['id']}: unresolved place gives no reason")
            self.places[row["id"]] = place

    def _add(self, place: dict) -> str:
        self.places.setdefault(place["id"], place)
        return place["id"]

    def _town(self, county: str, name: str):
        row = self.gaz.town(county, name)
        if not row:
            return None
        kind = {"town": "Town", "city": "City"}.get(row["kind"], "Town")
        label = f"Town of {name}" if kind == "Town" else name
        return self._add({
            "id": f"{slug(county)}-{slug(name)}-town" if kind == "Town" else f"{slug(county)}-{slug(name)}",
            "name": label, "short": name, "county": county,
            "precision": "town" if kind == "Town" else "locality", "kind": kind,
            "lat": round(float(row["lat"]), 6), "lon": round(float(row["lon"]), 6),
            "coord_source": f"Census 2024 gazetteer, internal point of the {kind} of {name} (GEOID {row['geoid']})",
            "coord_source_url": CENSUS_URL,
        })

    def _locality(self, county: str, name: str):
        point, census = self.gaz.locality(county, name)
        if not point and not census:
            return None
        kind = {"village": "Village", "city": "City"}.get(census["kind"] if census else "", "Community")
        if point:
            lat, lon = point["lat"], point["lon"]
            source = f"USGS Geographic Names Information System, populated place {point['gnis_id']}"
            source_url = GNIS_URL.format(point["gnis_id"])
        else:
            lat, lon = census["lat"], census["lon"]
            source = f"Census 2024 gazetteer, internal point of {name} (GEOID {census['geoid']})"
            source_url = CENSUS_URL
        return self._add({
            "id": f"{slug(county)}-{slug(name)}", "name": name, "short": name, "county": county,
            "precision": "locality", "kind": kind,
            "lat": round(float(lat), 6), "lon": round(float(lon), 6),
            "coord_source": source, "coord_source_url": source_url,
        })

    def resolve(self, place: str, county: str, level: str, where: str):
        """Return a place id, or None for a county-only link."""
        if place in self.places:
            return place
        if level == "county":
            return None
        if level in ("unresolved", "site"):
            problems.append(f"{where}: '{place}' is not defined in places.csv")
            return None
        order = (self._town, self._locality) if level == "town" else (self._locality, self._town)
        for index, lookup in enumerate(order):
            found = lookup(county, place)
            if found:
                if index:
                    self.fallbacks.append(f"{where}: {place}, {county} asked for {level}, placed as {self.places[found]['precision']}")
                return found
        problems.append(f"{where}: cannot place '{place}' in {county} County")
        return None


# --------------------------------------------------------------------------
# Records
# --------------------------------------------------------------------------

def collection_for(record: dict) -> str:
    url = record.get("source_url", "")
    if record["kind"] == "State context":
        return "state"
    if "/B0494/" in url or record["kind"] in ("Ledger section", "Ledger example"):
        return "ledger"
    if url.startswith(SCAN_BASE) or url.startswith(SITE_HOST):
        return "archive"
    return "outside"


def site_path(url: str):
    """Turn a link to this site into a path the templates can prefix."""
    if url.startswith(SITE_HOST):
        return url[len(SITE_HOST):] or "/"
    return None


def stage_types(label: str) -> list[str]:
    text = label.lower()
    if any(word in text for word in ("set aside", "vacated", "revo")):
        return ["annulled"]
    if "laid out and designated" in text:
        return ["order", "designation"]
    if "laid out" in text:
        return ["order"]
    if "meeting" in text:
        return ["vote"]
    if "designation" in text:
        return ["designation"]
    if "effective" in text:
        return ["effective"]
    return ["organization"]


MONTHS = ("January February March April May June July August September October November December").split()


def long_date(iso: str) -> str:
    """'1938-09-10' -> 'September 10, 1938'; partial dates pass through sensibly."""
    match = re.fullmatch(r"(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?", iso.strip())
    if not match:
        return iso
    year, month, day = match.groups()
    if month and day:
        return f"{MONTHS[int(month) - 1]} {int(day)}, {year}"
    if month:
        return f"{MONTHS[int(month) - 1]} {year}"
    return year


def unique(seq):
    seen = []
    for item in seq:
        if item not in seen:
            seen.append(item)
    return seen


def load_context(type_overrides: dict) -> list[dict]:
    records = []
    for raw in json.loads((DATA / "context.json").read_text(encoding="utf-8")):
        record = dict(raw)
        record["types"] = type_overrides.get(record["id"]) or KIND_TYPES.get(record["kind"]) or ["local"]
        record["collection"] = collection_for(record)
        if record["kind"] == "State context":
            record["scope"] = "state"
        if (record.get("event_label") or "").lower().startswith(("about", "early", "late")):
            record["certainty"] = "approximate"
        records.append(record)
    return records


def load_ledger_sections() -> list[dict]:
    rows = read_csv(DATA / "B0494_county_page_index.csv")
    if [int(r["pdf_page"]) for r in rows] != list(range(1, 117)):
        problems.append("page index: expected PDF pages 1 through 116 in order")
    records, group = [], []

    def flush():
        if not group:
            return
        first, last = group[0]["pdf_page"], group[-1]["pdf_page"]
        locator = f"B0494, PDF p. {first}" if first == last else f"B0494, PDF pp. {first}–{last}"
        records.append({
            "id": f"b0494-section-{first}", "title": group[0]["scan_review_type"], "kind": "Ledger section",
            "types": ["record"], "collection": "ledger", "county": group[0]["filed_county"],
            "event_start": None, "event_end": None, "event_label": "Individual entry dates not yet indexed",
            "record_start": 1860, "record_end": 1954,
            "record_label": "ca. 1860–1954 (the register's catalog span, not the page date)",
            "place_note": "Filed under this county in the state register. Some districts cross county lines.",
            "summary": "These pages are scanned and indexed by county. The entries on them are not yet transcribed, so the section is not a count of events.",
            "source_url": group[0]["scan_url"], "source_locator": locator,
            "review": "County heading checked against the scan; entries not transcribed",
            "pages": [{
                "n": int(r["pdf_page"]),
                "dup": int(r["duplicate_of_pdf_page"]) if r["duplicate_of_pdf_page"] else None,
                "note": r["notes"],
            } for r in group],
        })
        group.clear()

    key = None
    for row in rows[2:]:
        this = (row["filed_county"], row["scan_review_type"])
        if this != key:
            flush()
            key = this
        group.append(row)
    flush()
    return records


def split_towns(location: str) -> tuple[list[str], bool]:
    parts = re.split(r"\s*[,;/]\s*|\s+and\s+", location)
    names, more = [], False
    for part in (p.strip() for p in parts):
        if not part:
            continue
        if part.lower() in ("others", "neighboring towns"):
            more = True
        else:
            names.append(part)
    return names, more


def load_ledger_cases(index: PlaceIndex) -> list[dict]:
    records = []
    for row in read_csv(DATA / "B0494_SELECTED_SCAN_VERIFIED_CASES.csv"):
        rid = row["event_id"].lower()
        stages = []
        for i in (1, 2, 3):
            when, label = row[f"stage_date_{i}"], row[f"stage_type_{i}"]
            if when:
                for kind in stage_types(label):
                    stages.append({"date": when, "type": kind, "label": label or "step not stated"})
        years = [int(s["date"][:4]) for s in stages if re.match(r"^(18|19)\d\d", s["date"])]
        shown = unique((s["date"], s["label"]) for s in stages)
        also = [c.strip() for c in row["also_counties_as_explicit"].split(";") if c.strip()]
        names, more = split_towns(row["location"])
        places = []
        for name in names:
            pid = None
            for county in [row["filed_county"], *also]:
                if index.gaz.town(county, name):
                    pid = index.resolve(name, county, "town", rid)
                    break
            else:
                matches = index.gaz.town_names.get(norm(name), [])
                if len(matches) == 1:
                    pid = index.resolve(name, matches[0]["county"], "town", rid)
                    notes.append(f"{rid}: {name} is not in {row['filed_county']} County; placed in {matches[0]['county']} County")
                else:
                    problems.append(f"{rid}: cannot place ledger town '{name}'")
            if pid:
                places.append({"id": pid, "as_written": name, "role": "district territory (town named in the ledger entry)"})
        record = {
            "id": rid, "title": f"{', '.join(names)}{' and others' if more else ''}: {row['action_type']}", "kind": "Ledger entry",
            "types": unique(s["type"] for s in stages) or ["organization"], "stages": stages,
            "collection": "ledger", "county": row["filed_county"], "also_counties": also,
            "event_start": min(years) if years else None, "event_end": max(years) if years else None,
            "event_label": "; ".join(f"{long_date(d)} ({l})" for d, l in shown) or "Event dates not established",
            "record_start": None, "record_end": None, "record_label": "Ledger entry; date of recording not established",
            "place_note": "The filing county is where the state filed the entry, not the district's boundary or meeting place."
                          + (" The entry names further towns that are not listed here." if more else ""),
            "summary": row["scan_observation"], "source_url": row["scan_url"],
            "source_locator": f"B0494, PDF p. {row['pdf_page']}" + (f", folio {row['printed_page']}" if row["printed_page"] else ""),
            "review": row["confidence_scope"], "places": places,
        }
        if row.get("corroborating_source"):
            record["extra_sources"] = [{"url": row["corroborating_source"], "label": row.get("corroboration_scope") or "Corroborating source"}]
        if any("unspecified" in s["label"] or "stage" in s["label"] for s in stages):
            record["certainty"] = "step-unstated"
        records.append(record)
    return records


def load_sites() -> list[dict]:
    records = []
    for row in read_csv(DATA / "sites.csv"):
        records.append({
            "id": row["id"], "title": row["title"], "kind": "Schoolhouse site", "types": ["schoolhouse"],
            "collection": "outside", "county": row["county"],
            "event_start": None, "event_end": None, "event_label": row["event_label"] or "Event date not established",
            "record_start": None, "record_end": None, "record_label": row["record_label"] or "Record date not established",
            "summary": row["summary"], "source_url": row["source_url"], "source_locator": row["source_locator"],
            "review": row["review"],
            "extra_sources": ([{"url": row["related_source_url"], "label": row["related_source_locator"] or "Related source"}]
                              if row.get("related_source_url") else []),
        })
    return records


def load_meetings(artifact_ids: set) -> tuple[list[dict], list[dict]]:
    records, mentions = [], []
    for row in read_csv(DATA / "nysta-meetings.csv"):
        rid = f"nysta-meeting-{row['year']}-{slug(row['as_written'].split(',')[-1])}"
        items = row["items"].split()
        for item in items:
            if item not in artifact_ids:
                problems.append(f"nysta-meetings.csv {rid}: no item page '{item}'")
        record = {
            "id": rid, "title": f"Teachers' association meets at {row['as_written'].split(',')[-1].strip()}",
            "kind": "Teachers' association meeting", "types": ["association"], "collection": "nysta",
            "county": row["county"], "event_start": int(row["year"]), "event_end": int(row["year"]),
            "event_label": row["year"], "record_start": None, "record_end": None,
            "record_label": "Printed proceedings and programs",
            "summary": row["note"], "source_path": "/collections/nys-teachers-association/",
            "source_locator": "New York State Teachers' Association collection",
            "review": "Year and place come from an earlier machine-built list of title pages. "
                      "Which item documents which year has not been checked against the photographs.",
            "items": items,
        }
        if row["certainty"]:
            record["certainty"] = row["certainty"]
        records.append(record)
        mentions.append({"record_id": rid, "as_written": row["as_written"], "place": row["place"],
                         "county": row["county"], "level": row["level"], "role": "meeting place"})
    return records, mentions


# --------------------------------------------------------------------------
# Item pages
# --------------------------------------------------------------------------

def scan_items() -> dict:
    """Read front matter and machine text statistics for each item page."""
    items = {}
    for path in sorted(ARTIFACTS_DIR.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        front, body = extract_content_after_frontmatter(text)
        match = re.search(r'^artifact_id:\s*"?([^"\n]+)"?', front, re.M)
        if not match:
            problems.append(f"{path.name}: no artifact_id")
            continue
        county = re.search(r'^county:\s*"?([^"\n]+)"?', front, re.M)
        repeated = find_repeated_phrases(body)
        items[match.group(1)] = {
            "label_county": county.group(1).strip() if county else "",
            "repeats": repeated[0][1] if repeated else 0,
            "words": len(body.split()),
        }
    return items


# --------------------------------------------------------------------------
# Build
# --------------------------------------------------------------------------

def main() -> int:
    geo = json.loads((DATA / "counties.geojson").read_text(encoding="utf-8"))
    counties = sorted(f["properties"]["name"] for f in geo["features"])
    if len(counties) != 62:
        problems.append(f"expected 62 counties, found {len(counties)}")

    gaz = Gazetteer()
    index = PlaceIndex(gaz, read_csv(DATA / "places.csv"))
    item_stats = scan_items()
    artifact_ids = set(item_stats)

    type_overrides = {r["record_id"]: r["types"].split(";") for r in read_csv(DATA / "record-types.csv")}
    type_keys = {key for key, _ in TYPES}

    records = load_context(type_overrides)
    records += load_ledger_sections()
    records += load_ledger_cases(index)
    records += load_sites()
    december = json.loads((DATA / "records-2026-12.json").read_text(encoding="utf-8"))
    meetings, meeting_mentions = load_meetings(artifact_ids)
    records += december + meetings
    by_id = {}
    for record in records:
        if record["id"] in by_id:
            problems.append(f"duplicate record id {record['id']}")
        by_id[record["id"]] = record
    for rid in type_overrides:
        if rid not in by_id:
            problems.append(f"record-types.csv: unknown record {rid}")

    # Record-to-place links: curated table, then links written inside the December records.
    mentions = read_csv(DATA / "mentions.csv") + meeting_mentions
    for record in december:
        for link in record.pop("places", []):
            mentions.append({"record_id": record["id"], "as_written": link.get("as_written", ""),
                             "place": link["place"], "county": link.get("county", ""),
                             "level": link["level"], "role": link.get("role", "")})
    for link in mentions:
        record = by_id.get(link["record_id"])
        if not record:
            problems.append(f"mentions: unknown record {link['record_id']}")
            continue
        pid = index.resolve(link["place"], link["county"], link["level"], link["record_id"])
        if pid:
            record.setdefault("places", []).append({"id": pid, "as_written": link["as_written"], "role": link["role"]})

    # County accounts.
    accounts_raw = json.loads((DATA / "county-accounts.json").read_text(encoding="utf-8"))
    accounts = {}
    account_links = defaultdict(list)
    for link in read_csv(DATA / "mentions-accounts.csv"):
        pid = index.resolve(link["place"], link["county"], link["level"], f"account {link['account']}")
        if pid and pid not in [p["id"] for p in account_links[link["account"]]]:
            account_links[link["account"]].append({"id": pid, "as_written": link["as_written"], "role": link["role"]})
    for county in counties:
        account = accounts_raw.get(county)
        if not account:
            problems.append(f"no county account for {county}")
            continue
        for source in account["sources"]:
            check_url(source["url"], f"account {county}")
        accounts[county] = {"slug": slug(county), "paragraphs": account["paragraphs"],
                            "sources": account["sources"], "places": account_links.get(county, [])}

    # Item pages.
    items = defaultdict(lambda: {"places": [], "counties": [], "flags": []})
    for link in read_csv(DATA / "item-places.csv"):
        if link["item"] not in artifact_ids:
            problems.append(f"item-places.csv: no item page '{link['item']}'")
            continue
        entry = {"as_written": link["as_written"], "role": link["role"]}
        if link["note"]:
            entry["note"] = link["note"]
        if link["level"] == "county":
            if link["county"] not in counties:
                problems.append(f"item-places.csv {link['item']}: unknown county {link['county']}")
            items[link["item"]]["counties"].append({**entry, "county": link["county"]})
            continue
        pid = index.resolve(link["place"], link["county"], link["level"], f"item {link['item']}")
        if pid:
            items[link["item"]]["places"].append({**entry, "id": pid})
    for flag in read_csv(DATA / "item-flags.csv"):
        if flag["item"] not in artifact_ids:
            problems.append(f"item-flags.csv: no item page '{flag['item']}'")
            continue
        items[flag["item"]]["flags"].append({"type": flag["flag"], "note": flag["note"], "checked": True})
    for item, stats in item_stats.items():
        if stats["repeats"] and not any(f["type"] == "title-text-mismatch" for f in items[item]["flags"]):
            items[item]["flags"].append({
                "type": "repeated-text", "checked": False,
                "note": f"A passage repeats {stats['repeats']} times in the machine text. Repetition like this usually means the model looped rather than read the page.",
            })
    for record in meetings:
        for item in record["items"]:
            items[item].setdefault("records", []).append(record["id"])

    # Open questions.
    leads = []
    for row in read_csv(DATA / "leads.csv"):
        lead = {"id": row["id"], "kind": row["kind"], "question": row["question"]}
        if row["source_url"]:
            check_url(row["source_url"], f"leads.csv {row['id']}")
            lead["source_url"], lead["source_label"] = row["source_url"], row["source_label"]
        if row["level"] == "county":
            lead["county"] = row["county"]
        else:
            pid = index.resolve(row["place"], row["county"], row["level"], f"lead {row['id']}")
            if pid:
                lead["place"] = pid
                lead["county"] = index.places[pid]["county"]
        leads.append(lead)

    # Normalize records and validate.
    for record in records:
        rid = record["id"]
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", rid):
            problems.append(f"bad record id {rid}")
        for key in ("title", "source_locator", "review", "event_label"):
            if not record.get(key):
                problems.append(f"{rid}: missing {key}")
        if record.get("county") and record["county"] not in counties:
            problems.append(f"{rid}: unknown county {record['county']}")
        for kind in record["types"]:
            if kind not in type_keys:
                problems.append(f"{rid}: unknown event type {kind}")
        if record["collection"] not in {key for key, _ in COLLECTIONS}:
            problems.append(f"{rid}: unknown collection {record['collection']}")
        for prefix in ("event", "record"):
            start, end = record.get(prefix + "_start"), record.get(prefix + "_end")
            if start is not None and end is not None and start > end:
                problems.append(f"{rid}: {prefix} range runs backwards")
        url = record.pop("source_url", "")
        if url:
            path = site_path(url)
            if path:
                record["source_path"] = path
            else:
                check_url(url, rid)
                record["source_url"] = url
                record.update(scan_page_links(url))
        elif not record.get("source_path"):
            problems.append(f"{rid}: no source link")
        extras = []
        for extra in record.get("extra_sources") or []:
            if extra.get("url"):
                check_url(extra["url"], rid)
            extras.append(extra)
        legacy = record.pop("related_source_url", ""), record.pop("related_source_locator", "")
        if legacy[0]:
            extras.append({"url": legacy[0], "label": legacy[1] or "Related source"})
        if extras:
            record["extra_sources"] = extras
        else:
            record.pop("extra_sources", None)
        record.setdefault("places", [])
        seen, links = set(), []
        for link in record["places"]:
            if link["id"] not in seen:
                seen.add(link["id"])
                links.append(link)
        record["places"] = links
        if record.get("outline") and not (DATA / "outlines" / f"{record['outline']}.geojson").exists():
            problems.append(f"{rid}: outline file missing")
        for key in [k for k, v in record.items() if v is None or v == ""]:
            if key not in ("event_start", "event_end"):
                del record[key]

    # Reverse links on places, and the counties each record touches.
    places = index.places
    for place in places.values():
        place.update({"records": [], "items": [], "accounts": [], "leads": []})
    for record in records:
        touched = [record["county"]] if record.get("county") else []
        touched += record.get("also_counties", [])
        for link in record["places"]:
            place = places[link["id"]]
            place["records"].append(record["id"])
            if place["county"]:
                touched.append(place["county"])
        record["counties"] = unique(touched)
    for county, account in accounts.items():
        for link in account["places"]:
            places[link["id"]]["accounts"].append(county)
    for item, entry in items.items():
        for link in entry["places"]:
            if item not in places[link["id"]]["items"]:
                places[link["id"]]["items"].append(item)
    for lead in leads:
        if lead.get("place"):
            places[lead["place"]]["leads"].append(lead["id"])
    for place in places.values():
        if place.get("within") and place["county"]:
            parent = index._town(place["county"], place["within"]) or index._locality(place["county"], place["within"])
            if parent:
                place["within_id"] = parent
                places[parent].setdefault("records", [])
                for key in ("items", "accounts", "leads"):
                    places[parent].setdefault(key, [])
            else:
                problems.append(f"{place['id']}: cannot find parent place {place['within']}")
        if not (place["records"] or place["items"] or place["accounts"] or place["leads"]):
            children = [p for p in places.values() if p.get("within_id") == place["id"]]
            if not children:
                notes.append(f"place {place['id']} has no links")
        if "lat" in place and not (40.4 <= place["lat"] <= 45.1 and -79.9 <= place["lon"] <= -71.8):
            problems.append(f"{place['id']}: coordinates fall outside New York")

    place_list = sorted(places.values(), key=lambda p: (p["county"] or "~", p.get("short") or p["name"]))
    county_rows = []
    for feature in geo["features"]:
        name = feature["properties"]["name"]
        county_rows.append({
            "name": name, "slug": slug(name), "fips": feature["properties"]["fips"],
            "records": sum(1 for r in records if name in r["counties"]),
            "places": sum(1 for p in place_list if p["county"] == name),
        })
    county_rows.sort(key=lambda c: c["name"])

    tiers = Counter(p["precision"] for p in place_list)
    record_tiers = Counter()
    order = [key for key, *_ in PRECISIONS]
    for record in records:
        if record.get("scope") == "state":
            record_tiers["statewide"] += 1
        elif record["places"]:
            best = min(order.index(places[link["id"]]["precision"]) for link in record["places"])
            record_tiers[order[best]] += 1
        elif record.get("county"):
            record_tiers["county"] += 1
        else:
            record["scope"] = "state"
            record_tiers["statewide"] += 1
    counts = {
        "records": len(records), "places": len(place_list),
        "places_by_precision": {key: tiers.get(key, 0) for key in order},
        "records_by_best_place": {key: record_tiers.get(key, 0) for key in [*order, "county", "statewide"]},
        "records_by_collection": dict(Counter(r["collection"] for r in records)),
        "accounts": len(accounts), "account_sources": sum(len(a["sources"]) for a in accounts.values()),
        "items": len(artifact_ids), "items_with_places": sum(1 for e in items.values() if e["places"] or e["counties"]),
        "items_flagged": sum(1 for e in items.values() if e["flags"]),
        "leads": len(leads), "ledger_pages": 116, "ledger_counties": 29,
    }

    atlas = {
        "generated": date.today().isoformat(),
        "scan_base": B0494_SCAN,
        "eras": ERAS,
        "types": [{"key": k, "label": v} for k, v in TYPES],
        "collections": [{"key": k, "label": v} for k, v in COLLECTIONS],
        "precisions": [{"key": k, "label": v, "help": h} for k, v, h in PRECISIONS],
        "counties": county_rows,
        "places": place_list,
        "records": records,
        "accounts": accounts,
        "items": dict(sorted(items.items())),
        "leads": leads,
        "counts": counts,
    }

    outlines = {}
    for path in sorted((DATA / "outlines").glob("*.geojson")):
        outlines[path.stem] = json.loads(path.read_text(encoding="utf-8"))

    if problems:
        print(f"{len(problems)} problem(s); nothing written:")
        for line in problems:
            print("  -", line)
        return 1

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(atlas, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    OUT_GEO.parent.mkdir(parents=True, exist_ok=True)
    OUT_GEO.write_text(
        "window.CSA_GEO = " + json.dumps({"counties": geo, "outlines": outlines}, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )

    print(f"Wrote {OUT_JSON.relative_to(PROJECT_ROOT)} ({OUT_JSON.stat().st_size // 1024} KB) "
          f"and {OUT_GEO.relative_to(PROJECT_ROOT)} ({OUT_GEO.stat().st_size // 1024} KB)")
    print(json.dumps(counts, indent=2))
    if index.fallbacks:
        print(f"\n{len(index.fallbacks)} place(s) resolved at a different level than asked:")
        for line in index.fallbacks:
            print("  -", line)
    if notes:
        print(f"\n{len(notes)} note(s):")
        for line in notes:
            print("  -", line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
