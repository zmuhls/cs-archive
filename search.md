---
layout: default
title: Search
description: Search places, records and the machine-read text of every item.
permalink: /search/
---
<div class="page">
  <header class="page-head">
    <h1>Search</h1>
    <p class="lede">Places and records are checked against their sources. Item text is machine-read, so a match there tells you where to look, not what the page says.</p>
  </header>
  <form class="search-box" role="search" onsubmit="return false">
    <label class="skip" for="search-input">Search the archive</label>
    <input type="search" id="search-input" placeholder="A town, a district, a name or a word" autocomplete="off" autofocus>
  </form>
  <p id="search-status" role="status" aria-live="polite" class="small"></p>
  <div class="search-results" id="search-results"></div>
  <noscript><p class="notice">Search needs JavaScript. You can read every place on the <a href="{{ '/places/' | relative_url }}">places page</a> and every item under <a href="{{ '/browse/' | relative_url }}">Items</a>.</p></noscript>
</div>
<script>
window.CSA_SEARCH = {
  map: {{ '/map/' | relative_url | jsonify }},
  places: [{% for p in site.data.atlas.places %}{"id": {{ p.id | jsonify }}, "name": {{ p.name | jsonify }}, "county": {{ p.county | jsonify }}, "precision": {{ p.precision | jsonify }}}{% unless forloop.last %},{% endunless %}{% endfor %}],
  records: [{% for r in site.data.atlas.records %}{"id": {{ r.id | jsonify }}, "title": {{ r.title | jsonify }}, "when": {{ r.event_label | jsonify }}, "text": {{ r.summary | append: ' ' | append: r.source_locator | jsonify }}}{% unless forloop.last %},{% endunless %}{% endfor %}],
  items: [{% for a in site.artifacts %}{"id": {{ a.artifact_id | jsonify }}, "title": {{ a.title | remove: '"' | jsonify }}, "url": {{ a.url | relative_url | jsonify }}, "label": {{ a.notes | append: ' ' | append: a.location | jsonify }}, "text": {{ a.content | strip_html | normalize_whitespace | truncate: 2400, '' | jsonify }}}{% unless forloop.last %},{% endunless %}{% endfor %}]
};
(function () {
  var S = window.CSA_SEARCH, input = document.getElementById('search-input'), out = document.getElementById('search-results'), status = document.getElementById('search-status');
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function has(text, words) { text = text.toLowerCase(); return words.every(function (w) { return text.indexOf(w) >= 0; }); }
  function snippet(text, word) {
    var i = text.toLowerCase().indexOf(word); if (i < 0) return '';
    var start = Math.max(0, i - 60);
    return (start ? '… ' : '') + esc(text.slice(start, i + 90)) + ' …';
  }
  function run() {
    var q = input.value.trim(), words = q.toLowerCase().split(/\s+/).filter(Boolean);
    history.replaceState(null, '', q ? '#q=' + encodeURIComponent(q) : location.pathname);
    if (q.length < 2) { out.innerHTML = ''; status.textContent = 'Type at least two letters.'; return; }
    var places = S.places.filter(function (p) { return has(p.name + ' ' + p.county, words); });
    var records = S.records.filter(function (r) { return has(r.title + ' ' + r.text, words); });
    var titled = [], inText = [];
    S.items.forEach(function (a) { if (has(a.title + ' ' + a.label + ' ' + a.id, words)) titled.push(a); else if (has(a.text, words)) inText.push(a); });
    status.textContent = places.length + ' places, ' + records.length + ' records, ' + (titled.length + inText.length) + ' items';
    var html = '';
    if (places.length) html += '<h2>Places</h2><ul class="link-list">' + places.slice(0, 40).map(function (p) {
      return '<li><a href="' + S.map + '#place=' + esc(p.id) + '">' + esc(p.name) + '</a>' + (p.county ? ', ' + esc(p.county) + ' County' : '') + (p.precision === 'unresolved' ? ' <span class="tag warn">Named but not placed</span>' : '') + '</li>'; }).join('') + '</ul>';
    if (records.length) html += '<h2>Records on the map</h2><ul class="link-list">' + records.slice(0, 60).map(function (r) {
      return '<li><a href="' + S.map + '#record=' + esc(r.id) + '">' + esc(r.title) + '</a><span class="why">' + esc(r.when) + '</span></li>'; }).join('') + '</ul>';
    if (titled.length) html += '<h2>Items, matched in the title or label</h2><ul class="link-list">' + titled.slice(0, 60).map(function (a) {
      return '<li><a href="' + esc(a.url) + '">' + esc(a.title) + '</a><span class="why">Item ' + esc(a.id) + '</span></li>'; }).join('') + '</ul>';
    if (inText.length) html += '<h2>Items, matched only in machine-read text</h2><p class="small">Read the photograph before relying on these.</p><ul class="link-list">' + inText.slice(0, 60).map(function (a) {
      return '<li><a href="' + esc(a.url) + '">' + esc(a.title) + '</a><span class="why">' + snippet(a.text, words[0]) + '</span></li>'; }).join('') + '</ul>';
    out.innerHTML = html || '<p>Nothing matches. Try a town name or a shorter word.</p>';
  }
  var timer; input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 150); });
  var start = /[#&]q=([^&]*)/.exec(location.hash); if (start) { input.value = decodeURIComponent(start[1]); run(); }
})();
</script>
