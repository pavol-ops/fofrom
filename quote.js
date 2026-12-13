/* Fofrom - orientačná cena podľa adries (volá backend /api/quote) */
(function () {
  'use strict';
  var API = null; /* výpočet priamo v prehliadači (Nominatim + OSRM) */
  var PHONE = 'Zavolajte, prosím, na <a href="tel:+421905505047">0905 505 047</a>.';
  var NOTES = ['Orientačná cena. Presnú cenu potvrdíme telefonicky.', 'Čakanie nad 20 min 18 € za začatú hodinu.'];

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function eur(n) { return n.toLocaleString('sk-SK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '\u00a0€'; }
  function km(n) { return n.toLocaleString('sk-SK', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '\u00a0km'; }


  /* Záloha: výpočet priamo v prehliadači (Nominatim + OSRM), keď server nemá prístup k mapám */
  function shortName(d) {
    var out = [];
    String(d).split(',').forEach(function (p) {
      p = p.trim();
      if (!p || p === 'Slovensko' || /^\d{3} ?\d{2}$/.test(p) || / kraj$/.test(p)) return;
      out.push(p);
    });
    return out.slice(0, 3).join(', ') || d;
  }
  function jget(url) {
    return fetch(url, { headers: { 'Accept': 'application/json' } }).then(function (r) {
      if (!r.ok) throw { msg: 'Mapová služba je momentálne nedostupná. ' + PHONE, html: true };
      return r.json();
    }, function () { throw { msg: 'Mapová služba neodpovedá. ' + PHONE, html: true }; });
  }
  var gcache = {};
  function geocode(q) {
    var k = q.toLowerCase();
    if (gcache[k]) return Promise.resolve(gcache[k]);
    return jget('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=sk&accept-language=sk&q=' + encodeURIComponent(q))
      .then(function (d) {
        if (!d || !d.length) throw { msg: 'Adresu „' + q + '“ sa nepodarilo nájsť. Skúste pridať obec alebo ulicu.' };
        return (gcache[k] = { lat: +d[0].lat, lon: +d[0].lon, nazov: shortName(d[0].display_name || q) });
      });
  }
  function r2(x) { return Math.round((x + 1e-9) * 100) / 100; }
  function nb(t) { return t.replace(/(\d) (km|€|h|%)/g, '$1\u00a0$2'); }
  var BASE = { lon: 18.2517705, lat: 48.0834093 }; /* interné stanovište, verejne sa nezobrazuje */
  function priceFor(prist, trasa, navrat, express, hodiny) {
    var jazda, pasmo, okruh = Math.round((prist + trasa + navrat) * 10) / 10;
    if (prist <= 15 && navrat <= 15) { jazda = 35; pasmo = 'Lokálna jazda (nakládka aj vykládka do 15 km od stanovišťa)'; }
    else {
      var calc = r2(okruh * 0.85); jazda = Math.max(calc, 55);
      pasmo = 'Celá trasa ' + String(okruh).replace('.', ',') + ' km x 0,85 €' + (calc < 55 ? ' (minimum 55 €)' : '');
    }
    var rozpis = [{ polozka: nb(pasmo), suma: jazda }], spolu = jazda;
    if (express) { var ex = r2(jazda * 0.3); rozpis.push({ polozka: nb('Expres +30 %'), suma: ex }); spolu += ex; }
    if (hodiny > 0) { rozpis.push({ polozka: nb('Druhý pracovník ' + hodiny + ' h x 15 €'), suma: hodiny * 15 }); spolu += hodiny * 15; }
    spolu = r2(spolu);
    return { jazda: jazda, spolu: spolu, cca: Math.round(spolu), rozpis: rozpis };
  }
  var nomQueue = Promise.resolve();
  function geocodeSlow(q) { /* max 1 požiadavka/s na Nominatim */
    var p = nomQueue.then(function () { return geocode(q); });
    nomQueue = p.then(function () { return new Promise(function (r) { setTimeout(r, 1000); }); }, function () { return new Promise(function (r) { setTimeout(r, 1000); }); });
    return p;
  }
  function getLocal(from, to, express, hodiny) {
    var a;
    return geocodeSlow(from).then(function (x) { a = x; return geocodeSlow(to); }).then(function (b) {
      var pts = [BASE, a, b, BASE].map(function (p) { return p.lon.toFixed(6) + ',' + p.lat.toFixed(6); }).join(';');
      return jget('https://router.project-osrm.org/route/v1/driving/' + pts + '?overview=false')
        .then(function (d) {
          if (!d || d.code !== 'Ok' || !d.routes || !d.routes.length) throw { msg: 'Trasu medzi zadanými miestami sa nepodarilo nájsť.' };
          var L = d.routes[0].legs.map(function (l) { return Math.round(l.distance / 100) / 10; });
          var p = priceFor(L[0], L[1], L[2], express, hodiny);
          return { ok: true, odkial: a.nazov, kam: b.nazov, km: L[1], km_okruh: Math.round((L[0] + L[1] + L[2]) * 10) / 10, km_pristavenie: Math.round((L[0] + L[2]) * 10) / 10, express: express, hodiny: hodiny, jazda: p.jazda, spolu: p.spolu, cca: p.cca, rozpis: p.rozpis };
        });
    });
  }

  function get(from, to, express, hodiny) {
    if (!API) return getLocal(from, to, express, hodiny);
    var q = '?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to) +
      (express ? '&express=true' : '') + (hodiny > 0 ? '&hodiny=' + hodiny : '');
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 25000);
    return fetch(API + '/api/quote' + q, { signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, body: j }; }); },
        function () { return { status: 599, body: {} }; })
      .then(function (res) {
        clearTimeout(timer);
        if (res.status === 200 && res.body.ok) return res.body;
        if (res.status >= 500 || !res.body || !res.body.detail) return getLocal(from, to, express, hodiny);
        var d = res.body && res.body.detail;
        throw { msg: typeof d === 'string' ? d : 'Cenu sa nepodarilo vypočítať.' };
      }, function (e) { clearTimeout(timer); throw e; });
  }

  function render(d, opts) {
    opts = opts || {};
    var rows = d.rozpis.map(function (r) {
      return '<li><span>' + esc(r.polozka) + '</span><span class="q__sum">' + eur(r.suma) + '</span></li>';
    }).join('');
    return '<div class="q__res">' +
      '<p class="q__route"><span>' + esc(d.odkial) + '</span><span class="q__arrow" aria-hidden="true">→</span><span class="q__sr">do</span><span>' + esc(d.kam) + '</span></p>' +
      '<p class="q__km">Preprava: <strong>' + km(d.km) + '</strong>' + (d.km_okruh != null ? ' · celá trasa vozidla vrátane pristavenia a návratu: <strong>' + km(d.km_okruh) + '</strong>' : '') + '</p>' +
      '<p class="q__price"><span class="q__cca">cca</span> ' + d.cca + '\u00a0€</p>' +
      '<p class="q__exact">presne ' + eur(d.spolu) + ' s DPH</p>' +
      '<ul class="q__list">' + rows + '<li class="q__total"><span>Spolu s DPH</span><span class="q__sum">' + eur(d.spolu) + '</span></li></ul>' +
      '<ul class="q__notes">' + NOTES.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>' +
      (opts.attrib ? '<p class="q__attr">Mapové údaje © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">prispievatelia OpenStreetMap</a></p>' : '') +
      '</div>';
  }

  function renderError(e) {
    return '<p class="q__err" role="alert">' + (e && e.html ? e.msg : esc((e && e.msg) || 'Cenu sa nepodarilo vypočítať.')) + '</p>';
  }

  /* Pripojí kalkulačku k formuláru: inputs {from, to, express, hodiny}, výsledok do out, tlačidlo btn */
  function bind(cfg) {
    var busy = false, last = null;
    function run(auto) {
      var from = cfg.from.value.trim(), to = cfg.to.value.trim();
      if (from.length < 2 || to.length < 2) {
        if (!auto) { cfg.out.innerHTML = renderError({ msg: 'Vyplňte, odkiaľ a kam sa vezie.' }); (from.length < 2 ? cfg.from : cfg.to).focus(); }
        return;
      }
      if (busy) return;
      var ex = cfg.express ? cfg.express.checked : false;
      var h = cfg.hodiny ? Math.max(0, Math.min(12, parseInt(cfg.hodiny.value, 10) || 0)) : 0;
      var key = [from, to, ex, h].join('|');
      if (auto && key === last) return;
      busy = true; last = key;
      var label = cfg.btn.textContent;
      cfg.btn.disabled = true; cfg.btn.textContent = 'Počítam…';
      cfg.out.setAttribute('aria-busy', 'true');
      get(from, to, ex, h).then(function (d) {
        cfg.out.innerHTML = render(d, { attrib: cfg.attrib });
      }, function (e) {
        last = null;
        cfg.out.innerHTML = renderError(e);
      }).then(function () {
        busy = false; cfg.btn.disabled = false; cfg.btn.textContent = label;
        cfg.out.removeAttribute('aria-busy');
        if (cfg.onDone) cfg.onDone();
      });
    }
    cfg.btn.addEventListener('click', function (ev) { ev.preventDefault(); run(false); });
    function rerun() { if (cfg.out.querySelector('.q__res')) run(true); }
    if (cfg.express) cfg.express.addEventListener('change', rerun);
    if (cfg.hodiny) {
      var t; cfg.hodiny.addEventListener('input', function () {
        cfg.hodiny.value = cfg.hodiny.value.replace(/\D/g, '').slice(0, 2);
        clearTimeout(t); t = setTimeout(rerun, 600);
      });
    }
    [cfg.from, cfg.to].forEach(function (inp) {
      inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && cfg.enter !== false) { ev.preventDefault(); run(false); } });
    });
    return { run: run };
  }

  window.FofromQuote = { bind: bind, get: get, render: render };
})();
