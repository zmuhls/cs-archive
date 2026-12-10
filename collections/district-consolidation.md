---
layout: single
title: District Consolidation Records
description: School district consolidation data from 29 New York counties
permalink: /collections/district-consolidation/
---

This collection contains school district consolidation tables from NYS Archives Series B0494. The records document the reorganization of rural school districts across New York State, organized by county.

<p class="collection-actions">
  <a class="btn" href="{{ '/collections/district-consolidation-by-county/' | relative_url }}">Browse tables by county</a>
  <a class="btn quiet" href="{{ '/map/' | relative_url }}#collection=ledger">See checked entries on the map</a>
</p>

## Overview

- **Source:** NYS Archives Series B0494
- **Coverage:** 29 New York counties
- **Document Type:** Tabular records and administrative data
- **Pages:** 116 total

## Table Types

The consolidation records include several types of data tables:

- **Union Free Schools** - Schools formed by union of common school districts
- **Town School Units** - School districts organized at the town level
- **Consolidated Districts** - Merged school districts
- **Central Rural Schools** - Centralized schools serving rural areas

## Browse by County

Select a county below to view its consolidation records, or use the [county browse page]({{ '/browse/by-county/' | relative_url }}) for the full listing.

{% assign county_artifacts = site.artifacts | where_exp: "item", "item.county != nil" | group_by: "county" | sort: "name" %}

<div class="county-grid">
{% for group in county_artifacts %}
<div class="county-item">
  <strong>{{ group.name }}</strong>
  <span class="count">{{ group.items.size }} {% if group.items.size == 1 %}item{% else %}items{% endif %}</span>
</div>
{% endfor %}
</div>

<style>
.collection-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 1rem 0 1.5rem;
}

.county-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 0.75rem;
  margin: 1.5rem 0;
}

.county-item {
  padding: 0.75rem;
  background: var(--ivory);
  border: 1px solid var(--rule);
  border-radius: 3px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font: 0.9375rem/1.3 var(--sans);
}

.county-item .count {
  font-size: 0.8125rem;
  color: var(--shadow);
  font-variant-numeric: tabular-nums;
}
</style>
