(function () {
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var dealId = params.get('d') || '';
  var deal = null, pads = [];
  var DEMO = params.get('demo') === '1';

  function show(id) { ['loading', 'app', 'done', 'msg'].forEach(function (x) { $(x).hidden = x !== id; }); window.scrollTo(0, 0); }
  function message(icon, title, text) {
    $('msg').innerHTML = '<div class="big">' + icon + '</div><h2>' + title + '</h2><p>' + text + '</p>' +
      '<p class="foot-note">אפשר לכתוב לי בוואטסאפ: <a href="https://wa.me/972528907598">052-8907598</a></p>';
    show('msg');
  }

  function clientsFromForm() {
    var groups = [$('clientA')];
    if ($('twoClients').checked) groups.push($('clientB'));
    return groups.map(function (g) {
      var o = {};
      ['name', 'id', 'phone', 'email'].forEach(function (k) { o[k] = g.querySelector('[name="' + k + '"]').value.trim(); });
      o.id = o.id.replace(/\D/g, '');
      return o;
    });
  }
  function formData(withSigs) {
    return {
      clients: clientsFromForm(),
      address: $('address').value.trim(),
      date: HS.today(),
      sigs: pads.map(function (p) { return p.empty() ? null : p.data(); })
    };
  }

  function syncWho() { $('whoA').hidden = !$('twoClients').checked; }
  function drawPaper() {
    syncWho();
    $('paper').innerHTML = HS.render(deal, formData()).map(function (b) { return b.html; }).join('');
  }

  function buildPads() {
    var names = $('twoClients').checked ? ['חתימת לקוח/ה ראשון/ה', 'חתימת לקוח/ה נוסף/ת'] : ['החתימה שלך'];
    $('pads').innerHTML = names.map(function (n, i) {
      return '<div class="padbox"><div class="ph"><span>' + n + '</span><button type="button" class="btn ghost small" data-clear="' + i + '">ניקוי</button></div>' +
        '<canvas aria-label="' + n + '"></canvas><div class="base">חתמו כאן</div></div>';
    }).join('');
    pads = Array.prototype.map.call($('pads').querySelectorAll('canvas'), function (c) { c.addEventListener('sigdone', drawPaper); return HS.pad(c); });
    $('pads').querySelectorAll('[data-clear]').forEach(function (b) {
      b.addEventListener('click', function () { pads[+b.dataset.clear].clear(); });
    });
  }

  function check() {
    var bad = [], first = null;
    document.querySelectorAll('.inp.bad').forEach(function (e) { e.classList.remove('bad'); });
    function mark(el, msg) { el.classList.add('bad'); bad.push(msg); if (!first) first = el; }
    var groups = [$('clientA')];
    if ($('twoClients').checked) groups.push($('clientB'));
    groups.forEach(function (g, i) {
      var who = groups.length > 1 ? (i ? ' (לקוח/ה נוסף/ת)' : ' (לקוח/ה ראשון/ה)') : '';
      var f = function (k) { return g.querySelector('[name="' + k + '"]'); };
      if (f('name').value.trim().split(/\s+/).length < 2) mark(f('name'), 'שם מלא, פרטי ומשפחה' + who);
      if (!HS.validId(f('id').value)) mark(f('id'), 'מספר תעודת זהות תקין' + who);
      if (!HS.validPhone(f('phone').value)) mark(f('phone'), 'טלפון נייד (10 ספרות)' + who);
      var em = f('email').value.trim();
      if (em && !HS.validEmail(em)) mark(f('email'), 'כתובת דוא״ל תקינה' + who);
    });
    pads.forEach(function (p, i) { if (p.empty() || p.tooShort()) bad.push('חתימה' + (pads.length > 1 ? (i ? ' של הלקוח/ה הנוסף/ת' : ' של הלקוח/ה הראשון/ה') : '')); });
    if (deal.need2 && !$('twoClients').checked) bad.push('פרטים וחתימה של הלקוח/ה הנוסף/ת');
    if (!$('agree').checked) bad.push('סימון ✓ שקראתם והסכמתם');
    if (first) first.focus({ preventScroll: true });
    return bad;
  }

  function setStatus(t, isBad) { $('status').textContent = t; $('status').className = 'status' + (isBad ? ' bad' : ''); }

  $('form').addEventListener('input', function (e) { if (e.target.classList.contains('inp')) { e.target.classList.remove('bad'); drawPaper(); } });
  $('twoClients').addEventListener('change', function () {
    $('clientB').hidden = !this.checked;
    buildPads(); drawPaper();
  });

  $('form').addEventListener('submit', function (e) {
    e.preventDefault();
    var bad = check();
    if (bad.length) { setStatus('חסר או לא תקין: ' + bad.join(' · '), true); return; }
    var btn = $('send');
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> שולח את ההסכם…';
    setStatus('מכין את ההסכם החתום. זה לוקח כמה שניות, אל תסגרו את הדף.');
    var form = formData(), blob;
    HS.makePdf(deal, form, 'נחתם דיגיטלית ' + form.date + ' ' + new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' }) + (dealId ? ' · מזהה ' + dealId.slice(0, 8) : ''))
      .then(function (b) { blob = b; return HS.blobToBase64(b); })
      .then(function (b64) {
        if (DEMO) return { demo: true };
        return HS.call('hsSign', dealId, { clients: form.clients, address: form.address, pdf: b64, ua: navigator.userAgent.slice(0, 200) });
      })
      .then(function (r) {
        var url = URL.createObjectURL(blob);
        $('dl').href = url;
        $('dl').download = 'הסכם חתום - ' + form.clients.map(function (c) { return c.name; }).join(' ו') + '.pdf';
        if (r && r.demo) $('doneText').textContent = 'מצב בדיקה: ההסכם לא נשלח.';
        else if (r && r.mailed === false) $('doneText').textContent = 'ההסכם נחתם והגיע אליי. כדאי לשמור עותק אצלכם:';
        show('done');
      })
      .catch(function (err) {
        btn.disabled = false; btn.textContent = 'חתימה ושליחת ההסכם';
        var m = String(err && err.message || err);
        if (/signed/.test(m)) message('✅', 'ההסכם כבר נחתם', 'ההסכם הזה כבר נחתם ונשלח. אם צריך שינוי, כתבו לי.');
        else setStatus('משהו השתבש בשליחה. בדקו את החיבור לאינטרנט ונסו שוב. אם זה חוזר, כתבו לי בוואטסאפ.', true);
      });
  });

  function start(d) {
    deal = d;
    var A = window.AGREEMENTS[deal.type] || window.AGREEMENTS.fee;
    $('kicker').textContent = A.name;
    var firsts = [deal.hint, deal.hint2].filter(Boolean).map(function (n) { return String(n).trim().split(' ')[0]; });
    if (firsts.length) $('hello').textContent = 'שלום ' + firsts.join(' ו') + ', ההסכם שלנו מוכן לחתימה.';
    if (deal.hint) $('clientA').querySelector('[name="name"]').value = String(deal.hint).trim();
    if (deal.pid1) $('clientA').querySelector('[name="id"]').value = deal.pid1;
    if (deal.pph1) $('clientA').querySelector('[name="phone"]').value = deal.pph1;
    if (deal.hint2) {
      $('twoClients').checked = true; $('clientB').hidden = false;
      $('clientB').querySelector('[name="name"]').value = String(deal.hint2).trim();
      if (deal.pid2) $('clientB').querySelector('[name="id"]').value = deal.pid2;
      if (deal.pph2) $('clientB').querySelector('[name="phone"]').value = deal.pph2;
    }
    var sh = HS.summaryHtml(deal);
    if (sh) { $('sumCard').innerHTML = sh; $('sumCard').hidden = false; }
    document.title = A.name + ' | גיא ג׳רפי';
    if (deal.need2) {
      $('twoClients').checked = true; $('twoClients').disabled = true; $('clientB').hidden = false;
      $('twoClients').parentNode.lastChild.textContent = ' בהסכם הזה חותמים שניים (בן/בת זוג או לווה נוסף)';
      $('clientB').querySelector('.who').textContent = 'לקוח/ה נוסף/ת (חובה)';
    }
    show('app');
    buildPads(); drawPaper();
  }

  if (DEMO) {
    start({ type: params.get('t') === 'family' ? 'family' : 'fee', fee: +params.get('f') || 7500, vat: 18, showTotal: true,
      notes: params.get('n') || '', hint: params.get('h') || '', hint2: params.get('h2') || '', guySig: '', need2: params.get('two') === '1' });
  } else if (!/^[a-f0-9]{16,40}$/.test(dealId)) {
    message('🔗', 'הקישור לא שלם', 'נראה שהקישור נחתך בהעתקה. בקשו ממני לשלוח אותו שוב.');
  } else {
    HS.call('hsGet', dealId).then(function (d) {
      if (d.signed) message('✅', 'ההסכם כבר נחתם', 'ההסכם הזה נחתם ב-' + d.signedAt + ' ועותק נשלח במייל. אם צריך שינוי, כתבו לי.');
      else start(d);
    }).catch(function () {
      message('🔗', 'לא מצאתי את ההסכם', 'ייתכן שהקישור ישן או שנחתך. בקשו ממני לשלוח אותו שוב.');
    });
  }
})();
