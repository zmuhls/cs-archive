---
layout: home
title: Common School Archive
description: Records of New York's school districts from the 1810s to the 1950s, mapped to the towns and villages they name.
atlas: true
---
<div class="page">
  <header class="page-head home-intro">
    <p class="archive-kicker">New York State · 1810s–1950s</p>
    <h1>How New York's school districts were made, merged and remembered</h1>
    <p class="lede">District minutes, a state register of consolidations, teachers' association papers and local histories from the 1810s to the 1950s. Each record is tied to the town or village it names, as closely as the evidence allows.</p>
  </header>

  <section aria-labelledby="home-map">
    <h2 id="home-map" style="margin-top:0">Start with a place</h2>
    <p class="prose">Choose a pin or county to see what the archive holds. Select a period or enter a range of years to narrow the map.</p>
    {% include atlas-app.html mode="compact" %}
    <p style="margin-top:1rem"><a class="btn" href="{{ '/map/' | relative_url }}">Open map and records</a>
      <a class="btn quiet" href="{{ '/timeline/' | relative_url }}">Read the timeline essay</a></p>
  </section>

  <section aria-labelledby="home-counts">
    <h2 id="home-counts">What is here</h2>
    {% assign c = site.data.atlas.counts %}
    <div class="table-scroll"><table>
      <thead><tr><th>In the archive</th><th>Count</th><th>What that means</th></tr></thead>
      <tbody>
        <tr><td><a href="{{ '/map/' | relative_url }}">Dated and undated records</a></td><td>{{ c.records }}</td><td>Events, ledger entries and collections, each with a source and a note on what was checked</td></tr>
        <tr><td><a href="{{ '/places/' | relative_url }}">Places named</a></td><td>{{ c.places }}</td><td>{{ c.places_by_precision.exact }} verified building {% if c.places_by_precision.exact == 1 %}site{% else %}sites{% endif %}, {{ c.places_by_precision.approximate }} approximate building {% if c.places_by_precision.approximate == 1 %}site{% else %}sites{% endif %}, {{ c.places_by_precision.locality }} villages and hamlets, {{ c.places_by_precision.town }} towns, {{ c.places_by_precision.unresolved }} named but not yet placed</td></tr>
        <tr><td><a href="{{ '/counties/' | relative_url }}">County accounts</a></td><td>{{ c.accounts }}</td><td>A short sourced account for every county, {{ c.account_sources }} sources in all</td></tr>
        <tr><td><a href="{{ '/browse/' | relative_url }}">Photographed items</a></td><td>{{ c.items }}</td><td>Pages and pamphlets with machine-read text; {{ c.items_flagged }} carry a warning about that text</td></tr>
        <tr><td><a href="{{ '/collections/district-consolidation/' | relative_url }}">State register pages</a></td><td>{{ c.ledger_pages }}</td><td>An excerpt covering {{ c.ledger_counties }} counties, Broome through Onondaga, not the whole state</td></tr>
      </tbody>
    </table></div>
  </section>

  <section aria-labelledby="home-collections">
    <h2 id="home-collections">Collections</h2>
    <ul class="cards feature">
      <li class="card"><a href="{{ '/collections/nys-teachers-association/' | relative_url }}">
        <div class="thumb"><img src="{{ '/derived/thumbs/IMG_0635.jpeg' | relative_url }}" alt="" loading="lazy"></div>
        <div class="body"><h3>Teachers' association papers</h3><p>Meeting proceedings, programs and advocacy from the New York State Teachers' Association, 1845 to the 1940s.</p></div></a></li>
      <li class="card"><a href="{{ '/collections/local-district-governance/' | relative_url }}">
        <div class="thumb"><img src="{{ '/derived/thumbs/IMG_3863.jpeg' | relative_url }}" alt="" loading="lazy"></div>
        <div class="body"><h3>District minutes</h3><p>Handwritten minutes from a rural district in Delaware County in the 1810s and a Long Island board in the 1920s and 1930s.</p></div></a></li>
      <li class="card"><a href="{{ '/collections/administrative-data/' | relative_url }}">
        <div class="thumb"><img src="{{ '/derived/thumbs/IMG_3428.jpeg' | relative_url }}" alt="" loading="lazy"></div>
        <div class="body"><h3>State registers and notecards</h3><p>The state's own running record of district consolidations, by county, and its notecard index of districts.</p></div></a></li>
    </ul>
  </section>

  <section class="prose" aria-labelledby="home-read">
    <h2 id="home-read">How to read it</h2>
    <p>A pin marks the town, village or building site a record names. Solid square pins mark verified schoolhouse lots; dashed squares mark approximate stand-ins or relocated reuse markers; circles mark towns or communities, never district boundaries. Where a record names a building that cannot be located, the map says so and gives the reason.</p>
    <p>Text on item pages was read by a machine. It is kept for searching and shown behind a control, apart from anything a person has checked. Read <a href="{{ '/about/' | relative_url }}">how the archive is made</a>, the <a href="https://github.com/{{ site.repository }}/blob/main/research/common-school-handoff/REPORT.md">research report</a>, or the <a href="https://github.com/{{ site.repository }}/tree/main/research/common-school-handoff/exports">December 2026 location discovery exports</a>.</p>
  </section>
</div>
