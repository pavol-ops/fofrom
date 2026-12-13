(function () {
  'use strict';
  var FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSfGb9cHLZTc7f-_I04SDRVyHNGojYiRoSCHCi_87fLXodrbow/formResponse';

  // lepkavé tlačidlo volania: skryť, kým sú viditeľné veľké tlačidlá v úvode alebo na konci
  var sticky = document.querySelector('.stickycall');
  if (sticky && 'IntersectionObserver' in window) {
    var seen = {};
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (e) { seen[e.target.id || 'x'] = e.isIntersecting; });
      sticky.classList.toggle('is-off', !!(seen.heroCta || seen.final));
    });
    var hc = document.querySelector('.hero__cta'); if (hc) { hc.id = 'heroCta'; io.observe(hc); }
    var fin = document.getElementById('final'); if (fin) io.observe(fin);
  }

  var form = document.getElementById('form');
  var statusEl = document.getElementById('status');
  var submit = document.getElementById('submit');
  var dohodou = document.getElementById('f-dohodou');
  var datum = document.getElementById('f-datum');
  var cas = document.getElementById('f-cas');
  var kg = document.getElementById('f-kg');

  // dnešný dátum ako minimum
  var t = new Date();
  datum.min = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');

  dohodou.addEventListener('change', function () {
    datum.disabled = cas.disabled = dohodou.checked;
    if (dohodou.checked) { setErr('termin_datum', ''); }
  });
  kg.addEventListener('input', function () { kg.value = kg.value.replace(/\D/g, ''); });

  var fieldMap = { meno: 'f-meno', telefon: 'f-telefon', email: 'f-email', odkial: 'f-odkial', kam: 'f-kam', naklad: 'f-naklad', hmotnost_kg: 'f-kg', termin_datum: 'f-datum', suhlas: 'f-suhlas' };

  function setErr(name, msg) {
    var e = document.getElementById('e-' + name);
    var input = document.getElementById(fieldMap[name]);
    if (e) e.textContent = msg || '';
    if (input) {
      if (msg) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'e-' + name); }
      else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
    }
  }
  function setStatus(kind, html) {
    statusEl.className = 'form__status' + (kind ? ' is-' + kind : '');
    statusEl.innerHTML = html || '';
  }

  function collect() {
    var nos = form.querySelector('input[name=nosenie]:checked');
    return {
      meno: form.meno.value.trim(),
      telefon: form.telefon.value.trim(),
      email: form.email.value.trim(),
      odkial: form.odkial.value.trim(),
      kam: form.kam.value.trim(),
      naklad: form.naklad.value.trim(),
      hmotnost_kg: form.hmotnost_kg.value.trim(),
      termin_datum: dohodou.checked ? '' : datum.value,
      termin_cas: dohodou.checked ? '' : cas.value,
      termin_dohodou: dohodou.checked,
      nosenie: nos ? nos.value === 'ano' : false,
      poznamka: form.poznamka.value.trim(),
      volat_kedy: form.volat_kedy.value,
      suhlas: form.suhlas.checked,
      web: form.web.value
    };
  }

  function validate(d) {
    var e = {};
    if (d.meno.length < 2) e.meno = 'Vyplňte meno alebo firmu.';
    var digits = d.telefon.replace(/\D/g, '');
    if (!/^[+0-9 ()\/-]{9,30}$/.test(d.telefon) || digits.length < 9 || digits.length > 15) e.telefon = 'Zadajte platné telefónne číslo, napr. 0905 505 047.';
    if (d.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) e.email = 'E-mail nemá správny tvar.';
    if (d.odkial.length < 2) e.odkial = 'Vyplňte, odkiaľ sa vezie.';
    if (d.kam.length < 2) e.kam = 'Vyplňte, kam sa vezie.';
    if (d.naklad.length < 2) e.naklad = 'Napíšte, čo sa vezie.';
    if (d.hmotnost_kg && (!/^\d+$/.test(d.hmotnost_kg) || +d.hmotnost_kg < 1 || +d.hmotnost_kg > 5000)) e.hmotnost_kg = 'Hmotnosť zadajte ako číslo v kg.';
    if (!d.termin_dohodou && !d.termin_datum) e.termin_datum = 'Zadajte dátum alebo označte „Termín dohodou“.';
    if (!d.suhlas) e.suhlas = 'Bez súhlasu nemôžeme objednávku prijať.';
    return e;
  }

  function showErrors(errs) {
    Object.keys(fieldMap).forEach(function (k) { setErr(k, errs[k]); });
    var first = Object.keys(fieldMap).filter(function (k) { return errs[k]; })[0];
    if (first) {
      setStatus('error', 'Skontrolujte, prosím, označené polia.');
      var el = document.getElementById(fieldMap[first]);
      if (el) el.focus();
    }
  }

  form.addEventListener('input', function (ev) {
    var name = ev.target.name;
    if (name && fieldMap[name] && ev.target.getAttribute('aria-invalid')) setErr(name, '');
  });
  form.suhlas.addEventListener('change', function () { if (form.suhlas.checked) setErr('suhlas', ''); });

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var d = collect();
    var errs = validate(d);
    if (Object.keys(errs).length) { showErrors(errs); return; }
    showErrors({});
    submit.disabled = true; submit.textContent = 'Odosielam…';
    setStatus('', '');
    var det = ['Náklad: ' + d.naklad,
      'Hmotnosť: ' + (d.hmotnost_kg ? d.hmotnost_kg + ' kg' : 'neuvedená'),
      'Termín: ' + (d.termin_dohodou ? 'dohodou' : (d.termin_datum + (d.termin_cas ? ' ' + d.termin_cas : ''))),
      'Nosenie: ' + (d.nosenie ? 'áno' : 'nie'),
      'Volať: ' + (d.volat_kedy || 'kedykoľvek'),
      'Poznámka: ' + (d.poznamka || '-'),
      'Súhlas s VPP a GDPR: áno'].join(' | ');
    var body = new URLSearchParams();
    body.append('entry.1394190912', d.meno);
    body.append('entry.1611751020', d.telefon);
    body.append('entry.145588424', d.email);
    body.append('entry.1167766788', d.odkial);
    body.append('entry.1260219148', d.kam);
    body.append('entry.351256628', det);
    if (d.web) { body = null; }
    (body ? fetch(FORM_URL, { method: 'POST', mode: 'no-cors', body: body }) : Promise.resolve())
      .then(function () {
          form.innerHTML = '<div class="done" role="status" tabindex="-1" id="done"><h3>Ďakujeme, objednávku sme prijali</h3>' +
            '<p>Cenu a termín vám potvrdíme telefonicky čo najskôr, v pracovnom čase.</p>' +
            '<p>Ak sa ponáhľate, zavolajte rovno na <a href="tel:+421905505047"><strong>0905 505 047</strong></a>.</p>' +
            '<button type="button" class="linkbtn" id="again">Poslať ďalšiu objednávku</button></div>';
          var done = document.getElementById('done'); done.focus({ preventScroll: true }); var y = document.getElementById('dopyt').getBoundingClientRect().top + window.pageYOffset - 64; window.scrollTo({ top: y, behavior: 'instant' });
          document.getElementById('again').addEventListener('click', function () { location.reload(); });
      })
      .catch(function () {
        setStatus('error', 'Spojenie zlyhalo. Skúste to znova alebo zavolajte na <a href="tel:+421905505047">0905 505 047</a>.');
        statusEl.focus();
      })
      .finally(function () { if (document.body.contains(submit)) { submit.disabled = false; submit.textContent = 'Odoslať objednávku'; } });
  });

  // kalkulačka ceny v sekcii Cenník a vo formulári objednávky
  if (window.FofromQuote) {
    var Q = window.FofromQuote;
    var qb = document.getElementById('q-btn');
    if (qb) Q.bind({ from: document.getElementById('q-from'), to: document.getElementById('q-to'),
      express: document.getElementById('q-express'), hodiny: document.getElementById('q-hodiny'),
      btn: qb, out: document.getElementById('q-out'), attrib: true });
    var fq = document.getElementById('fq'), fOd = document.getElementById('f-odkial'), fKam = document.getElementById('f-kam');
    var fqOut = document.getElementById('fq-out');
    if (fq && fOd && fKam) {
      var toggleFq = function () {
        var ok = fOd.value.trim().length >= 2 && fKam.value.trim().length >= 2;
        fq.hidden = !ok;
        if (!ok) fqOut.innerHTML = '';
      };
      fOd.addEventListener('input', toggleFq); fKam.addEventListener('input', toggleFq); toggleFq();
      Q.bind({ from: fOd, to: fKam, btn: document.getElementById('fq-btn'), out: fqOut, attrib: true, enter: false,
        express: null, hodiny: null });
      [fOd, fKam].forEach(function (el) { el.addEventListener('change', function () { if (fqOut.querySelector('.q__res')) fqOut.innerHTML = ''; }); });
    }
  }

  // Všeobecné prepravné podmienky - modal
  var vpp = document.getElementById('vpp'), lastFocus = null;
  function openVpp(ev) { if (ev) ev.preventDefault(); lastFocus = document.activeElement; vpp.hidden = false; document.body.classList.add('has-dlg'); vpp.querySelector('.dlg__x').focus(); }
  function closeVpp() { vpp.hidden = true; document.body.classList.remove('has-dlg'); if (lastFocus) lastFocus.focus(); }
  document.addEventListener('click', function (ev) {
    if (ev.target.closest('[data-open-vpp]')) openVpp(ev);
    else if (ev.target.closest('[data-close-vpp]') || ev.target === vpp) closeVpp();
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !vpp.hidden) closeVpp(); });
})();
