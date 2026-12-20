(function () {
  var $ = function (id) { return document.getElementById(id); };
  function store(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  /* details sent from the price quote (in the # part, never sent to a server) */
  var m = location.hash.match(/[#&]q=([^&]*)/);
  if (m) { try { JSON.parse(decodeURIComponent(m[1])); store('hs-pending', decodeURIComponent(m[1])); } catch (e) {} }
  var q = new URLSearchParams(location.search);
  if (q.get('k')) store('hs-key', q.get('k'));
  var KEY = q.get('k') || load('hs-key');
  if (!KEY) { $('nokey').hidden = false; return; }
  /* keep the personal code in the address, so "Add to Home Screen" on iPhone saves a link that works */
  history.replaceState(null, '', location.pathname + '?k=' + encodeURIComponent(KEY));
  $('app').hidden = false;

  /* the iPhone home-screen app may keep an old copy of the page: check for a newer one and reload once */
  (function () {
    var me = document.querySelector('script[src*="admin.js"]'), cur = +((me && me.src.match(/v=(\d+)/)) || [0, 0])[1];
    fetch('admin.html?r=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (t) {
      var nv = +((t.match(/admin\.js\?v=(\d+)/)) || [0, 0])[1], flag = 'hs-upd-' + nv;
      var done = false; try { done = sessionStorage.getItem(flag); } catch (e) {}
      if (nv > cur && !done) {
        try { sessionStorage.setItem(flag, '1'); } catch (e) {}
        location.replace(location.pathname + '?k=' + encodeURIComponent(KEY) + '&r=' + nv + location.hash);
      }
    }).catch(function () {});
  })();

  var base = location.href.replace(/[^/]*([?#].*)?$/, '');
  var typeName = { fee: 'ייעוץ וליווי פיננסי', family: 'ליווי כלכלי למשפחה' };

  /* price summary */
  /* money fields: show commas (7,500), read the plain number */
  function num(id) { return parseFloat(String($(id).value).replace(/[^0-9.]/g, '')) || 0; }
  function fmtMoney(el) {
    var v = String(el.value), caret = el.selectionStart == null ? v.length : el.selectionStart;
    var before = v.slice(0, caret).replace(/[^0-9.]/g, '').length;
    var clean = v.replace(/[^0-9.]/g, ''), dot = clean.indexOf('.');
    if (dot > -1) clean = clean.slice(0, dot + 1) + clean.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    var parts = clean.split('.'), out = parts[0].replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (parts.length > 1 ? '.' + parts[1] : '');
    if (out === v) return;
    el.value = out;
    var pos = 0, seen = 0; while (pos < out.length && seen < before) { if (/[0-9.]/.test(out[pos])) seen++; pos++; }
    try { if (document.activeElement === el) el.setSelectionRange(pos, pos); } catch (e) {}
  }
  ['fee', 'discVal'].forEach(function (id) { $(id).addEventListener('input', function () { fmtMoney(this); }); });
  function type() { return document.querySelector('input[name="type"]:checked').value; }
  $('deals').innerHTML = HS.DEAL_TYPES.concat(['אחר']).map(function (d) {
    return '<label><input type="checkbox" value="' + d + '"> ' + d + '</label>';
  }).join('');
  function fillWhen() {
    var W = HS.WHEN[type()], keep = $('when2').value;
    $('when2').innerHTML = Object.keys(W).map(function (k, i) { return '<option value="' + k + '">' + W[k][0] + (i === 0 ? ' (ברירת מחדל)' : '') + '</option>'; }).join('');
    $('when2').value = W[keep] ? keep : (type() === 'fee' ? 'approval' : 'before3');
  }
  function deal() {
    var ds = Array.prototype.filter.call($('deals').querySelectorAll('input:checked'), function (c) { return c.value !== 'אחר'; }).map(function (c) { return c.value; });
    var otherOn = !!$('deals').querySelector('input[value="אחר"]:checked');
    var full = num('fee'), dv = Math.max(num('discVal'), 0), dt = $('discType').value;
    if (dt === 'pct') dv = Math.min(dv, 100);
    var fin = HS.applyDisc(full, dv, dt);
    return { type: type(), fee: fin, vat: +$('vat').value || 0, showTotal: $('showTotal').checked,
      listFee: dv > 0 ? full : 0, discVal: dv > 0 ? dv : 0, discType: dt, discKind: $('discKind').value, discWhy: $('discWhy').value.trim(),
      advPct: +$('advPct').value, when2: $('when2').value, maxDays: +$('maxDays').value, need2: $('need2').checked,
      deals: type() === 'fee' ? ds : [], other: type() === 'fee' && otherOn ? $('other').value.trim() : '',
      notes: $('notes').value.trim(), hint: $('hint').value.trim(), hint2: $('hint2').value.trim(),
      pid1: $('pid1').value.replace(/\D/g, ''), pph1: $('pph1').value.replace(/\D/g, ''), pid2: $('pid2').value.replace(/\D/g, ''), pph2: $('pph2').value.replace(/\D/g, ''), guySig: guySig };
  }
  function deal_() { return deal(); }
  function sum() {
    var d = deal(), o = HS.opts(d), fam = d.type === 'family';
    $('dealCard').hidden = fam;
    ['nPrice', 'nNotes', 'nSig'].forEach(function (id, i) { $(id).textContent = (fam ? 2 : 3) + i; });
    $('other').hidden = !$('deals').querySelector('input[value="אחר"]:checked');
    var hasD = num('discVal') > 0;
    $('discKindWrap').style.display = hasD ? '' : 'none';
    $('discWhyWrap').hidden = !(hasD && $('discKind').value === 'free');
    $('when2Wrap').style.display = o.pc === 100 ? 'none' : '';
    $('daysWrap').style.display = (fam || o.pc === 100 || o.when2 === 'approval') ? 'none' : '';
    if (!o.fee) { $('sum').innerHTML = 'מקלידים שכר טרחה ורואים כאן בדיוק מה ייכתב בהסכם.'; }
    else {
      var lines = [];
      if (o.disc) lines.push('מחיר מלא: ' + HS.money(o.list) + ' ₪ · ' + HS.discLabel(d) + ': <b>−' + HS.money(o.disc) + ' ₪</b>');
      lines.push((o.disc ? 'אחרי הנחה: ' : 'שכר טרחה: ') + '<b>' + HS.money(o.fee) + ' ₪ + מע״מ</b> (' + HS.money(o.fee * (1 + o.vat / 100)) + ' ₪ כולל מע״מ)');
      lines.push(o.pc ? 'בחתימה (' + o.pc + '%): <b>' + HS.money(o.adv) + ' ₪ + מע״מ</b> (' + HS.money(o.adv * (1 + o.vat / 100)) + ' ₪ כולל מע״מ)' : 'ללא מקדמה');
      if (o.pc < 100) lines.push(o.whenShort + ': <b>' + HS.money(o.bal) + ' ₪ + מע״מ</b> (' + HS.money(o.bal * (1 + o.vat / 100)) + ' ₪ כולל מע״מ)');
      $('sum').innerHTML = lines.join('<br>');
    }
    $('preview').innerHTML = HS.render(d, { clients: d.hint2 ? [{ name: d.hint }, { name: d.hint2 }] : [{ name: d.hint }] }).map(function (b) { return b.html; }).join('');
  }
  document.querySelector('#app').addEventListener('input', sum);
  document.querySelector('#app').addEventListener('change', sum);
  document.querySelectorAll('input[name="type"]').forEach(function (r) {
    r.addEventListener('change', function () { if (type() === 'family' && !$('fee').value) $('fee').value = '2,900'; fillWhen(); sum(); });
  });
  fillWhen();

  function prefill(p) {
    if (p.type === 'family') document.querySelector('input[name="type"][value="family"]').checked = true;
    fillWhen();
    var set = function (id, v) { if (v != null && v !== '') $(id).value = v; };
    set('fee', p.fee); set('vat', p.vat); set('discVal', p.discVal > 0 ? p.discVal : ''); fmtMoney($('fee')); fmtMoney($('discVal')); set('discType', p.discType); set('discKind', p.discKind); set('discWhy', p.discWhy);
    if (p.advPct != null && p.advPct !== '') {
      var pv = String(Math.min(Math.max(+p.advPct || 0, 0), 100));
      if (!Array.prototype.some.call($('advPct').options, function (o) { return o.value === pv; })) $('advPct').insertAdjacentHTML('beforeend', '<option value="' + pv + '">' + pv + '%</option>');
      $('advPct').value = pv;
    }
    if (p.when2 && HS.WHEN[type()][p.when2]) $('when2').value = p.when2;
    (p.deals || []).forEach(function (d) { var c = $('deals').querySelector('input[value="' + d + '"]'); if (c) c.checked = true; });
    if (p.other) { $('deals').querySelector('input[value="אחר"]').checked = true; $('other').value = p.other; }
    set('notes', p.notes); set('hint', p.hint); set('hint2', p.hint2);
    if (p.maxDays != null) set('maxDays', String(p.maxDays));
  }
  var pending = load('hs-pending');
  if (pending) {
    store('hs-pending', null);
    try { prefill(JSON.parse(pending)); setTimeout(function () { setStatus('הפרטים מהצעת המחיר נטענו. בדקו ולחצו "יצירת קישור ללקוח".'); }, 0); } catch (e) {}
  }

  /* ID and mobile sent straight from the client system on Guy's computer (window to window, never in the address) */
  window.addEventListener('message', function (e) {
    if (e.origin !== 'http://localhost:8747' || !e.data || typeof e.data.hsPriv !== 'object' || !e.data.hsPriv) return;
    var p = e.data.hsPriv;
    ['pid1', 'pph1', 'pid2', 'pph2'].forEach(function (id) { var v = String(p[id] || '').replace(/\D/g, '').slice(0, 10); if (v) $(id).value = v; });
    sum();
    try { e.source.postMessage('hsPriv-ok', e.origin); } catch (x) {}
  });

  /* Guy's signature, kept on this device */
  var guyPad = HS.pad($('guyPad'));
  var guySig = '';
  function showSig() {
    $('guySaved').style.display = guySig ? 'block' : 'none';
    if (guySig) $('guySaved').src = guySig;
    $('guyPad').parentNode.style.display = guySig ? 'none' : '';
    $('sigBtns').style.display = guySig ? '' : 'none';
    $('saveSigWrap').style.display = guySig ? 'none' : '';
  }
  $('clearGuy').addEventListener('click', function () { guyPad.clear(); });
  $('guySaved').insertAdjacentHTML('afterend', '<p class="row-btns" id="sigBtns" style="justify-content:center;margin-top:6px"><button type="button" class="btn ghost small" id="resign">החלפת החתימה</button></p>' +
    '<p class="row-btns" id="saveSigWrap" style="justify-content:center;margin-top:10px"><button type="button" class="btn small" id="saveSig">שמירת החתימה הקבועה</button></p><p class="status" id="sigStatus"></p>');
  $('resign').addEventListener('click', function () { guySig = ''; guyPad.clear(); showSig(); });
  $('saveSig').addEventListener('click', function () {
    if (guyPad.empty() || guyPad.tooShort()) { $('sigStatus').textContent = 'חתמו קודם בתוך המסגרת.'; return; }
    var sig = guyPad.data();
    $('saveSig').disabled = true; $('sigStatus').textContent = 'שומר…';
    HS.call('hsSetSig', KEY, sig).then(function () { guySig = sig; showSig(); $('sigStatus').textContent = 'החתימה נשמרה. היא תיכנס לכל הסכם מעכשיו.'; })
      .catch(function () { $('sigStatus').textContent = 'לא הצלחתי לשמור. נסו שוב.'; })
      .then(function () { $('saveSig').disabled = false; });
  });
  HS.call('hsGetSig', KEY).then(function (s) { guySig = s || ''; showSig(); sum(); }).catch(function () { showSig(); });
  showSig();
  sum();

  function setStatus(t, bad) { $('status').textContent = t; $('status').className = 'status' + (bad ? ' bad' : ''); }

  var pendingId = null; /* reused when "create" is pressed again after a slow answer, so no duplicates */
  $('create').addEventListener('click', function () {
    var fee = num('fee');
    if (!fee || fee < 100) { setStatus('חסר שכר טרחה.', true); $('fee').focus(); return; }
    if (!guySig) { setStatus('קודם שומרים את החתימה הקבועה שלך (למטה).', true); return; }
    var deal = window.__deal = deal_();
    if (deal.discVal && deal.discKind === 'free' && !deal.discWhy) { setStatus('כתבו את סיבת ההנחה.', true); $('discWhy').focus(); return; }
    if (deal.fee < 100) { setStatus('שכר הטרחה אחרי ההנחה נמוך מדי.', true); return; }
    var badP = [];
    if (deal.pid1 && !HS.validId(deal.pid1)) badP.push('ת״ז של לקוח א׳');
    if (deal.pph1 && !HS.validPhone(deal.pph1)) badP.push('נייד של לקוח א׳');
    if (deal.pid2 && !HS.validId(deal.pid2)) badP.push('ת״ז של לקוח ב׳');
    if (deal.pph2 && !HS.validPhone(deal.pph2)) badP.push('נייד של לקוח ב׳');
    if (badP.length) { setStatus('לא תקין: ' + badP.join(', ') + '. תקנו או השאירו ריק.', true); return; }
    if (deal.type === 'fee' && !deal.deals.length && !deal.other) { setStatus('סמנו לפחות סוג עסקה אחד.', true); return; }
    delete deal.guySig;
    $('create').disabled = true; setStatus('יוצר קישור…');
    /* the link id is made here, so even if the answer from Google is slow or lost on a phone,
       we can check that the agreement was saved and still show the link */
    if (!pendingId) { var rnd = new Uint8Array(16); (window.crypto || window.msCrypto).getRandomValues(rnd);
      pendingId = Array.prototype.map.call(rnd, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
    deal.id = pendingId;
    setStatus('יוצר קישור… זה יכול לקחת עד חצי דקה.');
    HS.call('hsCreate', KEY, deal).catch(function (e) {
      if (/key|nosig|fee/.test(String(e && e.message || e))) throw e;
      setStatus('בודק שההסכם נשמר…');
      return HS.call('hsGet', deal.id).then(function () { return deal.id; });
    }).then(function (id) {
      pendingId = null;
      var url = base + '?d=' + id;
      $('link').textContent = url;
      $('open').href = url;
      var firsts = [deal.hint, deal.hint2].filter(Boolean).map(function (n) { return n.split(' ')[0]; });
      var text = (firsts.length ? 'היי ' + firsts.join(' ו') + ', ' : 'היי, ') + 'מצרף את ההסכם שלנו לחתימה דיגיטלית. ממלאים שם, ת״ז ונייד, קוראים וחותמים באצבע. זה לוקח 2 דקות:\n' + url;
      $('wa').href = 'https://wa.me/?text=' + encodeURIComponent(text);
      $('out').hidden = false;
      setStatus('הקישור מוכן. אפשר לשלוח ללקוח.');
      list();
    }).catch(function (e) {
      var m = String(e && e.message || e);
      setStatus(/key/.test(m) ? 'הקוד האישי לא תקין. פתחו את הדף מהקישור האישי.' :
        /nosig/.test(m) ? 'החתימה הקבועה שלך לא שמורה. חתמו ושמרו אותה למטה.' :
        /fee/.test(m) ? 'שכר הטרחה לא תקין.' :
        'החיבור איטי ולא הצלחתי לוודא שההסכם נשמר. לחצו שוב (לא ייווצר הסכם כפול). אם זה חוזר, בדקו שיש אינטרנט.', true);
    }).then(function () { $('create').disabled = false; });
  });

  /* big preview: the real A4 pages, exactly as in the signed PDF */
  $('previewBtn').addEventListener('click', function () {
    var d = deal(); if (!d.fee) { setStatus('חסר שכר טרחה.', true); return; }
    var name = d.hint;
    $('pvOverlay').hidden = false; document.body.style.overflow = 'hidden';
    history.pushState({ pv: 1 }, '');
    var z = Math.min(1, (window.innerWidth - 20) / 794);
    $('pvPages').style.setProperty('--pvz', z);
    HS.paginate($('pvPages'), HS.render(d, { clients: d.hint2 ? [{ name: name, id: d.pid1, phone: d.pph1 }, { name: d.hint2, id: d.pid2, phone: d.pph2 }] : [{ name: name, id: d.pid1, phone: d.pph1 }], date: HS.today() }), 'תצוגה מקדימה');
  });
  function closePv(fromBack) {
    if ($('pvOverlay').hidden) return;
    $('pvOverlay').hidden = true; document.body.style.overflow = '';
    if (!fromBack && history.state && history.state.pv) history.back();
  }
  $('pvClose').addEventListener('click', function () { closePv(false); });
  $('pvClose2').addEventListener('click', function () { closePv(false); });
  window.addEventListener('popstate', function () { closePv(true); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePv(false); });

  $('copy').addEventListener('click', function () {
    var t = $('link').textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { $('copy').textContent = 'הועתק ✓'; },
      function () { getSelection().selectAllChildren($('link')); $('copy').textContent = 'סמנו והעתיקו'; });
    setTimeout(function () { $('copy').textContent = 'העתקת הקישור'; }, 2500);
  });

  function list() {
    HS.call('hsList', KEY).then(function (rows) {
      if (!rows.length) { $('list').textContent = 'עוד אין הסכמים.'; return; }
      $('list').innerHTML = '<table class="list"><tr><th>לקוח</th><th>הסכם</th><th>נוצר</th><th>מצב</th></tr>' + rows.map(function (r) {
        return '<tr><td>' + HS.esc(r.names || r.hint || '—') + '</td><td>' + (typeName[r.type] || '') + '<br><small>' + HS.money(r.fee) + ' ₪ + מע״מ</small></td><td>' + HS.esc(r.created) +
          '</td><td>' + (r.signed ? '<span class="tag ok">נחתם ' + HS.esc(r.signedAt) + '</span>' : '<span class="tag wait">ממתין</span><br><a href="' + base + '?d=' + r.id + '" target="_blank" rel="noopener">קישור</a>') + '</td></tr>';
      }).join('') + '</table>';
    }).catch(function () { $('list').textContent = 'לא הצלחתי לטעון את הרשימה.'; });
  }
  $('refresh').addEventListener('click', list);
  list();
})();
