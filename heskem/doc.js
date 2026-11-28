/* Shared: talks to the Google script, renders an agreement, cuts it into A4 pages and makes the PDF. */
window.HS = (function () {
  var API = 'https://script.google.com/macros/s/AKfycbx1I3IMAmb7yNTHTPNxVo-38oj8uvCk4MLQdc0Hmwk9oc6J6X-g4z7Wr5F9o2TReHGTuw/exec';
  var GUY = { name: 'גיא ג׳רפי', biz: 'גיא ג׳רפי – ייעוץ משכנתאות ופיננסים', id: '037406584', phone: '052-8907598', email: 'guyg.mortgage@gmail.com' };

  function call(fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    return fetch(API, { method: 'POST', body: JSON.stringify({ fn: fn, args: args }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || 'error'); return j.r; });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var nf = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 0 });
  function money(n) { return nf.format(Math.round(n)); }
  function today() {
    var p = {};
    new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Jerusalem' })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p.day + '/' + p.month + '/' + p.year;
  }
  var blank = '<span class="blank"></span>';
  function val(v) { return v ? esc(v) : blank; }

  /* payment options, same as in the price quote */
  var DEAL_TYPES = ['משכנתא לרכישה', 'מחזור משכנתא', 'משכנתא לבנייה עצמית', 'משכנתא הפוכה', 'איחוד הלוואות', 'הלוואה לכל מטרה', 'ייעוץ וליווי כלכלי'];
  var WHEN = {
    fee: {
      approval: ['ביום האישור העקרוני', 'ביום קבלת האישור העקרוני הראשון'],
      signing: ['ביום החתימות בבנק', 'ביום החתימה על מסמכי ההלוואה מול נותן האשראי'],
      funds: ['בקבלת הכספים', 'ביום העברת כספי ההלוואה'],
      end: ['בסיום הליווי', 'בסיום הליווי']
    },
    family: {
      before3: ['לפני המפגש השלישי', 'לפני תחילת המפגש השלישי'],
      second: ['במפגש השני', 'במועד המפגש השני'],
      end: ['בסיום ארבעת המפגשים', 'בתום המפגש הרביעי']
    }
  };
  function opts(deal) {
    var type = deal.type === 'family' ? 'family' : 'fee';
    var fee = +deal.fee || 0, vat = +deal.vat || 0;
    var pc = deal.advPct == null || deal.advPct === '' ? 50 : Math.min(Math.max(+deal.advPct || 0, 0), 100);
    var w = WHEN[type][deal.when2] ? deal.when2 : (type === 'fee' ? 'approval' : 'before3');
    var list = +deal.listFee || 0;
    var days = deal.maxDays == null || deal.maxDays === '' ? 60 : Math.max(+deal.maxDays || 0, 0);
    return { type: type, fee: fee, vat: vat, pc: pc, adv: fee * pc / 100, bal: fee - fee * pc / 100, when2: w, whenText: WHEN[type][w][1] + (type === 'fee' && w !== 'approval' && days > 0 ? ', ולא יאוחר מ-' + days + ' יום מקבלת האישור העקרוני הראשון' : ''), days: days, whenShort: WHEN[type][w][0],
      list: list > fee ? list : 0, disc: list > fee ? list - fee : 0 };
  }
  /* discounts, same as in the price quote */
  var DISC_KIND = { mil: 'הנחת מילואים', sec: 'הנחה לשוטרים וכוחות הביטחון' };
  function applyDisc(full, v, t) { return !(v > 0) ? full : (t === 'ils' ? Math.max(full - Math.round(v), 0) : Math.round(full * (1 - Math.min(v, 100) / 100))); }
  function discLabel(deal) {
    var why = String(deal.discWhy || '').trim();
    return DISC_KIND[deal.discKind] || ('הנחה' + (why ? ' (' + esc(why) + ')' : ''));
  }
  function feeText(deal) {
    var o = opts(deal);
    if (!o.fee) return blank + ' ₪ + מע״מ';
    return '<b>' + money(o.fee) + ' ₪</b> + מע״מ' + (deal.showTotal ? ' (סה״כ <b>' + money(o.fee * (1 + o.vat / 100)) + ' ₪</b> כולל מע״מ)' : '') +
      (o.disc ? ', לאחר ' + discLabel(deal) + ' של <b>' + (deal.discType === 'pct' && deal.discVal ? deal.discVal + '% (' + money(o.disc) + ' ₪)' : money(o.disc) + ' ₪') + '</b> מהמחיר המלא (' + money(o.list) + ' ₪ + מע״מ)' : '');
  }
  var VATP = 18;
  function amt(n) { return money(n) + ' ₪ + מע״מ, סה״כ ' + money(n * (1 + VATP / 100)) + ' ₪ כולל מע״מ'; }
  function advText(deal) {
    var o = opts(deal), fam = o.type === 'family'; VATP = o.vat;
    if (!o.pc) return fam ? 'לא ישולם סכום במעמד החתימה על הסכם זה.' : 'ללא מקדמה: לא ישולם סכום במעמד החתימה.';
    var a = o.fee ? ' (' + amt(o.adv) + ')' : '';
    if (o.pc === 100) return fam ? 'מלוא התמורה' + a + ' תשולם במעמד החתימה על הסכם זה.' : 'מלוא שכר הטרחה' + a + ' ישולם במעמד החתימה, כמקדמה וכדמי פתיחת תיק ועריכת מסמכים ("המקדמה").';
    return fam ? o.pc + '% מהתמורה' + a + ' ישולמו במעמד החתימה על הסכם זה.' : o.pc + '% משכר הטרחה' + a + ' במעמד החתימה, כמקדמה וכדמי פתיחת תיק ועריכת מסמכים ("המקדמה").';
  }
  function balText(deal) {
    var o = opts(deal), fam = o.type === 'family'; VATP = o.vat;
    if (o.pc === 100) return '';
    var a = o.fee ? ' (' + amt(o.bal) + ')' : '';
    if (!o.pc) return (fam ? 'מלוא התמורה' + a + ' תשולם ' : 'מלוא שכר הטרחה' + a + ' ישולם ') + o.whenText + '.';
    return (fam ? 'יתרת התמורה' + a + ' תשולם ' : 'היתרה' + a + ' ') + o.whenText + '.';
  }
  function dealList(deal) {
    var ds = (deal.deals || []).filter(function (x) { return DEAL_TYPES.indexOf(x) > -1; });
    if (deal.other) ds.push(esc(deal.other));
    return ds;
  }
  function numbered(ds, sep) { return ds.map(function (x, i) { return (i + 1) + '. ' + x; }).join(sep); }
  function dealsText(deal) {
    var ds = dealList(deal);
    if (!ds.length) return '';
    if (ds.length === 1) return ' בהסכם זה: <b>' + ds[0] + '</b>.';
    return ' בהסכם זה ' + ds.length + ' תיקים: <b>' + numbered(ds, '; ') + '</b>. שכר הטרחה שבסעיף 4.1 הוא עבור כל התיקים יחד.';
  }
  function fill(s, deal) {
    return s.replace('{FEE}', feeText(deal)).replace('{ADV}', advText(deal)).replace('{BAL}', balText(deal)).replace('{DEALS}', dealsText(deal));
  }

  function partyTable(title, rows) {
    return '<div class="party"><div class="party-h">' + title + '</div><div class="party-grid">' +
      rows.map(function (r) { return '<div class="pf' + (r[2] ? ' wide' : '') + '"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>'; }).join('') +
      '</div></div>';
  }

  function sigBox(img) { return img ? '<img class="sig-img" src="' + img + '" alt="חתימה">' : '<span class="sig-empty"></span>'; }

  /* deal = {type, fee, vat, showTotal, notes, guySig}; form = {clients:[{name,id,phone,email}], address, sigs:[...], date} */
  function render(deal, form) {
    var A = window.AGREEMENTS[deal.type] || window.AGREEMENTS.fee;
    var clients = (form && form.clients && form.clients.length) ? form.clients : [{}];
    var sigs = (form && form.sigs) || [];
    var date = (form && form.date) || '';
    var out = [];
    out.push({ k: 'top', html:
      '<h1 class="doc-title">' + A.name + '</h1><p class="doc-sub">' + A.subtitle + '</p>' +
      '<p class="doc-date">שנערך ונחתם בתאריך&nbsp; ' + (date ? '<b>' + date + '</b>' : blank) + '</p>' });
    out.push({ k: 'parties', html:
      '<p class="between">בין:</p>' +
      partyTable(GUY.biz, [['ת״ז / ע.מ.', GUY.id], ['נייד', GUY.phone], ['דוא״ל', GUY.email, 1]]) +
      '<p class="hl">(להלן: <b>"היועץ"</b>)</p><p class="between">לבין:</p>' +
      clients.map(function (c, i) {
        var rows = [['שם מלא', val(c.name), 1], ['ת״ז', val(c.id)], ['נייד', val(c.phone)], ['דוא״ל', val(c.email), 1]];
        if (i === 0 && form && form.address) rows.push(['כתובת', esc(form.address), 1]);
        return partyTable(clients.length > 1 ? (i ? 'לקוח ב׳' : 'לקוח א׳') : 'הלקוח', rows);
      }).join('') +
      '<p class="hl">(' + (clients.length > 1 ? 'יחד ולחוד, ' : '') + 'להלן: <b>"הלקוח"</b>)</p>' });

    A.blocks.forEach(function (b) {
      var t = b[0];
      if (t === 'recital') out.push({ k: t, html: '<p class="recital"><b>' + b[1] + '</b>&nbsp; ' + b[2] + '</p>' });
      else if (t === 'lead') out.push({ k: t, html: '<p class="lead">' + b[1] + '</p>' });
      else if (t === 'h') out.push({ k: t, html: '<h2 class="sec"><span>' + b[1] + '</span> ' + b[2] + '</h2>' });
      else if (t === 'cl') out.push({ k: t, html: '<p class="cl"><span class="no">' + b[1] + '</span><span>' + fill(b[2], deal) + '</span></p>' });
      else if (t === 'si') { var st = fill(b[2], deal); if (st) out.push({ k: t, html: '<p class="si"><span class="no">' + b[1] + '</span><span>' + st + '</span></p>' }); }
      else if (t === 'notes') out.push({ k: t, html:
        '<h2 class="sec"><span>' + b[1] + '</span> ' + b[2] + '</h2>' +
        '<p class="small">סעיף זה ממולא בהתאם לעסקה הספציפית. במקרה של סתירה, האמור בו גובר על יתר הוראות ההסכם.</p>' +
        '<div class="notes">' + (deal.notes ? esc(deal.notes) : '<span class="muted">אין הערות מיוחדות.</span>') + '</div>' });
      else if (t === 'sign') {
        var cols = clients.map(function (c, i) {
          return '<div class="sc"><div class="sc-h">' + (clients.length > 1 ? (i ? 'לקוח ב׳' : 'לקוח א׳') : 'הלקוח') + '</div>' +
            '<div class="sc-sig">' + sigBox(sigs[i]) + '</div><div class="sc-l">' + val(c.name) + '</div><div class="sc-l">' + (date || blank) + '</div></div>';
        });
        cols.push('<div class="sc"><div class="sc-h">היועץ – גיא ג׳רפי</div><div class="sc-sig">' + sigBox(deal.guySig) +
          '</div><div class="sc-l">גיא ג׳רפי</div><div class="sc-l">' + (date || blank) + '</div></div>');
        out.push({ k: t, html: '<p class="lead">ולראיה באו הצדדים על החתום:</p><div class="sign-row">' + cols.join('') + '</div>' });
      }
      else if (t === 'apx-title') out.push({ k: t, html: '<h1 class="apx-title">' + b[1] + '</h1>' });
      else if (t === 'apx-lead') out.push({ k: t, html: '<p class="doc-sub">' + b[1] + '</p>' });
      else if (t === 'apx-intro') out.push({ k: t, html: '<p class="apx-intro">' + b[1] + '</p>' });
      else if (t === 'bul') out.push({ k: t, html: '<p class="bul"><span class="dot"></span><span><b>' + b[1] + '</b> ' + b[2] + '</span></p>' });
      else if (t === 'apx-foot') out.push({ k: t, html: '<p class="small">' + b[1] + '</p>' });
      else if (t === 'apx-end') out.push({ k: t, html: '<div class="apx-end"><b>' + b[1] + '</b>' + (b[2] ? '<span>' + b[2] + '</span>' : '') + '</div>' });
      else if (t === 'ack') out.push({ k: t, html: '<p class="lead ack-t">' + (clients.length > 1 ? 'קראנו והבנו, ועל כך באנו על החתום:' : 'קראתי והבנתי, ועל כך באתי על החתום:') + '</p><div class="sign-row ack-row">' + clients.map(function (c, i) {
        return '<div class="sc"><div class="sc-h">' + (clients.length > 1 ? (i ? 'לקוח ב׳' : 'לקוח א׳') : 'הלקוח') + '</div>' +
          '<div class="sc-l"><span class="muted">שם:</span> ' + val(c.name) + '</div>' +
          '<div class="sc-sig">' + sigBox(sigs[i]) + '</div><div class="sc-l"><span class="muted">חתימה</span> · ' + (date || blank) + '</div></div>';
      }).join('') + '</div>' });
    });
    return out;
  }

  /* group blocks that must stay together on one page */
  function groups(items) {
    var g = [], i = 0;
    while (i < items.length) {
      var it = items[i];
      if (it.k === 'h' && items[i + 1]) { g.push({ html: it.html + items[i + 1].html, k: 'h' }); i += 2; continue; }
      if (it.k === 'notes' && items[i + 1] && items[i + 1].k === 'sign') { g.push({ html: it.html + items[i + 1].html, k: 'notes' }); i += 2; continue; }
      if (it.k === 'apx-title') {
        var html = it.html; i++;
        while (i < items.length && (items[i].k === 'apx-lead' || items[i].k === 'apx-intro')) { html += items[i].html; i++; }
        g.push({ html: html, k: 'apx', newPage: true }); continue;
      }
      g.push(it); i++;
    }
    return g;
  }

  function header() {
    return '<header class="pg-head"><img class="pg-logo" src="assets/logo.jpg" alt="">' +
      '<div class="pg-member"><span>חבר ב</span><img src="assets/hfca.png" alt="התאחדות יועצי המשכנתאות"></div>' +
      '<div class="pg-name"><b>' + GUY.biz + '</b><span>' + GUY.phone + ' · ' + GUY.email + '</span></div></header>';
  }

  /* Lays the blocks out on fixed A4 pages inside holder. Returns the page elements. */
  function paginate(holder, items, footerNote) {
    holder.innerHTML = '';
    var pages = [];
    function newPage() {
      var p = document.createElement('section');
      p.className = 'pg doc';
      p.innerHTML = header() + '<div class="pg-body"></div><footer class="pg-foot"><span></span><span>' + esc(footerNote || '') + '</span></footer>';
      holder.appendChild(p); pages.push(p);
      return p.querySelector('.pg-body');
    }
    var body = newPage();
    groups(items).forEach(function (g) {
      if (g.newPage && body.children.length) body = newPage();
      var wrap = document.createElement('div');
      wrap.className = 'blk';
      wrap.innerHTML = g.html;
      body.appendChild(wrap);
      if (body.scrollHeight > body.clientHeight + 1 && body.children.length > 1) {
        body.removeChild(wrap);
        body = newPage();
        body.appendChild(wrap);
      }
    });
    pages.forEach(function (p, i) { p.querySelector('.pg-foot span').textContent = 'עמוד ' + (i + 1) + ' מתוך ' + pages.length; });
    return pages;
  }

  function imagesReady(root) {
    var imgs = Array.prototype.slice.call(root.querySelectorAll('img'));
    return Promise.all(imgs.map(function (im) {
      return im.complete && im.naturalWidth ? null : new Promise(function (res) { im.onload = im.onerror = res; });
    }));
  }

  /* Builds the PDF (A4, one image per page). Returns a Blob. */
  function makePdf(deal, form, footerNote) {
    var holder = document.createElement('div');
    holder.id = 'pdfHolder';
    holder.setAttribute('dir', 'rtl');
    document.body.appendChild(holder);
    var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    return fontsReady.then(function () {
      var pages = paginate(holder, render(deal, form), footerNote);
      return imagesReady(holder).then(function () { return pages; });
    }).then(function (pages) {
      var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
      var chain = Promise.resolve();
      pages.forEach(function (p, i) {
        chain = chain.then(function () {
          return window.html2canvas(p, { scale: 2, backgroundColor: '#ffffff', logging: false }).then(function (c) {
            if (i) pdf.addPage();
            pdf.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 210, 297);
          });
        });
      });
      return chain.then(function () { holder.remove(); return pdf.output('blob'); });
    }).catch(function (e) { holder.remove(); throw e; });
  }

  function blobToBase64(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1]); };
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
  }

  /* Signature pad on a canvas: finger, pen or mouse. */
  function pad(canvas) {
    var ctx = canvas.getContext('2d'), drawing = false, last = null, strokes = 0, len = 0;
    function size() {
      var r = canvas.getBoundingClientRect(), d = window.devicePixelRatio || 1;
      var keep = strokes ? canvas.toDataURL() : null;
      canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1c1430';
      if (keep) { var im = new Image(); im.onload = function () { ctx.drawImage(im, 0, 0, r.width, r.height); }; im.src = keep; }
    }
    function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault(); canvas.setPointerCapture(e.pointerId); drawing = true; last = pos(e); strokes++;
      ctx.beginPath(); ctx.arc(last.x, last.y, 1.1, 0, 7); ctx.fillStyle = '#1c1430'; ctx.fill();
      canvas.dispatchEvent(new Event('sigchange'));
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drawing) return; e.preventDefault();
      var p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      len += Math.hypot(p.x - last.x, p.y - last.y); last = p;
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { canvas.addEventListener(ev, function () { if (drawing) { drawing = false; canvas.dispatchEvent(new Event('sigdone')); } }); });
    var ro = window.ResizeObserver ? new ResizeObserver(function () { size(); }) : null;
    if (ro) ro.observe(canvas); else window.addEventListener('resize', size);
    size();
    return {
      clear: function () { strokes = 0; len = 0; ctx.clearRect(0, 0, canvas.width, canvas.height); canvas.dispatchEvent(new Event('sigchange')); canvas.dispatchEvent(new Event('sigdone')); },
      empty: function () { return strokes === 0; },
      tooShort: function () { return len < 60; },
      /* trimmed PNG of the ink only */
      data: function () {
        var w = canvas.width, h = canvas.height, px = ctx.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = 0, y1 = 0;
        for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 < x0) return null;
        var m = 6, c = document.createElement('canvas');
        c.width = x1 - x0 + 2 * m; c.height = y1 - y0 + 2 * m;
        c.getContext('2d').drawImage(canvas, x0 - m, y0 - m, c.width, c.height, 0, 0, c.width, c.height);
        return c.toDataURL('image/png');
      }
    };
  }

  function validId(id) {
    id = String(id || '').replace(/\D/g, '');
    if (id.length < 5 || id.length > 9) return false;
    id = ('00000000' + id).slice(-9);
    var s = 0;
    for (var i = 0; i < 9; i++) { var n = +id[i] * (i % 2 + 1); s += n > 9 ? n - 9 : n; }
    return s % 10 === 0;
  }
  function validPhone(p) { return /^05\d{8}$/.test(String(p || '').replace(/\D/g, '')); }
  function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '').trim()); }

  /* short summary for the client: price, discount, payments (with and without VAT) */
  function summaryHtml(deal) {
    var o = opts(deal); if (!o.fee) return '';
    var inc = function (n) { return money(n * (1 + o.vat / 100)); };
    var L = ['<div class="t">סיכום ההסכם</div>'], ds = dealList(deal);
    if (ds.length > 1) L.push(ds.length + ' תיקים: ' + numbered(ds, ' · '));
    else if (ds.length) L.push('העסקה: ' + ds[0]);
    if (o.disc) L.push('מחיר מלא: ' + money(o.list) + ' ₪ + מע״מ · ' + discLabel(deal) + ': ' + money(o.disc) + ' ₪');
    L.push('שכר טרחה: <b>' + money(o.fee) + ' ₪ + מע״מ</b> (סה״כ <b>' + inc(o.fee) + ' ₪</b> כולל מע״מ)');
    if (o.pc) L.push((o.pc === 100 ? 'הכל בחתימה' : 'בחתימה (' + o.pc + '%)') + ': ' + money(o.adv) + ' ₪ + מע״מ (' + inc(o.adv) + ' ₪ כולל מע״מ)');
    else L.push('ללא מקדמה בחתימה');
    if (o.pc < 100) L.push(o.whenShort + ': ' + money(o.bal) + ' ₪ + מע״מ (' + inc(o.bal) + ' ₪ כולל מע״מ)');
    return L.join('<br>');
  }
  return { summaryHtml: summaryHtml, applyDisc: applyDisc, discLabel: discLabel, opts: opts, WHEN: WHEN, DEAL_TYPES: DEAL_TYPES, call: call, render: render, paginate: paginate, makePdf: makePdf, blobToBase64: blobToBase64, pad: pad,
    validId: validId, validPhone: validPhone, validEmail: validEmail, esc: esc, money: money, today: today, GUY: GUY };
})();
