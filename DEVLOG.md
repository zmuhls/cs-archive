# tinker devlog

development notes for fine-tuning vision-language models on historical archival materials

---

## project overview

this project explores fine-tuning Qwen3-VL-30B-A3B-Instruct for transcribing historical documents from the Common School Archive, a collection documenting the administrative history of New York State's public school system from the early 19th century through mid-20th century consolidation efforts.

the work advances three interconnected goals:
1. **methodological transparency** - documenting the full pipeline from archival digitization to fine-tuned model, suitable for DH quarterly publication
2. **local-first AI research** - demonstrating how institutions can develop specialized transcription capabilities without relying on proprietary black-box services
3. **reproducible fine-tuning** - contributing to the tinker-cookbook ecosystem with recipes tailored to archival document types

---

## archival materials: four document types

the Common School Archive contains heterogeneous materials requiring distinct transcription strategies. we have identified four primary document classes for fine-tuning:

### 1. notecards (B0594 - District Notecard Records)

index cards with typed headers and handwritten action entries tracking individual school district administrative history.

**characteristics:**
- typed header with school name and county (e.g., "Deaser Union School (Albany Co.)")
- chronological handwritten entries with abbreviated dates
- action notation using historical abbreviations: "adm" (admitted), "appli" (application), "adv" (advanced), "M-1", "M-P" (classification codes)
- mixed media: typewritten structure with cursive fill-in

**transcription challenges:**
- date format variability: "19 July 1926", "4/30/59", "4 Nov. 1926"
- abbreviated actions requiring expansion or preservation
- faded ink, overlapping entries, correction marks

**parser status:** implemented in `parsers/notecards.py` with date extraction, school/county metadata, and action classification

### 2. ledgers and tables (B0494 - District-Consolidation-Data)

tabular records documenting school district consolidations, mergers, and closures across New York State.

**characteristics:**
- column-based layout with district names, dates, action types
- variable separators: pipes, tabs, multiple spaces
- header rows with standardized vocabulary: "District", "Date", "Action", "County"
- spans multiple decades of consolidation activity (1940s-1960s)

**transcription challenges:**
- column alignment detection in degraded scans
- distinguishing header rows from data
- handling merged cells and spanning entries
- OCR noise in ruled line detection

**parser status:** implemented in `parsers/tables.py` with separator detection, header inference, and row extraction

### 3. handwritten minutes (South-Kortright style)

19th-century school district meeting minutes written in period cursive, following formal parliamentary structure.

**characteristics:**
- opening statement identifying meeting location, date, and participants ("At a meeting of the inhabitants or freeholders of School District No. 2...")
- numbered vote resolutions: "Vote 1st. That the trustees shall have to hire who they please..."
- adjournment notation
- archaic spellings and abbreviations ("ye", "rec'd", "&c.")

**transcription challenges:**
- 19th-century cursive letterforms
- period spelling variations requiring diplomatic vs. normalized output
- ink degradation over 150+ years
- understanding vote numbering conventions (1st, 2nd, 3rd, etc.)

**parser status:** implemented in `parsers/meeting_minutes.py` with vote extraction, opening/adjournment detection, and date parsing

### 4. typewritten minutes

mid-20th century meeting records produced on typewriters, representing the transition from handwritten to mechanized documentation.

**characteristics:**
- standard business letter formatting
- clearer text but with typewriter-specific artifacts
- carbon copy degradation
- institutional letterhead and stamps
- mixed handwritten annotations and signatures

**transcription challenges:**
- strike-through and overtype corrections
- carbon copy fading
- handwritten marginalia alongside typed text
- distinguishing original typing from later additions

**parser status:** pending - will extend meeting_minutes parser with typewriter-specific preprocessing

---

## why Qwen3-VL-30B-A3B-Instruct

selected this model for historical OCR based on architectural fit:

| feature | relevance to archival materials |
|---------|--------------------------------|
| **A3B (Active 3B params)** | 30B total parameters but only 3B active per forward pass - enables training on academic GPU budgets |
| **high-resolution support** | native 1280px+ processing preserves fine cursive details critical for 19th-century handwriting |
| **multilingual pretraining** | exposed to diverse scripts during pretraining (Latin variants, Gothic, etc.) |
| **32K context window** | handles full-page transcriptions without chunking, preserving document structure |
| **efficient training** | LoRA fine-tuning with rank 64 yields strong results in 3-5 epochs |

the model's mixture-of-experts architecture aligns with the heterogeneous nature of archival collections - different "experts" may activate for different document types without explicit routing.

---

## tinker api: training infrastructure

using Thinking Machines Lab's Tinker platform for distributed fine-tuning. key advantages for this project:

**infrastructure abstraction:**
```python
import tinker
service_client = tinker.ServiceClient()
training_client = service_client.create_lora_training_client(
    base_model="Qwen/Qwen3-VL-30B-A3B-Instruct",
    rank=64,  # higher rank for complex visual-text alignment
)
```

the API handles:
- distributed training across GPU clusters
- gradient accumulation and optimizer state management
- checkpoint serialization and weight export

**local control preserved:**
- all training data remains local until explicitly sent
- loss functions, data augmentation, prompt engineering happen client-side
- full access to weights for local deployment post-training

**workflow:**
1. prepare training examples locally (image + ground truth transcription pairs)
2. send batches via API for forward/backward passes
3. accumulate gradients, step optimizer via API
4. export fine-tuned LoRA weights for local inference

this division of labor keeps sensitive archival materials under institutional control while leveraging scalable compute.

---

## training configuration rationale

optimized hyperparameters for historical document transcription:

```python
@chz.chz
class HistoricalOCRExperimentConfig:
    learning_rate: float = 1e-4      # conservative for long sequences
    lora_rank: int = 64              # high rank for visual grounding
    batch_size: int = 4              # small due to long sequences + images
    max_length: int = 16384          # full-page transcription support
    num_epochs: int = 3              # quick convergence with quality data
    max_image_size: int = 1280       # preserve fine handwriting details
    enhance_contrast: bool = True    # handle faded historical documents
    contrast_factor: float = 1.3     # moderate boost for degraded ink
```

**key decisions:**

*lower learning rate (1e-4 vs typical 5e-4):* historical documents have idiosyncratic patterns that can be overfit quickly. slower learning preserves the model's general visual understanding while adapting to period-specific letterforms.

*higher LoRA rank (64 vs typical 16-32):* transcription requires tight visual-text alignment. higher rank provides more capacity for learning the mapping between visual cursive strokes and corresponding text tokens.

*longer max_length (16384):* full-page transcriptions regularly exceed 3000 tokens. truncating would lose document structure and create training/inference mismatch.

*contrast enhancement:* archival scans frequently suffer from faded ink against aged paper. adaptive contrast preprocessing recovers legibility without manual per-image tuning.

---

## transcription modes

three output modes support different research uses:

**diplomatic** (default):
preserves all original features - archaic spellings, abbreviations, line breaks
```
ye olde shoppe → ye olde shoppe
```
use case: linguistic analysis, paleographic study, legal/archival citation

**normalized:**
modernizes spelling, expands abbreviations
```
ye olde shoppe → the old shop
```
use case: full-text search, accessibility, downstream NLP

**structured:**
JSON-style output with uncertainty markers
```
the old [?]hop
```
use case: quality control, human-in-the-loop correction, confidence estimation

mode selection happens at training time via system prompt, enabling single model to serve multiple output requirements.

---

## data pipeline

### local data organization
```
common_school_archive/
├── notecards/
│   ├── images/
│   │   ├── B0594_001.jpg
│   │   └── ...
│   └── transcriptions/
│       ├── B0594_001.txt
│       └── ...
├── ledgers/
│   ├── images/
│   └── transcriptions/
├── handwritten_minutes/
│   ├── images/
│   └── transcriptions/
└── typewritten_minutes/
    ├── images/
    └── transcriptions/
```

### training invocation
```bash
export TINKER_API_KEY=your_key

python -m tinker_cookbook.recipes.historical_ocr.train \
    experiment_dir=./experiments \
    data_source=local \
    data_dir=/path/to/common_school_archive \
    ocr_mode=diplomatic \
    max_image_size=1280 \
    enhance_contrast=True
```

---

## evaluation metrics

tracking three complementary metrics:

1. **Character Error Rate (CER):** primary metric for OCR quality
   - edit distance between predicted and ground truth at character level
   - handles insertions, deletions, substitutions
   - sensitive to minor transcription variations

2. **Word Error Rate (WER):** secondary, more interpretable
   - edit distance at word level
   - better correlates with downstream usability
   - less sensitive to spacing/punctuation

3. **Negative Log-Likelihood (NLL):** tracked automatically during training
   - model confidence measure
   - useful for detecting overfitting
   - correlates with but doesn't replace CER/WER

custom evaluators extend `SamplingClientEvaluator` for document-type-specific assessment:
```python
class CERDocumentEvaluator(SamplingClientEvaluator):
    async def __call__(self, sampling_client):
        # compute CER on held-out set
        ...
```

---

## toward openness and transparency

this project embodies principles for responsible AI research in cultural heritage contexts:

### open methodology
- full training pipeline documented in tinker-cookbook
- hyperparameter rationale explained, not just listed
- failure modes and limitations acknowledged

### local-first architecture
- archival materials never leave institutional control
- fine-tuned weights can be exported for fully local inference
- no ongoing dependence on external API for production use

### reproducibility
- deterministic train/test splits with documented seeds
- versioned parser implementations
- configuration files capture full experiment state

### appropriate automation
- AI transcription as assistance, not replacement for expertise
- uncertainty markers enable human verification
- diplomatic mode preserves source fidelity

---

## development timeline

### phase 1: parser development (completed)
- implemented NotecardParser for B0594 records
- implemented TableParser for B0494 consolidation data
- implemented MeetingMinutesParser for South-Kortright documents
- established ParsedDocument/ParsedEntry data structures

### phase 2: training infrastructure (completed)

- integrated historical_ocr recipe into tinker-cookbook
- configured Qwen3-VL-30B-A3B training parameters
- established local data pipeline and preprocessing
- fixed inference.py SamplingClient API (create_sampling_client, num_samples, renderer/tokenizer decode)

### phase 3: fine-tuning experiments (current)

- completed LoRA fine-tuning run (rank 64, 3 epochs, lr 0.0001) on 578 training samples
- holdout evaluation on 244 unseen pages (2026-01-24):
  - overall: fine-tuned CER 57.25% vs baseline 61.01% (+6% relative improvement)
  - typed minutes: 1.22% CER vs 23.58% baseline (strongest category, near-perfect)
  - handwritten minutes: 114.89% vs 117.57% (marginal, both struggle on 1831 cursive)
  - tables: 38.08% vs 38.63% (negligible difference)
  - notecards: 74.79% vs 64.28% (regression, only 3 holdout pages available)
- key finding: fine-tuned model eliminates preamble hallucination and produces cleaner output format
- key finding: notecard regression suggests overfitting with limited holdout coverage

### phase 4: evaluation and publication (next)

- larger holdout runs (25+ per type) for typed minutes and tables
- error analysis by document type and era
- cross-document-type transfer experiments
- methodological commentary for DH quarterly
- weight release under appropriate license

---

## notes for DH quarterly methodology section

key themes for the article:

1. **heterogeneous archives require heterogeneous approaches** - the four document types demand different preprocessing, prompting, and evaluation strategies despite sharing an OCR objective

2. **fine-tuning democratizes specialized transcription** - institutions can develop capabilities matching their collections without enterprise contracts or perpetual API dependencies

3. **transparency enables critique** - publishing the full pipeline (data preparation, training config, evaluation protocol) allows the DH community to assess, replicate, and improve upon results

4. **diplomatic vs. normalized is a research question** - the choice of transcription mode encodes scholarly values; fine-tuning enables per-project customization rather than one-size-fits-all

5. **model architecture matters for archives** - Qwen3-VL's mixture-of-experts design aligns with collection heterogeneity in ways that warrant theorization

---

## open questions

- how much training data per document type yields diminishing returns?
- does multi-document-type training improve or harm per-type performance?
- can structured output mode enable effective active learning?
- what is the right granularity: page-level vs. entry-level training?
- how do results transfer to other archival collections?

---

## references

- Thinking Machines Lab. (2025). Tinker. https://thinkingmachines.ai/tinker/
- tinker-cookbook historical_ocr recipe: `tinker_cookbook/recipes/historical_ocr/`
- Common School Archive finding aids: [pending link]
- Qwen3-VL model card: https://huggingface.co/Qwen/Qwen3-VL-30B-A3B-Instruct

---

*last updated: 2026-01-27*

---

## update 2026-01-27

- Fix: Updated image links in `output/comprehensive/District-Consolidation-Data_100-116_comprehensive.md` to use repository-relative paths (`../ocr/tables/images/...`) instead of `raw.githubusercontent.com` which returned 404s on GitHub.
- Rationale: Keep comprehensive markdown self-contained and renderable on GitHub; avoid `raw` endpoints that can fail and prefer paths resolvable within the repo.
- Next: Audit remaining comprehensive files and generation scripts to standardize image URL patterns (use relative paths for repo images; `media.githubusercontent.com` for LFS-backed assets).

- Fix: Closed unclosed triple-backtick code fences in comprehensive markdown files (`Amityville-Records_comprehensive.md`, `District-Consolidation-Data_100-116_comprehensive.md`) to ensure proper GitHub rendering.

---

## update 2026-12-04

Branch `site/unified-atlas`. Not merged or deployed.

- Map: one map at `/map/` replaces both the old map page and the separate handoff atlas. The same component (`_includes/atlas-app.html`, `assets/atlas/`) runs full-page, compact on the homepage and at `/map/embed/` for iframes. The date strip filters the pins and the list together; state is kept in the URL hash, and the handoff atlas's `#county=` and `#period=` links still work. The handoff copy under `research/common-school-handoff/atlas/` is frozen and forwards to `/map/` on the public site.
- Data: new hand-edited tables in `atlas/data/` and a build script, `pipeline/scripts/build_atlas_index.py`, that resolves each place mention against Census 2024 and USGS GNIS gazetteers (`atlas/gazetteer/`) and writes `_data/atlas.json` and `assets/atlas/geo.js`. Current counts: 268 records; 260 places (0 exact sites, 3 approximate sites, 93 cities/villages/hamlets, 151 towns, 13 named but not placed); 62 county accounts; 71 of 313 items linked to places; 25 open questions.
- Decision: a pin never claims more than the source supports. Town-level mentions are drawn as town points, building sites only where a coordinate and its source are recorded, and names that cannot be placed are listed with the reason instead of being dropped.
- Site: removed the Minimal Mistakes remote theme in favor of local layouts and `assets/css/site.css`. New pages: `/places/`, `/counties/`, `/map/embed/`; rewritten home, about and search. Item pages lead with the photograph, description and places, and fold the machine text behind a labeled control. 64 items carry a flag (2 from a reading against the photograph, the rest from an automatic repetition check).
- Fix: collection pages. `fix_unclosed_code_fences.py --drop-orphans` removed 102 stray closing fences (50 in district-consolidation-data, 52 in amityville-records) that were swallowing later pages into code blocks and stopping tables from rendering. `_layouts/single.html` now rewrites the transcripts' repository-relative image paths to GitHub URLs (`media.githubusercontent.com` for the LFS page images, the non-LFS table thumbnails from `raw.githubusercontent.com`) and lazy-loads them; before this every page image on those pages was broken.
- Fix: item links on the teachers' association collection page. 288 links used the item ID as written (`/artifacts/S0024_1/`); Jekyll builds the page at the slugified name (`/artifacts/s0024-1/`) and GitHub Pages is case-sensitive, so they returned 404 on the public site. The page and `generate_nys_teachers_collection.py` now use the slugified form.
- Fix: scan links on map records. The scan PDFs are LFS files that GitHub serves as downloads (the B0494 register is 64 MB), so `#page=N` never opened at the page. The build script now gives each of the 164 page-level records the single page image and the matching anchor on the collection page; the PDF stays as the full copy.
- Removed from the build (files kept): `assets/maps/`, the earlier standalone map prototype.
- Noted, not fixed: South Kortright and the notecard pages hold two machine readings of each page; `district-consolidation-by-county.md` cites series A4456 where the scans are B0494.
- Next: review on real mobile Safari, then merge. Release 2 is the full B0494 import, NYSTA rolls and notecards as place mentions, and confirming building sites (see the Kanban in `CLAUDE.md`).

---

## update 2026-12-09

Branch `main` (PR #2 unified atlas and PR #3 Monroe/Warren export merged locally).

- County accounts: synced `origin/main` commit `855986f` (`Williams v. Larkin`, 1846) into `atlas/data/county-accounts.json` and enriched Monroe and Warren accounts with verified Dec. 6–7 primary findings—Wheatland School Papers vol. 22 PDF pp. 342–345 (joint Wheatland–Chili District No. 10 report dated Jan. 1 / filed Feb. 21, 1843, schoolhouse in Wheatland), pp. 415–417 (joint Wheatland–Le Roy District No. 9, Jan. 1, 1844), pp. 409–413 (separate Dec. 16 / Dec. 23, 1844 Almond Skinner transfer between Districts 5 and 7), and Warren County records for Diamond Point (Hillview Library reuse marker, 1946 Caldwell District 3 survey), Caldwell (1876 Bloody Pond), Hague (1850 Village #1, Split Rock #2, Graphite #4), Stony Creek #4 museum, and Upper Warrensburgh. Updated `atlas/data/mentions-accounts.csv` accordingly.
- PR #3 location layer folded into atlas: ingested all 17 Monroe and Warren leads from `research/common-school-handoff/exports/schoolhouse_locations.csv` into `atlas/data/records-2026-12.json` at locality/town level, and added `war-diamond-library` (Hillview Library, 3717 Lake Shore Drive, Diamond Point) to `atlas/data/places.csv` as an `approximate` reuse-site marker rather than an original schoolhouse parcel.
- First verified `exact` building sites: added `madison-lenox4-schoolhouse` (Lenox District No. 4 Schoolhouse, Clockville / Lincoln Town Hall, built 1854, NRIS `#96000135`) and `monroe-clarkson-academy-site` (1853 brick Clarkson Academy, Town of Clarkson survey & NYS Historic Marker `#508`, linked to `monroe-clarkson-academy-1853`). Added `albany-guilderland7-schoolhouse` as an `unresolved` entry linked to Altamont so the 1905 relocation address (131 Maple Ave) is not mistaken for the original 1879 School St / Lincoln Ave site.
- Photographic verification & OCR-garbled label cleanup: verified 13 items against archival photographs in `derived/thumbs/`, resolving all 7 OCR-garbled `unresolved` entries (`CG0011` Rotterdam UFSD #14 Draper School blueprint, `S0046-18` 1883 NYSTA proceedings at Fort William Henry Hotel / Lake George printed at Fort Edward, `S0065-002`/`S0065_003`/`S0065_004` 1915 Colesville–Afton Joint UFSD #4 at Harpursville and Deposit, `S0065-7`/`S0065-0065`/`S0065_9` NYSA B0554-82 Box 13 Folder 51 Wellsville UFSD #1 with April 27, 1911 post-fire receipt stamp, and `S0066_001`/`S0066-04`/`s0066-5` B0554-82 Box 13 Folder 50 Scio UFSD #1), plus photo-verified flags for `AG001` (1926–27 NYSTA announcement) and `AG005` (four 1927 NYSTA zone meetings at Potsdam, Syracuse, Troy, and Rochester, replacing the mislabeled 1855 Utica row). Added 3 archival records for Colesville–Afton, Wellsville, and Scio.
- Open questions: added 8 leads to `atlas/data/leads.csv` covering earlier `Master.xlsx` geolocation candidates (`broome-triangle1934`, `delaware-davenport1938` Odd Fellows Hall, `chautauqua-centralia5`, `cattaraugus-dayton5`), NYSA Series A3247-87 Nassau County map leads (Manhasset #6/#8, Munsey Park, North Hempstead #6), and Guilderland #7's 1905 relocation.
- Rebuilt `_data/atlas.json` (634 KB) and `assets/atlas/geo.js` (36 KB) via `build_atlas_index.py` with zero problems: **294 records** (160 ledger, 92 outside, 25 nysta, 10 archive, 7 state), **282 places** (`2 exact`, `4 approximate`, `106 locality`, `163 town`, `7 unresolved`), **62 county accounts** (215 sources), **71 of 313 items linked to places**, **74 flagged items** (13 checked against photographs), **33 leads**.
- Docs hygiene: updated `atlas/README.md` and `CLAUDE.md` Kanban, and removed the hardcoded local Omeka admin password from `CLAUDE.md`.
- Batch verification run (`batch/2026-12-09-leads-and-scans`, live test of `cs-archive-batch-verify`):
  - **4 new NRHP + NYS SAM rooftop `exact` building sites** added to `atlas/data/places.csv` and `atlas/data/records-2026-12.json`: `cayuga-sterling5-schoolhouse` (Sterling District No. 5 / No. 16 Schoolhouse, 1294 State Route 104A, NRIS `#02001119`, resolving the Dist. 5 vs. Dist. 16 identity via the Dec. 14, 1965 deed), `dutchess-rhinebeck-oak16-schoolhouse` (16 Oak St pre-1858 one-room schoolhouse, NRIS `#100006011`), `dutchess-rhinebeck-mulberry6-school` (1931 brick school / former Bulkeley School at 6 Mulberry St, NRIS `#79001578` & `#100006011`, kept separate from the unverified 1941 gym venue), and `chenango-greene-canal10-school` (1923/1930 Canal Street School at 10 N Canal St, NRIS `#82003350`, kept separate from `chenango-greene-hs-auditorium`, which stays `unresolved`). Also added `rensselaer-pittstown9-1814-1982-minutes` (1814–1939 District No. 9 minute book summary; building destroyed by arson Dec. 22, 1982) and updated `chenango-harbor-school` with the secondary *Evening Sun* (Jan. 20, 2011) Greene District No. 13 lead (`unresolved`).
  - **7 archival items photo-verified** against `STUDIO/derived/thumbs/*.jpeg`: `S0060_001` (Manhasset/Plandome School District 6 & 8 folded map; fixed `nassau-manhasset6-8` lead citation), `S0064_001` (1921 Broome County Susquehanna Valley Home Regents Rule 59 certification — new record `broome-susquehanna-valley-home-1921-b0554`, correcting hallucinated Saugatuck, MI metadata), `S0065-11` (Nov. 3 & 9, 1859 Wellsville District No. 1 organizing minutes — folded into `allegany-wellsville1-1859-1911-b0554`), `S0068_004` (NYSA B0554-82 Box 13 Folder 44, 2-Colonie UFSD trustee election minutes p. 2), `S0069_001` (Oct. 1968 NYSED reply & underlying inquiry on Oriskany Falls UFSD #7 of Augusta, Marshall, Sangerfield & Madison County noting organization papers lost in the 1911 Capitol fire — new record `oneida-oriskany-falls-ufsd7-1896-1968-b0554`), `S0070_1` (NYSA B0554-82 Box 13 BOCES container overview, intentionally unlinked), and `S0071_1` (Gates Common School District No. 3 dissolution / Gates–Chili UFSD No. 1 annexation cover, replacing OCR `Morroe County`). Added 9 rows to `item-flags.csv`, +14 net rows to `item-places.csv`, updated 6 leads, and added 3 verified follow-up leads (`dutchess-rhinebeck-mra-schoolhouses`, `albany-colonie2-1930-minutes`, `monroe-gates3-annexation`).
  - **Rebuilt atlas counts** (`_data/atlas.json` 671 KB, `assets/atlas/geo.js` 36 KB, zero problems): **301 records** (160 ledger, 97 outside, 25 nysta, 12 archive, 7 state), **295 places** (`6 exact`, `4 approximate`, `112 locality`, `166 town`, `7 unresolved`), **62 county accounts** (215 sources), **76 of 313 items linked to places**, **79 flagged items** (20 checked against photographs across 23 rows; 59 unchecked-only repetition flags), **36 leads**.

## 2026-12-12 — archive visual refresh

- Put search and mobile Map, Dates and Results links before the map. Use a one-row masthead with a native menu on phones.
- Give the archive a clearer type hierarchy and lighter surfaces; keep the existing pin shapes, control IDs, timeline filters and evidence data.
- Keep the legend and secondary filters closed until requested so neither covers the map or pushes the results out of view.
- Verify Jekyll, iPhone-width WebKit and desktop Chromium before opening the PR. Follow up on a physical phone after deployment.
- Follow-up: the phone Results shortcut lands at the heading, before filters and counts. Opening a place or county moves keyboard focus to its details; closing returns focus to Results.

---

## update 2026-12-27

Branch `batch/2026-12-27-colonie-gates-rhinebeck`.

- **2 new NRHP / NHL + NYS SAM rooftop `exact` schoolhouse sites and 2 `unresolved` sites** added to `atlas/data/places.csv` and `atlas/data/records-2026-12.json`:
  - `dutchess-rhinebeck-hook-schoolhouse` (Hook / North Hook Schoolhouse, 543 River Rd, Rhinebeck, NRIS `#90002219` / HRNHLD `RB 6171` + Rhinebeck Town MRA `property G` + NYS Address Points `DUTC035628`), preserving the `ca. 1877` (MRA) vs. `1887` (gable apex) construction-date discrepancy and noting that neither source prints the literal word `unmoved`.
  - `dutchess-rhinebeck-ellerslie-schoolhouse` (Ellerslie / Morton Schoolhouse, 383 Morton Rd, Rhinebeck, NRIS `#90002219` / HRNHLD `RB 6069` + 2014 MRA Update `02716-0170` + NYS Address Points `DUTC048704`), separating its construction-date variance (`c. 1840s` / `c. 1845` / `ca. 1860`), 1903–04 pupil booklet, Feb. 1942 Asher photo, and residential conversion.
  - `dutchess-rhinebeck-stone-church-schoolhouse` (St. Peter's Lutheran / Stone Church Schoolhouse on U.S. Route 9, NRIS `#75001182`) kept `unresolved` because the `#75001182` nomination PDF is not yet digitized on NPGallery (NAID `75312584`).
  - `albany-colonie-roessleville-school` (Roessleville School, Stop 28 Schenectady Rd, Colonie District No. 2) kept `unresolved` under `Roessleville` (`Albany` County) because no NRHP, Pomeroy, or municipal survey confirms an unmoved 1930 building on Schenectady Road / Central Avenue.
- **7 archival items photo-verified** against raw scans in `STUDIO/raw/scans/Kheel Center/img/` (`S0068_1`, `S0068-002`, `S0068_3`, `S0068_005`, `S0071_2`, `S0061`, `S0062`), adding 11 rows to `atlas/data/item-flags.csv` and +10 net rows to `atlas/data/item-places.csv`:
  - Colonie District No. 2 / Roessleville UFSD (`S0068_1` Feb. 11, 1930 petition rec'd Apr. 9, 1930; `S0068-002` Feb. 21 notice from Stop 28 Schenectady Rd; `S0068_3` & `S0068_005` March 21, 1930 special meeting minutes, 306–202 vote, 1:15 A.M. adjournment, April 1 notarization) documented in `albany-colonie2-1930-ufsd` alongside the Dec. 20, 1948 / Feb. 5, 1949 South Colonie CSD No. 1 centralization (`albany-colonie-south-central-1948`).
  - Gates District No. 3 dissolution / UFSD No. 1 annexation (`S0071_2` Objectants exhibit index: April 28, 1950 meeting minutes, 8 affidavits, Aug. 1927 & Jan. 1948 Gates maps, July 18, 1928 / Dec. 18, 1930 Rochester surveys, Jan. 8, 1931 Rochester Bd. of Ed. resolution) documented in `monroe-gates3-1950-annexation` alongside the Jan. 1, 1919 Lincoln Park / School No. 44 annexation to Rochester and Nov.–Dec. 1955 Gates–Chili CSD No. 1 centralization (`monroe-gates-chili-1955-centralization`).
  - Munsey Park (`S0061`: Hasset Realty Corp. May 1928 map with red-ink May 1, 1930 Manhasset School District note, correcting hallucinated `1917` / `Stout Realty`) and North Hempstead District 6 (`S0062`: undated Richard Schermerhorn Jr. zoning map, removing hallucinated `Town Clerk stamp`) updated in `item-flags.csv`, `item-places.csv`, and `leads.csv`.
- **County accounts & leads:** updated `Albany`, `Dutchess`, and `Monroe` in `atlas/data/county-accounts.json` and `atlas/data/mentions-accounts.csv`; resolved `albany-colonie2-1930-minutes` and `monroe-gates3-annexation` in `atlas/data/leads.csv`, updated `dutchess-rhinebeck-mra-schoolhouses`, `nassau-munsey-park`, and `nassau-north-hempstead6`, and added `albany-colonie-roessleville-site`.
- **Rebuilt atlas counts** (`_data/atlas.json` 713 KB, `assets/atlas/geo.js` 36 KB, 0 problems): **308 records** (160 ledger, 102 outside, 25 nysta, 14 archive, 7 state), **301 places** (`8 exact`, `4 approximate`, `114 locality`, `166 town`, `9 unresolved`), **62 county accounts** (222 sources), **77 of 313 items linked to places**, **84 flagged items** (27 photo-verified across 34 rows; 57 unchecked-only repetition flags), **35 open leads**.
- **Next:** pull un-digitized NRIS `#75001182` nomination PDF for St. Peter's Lutheran / Stone Church schoolhouse (Rhinebeck), verify the 1930 Roessleville School parcel at Stop 28 Schenectady Road, and advance the remaining Nassau A3247-87 map leads (`S0060_001`, `S0061`, `S0062`, `S0063-001`).
