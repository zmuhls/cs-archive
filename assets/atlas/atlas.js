/* Common School Archive: map, date strip and synchronized list.
   One state object drives the pins, the list and the date strip, so a filter
   set in one place always shows the same records in the others.
   The address bar keeps the state (#county=Monroe, #place=..., #from=1843&to=1844). */
(function () {
  'use strict';

  var D = window.CSA;
  var root = document.getElementById('atlas');
  if (!root) return;
  if (!D) {
    document.getElementById('map-fail').hidden = false;
    document.getElementById('map-fail').textContent = 'Archive data could not load. Try reloading, or use the places and county pages.';
    return;
  }

  var MODE = root.dataset.mode || 'full';
  var FULL = MODE === 'full';
  var LIST_ONLY = FULL && new URLSearchParams(location.search).get('nomap') === '1';
  var MAP_URL = root.dataset.mapUrl || '';
  var Y0 = 1800, Y1 = 1960;
  var $ = function (id) { return document.getElementById(id); };

  // ---------------------------------------------------------------- data

  var places = {}, records = {}, leads = {};
  D.places.forEach(function (p) { places[p.id] = p; p.children = []; });
  D.places.forEach(function (p) { if (p.within_id && places[p.within_id]) places[p.within_id].children.push(p.id); });
  D.leads.forEach(function (l) { leads[l.id] = l; });
  var label = { type: {}, collection: {}, precision: {}, help: {} };
  D.types.forEach(function (t) { label.type[t.key] = t.label; });
  D.collections.forEach(function (c) { label.collection[c.key] = c.label; });
  D.precisions.forEach(function (p) { label.precision[p.key] = p.label; label.help[p.key] = p.help; });
  label.precision.county = 'County only';
  var eras = {};
  D.eras.forEach(function (e) { eras[e.key] = e; });
  var countyNames = D.counties.map(function (c) { return c.name; });

  D.records.forEach(function (r) {
    records[r.id] = r;
    r.dated = r.event_start != null;
    r.unsure = !!r.certainty;
    var names = r.places.map(function (l) { return (places[l.id].name || '') + ' ' + (l.as_written || ''); }).join(' ');
    r.text = [r.title, r.summary, r.kind, r.counties.join(' '), names, r.source_locator, r.event_label].join(' ').toLowerCase();
    r.precisions = r.places.map(function (l) { return places[l.id].precision; });
    if (!r.places.length && r.county) r.precisions.push('county');
  });
  var recordList = D.records.slice().sort(function (a, b) {
    if (a.dated !== b.dated) return a.dated ? -1 : 1;
    if (a.dated && a.event_start !== b.event_start) return a.event_start - b.event_start;
    return a.title.localeCompare(b.title);
  });

  // --------------------------------------------------------------- state

  var blank = { from: null, to: null, undated: false, county: '', type: '', collection: '', precision: '', q: '', tab: 'records', place: '', record: '' };
  var state = Object.assign({}, blank);

  function readHash() {
    var next = Object.assign({}, blank);
    var params = new URLSearchParams(location.hash.replace(/^#/, ''));
    var era = params.get('era') || params.get('period');
    if (era === 'unknown' || era === 'undated' || params.get('undated') === '1') next.undated = true;
    else if (eras[era]) { next.from = eras[era].start; next.to = eras[era].end; }
    var from = parseInt(params.get('from'), 10), to = parseInt(params.get('to'), 10);
    if (from >= Y0 && from <= Y1) { next.from = from; next.to = to >= from && to <= Y1 ? to : Y1; }
    else if (to >= Y0 && to <= Y1) { next.from = Y0; next.to = to; }
    var county = params.get('county') || '';
    if (countyNames.indexOf(county) >= 0) next.county = county;
    if (label.type[params.get('type')]) next.type = params.get('type');
    var coll = params.get('collection') || params.get('source');
    if (label.collection[coll]) next.collection = coll;
    if (label.precision[params.get('precision')]) next.precision = params.get('precision');
    next.q = params.get('q') || '';
    if (params.get('tab') === 'places') next.tab = 'places';
    if (places[params.get('place')]) next.place = params.get('place');
    if (records[params.get('record')]) next.record = params.get('record');
    return next;
  }

  function hashFor(s) {
    var params = new URLSearchParams();
    if (s.place) params.set('place', s.place);
    if (s.county) params.set('county', s.county);
    if (s.record) params.set('record', s.record);
    if (s.undated) params.set('undated', '1');
    else if (s.from != null) { params.set('from', s.from); params.set('to', s.to); }
    if (s.type) params.set('type', s.type);
    if (s.collection) params.set('collection', s.collection);
    if (s.precision) params.set('precision', s.precision);
    if (s.q) params.set('q', s.q);
    if (s.tab === 'places') params.set('tab', 'places');
    var text = params.toString();
    return text ? '#' + text : '';
  }

  function setState(change, push) {
    Object.assign(state, change);
    var hash = hashFor(state);
    if (hash !== location.hash) {
      var url = location.pathname + location.search + hash;
      if (push) history.pushState(null, '', url); else history.replaceState(null, '', url);
    }
    render();
  }

  // ------------------------------------------------------------ matching

  function inDates(r) {
    if (state.undated) return !r.dated;
    if (state.from == null) return true;
    return r.dated && r.event_end >= state.from && r.event_start <= state.to;
  }
  function tokens() { return state.q.toLowerCase().split(/\s+/).filter(Boolean); }
  function matchesOther(r, words) {
    if (state.type && r.types.indexOf(state.type) < 0) return false;
    if (state.collection && r.collection !== state.collection) return false;
    if (state.county && r.counties.indexOf(state.county) < 0) return false;
    if (state.precision && r.precisions.indexOf(state.precision) < 0) return false;
    if (state.place) {
      var ids = [state.place].concat(places[state.place].children);
      if (!r.places.some(function (l) { return ids.indexOf(l.id) >= 0; })) return false;
    }
    for (var i = 0; i < words.length; i++) if (r.text.indexOf(words[i]) < 0) return false;
    return true;
  }
  function narrowed() { return state.undated || state.from != null || state.type || state.collection || state.q; }

  // ------------------------------------------------------------- helpers

  function esc(text) {
    return String(text == null ? '' : text).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var MONTHS = 'January February March April May June July August September October November December'.split(' ');
  function longDate(iso) {
    var m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(iso);
    if (!m) return iso;
    if (m[3]) return MONTHS[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1];
    return m[2] ? MONTHS[+m[2] - 1] + ' ' + m[1] : m[1];
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function placeButton(id, text) {
    return '<button type="button" class="linkish" data-place="' + esc(id) + '">' + esc(text || places[id].name) + '</button>';
  }
  function countyButton(name) {
    return '<button type="button" class="linkish" data-county="' + esc(name) + '">' + esc(name) + ' County</button>';
  }
  function certaintyTag(r) {
    var text = { disputed: 'Date disputed', uncertain: 'Date uncertain', approximate: 'Date approximate', 'step-unstated': 'Step not stated' }[r.certainty];
    return text ? ' <span class="tag warn">' + text + '</span>' : '';
  }
  function sourceLink(r) {
    if (r.source_path) return '<a href="' + esc(D.base + r.source_path) + '">Open the collection page</a>';
    // A record tied to one page of a scanned volume opens that page's image. The PDF of the
    // whole volume is a large download, so it is offered second.
    if (r.scan_page_url) {
      return '<a href="' + esc(r.scan_page_url) + '" target="_blank" rel="noopener">Open the scan of page ' + r.scan_page + '</a>' +
        ' <span class="where">Also: <a href="' + esc(D.base + r.text_path) + '">machine-read text of this page</a>, ' +
        '<a href="' + esc(r.source_url) + '" target="_blank" rel="noopener">the whole volume as a PDF</a> (a large download).</span>';
    }
    var scan = /\/raw\/scans\//.test(r.source_url);
    return '<a href="' + esc(r.source_url) + '" target="_blank" rel="noopener">' + (scan ? 'Open the scan' : 'Open the source') + '</a>';
  }
  function itemLink(id) {
    var page = D.itemPages && D.itemPages[id];
    return page ? '<a href="' + esc(page.url) + '">' + esc(page.title.replace(/^"|"$/g, '')) + '</a>' : esc(id);
  }

  // ----------------------------------------------------------------- map

  var map = null, markers = {}, outlines = [], countyLayer = null, tiles = null, fitBounds = null;

  function pinStyle(p, count, on) {
    var zoom = map ? map.getZoom() : 7;
    var size = (5 + Math.min(11, 2.4 * Math.sqrt(count))) * (zoom < 7 ? 0.55 : zoom < 8.5 ? 0.75 : 1);
    if (p.precision === 'town') {
      return { radius: size + 2, color: on ? '#8a3b2a' : '#557044', weight: on ? 3.5 : 2, fillColor: '#557044', fillOpacity: count ? 0.22 : 0.06, opacity: count ? 1 : 0.6 };
    }
    return { radius: size, color: on ? '#8a3b2a' : '#fff9e9', weight: on ? 3.5 : 1.5, fillColor: '#19392b', fillOpacity: count ? 0.95 : 0.45 };
  }

  function initMap() {
    if (!window.L || !window.CSA_GEO) throw new Error('map library missing');
    var small = window.matchMedia('(max-width: 820px)').matches;
    map = L.map('atlas-map', { zoomSnap: 0.25, minZoom: 4, maxZoom: 16, scrollWheelZoom: FULL && !small, attributionControl: true });
    function reflow() { if (map) map.invalidateSize({ pan: false, debounceMoveend: true }); }
    if (window.ResizeObserver) {
      var observer = new ResizeObserver(reflow);
      observer.observe($('atlas-map'));
    } else window.addEventListener('resize', reflow);
    window.addEventListener('pageshow', reflow);
    function tileStatus(on) { $('tile-status').hidden = !on; }
    
    map.attributionControl.setPrefix(false);
    tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>; counties: U.S. Census'
    }).addTo(map);
    var tileFailed = false, tileSucceeded = false;
    tiles.on('loading', function () { tileFailed = false; tileSucceeded = false; });
    tiles.on('tileerror', function () { tileFailed = true; });
    tiles.on('tileload', function () { tileSucceeded = true; });
    tiles.on('load', function () {
      if (!tileFailed || tileSucceeded) return;
      // Let Leaflet finish processing the last tile before detaching its layer.
      setTimeout(function () {
        if (!map || !tileFailed || tileSucceeded || !map.hasLayer(tiles)) return;
        map.removeLayer(tiles);
        $('basemap').checked = false;
        tileStatus(true);
        if (countyLayer) countyLayer.setStyle(countyStyle);
      }, 0);
    });
    countyLayer = L.geoJSON(window.CSA_GEO.counties, {
      style: countyStyle,
      onEachFeature: function (feature, layer) {
        layer.on('click', function () { choose({ county: feature.properties.name, place: '', record: '' }); });
        layer.bindTooltip(feature.properties.name + ' County', { sticky: true, className: 'place-tip', direction: 'top' });
      }
    }).addTo(map);
    fitBounds = countyLayer.getBounds();
    map.fitBounds(fitBounds, { padding: [8, 8] });
    map.on('zoomend', function () { renderMap(lastCounts, lastMatching); });

    Object.keys(window.CSA_GEO.outlines || {}).forEach(function (key) {
      var record = D.records.filter(function (r) { return r.outline === key; })[0];
      var layer = L.geoJSON(window.CSA_GEO.outlines[key], {
        style: { color: '#9a7a1c', weight: 2, dashArray: '5 4', fillColor: '#c3ac72', fillOpacity: 0.25 }
      }).bindTooltip('<b>District outline traced from an old map</b><span>An interpretation, not a surveyed boundary</span>', { sticky: true, className: 'place-tip' })
        .on('click', function (e) { L.DomEvent.stopPropagation(e); if (record) choose({ record: record.id, tab: 'records' }, true); });
      outlines.push({ layer: layer, id: record && record.id });
    });

    D.places.forEach(function (p) {
      if (p.lat == null) return;
      var m;
      if (p.precision === 'approximate' || p.precision === 'exact') {
        var cls = p.precision === 'exact' ? 'site-pin is-exact' : 'site-pin';
        m = L.marker([p.lat, p.lon], { icon: L.divIcon({ className: cls, iconSize: [16, 16] }), keyboard: true, title: p.name });
      } else {
        m = L.circleMarker([p.lat, p.lon], pinStyle(p, 0, false));
      }
      m.on('click', function (e) { L.DomEvent.stopPropagation(e); choose({ place: p.id, record: '' }); });
      markers[p.id] = m;
    });
  }

  function countyStyle(feature) {
    var on = feature.properties.name === state.county;
    return on ? { color: '#17447d', weight: 3, fillColor: '#cfdef2', fillOpacity: 0.3 }
              : { color: '#66645b', weight: 1, fillColor: '#efeee9', fillOpacity: tiles && map && map.hasLayer(tiles) ? 0.04 : 0.55 };
  }

  var lastView = '', lastCounts = {}, lastMatching = [];
  function renderMap(placeCounts, matching) {
    if (!map) return;
    lastCounts = placeCounts;
    lastMatching = matching;
    var matchingIds = new Set(matching.map(function (r) { return r.id; }));
    outlines.forEach(function (o) {
      if ($('layer-outlines').checked && matchingIds.has(o.id)) { if (!map.hasLayer(o.layer)) o.layer.addTo(map); }
      else if (map.hasLayer(o.layer)) map.removeLayer(o.layer);
    });
    countyLayer.setStyle(countyStyle);
    var shown = 0;
    Object.keys(markers).forEach(function (id) {
      var p = places[id], m = markers[id], count = placeCounts[id] || 0;
      var visible = count > 0 || id === state.place;
      if (!visible && !narrowed()) visible = (!state.county || p.county === state.county);
      if (state.precision && p.precision !== state.precision && id !== state.place) visible = false;
      visible = visible && $('layer-places').checked;
      if (visible) {
        shown++;
        if (!map.hasLayer(m)) m.addTo(map);
        if (m.setStyle) m.setStyle(pinStyle(p, count, id === state.place));
        else if (m.getElement()) m.getElement().classList.toggle('is-on', id === state.place);
        if (m.setZIndexOffset) m.setZIndexOffset(id === state.place ? 1000 : p.precision === 'exact' ? 500 : 200);
        m.unbindTooltip();
        m.bindTooltip('<b>' + esc(p.name) + '</b><span>' + esc(label.precision[p.precision]) + (count ? ', ' + plural(count, 'record') : '') + '</span>', { className: 'place-tip', direction: 'top' });
        if (id === state.place && m.bringToFront) m.bringToFront();
      } else if (map.hasLayer(m)) map.removeLayer(m);
    });
    var view = state.place + '|' + state.county + '|' + state.record;
    if (view !== lastView) {
      lastView = view;
      var p = places[state.place];
      if (!p && state.record) {
        var firstPlaced = records[state.record].places.filter(function (l) { return places[l.id].lat != null || places[l.id].within_id; })[0];
        if (firstPlaced) p = places[firstPlaced.id];
      }
      var target = p && p.lat == null && p.within_id ? places[p.within_id] : p;
      if (target && target.lat != null) map.flyTo([target.lat, target.lon], Math.max(map.getZoom(), target.precision === 'town' ? 10 : target.precision === 'exact' ? 14 : 12), { duration: 0.6 });
      else if (state.county) countyLayer.eachLayer(function (l) { if (l.feature.properties.name === state.county) map.flyToBounds(l.getBounds(), { padding: [30, 30], duration: 0.6 }); });
    }
    return shown;
  }

  // ------------------------------------------------------------ timeline

  var bars = [];
  function pct(year) { return ((year - Y0) / (Y1 - Y0 + 1)) * 100; }

  function initTimeline() {
    var bandHtml = '', chipHtml = '<button type="button" class="chip" data-era="">All dates</button>', options = '<option value="">All dates</option>';
    D.eras.forEach(function (e) {
      bandHtml += '<div class="tl-band" style="left:' + pct(e.start) + '%;width:' + (pct(e.end + 1) - pct(e.start)) + '%" title="' + esc(e.label) + '"></div>';
      chipHtml += '<button type="button" class="chip" data-era="' + e.key + '">' + esc(e.label) + ' <span>' + e.start + '–' + e.end + '</span></button>';
      options += '<option value="' + e.key + '">' + esc(e.label) + ', ' + e.start + '–' + e.end + '</option>';
    });
    chipHtml += '<button type="button" class="chip" data-era="undated">Undated <span id="undated-n"></span></button>';
    options += '<option value="undated">Undated records</option><option value="custom" hidden>Chosen years</option>';
    $('tl-bands').innerHTML = bandHtml;
    $('tl-eras').innerHTML = chipHtml;
    $('era').innerHTML = options;

    var barHtml = '';
    for (var y = Y0; y <= Y1; y++) barHtml += '<div class="tl-bar"><i class="unsure"></i><i></i></div>';
    $('tl-bars').innerHTML = barHtml;
    bars = Array.prototype.slice.call($('tl-bars').children);

    var axis = '';
    for (var t = Y0; t <= Y1; t += 20) axis += '<span' + ((t - Y0) % 40 ? ' class="minor"' : '') + ' style="left:' + pct(t + (t === Y1 ? 1 : 0)) + '%">' + t + '</span>';
    $('tl-axis').innerHTML = axis;

    var events = D.records.filter(function (r) { return r.dated && r.types.indexOf('state') >= 0; })
      .sort(function (a, b) { return a.event_start - b.event_start; });
    $('tl-context').innerHTML = events.map(function (r) {
      return '<span class="tl-mark" data-record="' + esc(r.id) + '" style="left:' + pct(r.event_start + 0.5) + '%"></span>';
    }).join('');
    $('tl-event').innerHTML = '<option value="">Choose an event</option>' + events.map(function (r) {
      return '<option value="' + esc(r.id) + '">' + esc(r.event_start + ': ' + r.title) + '</option>';
    }).join('');

    [$('tl-from'), $('tl-to')].forEach(function (input) { input.min = Y0; input.max = Y1; });
    $('tl-from').value = Y0; $('tl-to').value = Y1;
    function onRange(e) {
      var from = +$('tl-from').value, to = +$('tl-to').value;
      if (from > to) { if (e.target.id === 'tl-from') { to = from; $('tl-to').value = to; } else { from = to; $('tl-from').value = from; } }
      setState(from <= Y0 && to >= Y1 ? { from: null, to: null, undated: false } : { from: from, to: to, undated: false });
    }
    var form = $('tl-form'), custom = $('tl-custom'), first = $('year-from'), last = $('year-to');
    [first, last].forEach(function (el) { el.min = Y0; el.max = Y1; });
    custom.addEventListener('click', function () {
      form.hidden = !form.hidden; custom.setAttribute('aria-expanded', String(!form.hidden));
      if (!form.hidden) {
        first.value = state.from == null ? Y0 : state.from;
        last.value = state.to == null ? Y1 : state.to;
        $('tl-error').hidden = true;
        first.focus();
      }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var start = +first.value, end = +last.value;
      $('tl-error').hidden = start <= end;
      if (start > end) { last.focus(); return; }
      setState({ from: start, to: end, undated: false, record: '' }, true);
      form.hidden = true; custom.setAttribute('aria-expanded', 'false'); custom.focus();
    });
    $('tl-from').addEventListener('input', onRange);
    $('tl-to').addEventListener('input', onRange);

    function pickEra(key) {
      if (key === 'undated') setState({ undated: true, from: null, to: null });
      else if (eras[key]) setState({ undated: false, from: eras[key].start, to: eras[key].end });
      else setState({ undated: false, from: null, to: null });
    }
    $('tl-eras').addEventListener('click', function (e) { var b = e.target.closest('[data-era]'); if (b) pickEra(b.dataset.era); });
    $('era').addEventListener('change', function () { pickEra(this.value); });
    $('tl-reset').addEventListener('click', function () { pickEra(''); });
    $('tl-events-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var id = $('tl-event').value;
      if (id && records[id]) choose({ record: id, place: '', county: '', tab: 'records' });
    });
  }

  function renderTimeline(matchOther, total, undatedCount) {
    var years = [], unsure = [], max = 1, y;
    for (y = Y0; y <= Y1; y++) { years.push(0); unsure.push(0); }
    matchOther.forEach(function (r) {
      if (!r.dated) return;
      var i = Math.min(Math.max(r.event_start, Y0), Y1) - Y0;
      years[i]++; if (r.unsure) unsure[i]++;
      if (years[i] > max) max = years[i];
    });
    var from = state.from == null ? Y0 : state.from, to = state.from == null ? Y1 : state.to;
    bars.forEach(function (bar, i) {
      var year = Y0 + i, sure = years[i] - unsure[i];
      bar.children[0].style.height = unsure[i] ? Math.max(8, (unsure[i] / max) * 100) + '%' : '0';
      bar.children[1].style.height = sure ? Math.max(8, (sure / max) * 100) + '%' : '0';
      bar.classList.toggle('out', state.undated || year < from || year > to);
    });
    var win = $('tl-window');
    win.style.left = pct(from) + '%';
    win.style.right = (100 - pct(to + 1)) + '%';
    win.classList.toggle('full', state.from == null);
    $('tl-from').value = from; $('tl-to').value = to;

    var key = state.undated ? 'undated' : '';
    if (state.from != null) {
      key = 'custom';
      D.eras.forEach(function (e) { if (e.start === state.from && e.end === state.to) key = e.key; });
    }
    $('era').value = key;
    Array.prototype.forEach.call($('tl-eras').children, function (chip) { chip.setAttribute('aria-pressed', String(chip.dataset.era === key)); });
    var undatedN = $('undated-n'); if (undatedN) undatedN.textContent = undatedCount;
    $('tl-reset').hidden = !(state.undated || state.from != null);

    var readout;
    if (state.undated) readout = '<b>Undated</b> ' + plural(total, 'record') + '<span class="long"> with no event date</span>';
    else if (state.from != null) readout = '<b class="keep">' + (state.from === state.to ? state.from : state.from + '–' + state.to) + '</b><span class="long"> ' + plural(total, 'record') + '</span>';
    else readout = '<b>All dates</b> ' + (total - undatedCount) + ' dated<span class="long"> ' + (total - undatedCount === 1 ? 'record' : 'records') + '</span>, ' + undatedCount + ' undated';
    $('tl-readout').innerHTML = readout;
    Array.prototype.forEach.call($('tl-context').children, function (mark) { mark.classList.toggle('is-active', mark.dataset.record === state.record); });
  }

  // ---------------------------------------------------------------- list

  function recordHtml(r, link) {
    var where;
    if (r.places.length) {
      where = r.places.slice(0, 6).map(function (l) { return placeButton(l.id); }).join(', ') + (r.places.length > 6 ? ' and ' + (r.places.length - 6) + ' more' : '');
    } else if (r.county) where = 'Filed under ' + countyButton(r.county);
    else where = 'Statewide';
    var context = link && link.as_written ? '<p class="rec-where">Named as “' + esc(link.as_written) + '”' + (link.role ? ' (' + esc(link.role) + ')' : '') + '</p>' : '';
    var open = r.id === state.record;
    return '<article class="rec' + (open ? ' is-target' : '') + '" id="rec-' + r.id + '">' +
      '<h3><button type="button" class="rec-toggle" data-toggle="' + r.id + '" aria-expanded="' + open + '">' + esc(r.title) + '</button></h3>' +
      '<p class="rec-when">' + esc(r.event_label) + certaintyTag(r) + '</p>' +
      '<p class="rec-where">' + where + '</p>' + context +
      '<div class="rec-more"' + (open ? '' : ' hidden') + '>' + (open ? detailHtml(r) : '') + '</div></article>';
  }

  function detailHtml(r) {
    var html = '<p class="summary">' + esc(r.summary) + '</p><dl>';
    html += '<dt>Source</dt><dd>' + esc(r.source_locator) + '. ' + sourceLink(r);
    if (r.extra_sources) html += '<ul>' + r.extra_sources.map(function (s) { return '<li>' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.label) + '</a>' : esc(s.label)) + '</li>'; }).join('') + '</ul>';
    html += '</dd>';
    html += '<dt>Record type</dt><dd>' + esc(r.kind) + '. ' + r.types.map(function (t) { return '<span class="tag">' + esc(label.type[t]) + '</span>'; }).join(' ') + '</dd>';
    if (r.stages && r.stages.length) {
      html += '<dt>Event dates</dt><dd><ul>' + r.stages.map(function (s) { return '<li>' + esc(longDate(s.date)) + ': ' + esc(label.type[s.type]) + ' <span class="where">(source says “' + esc(s.label) + '”)</span></li>'; }).join('') + '</ul></dd>';
    }
    if (r.places.length) {
      html += '<dt>Places named</dt><dd><ul>' + r.places.map(function (l) {
        var p = places[l.id];
        return '<li>' + placeButton(l.id) + ' <span class="tag' + (p.precision === 'unresolved' ? ' warn' : '') + '">' + esc(label.precision[p.precision]) + '</span>' +
          (l.as_written && l.as_written !== p.name ? ' as “' + esc(l.as_written) + '”' : '') + (l.role ? ', ' + esc(l.role) : '') + '</li>';
      }).join('') + '</ul></dd>';
    }
    if (r.place_note) html += '<dt>About the place</dt><dd>' + esc(r.place_note) + '</dd>';
    if (r.pages) {
      html += '<dt>Scan pages</dt><dd><ul class="pages">' + r.pages.map(function (pg) {
        return '<li><a' + (pg.dup ? ' class="dup" title="Retake of page ' + pg.dup + '"' : '') + ' href="' + esc(D.scan_base + '#page=' + pg.n) + '" target="_blank" rel="noopener">' + pg.n + '</a></li>';
      }).join('') + '</ul></dd>';
    }
    if (r.items && r.items.length) html += '<dt>Items in the archive</dt><dd><ul>' + r.items.map(function (i) { return '<li>' + itemLink(i) + '</li>'; }).join('') + '</ul></dd>';
    html += '<dt>Verification</dt><dd>' + esc(r.review) + '</dd>';
    if (r.record_label) html += '<dt>Record date</dt><dd>' + esc(r.record_label) + '</dd>';
    return html + '</dl>';
  }

  function renderRecords(matching) {
    if (!matching.length) return '<p class="empty">No records match. Widen the dates or clear a filter.</p>';
    var links = {};
    if (state.place) matching.forEach(function (r) { r.places.forEach(function (l) { if (l.id === state.place) links[r.id] = l; }); });
    return matching.map(function (r) { return recordHtml(r, links[r.id]); }).join('');
  }

  function renderPlaces(placeCounts) {
    var words = tokens(), groups = {}, order = [];
    D.places.forEach(function (p) {
      var count = placeCounts[p.id] || 0;
      var nameHit = words.length && words.every(function (w) { return p.name.toLowerCase().indexOf(w) >= 0; });
      if (state.precision && p.precision !== state.precision) return;
      if (state.county && p.county !== state.county && !count) return;
      if (!count && !nameHit && (narrowed() || state.place)) return;
      var key = p.county || 'Not yet tied to a county';
      if (!groups[key]) { groups[key] = []; order.push(key); }
      groups[key].push(p);
    });
    if (!order.length) return '<p class="empty">No places match. Widen the dates or clear a filter.</p>';
    return order.map(function (key) {
      return '<section class="place-group"><h3>' + esc(key) + (key.indexOf(' ') < 0 || countyNames.indexOf(key) >= 0 ? ' County' : '') + '</h3>' + groups[key].map(function (p) {
        var bits = [];
        if (placeCounts[p.id]) bits.push(plural(placeCounts[p.id], 'record'));
        if (p.items.length) bits.push(plural(p.items.length, 'item'));
        return '<div class="place-line"><span>' + placeButton(p.id) + ' <span class="tag' + (p.precision === 'unresolved' ? ' warn' : '') + '">' + esc(label.precision[p.precision]) + '</span></span><small>' + bits.join(', ') + '</small></div>';
      }).join('') + '</section>';
    }).join('');
  }

  // --------------------------------------------------------------- focus

  function placeFocus(p) {
    var html = '<div class="focus-top"><span>' + esc(label.precision[p.precision]) + (p.county ? ' · ' + countyButton(p.county) : '') + '</span><button type="button" class="linkish" data-close="place" aria-label="Close place details">Close</button></div>';
    html += '<h2 tabindex="-1">' + esc(p.name) + '</h2>';
    var evidence = p.note ? '<p>' + esc(p.note) + '</p>' : '';
    if (p.precision === 'unresolved') {
      if (p.within_id) evidence += '<p>Mapped under ' + placeButton(p.within_id) + '.</p>';
    } else if (p.coord_source) {
      evidence += '<p class="where">Location source: ' + (p.coord_source_url ? '<a href="' + esc(p.coord_source_url) + '" target="_blank" rel="noopener">' + esc(p.coord_source) + '</a>' : esc(p.coord_source)) + ' (' + p.lat.toFixed(4) + ', ' + p.lon.toFixed(4) + ').</p>';
    }
    if (evidence) html += '<details class="place-evidence"><summary>Sources &amp; notes</summary>' + evidence + '</details>';
    if (p.children.length) {
      html += '<h3>Named here but not placed</h3><ul>' + p.children.map(function (id) { return '<li>' + placeButton(id) + '. ' + esc(places[id].note) + '</li>'; }).join('') + '</ul>';
    }
    if (p.leads.length) html += '<h3>Open questions</h3><ul>' + p.leads.map(leadHtml).join('') + '</ul>';
    if (p.items.length) html += '<h3>Items in the archive that name it</h3><ul>' + p.items.map(function (i) { return '<li>' + itemLink(i) + '</li>'; }).join('') + '</ul>';
    if (p.accounts.length) html += '<p>Named in the account of ' + p.accounts.map(countyButton).join(', ') + '.</p>';
    return html;
  }

  function leadHtml(id) {
    var l = leads[id];
    return '<li><strong>' + esc(l.kind) + '.</strong> ' + esc(l.question) + (l.source_url ? ' <a href="' + esc(l.source_url) + '" target="_blank" rel="noopener">' + esc(l.source_label) + '</a>' : '') + '</li>';
  }

  function countyFocus(name) {
    var account = D.accounts[name], row = D.counties.filter(function (c) { return c.name === name; })[0];
    var mapControl = LIST_ONLY ? '<a class="linkish to-map-view" href="' + esc(MAP_URL + hashFor(state)) + '">Map view</a>' : '<button type="button" class="linkish to-map" data-top="1">Back to the map</button>';
    var html = '<div class="focus-top"><span>' + plural(row.records, 'record') + ', ' + plural(row.places, 'place') + ' named</span><span>' + mapControl + ' <button type="button" class="linkish" data-close="county">Close</button></span></div>';
    html += '<h2 tabindex="-1">' + esc(name) + ' County</h2>';
    if (account) {
      var paras = account.paragraphs.map(function (text) {
        return '<p>' + esc(text).replace(/\[(\d+)\]/g, '<button type="button" class="cite" data-cite="$1" aria-label="Source $1">[$1]</button>') + '</p>';
      });
      html += '<div class="account">' + paras[0];
      if (paras.length > 1) html += '<details><summary class="linkish">Read the rest of the account</summary>' + paras.slice(1).join('') + '</details>';
      html += '</div><details><summary class="linkish">' + plural(account.sources.length, 'source') + ' for this account</summary><ol class="srcs">' + account.sources.map(function (s, i) {
        return '<li id="cite-' + (i + 1) + '"><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + '</a>. ' + esc(s.locator) + '</li>';
      }).join('') + '</ol></details>';
      if (account.places.length) html += '<h3>Places the account names</h3><p>' + account.places.map(function (l) { return placeButton(l.id); }).join(', ') + '</p>';
    }
    var open = D.leads.filter(function (l) { return l.county === name; });
    if (open.length) html += '<h3>Open questions</h3><ul>' + open.map(function (l) { return leadHtml(l.id); }).join('') + '</ul>';
    return html;
  }

  function cardHtml() {
    var title, facts, list = [], hash = hashFor(Object.assign({}, state, { tab: 'records' }));
    if (state.place) {
      var p = places[state.place];
      title = p.name;
      facts = label.precision[p.precision] + (p.county ? ', ' + p.county + ' County' : '');
      list = p.records.slice(0, 3).map(function (id) { return records[id].title; });
      if (p.records.length > 3) list.push('and ' + (p.records.length - 3) + ' more');
    } else if (state.county) {
      var row = D.counties.filter(function (c) { return c.name === state.county; })[0];
      title = state.county + ' County';
      facts = plural(row.records, 'record') + ' and ' + plural(row.places, 'place') + ' named';
    } else if (state.record) {
      title = records[state.record].title;
      facts = records[state.record].event_label;
    } else return '';
    return '<button type="button" class="close" data-close="all" aria-label="Close">&times;</button><h3>' + esc(title) + '</h3><p>' + esc(facts) + '</p>' +
      (list.length ? '<ul>' + list.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
      '<a class="btn" href="' + esc(MAP_URL + hash) + '"' + (MODE === 'embed' ? ' target="_top"' : '') + '>Read the records</a>';
  }

  // -------------------------------------------------------------- render

  function render() {
    var words = tokens();
    var matchOther = recordList.filter(function (r) { return matchesOther(r, words); });
    var matching = matchOther.filter(inDates);
    var undatedCount = matchOther.filter(function (r) { return !r.dated; }).length;
    var placeCounts = {};
    matching.forEach(function (r) { r.places.forEach(function (l) { placeCounts[l.id] = (placeCounts[l.id] || 0) + 1; }); });
    // An unplaced building counts toward the place it sits in, so its records stay on the map.
    D.places.forEach(function (p) { if (p.lat == null && p.within_id && placeCounts[p.id]) placeCounts[p.within_id] = Math.max(placeCounts[p.within_id] || 0, placeCounts[p.id]); });

    renderTimeline(matchOther, matching.length, undatedCount);
    var shown = renderMap(placeCounts, matching);
    var placed = Object.keys(placeCounts).length;

    var foot = $('atlas-foot');
    if (foot && !FULL) {
      foot.innerHTML = plural(matching.length, 'record') + ', ' + plural(shown == null ? placed : shown, 'place') + (shown == null ? ' named' : ' on the map') + '. <a href="' + esc(MAP_URL + hashFor(state)) + '"' + (MODE === 'embed' ? ' target="_top"' : '') + '>Open the full map and list</a>';
      var card = $('map-card'), html = cardHtml();
      card.hidden = !html; card.innerHTML = html;
      return;
    }

    // "On the map" counts the pins actually drawn. Without a map, count the places the records name.
    $('count').textContent = shown == null
      ? plural(matching.length, 'record') + ' naming ' + plural(placed, 'place')
      : plural(matching.length, 'record') + ', ' + plural(shown, 'place') + ' on the map';
    var active = [state.county, state.type, state.collection, state.precision].filter(Boolean).length;
    $('filter-count').textContent = active ? active + ' on' : '';
    $('clear').hidden = !(active || state.q || state.undated || state.from != null || state.place || state.record);
    $('atlas-view').href = MAP_URL + (LIST_ONLY ? '' : '?nomap=1') + hashFor(state);
    $('q').value = state.q;
    $('f-county').value = state.county; $('f-type').value = state.type;
    $('f-collection').value = state.collection; $('f-precision').value = state.precision;

    $('focus').innerHTML = state.place ? placeFocus(places[state.place]) : state.county ? countyFocus(state.county) : '';
    Array.prototype.forEach.call($('tabs').children, function (tab) { tab.setAttribute('aria-pressed', String(tab.dataset.tab === state.tab)); });
    $('tabs').children[0].textContent = 'Records (' + matching.length + ')';
    $('list').innerHTML = state.tab === 'places' ? renderPlaces(placeCounts) : renderRecords(matching);
  }

  // Choosing a pin, county or record is a navigation step: it goes in history and, on a phone, scrolls to the result.
  function choose(change, keepFilters) {
    if (change.place) { change.tab = 'records'; if (!('county' in change)) change.county = ''; }
    // A record opened from the date strip or an outline must not be hidden by a filter set earlier.
    if (change.record && !keepFilters) change = Object.assign({}, blank, change);
    setState(change, true);
    if (!FULL) return;
    var record = change.record && $('rec-' + change.record);
    var detail = $('focus').querySelector('h2');
    var target = record || (detail ? $('focus') : $('results-heading'));
    var control = record ? record.querySelector('.rec-toggle') : detail || target;
    control.focus({ preventScroll: true });
    var stacked = window.matchMedia('(max-width: 820px)').matches;
    if (stacked) target.scrollIntoView({ block: 'start' });
    else if (record) target.scrollIntoView({ block: 'nearest' });
    else $('panel').scrollTop = 0;
  }

  // -------------------------------------------------------------- events

  function fillSelect(id, first, rows) {
    $(id).innerHTML = '<option value="">' + first + '</option>' + rows.map(function (r) { return '<option value="' + esc(r[0]) + '">' + esc(r[1]) + '</option>'; }).join('');
  }

  function initControls() {
    fillSelect('f-county', 'All counties', D.counties.map(function (c) { return [c.name, c.name + ' (' + c.records + ')']; }));
    fillSelect('f-type', 'Any kind', D.types.map(function (t) { return [t.key, t.label]; }));
    fillSelect('f-collection', 'Any source', D.collections.map(function (c) { return [c.key, c.label]; }));
    fillSelect('f-precision', 'Any', D.precisions.map(function (p) { return [p.key, p.label]; }).concat([['county', 'County only']]));
    $('f-county').addEventListener('change', function () { setState({ county: this.value, place: '' }, true); });
    $('f-type').addEventListener('change', function () { setState({ type: this.value }); });
    $('f-collection').addEventListener('change', function () { setState({ collection: this.value }); });
    $('f-precision').addEventListener('change', function () { setState({ precision: this.value }); });
    var timer;
    $('q').addEventListener('input', function () { var value = this.value; clearTimeout(timer); timer = setTimeout(function () { setState({ q: value.trim() }); }, 160); });
    $('atlas-search').addEventListener('submit', function (e) {
      e.preventDefault();
      clearTimeout(timer);
      setState({ q: $('q').value.trim(), place: '', record: '' }, true);
      $('results-heading').focus();
      if (window.matchMedia('(max-width: 820px)').matches) $('results-heading').scrollIntoView({ block: 'start' });
    });
    $('clear').addEventListener('click', function () { setState(Object.assign({}, blank), true); });
    $('tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) setState({ tab: b.dataset.tab }); });

    $('panel').addEventListener('click', function (e) {
      var el = e.target.closest('[data-place],[data-county],[data-toggle],[data-close],[data-cite],[data-top]');
      if (!el) return;
      if (el.dataset.top) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      if (el.dataset.place) choose({ place: el.dataset.place, record: '' });
      else if (el.dataset.county) choose({ county: el.dataset.county, place: '', record: '' });
      else if (el.dataset.close) {
        setState(el.dataset.close === 'place' ? { place: '' } : { county: '' }, true);
        $('results-heading').focus();
      }
      else if (el.dataset.cite) {
        var item = $('cite-' + el.dataset.cite);
        if (item) { item.closest('details').open = true; item.scrollIntoView({ block: 'nearest' }); item.classList.add('flash'); setTimeout(function () { item.classList.remove('flash'); }, 1600); }
      } else if (el.dataset.toggle) {
        var more = el.closest('.rec').querySelector('.rec-more'), open = el.getAttribute('aria-expanded') !== 'true';
        if (open && !more.innerHTML) more.innerHTML = detailHtml(records[el.dataset.toggle]);
        more.hidden = !open; el.setAttribute('aria-expanded', String(open));
      }
    });
  }

  function init() {
    state = readHash();
    initTimeline();
    if (FULL) initControls();
    if (LIST_ONLY) {
      root.classList.add('atlas-list-only');
      $('atlas-view').textContent = 'Map view';
      root.querySelector('[data-jump="atlas-map"]').hidden = true;
    }
    try { if (!LIST_ONLY) initMap(); } catch (err) {
      map = null;
      $('map-fail').hidden = false;
      if (window.console) console.warn('Map unavailable:', err);
    }
    $('fit').addEventListener('click', function () { if (map) map.flyToBounds(fitBounds, { padding: [8, 8], duration: 0.5 }); });
    if (!map) {
      $('map-layers').hidden = true;
      $('fit').hidden = true;
      $('legend').hidden = true;
      var fallback = document.createElement('a');
      fallback.href = MAP_URL + '?nomap=1' + hashFor(state);
      fallback.textContent = 'Open the full record list';
      if (!FULL) $('map-fail').append(' ', fallback);
    }
    ['layer-places', 'layer-outlines'].forEach(function (id) {
      $(id).addEventListener('change', function () { render(); });
    });
    root.addEventListener('click', function (e) {
      var button = e.target.closest('[data-jump]');
      if (!button) return;
      e.preventDefault();
      var target = $(button.dataset.jump);
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    });
    $('basemap').addEventListener('change', function () {
      if (!map) return;
      if (this.checked) { $('tile-status').hidden = true; tiles.addTo(map); } else map.removeLayer(tiles);
      countyLayer.setStyle(countyStyle);
    });
    $('map-card').addEventListener('click', function (e) { if (e.target.closest('[data-close]')) setState({ place: '', county: '', record: '' }); });
    function showRecord() { var el = state.record && FULL ? $('rec-' + state.record) : null; if (el) el.scrollIntoView({ block: 'nearest' }); }
    window.addEventListener('hashchange', function () { state = readHash(); render(); showRecord(); });
    window.addEventListener('popstate', function () { state = readHash(); render(); showRecord(); });
    render();
    showRecord();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
