/* عاداتي — app logic (vanilla JS, no build step) */
'use strict';
(function () {

  /* ---------------- constants ---------------- */

  var KEY = 'adati.v1';
  var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var CAL_DOW = ['سبت', 'أحد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة'];
  var CAL_DOW_FULL = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
  var RING_R = 64;
  var RING_C = 2 * Math.PI * RING_R;
  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  var PCT = '٪';
  var PRAYERS = [
    { id: 'fajr', name: 'الفجر', key: 'fajr' },
    { id: 'dhuhr', name: 'الظهر', key: 'dhuhr' },
    { id: 'asr', name: 'العصر', key: 'asr' },
    { id: 'maghrib', name: 'المغرب', key: 'maghrib' },
    { id: 'isha', name: 'العشاء', key: 'isha' }
  ];
  /* Egyptian General Authority of Survey */
  var FAJR_ANGLE = 19.5, ISHA_ANGLE = 17.5, ASR_FACTOR = 1;

  /* Arabic-Indic digits everywhere in the UI */
  function A(n) { return String(n).replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; }); }

  /* one small glyph per habit so the prayers read at a glance */
  var ICONS = {
    fajr: '<path d="M4 18.4h16"/><path d="M7.7 18.4a4.3 4.3 0 0 1 8.6 0"/><path d="M12 8.4V6"/><path d="M6.5 10.4L5 8.9"/><path d="M17.5 10.4l1.5-1.5"/>',
    dhuhr: '<circle cx="12" cy="12" r="3.9"/><path d="M12 3.4v2.1M12 18.5v2.1M3.4 12h2.1M18.5 12h2.1M6.1 6.1l1.5 1.5M16.4 16.4l1.5 1.5M17.9 6.1l-1.5 1.5M7.6 16.4l-1.5 1.5"/>',
    asr: '<circle cx="12" cy="10.4" r="3.5"/><path d="M12 4.1v1.8M6.4 7l1.3 1.3M17.6 7l-1.3 1.3M4.3 10.4h1.8M17.9 10.4h1.8"/><path d="M4.4 19.6h15.2"/>',
    maghrib: '<path d="M4 14.4h16"/><path d="M7.7 14.4a4.3 4.3 0 0 0 8.6 0"/><path d="M12 17.4v3.2M10.3 19l1.7 1.7 1.7-1.7"/>',
    isha: '<path d="M19.3 14.9A7.4 7.4 0 1 1 9.2 4.7a6 6 0 0 0 10.1 10.2z"/><path d="M17.7 5.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/>'
  };

  function habitIcon(h) {
    var p = ICONS[h.icon];
    if (!p) return '';
    return '<span class="h-ico" aria-hidden="true"><svg viewBox="0 0 24 24">' + p + '</svg></span>';
  }

  var DEFAULT_HABITS = [
    { id: 'fajr', name: 'الفجر', group: 'الصلوات الخمس', type: 'check', icon: 'fajr' },
    { id: 'dhuhr', name: 'الظهر', group: 'الصلوات الخمس', type: 'check', icon: 'dhuhr' },
    { id: 'asr', name: 'العصر', group: 'الصلوات الخمس', type: 'check', icon: 'asr' },
    { id: 'maghrib', name: 'المغرب', group: 'الصلوات الخمس', type: 'check', icon: 'maghrib' },
    { id: 'isha', name: 'العشاء', group: 'الصلوات الخمس', type: 'check', icon: 'isha' },
    { id: 'quran', name: 'الورد / القرآن', group: 'كل يوم', type: 'check', icon: '' },
    { id: 'dates', name: 'التمر سبع حبات', group: 'كل يوم', type: 'check', icon: '' },
    { id: 'sleep', name: 'النوم', group: 'كل يوم', type: 'sleep', icon: '' }
  ];

  /* ---------------- state ---------------- */

  var state = load();
  var view = { tab: 'today', offset: 0 };
  var toastTimer = null;
  var toastUndo = null;

  function blank() {
    return {
      v: 1,
      habits: DEFAULT_HABITS.map(function (h) { return { id: h.id, name: h.name, group: h.group, type: h.type }; }),
      done: {},
      sleep: {},
      hintDismissed: false,
      theme: 'light',
      setupDone: false,
      createdAt: todayKey(),
      lastExport: null,
      settings: { city: 'سوهاج', lat: 26.56, lng: 31.69, wird: '20:30' }
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && Array.isArray(s.habits) && s.habits.length) return normalize(s);
      }
    } catch (e) { /* corrupted storage: start clean, keep nothing broken */ }
    return blank();
  }

  function normalize(s) {
    var out = {
      v: 1,
      habits: [],
      done: (s.done && typeof s.done === 'object') ? s.done : {},
      sleep: (s.sleep && typeof s.sleep === 'object') ? s.sleep : {},
      hintDismissed: !!s.hintDismissed,
      theme: s.theme === 'dark' ? 'dark' : 'light',
      setupDone: s.setupDone === undefined ? true : !!s.setupDone,
      createdAt: (typeof s.createdAt === 'string' && s.createdAt.length >= 10) ? s.createdAt.slice(0, 10) : todayKey(),
      lastExport: (typeof s.lastExport === 'string' && s.lastExport.length >= 10) ? s.lastExport.slice(0, 10) : null,
      settings: {
        city: (s.settings && typeof s.settings.city === 'string' && s.settings.city.trim()) ? s.settings.city.slice(0, 24) : 'سوهاج',
        lat: (s.settings && isFinite(parseFloat(s.settings.lat))) ? parseFloat(s.settings.lat) : 26.56,
        lng: (s.settings && isFinite(parseFloat(s.settings.lng))) ? parseFloat(s.settings.lng) : 31.69,
        wird: (s.settings && /^\d{2}:\d{2}$/.test(s.settings.wird || '')) ? s.settings.wird : '20:30'
      }
    };
    s.habits.forEach(function (h, i) {
      if (!h || typeof h.name !== 'string') return;
      out.habits.push({
        id: String(h.id || ('h' + i + '-' + Math.random().toString(36).slice(2, 7))),
        name: h.name,
        group: typeof h.group === 'string' ? h.group : 'كل يوم',
        type: h.type === 'sleep' ? 'sleep' : 'check',
        icon: (h.icon && ICONS[h.icon]) ? h.icon : (ICONS[h.id] ? h.id : '')
      });
    });
    if (!out.habits.length) out.habits = blank().habits;
    return out;
  }

  /* light cream theme by default, true-black AMOLED theme on demand */
  function applyTheme() {
    var dark = state.theme === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#000000' : '#0A1B2E');
    $$('.theme-btn').forEach(function (btn) {
      btn.setAttribute('aria-label', dark ? 'الوضع الفاتح' : 'الوضع الليلي');
    });
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      toast('مش قادر أحفظ على الجهاز. جرّب تصدّر نسخة.');
    }
  }

  /* ---------------- date helpers ---------------- */

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dkey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayKey() { return dkey(new Date()); }
  function fromKey(k) { var a = k.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }

  function daysWord(n) {
    if (n === 0) return 'لسه مفيش سلسلة';
    if (n === 1) return 'سلسلة يوم واحد';
    if (n === 2) return 'سلسلة يومين';
    if (n >= 3 && n <= 10) return 'سلسلة ' + A(n) + ' أيام';
    return 'سلسلة ' + A(n) + ' يوم';
  }

  /* ---------------- data helpers ---------------- */

  function isDone(id, k) {
    var day = state.done[k];
    return !!(day && day[id] === true);
  }

  function setDone(id, k, val) {
    if (!state.done[k]) state.done[k] = {};
    if (val) state.done[k][id] = true;
    else delete state.done[k][id];
    if (!Object.keys(state.done[k]).length) delete state.done[k];
    save();
  }

  function byId(id) {
    for (var i = 0; i < state.habits.length; i++) if (state.habits[i].id === id) return state.habits[i];
    return null;
  }

  function streak(id) {
    var d = new Date();
    var n = 0;
    if (!isDone(id, dkey(d))) d.setDate(d.getDate() - 1);
    for (var i = 0; i < 3700; i++) {
      if (!isDone(id, dkey(d))) break;
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }

  function sleepMins(bed, wake) {
    if (!bed || !wake) return null;
    var b = bed.split(':'), w = wake.split(':');
    var m = (+w[0] * 60 + +w[1]) - (+b[0] * 60 + +b[1]);
    if (m <= 0) m += 1440;
    return m;
  }

  function fmtDur(m) {
    if (m == null) return '';
    var h = Math.floor(m / 60), mm = m % 60;
    return mm ? A(h) + 'س ' + A(mm) + 'د' : A(h) + 'س';
  }

  /* Arabic-Indic 12-hour label, e.g. ٢٣:٥٠ -> ١١:٥٠ م */
  function tLabel(v) {
    if (!v) return '—';
    var p = v.split(':'), h = +p[0], m = +p[1];
    var ap = h < 12 ? 'ص' : 'م';
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return A(h12) + ':' + A(('0' + m).slice(-2)) + ' ' + ap;
  }

  /* ---------------- prayer times (offline, no network) ----------------
     Standard solar position + hour-angle computation. Angles follow the
     Egyptian General Authority of Survey: Fajr 19.5, Isha 17.5, Asr factor 1. */

  function dsin(d) { return Math.sin(d * Math.PI / 180); }
  function dcos(d) { return Math.cos(d * Math.PI / 180); }
  function dtan(d) { return Math.tan(d * Math.PI / 180); }
  function dasin(x) { return Math.asin(x) * 180 / Math.PI; }
  function dacos(x) { return Math.acos(x) * 180 / Math.PI; }
  function datan2(y, x) { return Math.atan2(y, x) * 180 / Math.PI; }
  function dacot(x) { return Math.atan(1 / x) * 180 / Math.PI; }
  function fixAngle(a) { a = a - 360 * Math.floor(a / 360); return a < 0 ? a + 360 : a; }
  function fixHour(a) { a = a - 24 * Math.floor(a / 24); return a < 0 ? a + 24 : a; }

  function julianDay(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    var A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }

  function sunPos(jd) {
    var D = jd - 2451545.0;
    var g = fixAngle(357.529 + 0.98560028 * D);
    var q = fixAngle(280.459 + 0.98564736 * D);
    var L = fixAngle(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g));
    var e = 23.439 - 0.00000036 * D;
    var RA = fixHour(datan2(dcos(e) * dsin(L), dcos(L)) / 15);
    return { decl: dasin(dsin(e) * dsin(L)), eqt: q / 15 - RA };
  }

  function midDay(jd, t) { return fixHour(12 - sunPos(jd + t).eqt); }

  function angleTime(angle, jd, t, ccw, lat) {
    var decl = sunPos(jd + t).decl;
    var noon = midDay(jd, t);
    var c = (-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat));
    if (c > 1 || c < -1) return null;
    var t0 = dacos(c) / 15;
    return noon + (ccw ? -t0 : t0);
  }

  function asrTime(factor, jd, t, lat) {
    var decl = sunPos(jd + t).decl;
    var angle = -dacot(factor + dtan(Math.abs(lat - decl)));
    return angleTime(angle, jd, t, false, lat);
  }

  /* returns { fajr, sunrise, dhuhr, asr, maghrib, isha, nextId } as Dates */
  function prayerTimes(date) {
    var set = state.settings || {};
    var lat = parseFloat(set.lat), lng = parseFloat(set.lng);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 65) return null;

    var y = date.getFullYear(), m = date.getMonth(), d = date.getDate();
    var jd = julianDay(y, m + 1, d) - lng / (15 * 24);
    var tz = -new Date(y, m, d, 12).getTimezoneOffset() / 60;

    var fajr = angleTime(FAJR_ANGLE, jd, 5 / 24, true, lat);
    var sunrise = angleTime(0.833, jd, 6 / 24, true, lat);
    var dhuhr = midDay(jd, 12 / 24);
    var asr = asrTime(ASR_FACTOR, jd, 13 / 24, lat);
    var maghrib = angleTime(0.833, jd, 18 / 24, false, lat);
    var isha = angleTime(ISHA_ANGLE, jd, 18 / 24, false, lat);
    if (fajr == null || asr == null || maghrib == null || isha == null) return null;
    fajr = angleTime(FAJR_ANGLE, jd, fajr / 24, true, lat);
    sunrise = angleTime(0.833, jd, sunrise / 24, true, lat);
    asr = asrTime(ASR_FACTOR, jd, asr / 24, lat);
    maghrib = angleTime(0.833, jd, maghrib / 24, false, lat);
    isha = angleTime(ISHA_ANGLE, jd, isha / 24, false, lat);

    var shift = tz - lng / 15;
    var base = new Date(y, m, d).getTime();
    function toDate(h) { return new Date(base + Math.round(fixHour(h + shift) * 60) * 60000); }

    var out = {
      fajr: toDate(fajr), sunrise: toDate(sunrise), dhuhr: toDate(dhuhr),
      asr: toDate(asr), maghrib: toDate(maghrib), isha: toDate(isha)
    };
    var now = new Date(), nextId = null;
    for (var i = 0; i < PRAYERS.length; i++) {
      if (out[PRAYERS[i].key] > now) { nextId = PRAYERS[i].id; break; }
    }
    out.nextId = nextId;
    return out;
  }

  function clockLabel(d) {
    if (!d) return '';
    return tLabel(pad(d.getHours()) + ':' + pad(d.getMinutes()));
  }

  function prayerLabel(h) {
    var pt = prayerTimes(new Date());
    if (!pt) return '';
    for (var i = 0; i < PRAYERS.length; i++) {
      if (PRAYERS[i].id === h.id) return clockLabel(pt[PRAYERS[i].key]);
    }
    return '';
  }

  function monthStats(y, m) {
    var days = daysInMonth(y, m);
    var now = new Date();
    var today = startOfDay(now);
    var first = new Date(y, m, 1);
    var elapsed;
    if (first > today) elapsed = 0;
    else if (y === now.getFullYear() && m === now.getMonth()) elapsed = now.getDate();
    else elapsed = days;

    var rows = state.habits.map(function (h) {
      var count = 0;
      for (var d = 1; d <= elapsed; d++) {
        if (isDone(h.id, dkey(new Date(y, m, d)))) count++;
      }
      return { habit: h, count: count, pct: elapsed ? Math.round(count / elapsed * 100) : 0 };
    });
    var total = rows.reduce(function (s, r) { return s + r.count; }, 0);
    var possible = elapsed * state.habits.length;
    return {
      days: days,
      elapsed: elapsed,
      rows: rows,
      total: total,
      possible: possible,
      pct: possible ? Math.round(total / possible * 100) : 0
    };
  }

  /* ---------------- small utils ---------------- */

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function toast(msg, undo) {
    var el = $('#toast'), txt = $('#toastText'), act = $('#toastAction');
    txt.textContent = msg;
    toastUndo = undo || null;
    act.hidden = !undo;
    el.hidden = false;
    requestAnimationFrame(function () { el.classList.add('is-open'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-open');
      setTimeout(function () { el.hidden = true; }, 240);
    }, undo ? 5200 : 2600);
  }

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
  }

  /* ---------------- render: today ---------------- */

  function groups() {
    var out = [];
    state.habits.forEach(function (h) {
      var name = h.group || 'كل يوم';
      var last = out[out.length - 1];
      if (!last || last.name !== name) { out.push({ name: name, items: [] }); last = out[out.length - 1]; }
      last.items.push(h);
    });
    return out;
  }

  function metaHTML(h, k) {
    var t = daysWord(streak(h.id));
    var pt = prayerLabel(h);
    if (pt) t = '<span class="p-meta">' + pt + '</span><span class="dot">·</span>' + t;
    if (h.type === 'sleep') {
      var s = state.sleep[k] || {};
      var dur = sleepMins(s.bed, s.wake);
      if (dur != null) t += ' <span class="dot">·</span> نوم <span class="sleep-hours">' + fmtDur(dur) + '</span>';
    }
    return t;
  }

  function habitRow(h, k) {
    var done = isDone(h.id, k);
    var tick = '<button class="tick" type="button" data-action="toggle" data-id="' + esc(h.id) + '" aria-pressed="' + (done ? 'true' : 'false') + '" aria-label="' + esc(h.name) + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.6l4.6 4.6L19 6.8"/></svg></button>';

    var body = '<div class="habit-body' + (ICONS[h.icon] ? ' has-ico' : '') + '">' + habitIcon(h) +
      '<h3 class="habit-name"><span class="h-txt">' + esc(h.name) + '</span></h3>' +
      '<p class="habit-meta">' + metaHTML(h, k) + '</p></div>';

    if (h.type === 'sleep') {
      var s = state.sleep[k] || {};
      var html = '<article class="habit habit--sleep" data-id="' + esc(h.id) + '" data-done="' + (done ? '1' : '0') + '">';
      html += '<div class="habit-top">' + body + tick + '</div>';
      html += '<div class="sleep-fields">';
      html += '<span class="field"><label for="bed-' + esc(h.id) + '">نمت</label>' +
        '<b class="tval">' + tLabel(s.bed) + '</b>' +
        '<input id="bed-' + esc(h.id) + '" type="time" lang="ar-EG" data-action="time" data-id="' + esc(h.id) + '" data-field="bed" value="' + esc(s.bed || '') + '"></span>';
      html += '<span class="field"><label for="wake-' + esc(h.id) + '">صحيت</label>' +
        '<b class="tval">' + tLabel(s.wake) + '</b>' +
        '<input id="wake-' + esc(h.id) + '" type="time" lang="ar-EG" data-action="time" data-id="' + esc(h.id) + '" data-field="wake" value="' + esc(s.wake || '') + '"></span>';
      html += '</div></article>';
      return html;
    }

    return '<article class="habit" data-id="' + esc(h.id) + '" data-done="' + (done ? '1' : '0') + '">' + body + tick + '</article>';
  }

  function renderToday() {
    var el = $('#screen-today');
    var now = new Date();
    var k = dkey(now);
    var total = state.habits.length;
    var doneCount = state.habits.filter(function (h) { return isDone(h.id, k); }).length;
    var pct = total ? Math.round(doneCount / total * 100) : 0;
    var offset = RING_C * (1 - pct / 100);

    var complete = total > 0 && doneCount === total;

    var html = '';
    html += '<section class="hero' + (complete ? ' is-complete' : '') + '">';
    html += '<div class="ring-wrap"><svg class="ring" viewBox="0 0 148 148" aria-hidden="true">' +
      '<circle class="track" cx="74" cy="74" r="' + RING_R + '"></circle>' +
      '<circle class="bar" id="ringBar" cx="74" cy="74" r="' + RING_R + '" stroke-dasharray="' + RING_C.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '"></circle>' +
      '</svg><div class="ring-num"><span id="heroPct">' + A(pct) + '</span><small>' + PCT + '</small></div></div>';
    html += '<div class="hero-stack">';
    html += '<div class="eyebrow">النهاردة</div>';
    html += '<h1 class="hero-date">' + AR_DAYS[now.getDay()] + ' ' + A(now.getDate()) + ' ' + AR_MONTHS[now.getMonth()] + '</h1>';
    html += '<div class="hero-stat"><b id="heroDone">' + A(doneCount) + '</b><span class="hero-of">من ' + A(total) + ' عادات</span></div>';
    html += '<div class="hero-note" id="heroNote">' + heroNote(doneCount, total, pct) + '</div>';
    html += '</div>';
    html += '</section>';

    var pt = prayerTimes(now);
    if (pt) {
      html += '<section class="prayer-card">';
      html += '<div class="prayer-head"><span>مواقيت الصلاة</span><b>' + esc(state.settings.city) + '</b></div>';
      html += '<div class="prayer-row">';
      PRAYERS.forEach(function (p) {
        var d = pt[p.key];
        html += '<div class="prayer-item' + (pt.nextId === p.id ? ' is-next' : '') + '">' +
          '<span class="p-name">' + p.name + '</span>' +
          '<span class="p-time">' + clockLabel(d) + '</span>' +
          '</div>';
      });
      html += '</div></section>';
    }

    if (!isStandalone() && !state.hintDismissed) {
      html += '<div class="hint" id="installHint">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11M8.2 6.8L12 3l3.8 3.8M5 13v5.4A1.6 1.6 0 0 0 6.6 20h10.8a1.6 1.6 0 0 0 1.6-1.6V13"/></svg>' +
        '<div>عشان يبقى زي التطبيق على الموبايل: افتحه من <b>Safari</b>، دوس <b>مشاركة</b>، وبعدين <b>إضافة إلى الشاشة الرئيسية</b>.</div>' +
        '<button class="hint-x" type="button" data-action="dismiss-hint" aria-label="إخفاء">✕</button>' +
        '</div>';
    }

    if (!total) {
      html += '<div class="group"><div class="card"><p class="card-note">مفيش عادات لسه. ضيف عادة من تبويب «الملخص».</p></div></div>';
    } else {
      groups().forEach(function (g) {
        html += '<div class="group"><div class="group-head"><span>' + esc(g.name) + '</span><i></i></div>';
        g.items.forEach(function (h) { html += habitRow(h, k); });
        html += '</div>';
      });
    }

    el.innerHTML = html;
  }

  function heroNote(doneCount, total, pct) {
    if (!total) return 'ضيف عاداتك الأول';
    if (doneCount === total) return 'كمّلت النهاردة كله. ما شاء الله.';
    if (doneCount === 0) return 'ابدأ بأول عادة';
    var left = total - doneCount;
    if (left === 1) return 'فاضل عادة واحدة';
    if (left === 2) return 'فاضل عادتين';
    return 'فاضل ' + A(left) + ' عادات';
  }

  function refreshToday() {
    var k = todayKey();
    var total = state.habits.length;
    var doneCount = state.habits.filter(function (h) { return isDone(h.id, k); }).length;
    var pct = total ? Math.round(doneCount / total * 100) : 0;

    $$('#screen-today .habit').forEach(function (row) {
      var id = row.dataset.id;
      var done = isDone(id, k);
      row.dataset.done = done ? '1' : '0';
      var tick = $('.tick', row);
      if (tick) tick.setAttribute('aria-pressed', done ? 'true' : 'false');
      var meta = $('.habit-meta', row);
      if (meta) meta.innerHTML = metaHTML(byId(id), k);
    });

    var d = $('#heroDone'), p = $('#heroPct'), n = $('#heroNote'), bar = $('#ringBar');
    var hero = $('#screen-today .hero');
    var complete = total > 0 && doneCount === total;
    if (hero) hero.classList.toggle('is-complete', complete);
    if (d) d.textContent = A(doneCount);
    if (p) p.textContent = A(pct);
    if (n) n.textContent = heroNote(doneCount, total, pct);
    if (bar) bar.setAttribute('stroke-dashoffset', (RING_C * (1 - pct / 100)).toFixed(1));
  }

  /* ---------------- render: month ---------------- */

  function monthRef() {
    var now = new Date();
    var d = new Date(now.getFullYear(), now.getMonth() + view.offset, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  }

  function renderMonth() {
    var el = $('#screen-month');
    var ref = monthRef();
    var stats = monthStats(ref.y, ref.m);
    var now = new Date();
    var todayK = dkey(now);
    var total = state.habits.length;

    var html = '';
    html += '<div id="monthBody">';
    html += '<div class="month-head">';
    html += '<button class="nav-btn" type="button" data-action="prev-month" aria-label="الشهر السابق">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>';
    html += '<div class="month-title"><h2>' + AR_MONTHS[ref.m] + ' ' + A(ref.y) + '</h2>' +
      '<p>' + (stats.elapsed ? 'الالتزام ' + A(stats.pct) + PCT + ' · ' + A(stats.total) + ' علامة' : 'الشهر لسه ما بدأش') + '</p></div>';
    html += '<button class="nav-btn" type="button" data-action="next-month" aria-label="الشهر التالي"' + (view.offset >= 0 ? ' disabled' : '') + '>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>';
    html += '</div>';
    html += '<p class="swipe-hint">اسحب يمين أو شمال لتغيير الشهر</p>';

    /* calendar heatmap */
    html += '<section class="card"><div class="card-title">نظرة على الشهر</div><div class="cal">';
    CAL_DOW.forEach(function (d) { html += '<div class="cal-dow">' + d + '</div>'; });
    var firstDow = (new Date(ref.y, ref.m, 1).getDay() + 1) % 7;
    for (var b = 0; b < firstDow; b++) html += '<div class="cal-cell is-blank"></div>';
    for (var d = 1; d <= stats.days; d++) {
      var dk = dkey(new Date(ref.y, ref.m, d));
      var cnt = 0;
      state.habits.forEach(function (h) { if (isDone(h.id, dk)) cnt++; });
      var ratio = total ? cnt / total : 0;
      var cls = 'cal-cell';
      if (dk > todayK) cls += ' is-future';
      else cls += ' is-past';
      if (dk === todayK) cls += ' is-today';
      if (ratio >= 1 && cnt > 0) cls += ' is-full';
      html += '<div class="' + cls + '" title="' + A(d) + '">' + A(d) +
        '<span class="cal-bar"><i style="width:' + Math.round(ratio * 100) + '%"></i></span></div>';
    }
    html += '</div>';
    html += '<div class="cal-legend"><span class="sw"></span><span>جزء من العادات</span><span class="sw g"></span><span>اليوم كامل</span></div>';
    html += '</section>';

    /* per-habit matrix, split into two readable strips */
    html += '<section class="card card--matrix"><div class="card-title">كل عادة لوحدها</div><div class="matrix">';
    state.habits.forEach(function (h) {
      html += '<div class="mrow"><div class="mname" title="' + esc(h.name) + '">' + esc(h.name) + '</div><div class="mstrips">';
      var spans = [[1, Math.min(16, stats.days)]];
      if (stats.days > 16) spans.push([17, stats.days]);
      spans.forEach(function (sp) {
        html += '<div class="mcells" style="--days:' + (sp[1] - sp[0] + 1) + '">';
        for (var day = sp[0]; day <= sp[1]; day++) {
          var k = dkey(new Date(ref.y, ref.m, day));
          var c = 'mcell';
          if (isDone(h.id, k)) c += ' is-done';
          else if (k > todayK) c += ' is-future';
          if (k === todayK) c += ' is-today';
          var editable = k <= todayK;
          html += '<button class="' + c + '" type="button"' +
            (editable ? ' data-action="toggle-day" data-id="' + esc(h.id) + '" data-date="' + k + '"' : ' disabled tabindex="-1"') +
            ' aria-label="' + esc(h.name) + ' ' + A(day) + ' ' + AR_MONTHS[ref.m] + '"></button>';
        }
        html += '</div>';
      });
      html += '</div></div>';
    });
    html += '</div>';
    html += '<div class="mlegend"><span>اضغط أي يوم فات تعلّمه · الشريط التاني من ١٧ لـ ' + A(stats.days) + '</span></div>';
    html += '</section>';
    html += '</div>';

    el.innerHTML = html;
  }

  /* ---------------- backup nudge ---------------- */

  function daysSinceDay(k) {
    var then = fromKey(k);
    if (isNaN(then)) return 0;
    return Math.floor((startOfDay(new Date()) - then) / 86400000);
  }

  function backupDue() {
    var last = state.lastExport || state.createdAt;
    if (!last) return false;
    return daysSinceDay(last) >= 7;
  }

  function nudgeDays() {
    return daysSinceDay(state.lastExport || state.createdAt);
  }

  /* ---------------- render: summary ---------------- */

  function renderSummary() {
    var el = $('#screen-summary');
    var ref = monthRef();
    var stats = monthStats(ref.y, ref.m);
    var named = state.habits.length;

    var ranked = stats.rows.slice().filter(function (r) { return stats.elapsed > 0; });
    ranked.sort(function (a, b) { return b.pct - a.pct; });
    var best = ranked.length ? ranked[0] : null;
    var worst = ranked.length ? ranked[ranked.length - 1] : null;

    var html = '';

    if (backupDue()) {
      html += '<section class="nudge">' +
        '<div class="nudge-txt"><b>خد نسخة احتياطية</b>' +
        '<span>' + (state.lastExport ? 'آخر تصدير كان من ' + A(nudgeDays()) + ' يوم' : 'لسه ما صدّرتش نسخة') +
        '. البيانات على المتصفح بس — لو اتمسحت هتضيع.</span></div>' +
        '<button class="btn btn-gold nudge-btn" type="button" data-action="export">صدّر</button>' +
        '</section>';
    }

    html += '<section class="card">';
    html += '<div class="card-title">الالتزام في ' + AR_MONTHS[ref.m] + '</div>';
    if (stats.elapsed) {
      html += '<div class="stat-big">' + A(stats.pct) + '<small>' + PCT + '</small></div>';
      html += '<div class="bar"><i style="width:' + stats.pct + '%"></i></div>';
      html += '<p class="stat-sub">' + A(stats.total) + ' علامة من ' + A(stats.possible) + ' · ' + A(stats.elapsed) + ' يوم</p>';
    } else {
      html += '<div class="stat-big">—</div>';
      html += '<p class="stat-sub">الشهر لسه ما بدأش</p>';
    }
    html += '</section>';

    html += '<div class="pair">';
    html += '<div class="card mini"><div class="mini-label">أقوى عادة</div>' +
      '<div class="mini-name">' + (best ? esc(best.habit.name) : '—') + '</div>' +
      '<div class="mini-sub">' + (best ? A(best.pct) + PCT + ' هذا الشهر' : 'لسه مفيش بيانات') + '</div></div>';
    html += '<div class="card mini"><div class="mini-label">أضعف عادة</div>' +
      '<div class="mini-name">' + (worst ? esc(worst.habit.name) : '—') + '</div>' +
      '<div class="mini-sub">' + (worst ? A(worst.pct) + PCT + ' هذا الشهر' : 'لسه مفيش بيانات') + '</div></div>';
    html += '</div>';

    html += '<section class="card"><div class="card-title">السلاسل</div><ul class="streaks">';
    state.habits.forEach(function (h) {
      var st = streak(h.id);
      var row = stats.rows.filter(function (r) { return r.habit.id === h.id; })[0];
      html += '<li><span class="s-name">' + esc(h.name) + '</span>' +
        '<span class="s-pct">' + (stats.elapsed ? A(row ? row.pct : 0) + PCT : '—') + '</span>' +
        '<span class="s-streak' + (st ? '' : ' is-zero') + '">' + (st ? A(st) + ' يوم' : A(0)) + '</span></li>';
    });
    html += '</ul></section>';

    /* habits editor */
    html += '<section class="card"><div class="card-title">عاداتك</div>';
    state.habits.forEach(function (h) {
      html += '<div class="edit-row">' +
        '<input class="edit-input" type="text" value="' + esc(h.name) + '" data-action="rename" data-id="' + esc(h.id) + '" aria-label="اسم العادة">' +
        '<button class="icon-btn" type="button" data-action="del" data-id="' + esc(h.id) + '" aria-label="حذف ' + esc(h.name) + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l.8 12.2A1.8 1.8 0 0 0 9.1 21h5.8a1.8 1.8 0 0 0 1.8-1.8L17.5 7M10 11v6M14 11v6"/></svg></button>' +
        '</div>';
    });
    html += '<div class="add-row"><input class="edit-input" id="newHabit" type="text" placeholder="عادة جديدة" aria-label="عادة جديدة">' +
      '<button class="btn btn-gold" type="button" data-action="add">إضافة</button></div>';
    html += '</section>';

    /* calendar reminders */
    var wird = (state.settings && state.settings.wird) || '20:30';
    html += '<section class="card"><div class="card-title">تنبيهات على التقويم</div>' +
      '<p class="card-note">آيفون مش بيسمح لتطبيق ويب يبعت إشعارات لوحده. الحل العملي: نزّل ملف تنبيهات مرة واحدة، تضيفه في تقويم iOS، وتبقى تنبيهات يومية للصلوات الخمس والورد.</p>' +
      '<div class="set-row"><label for="wird">وقت الورد</label>' +
      '<span class="field field--wird"><b class="tval">' + tLabel(wird) + '</b>' +
      '<input id="wird" type="time" lang="ar-EG" data-action="set-wird" value="' + esc(wird) + '"></span></div>' +
      '<button class="btn btn-gold btn-wide" type="button" data-action="ics">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11M8.2 10.2L12 14l3.8-3.8M5 19.5h14"/></svg>نزّل ملف التنبيهات (.ics)</button>' +
      '<p class="card-note tiny">بيفتح بـ «إضافة إلى التقويم». التنبيهات بتتكرر كل يوم على نفس المواقيت.</p>' +
      '</section>';

    /* location */
    var loc = state.settings || {};
    html += '<section class="card"><div class="card-title">الموقع ومواقيت الصلاة</div>' +
      '<p class="card-note">المواقيت بتتحسب جوه التطبيق من غير نت، بطريقة الهيئة المصرية العامة للمساحة (الفجر ١٩٫٥° والعشاء ١٧٫٥°).</p>' +
      '<div class="set-row"><label for="city">المدينة</label>' +
      '<input id="city" class="edit-input" type="text" value="' + esc(loc.city || '') + '" data-action="set-city" aria-label="المدينة"></div>' +
      '<div class="set-2">' +
      '<span class="field field--num"><label for="lat">خط العرض</label>' +
      '<input id="lat" class="num-input" type="text" inputmode="decimal" dir="ltr" value="' + esc(String(loc.lat)) + '" data-action="set-lat" aria-label="خط العرض"></span>' +
      '<span class="field field--num"><label for="lng">خط الطول</label>' +
      '<input id="lng" class="num-input" type="text" inputmode="decimal" dir="ltr" value="' + esc(String(loc.lng)) + '" data-action="set-lng" aria-label="خط الطول"></span>' +
      '</div></section>';

    /* backup */
    html += '<section class="card"><div class="card-title">نسخة احتياطية</div>' +
      '<p class="card-note">بياناتك متخزنة على المتصفح بس، من غير حساب ولا سيرفر. صدّر نسخة كل فترة، ولو غيّرت الموبايل استوردها هنا.' +
      (state.lastExport ? '<br><span class="last-export">آخر نسخة: ' + A(daysSinceDay(state.lastExport)) + ' يوم</span>' : '') + '</p>' +
      '<div class="btn-row">' +
      '<button class="btn btn-primary" type="button" data-action="export">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8.2 11.2L12 15l3.8-3.8M5 19h14"/></svg>تصدير</button>' +
      '<button class="btn" type="button" data-action="import">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V9M8.2 12.8L12 9l3.8 3.8M5 5h14"/></svg>استيراد</button>' +
      '</div></section>';

    html += '<p class="foot">' + A(named) + ' عادات · البيانات محفوظة على جهازك<br>عاداتي · نسخة ' + A(1) + '</p>';

    el.innerHTML = html;
  }

  /* ---------------- first-run setup ---------------- */

  var setupSel = null;

  function setupState() {
    if (!setupSel) {
      setupSel = {};
      DEFAULT_HABITS.forEach(function (h) { setupSel[h.id] = true; });
    }
    return setupSel;
  }

  function renderSetup() {
    var el = document.getElementById('setup');
    if (!el) return;
    if (state.setupDone) {
      el.hidden = true;
      document.body.classList.remove('is-setup');
      return;
    }
    document.body.classList.add('is-setup');
    el.hidden = false;

    var sel = setupState();
    var dark = state.theme === 'dark';
    var html = '<div class="setup-inner">';
    html += '<div class="setup-topbar"><button class="theme-btn" type="button" data-action="theme" aria-label="' + (dark ? 'الوضع الفاتح' : 'الوضع الليلي') + '">' +
      '<svg class="ic-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.3 14.9A7.4 7.4 0 1 1 9.2 4.7a6 6 0 0 0 10.1 10.2z"/></svg>' +
      '<svg class="ic-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.9"/><path d="M12 3.4v2.1M12 18.5v2.1M3.4 12h2.1M18.5 12h2.1M6.1 6.1l1.5 1.5M16.4 16.4l1.5 1.5M17.9 6.1l-1.5 1.5M7.6 16.4l-1.5 1.5"/></svg>' +
      '</button></div>';
    html += '<div class="setup-top">';
    html += '<div class="eyebrow">عاداتي</div>';
    html += '<h1 class="setup-h">أهلاً بك</h1>';
    html += '<p class="setup-sub">دي عادات جاهزة. شيل اللي مش عايزه ودوس ابدأ، وتقدر تعدّل أو تضيف أي حاجة بعدين من تبويب «الملخص».</p>';
    html += '</div>';
    html += '<section class="card setup-card">';
    DEFAULT_HABITS.forEach(function (h) {
      var on = !!sel[h.id];
      html += '<button class="sug-row' + (on ? ' is-on' : '') + '" type="button" data-action="setup-pick" data-id="' + esc(h.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        (h.icon ? '<span class="sug-ico">' + habitIcon(h) + '</span>' : '') +
        '<span class="sug-name">' + esc(h.name) + '</span>' +
        '<span class="sug-tick"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.6l4.6 4.6L19 6.8"/></svg></span>' +
        '</button>';
    });
    html += '</section>';
    html += '<button class="btn btn-gold btn-wide setup-go" type="button" data-action="setup-start">يلا نبدأ</button>';
    html += '<p class="setup-foot">مواقيت الصلاة بتتحسب جوه التطبيق لسوهاج (٢٦٫٥٦ شمال، ٣١٫٦٩ شرق) من غير نت — تغيّرها من «الملخص».</p>';
    html += '<p class="setup-foot">بصراحة: تطبيق ويب على الآيفون مش بيعمل ودجت ولا إشعارات. المتاح هو الأيقونة على الشاشة الرئيسية، وتنبيهات التقويم.</p>';
    html += '</div>';
    el.innerHTML = html;
  }

  /* ---------------- render all ---------------- */

  /* Only the visible screen is kept up to date. The others are marked dirty and
     rebuilt the moment they are shown, so a tap on a habit never rebuilds the
     month grid and the summary behind it. */
  var dirty = { today: false, month: true, summary: true };
  var TAB_ORDER = ['today', 'month', 'summary'];
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function renderScreen(tab) {
    if (tab === 'today') renderToday();
    else if (tab === 'month') renderMonth();
    else if (tab === 'summary') renderSummary();
    dirty[tab] = false;
  }

  function markDirty(list) {
    list.forEach(function (t) { dirty[t] = true; });
    updateNudge();
  }

  function updateNudge() {
    var sumTab = document.querySelector('#tabbar .tab[data-tab="summary"]');
    if (sumTab) sumTab.classList.toggle('has-nudge', backupDue());
  }

  function renderAll() {
    renderToday();
    dirty.today = false;
    updateNudge();
    var rest = function () {
      if (dirty.month) renderScreen('month');
      if (dirty.summary) renderScreen('summary');
    };
    if (window.requestIdleCallback) window.requestIdleCallback(rest, { timeout: 900 });
    else setTimeout(rest, 120);
  }

  /* the active pill slides between tabs instead of jumping */
  function positionPill(animate) {
    var bar = document.getElementById('tabbar');
    var pill = bar && bar.querySelector('.tab-pill');
    var active = bar && bar.querySelector('.tab.is-active');
    if (!pill || !active) return;
    var b = bar.getBoundingClientRect();
    var r = active.getBoundingClientRect();
    if (!r.width) return;
    if (!animate) pill.style.transition = 'none';
    pill.style.transform = 'translate3d(' + Math.round(r.left - b.left) + 'px,0,0)';
    pill.style.width = Math.round(r.width) + 'px';
    if (!animate) { void pill.offsetWidth; pill.style.transition = ''; }
  }

  function setTab(tab, animate) {
    var prev = view.tab;
    var forward = TAB_ORDER.indexOf(tab) > TAB_ORDER.indexOf(prev);
    if (dirty[tab]) renderScreen(tab);
    view.tab = tab;

    var prevEl = (prev && prev !== tab) ? document.querySelector('.screen[data-screen="' + prev + '"]') : null;
    var nextEl = document.querySelector('.screen[data-screen="' + tab + '"]');

    $$('#tabbar .tab').forEach(function (b) {
      var on = b.dataset.tab === tab;
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    /* the pill is measured before the incoming screen is laid out, so the tap
       handler never pays for that layout */
    positionPill(animate);

    var canAnimate = animate && !reduceMotion && !!(nextEl && nextEl.animate);
    var dx = forward ? 18 : -18;

    if (prevEl) {
      if (canAnimate) {
        /* take the outgoing screen out of flow so the incoming one never pushes
           it down: the two overlap and only opacity/transform change */
        prevEl.style.position = 'absolute';
        prevEl.style.top = '0';
        prevEl.style.left = '0';
        prevEl.style.right = '0';
        var out = prevEl.animate(
          [{ opacity: 1, transform: 'translate3d(0,0,0)' }, { opacity: 0, transform: 'translate3d(' + (-dx) + 'px,0,0)' }],
          { duration: 200, easing: 'cubic-bezier(.22,.7,.3,1)', fill: 'both' }
        );
        out.onfinish = function () {
          if (view.tab !== prev) prevEl.hidden = true;
          prevEl.style.position = '';
          prevEl.style.top = '';
          prevEl.style.left = '';
          prevEl.style.right = '';
          try { out.cancel(); } catch (e) {}
        };
      } else {
        prevEl.hidden = true;
      }
    }

    if (nextEl) {
      nextEl.hidden = false;
      nextEl.style.position = '';
      nextEl.style.top = '';
      nextEl.style.left = '';
      nextEl.style.right = '';
      if (canAnimate) {
        var anim = nextEl.animate(
          [{ opacity: 0, transform: 'translate3d(' + dx + 'px,0,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }],
          { duration: 240, easing: 'cubic-bezier(.22,.7,.3,1)', fill: 'both' }
        );
        anim.onfinish = function () { try { anim.cancel(); } catch (e) {} };
      }
    }
    window.scrollTo(0, 0);
  }

  /* ---------------- actions ---------------- */

  function shiftMonth(delta) {
    var next = view.offset + delta;
    if (next > 0 || next < -36) return;
    view.offset = next;
    renderMonth();
    markDirty(['summary']);
    var body = document.getElementById('monthBody');
    if (body) {
      body.classList.add(delta > 0 ? 'slide-next' : 'slide-prev');
      setTimeout(function () { body.classList.remove('slide-next', 'slide-prev'); }, 340);
    }
  }

  /* soft light sweep across a card the moment it is ticked */
  function sweep(el) {
    var row = el && el.closest ? el.closest('.habit') : null;
    if (!row) return;
    row.classList.remove('is-swept');
    requestAnimationFrame(function () { row.classList.add('is-swept'); });
    setTimeout(function () { row.classList.remove('is-swept'); }, 980);
  }

  document.addEventListener('click', function (e) {
    var tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) { setTab(tabBtn.dataset.tab, true); return; }

    var btn = e.target.closest('[data-action]');
    if (!btn) return;
    var a = btn.dataset.action;

    if (a === 'theme') {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      save();
      applyTheme();
      return;
    }

    if (a === 'toggle') {
      var id = btn.dataset.id;
      var k = todayKey();
      var next = !isDone(id, k);
      setDone(id, k, next);
      refreshToday();
      markDirty(['month', 'summary']);
      if (next) sweep(btn);
      if (navigator.vibrate) navigator.vibrate(next ? 12 : 8);
      return;
    }

    if (a === 'toggle-day') {
      var hid = btn.dataset.id;
      var dk = btn.dataset.date;
      var h = byId(hid);
      if (!h) return;
      var was = isDone(hid, dk);
      setDone(hid, dk, !was);
      renderMonth();
      markDirty(['summary']);
      if (dk === todayKey()) refreshToday();
      var day = +dk.split('-')[2];
      toast((was ? 'شيلنا ' : 'علّمنا ') + h.name + ' · ' + A(day) + ' ' + AR_MONTHS[+dk.split('-')[1] - 1], function () {
        setDone(hid, dk, was);
        renderMonth();
        markDirty(['summary']);
        if (dk === todayKey()) refreshToday();
      });
      return;
    }

    if (a === 'prev-month') { shiftMonth(-1); return; }
    if (a === 'next-month') { shiftMonth(1); return; }

    if (a === 'dismiss-hint') {
      state.hintDismissed = true; save();
      var hint = $('#installHint');
      if (hint) hint.remove();
      return;
    }

    if (a === 'add') {
      var input = $('#newHabit');
      var name = (input && input.value || '').trim();
      if (!name) { if (input) input.focus(); return; }
      state.habits.push({
        id: 'h' + Date.now().toString(36),
        name: name.slice(0, 40),
        group: 'كل يوم',
        type: 'check'
      });
      save();
      renderAll();
      var again = $('#newHabit');
      if (again) again.focus();
      toast('اتضافت: ' + name.slice(0, 40));
      return;
    }

    if (a === 'del') {
      var did = btn.dataset.id;
      var dh = byId(did);
      if (!dh) return;
      var ok = window.confirm('تحذف «' + dh.name + '»؟ علاماتها هتتشال معاها.');
      if (!ok) return;
      state.habits = state.habits.filter(function (x) { return x.id !== did; });
      Object.keys(state.done).forEach(function (k) {
        delete state.done[k][did];
        if (!Object.keys(state.done[k]).length) delete state.done[k];
      });
      if (state.sleep) { /* sleep times are keyed by date only; keep them */ }
      save();
      renderAll();
      toast('اتشالت');
      return;
    }

    if (a === 'setup-pick') {
      var s2 = setupState();
      var pid = btn.dataset.id;
      s2[pid] = !s2[pid];
      btn.classList.toggle('is-on', s2[pid]);
      btn.setAttribute('aria-pressed', s2[pid] ? 'true' : 'false');
      return;
    }

    if (a === 'setup-start') {
      var sel = setupState();
      var picked = DEFAULT_HABITS.filter(function (x) { return sel[x.id]; });
      if (!picked.length) { toast('اختار عادة واحدة على الأقل'); return; }
      state.habits = picked.map(function (x) {
        return { id: x.id, name: x.name, group: x.group, type: x.type, icon: x.icon };
      });
      state.setupDone = true;
      if (!state.createdAt) state.createdAt = todayKey();
      save();
      renderSetup();
      renderAll();
      setTab('today', true);
      toast('يلا بينا · ' + A(state.habits.length) + ' عادات');
      return;
    }

    if (a === 'ics') { downloadICS(); return; }

    if (a === 'export') { exportData(); return; }
    if (a === 'import') { var f = $('#importFile'); if (f) f.click(); return; }
  });

  /* rename + time inputs */
  document.addEventListener('change', function (e) {
    var t = e.target;

    if (t.dataset && t.dataset.action === 'rename') {
      var h = byId(t.dataset.id);
      if (!h) return;
      var v = (t.value || '').trim();
      if (!v) { t.value = h.name; return; }
      h.name = v.slice(0, 40);
      save();
      renderMonth();
      renderSummary();
      renderToday();
      return;
    }

    if (t.dataset && /^set-(city|lat|lng)$/.test(t.dataset.action)) {
      var field = t.dataset.action.slice(4);
      if (!state.settings) state.settings = { city: 'سوهاج', lat: 26.56, lng: 31.69, wird: '20:30' };
      if (field === 'city') {
        var city = (t.value || '').trim();
        state.settings.city = (city || 'سوهاج').slice(0, 24);
        t.value = state.settings.city;
      } else {
        var v2 = toNumber(t.value);
        var limit = field === 'lat' ? 65 : 180;
        if (!isFinite(v2) || Math.abs(v2) > limit) {
          t.value = String(state.settings[field]);
          toast('رقم غير صحيح');
          return;
        }
        state.settings[field] = Math.round(v2 * 10000) / 10000;
        t.value = String(state.settings[field]);
      }
      save();
      renderToday();
      renderSummary();
      return;
    }

    if (t.dataset && t.dataset.action === 'set-wird') {
      if (!state.settings) state.settings = { city: 'سوهاج', lat: 26.56, lng: 31.69, wird: '20:30' };
      state.settings.wird = t.value || '20:30';
      var fld0 = t.closest('.field');
      if (fld0) { var tv0 = $('.tval', fld0); if (tv0) tv0.textContent = tLabel(state.settings.wird); }
      save();
      return;
    }

    if (t.dataset && t.dataset.action === 'time') {
      var id = t.dataset.id;
      var field = t.dataset.field;
      var k = todayKey();
      if (!state.sleep[k]) state.sleep[k] = {};
      state.sleep[k][field] = t.value || '';
      if (!state.sleep[k].bed && !state.sleep[k].wake) delete state.sleep[k];
      var s = state.sleep[k] || {};
      var complete = !!(s.bed && s.wake);
      setDone(id, k, complete);
      var row = t.closest('.habit');
      var fld = t.closest('.field');
      if (fld) { var tv = $('.tval', fld); if (tv) tv.textContent = tLabel(t.value); }
      if (row) {
        row.dataset.done = complete ? '1' : '0';
        var tick = $('.tick', row);
        if (tick) tick.setAttribute('aria-pressed', complete ? 'true' : 'false');
        var meta = $('.habit-meta', row);
        if (meta) meta.innerHTML = metaHTML(byId(id), k);
      }
      refreshToday();
      renderMonth();
      renderSummary();
      if (complete) sweep(t);
      return;
    }
  });

  /* ---------------- import / export ---------------- */

  function toNumber(v) {
    var s = String(v == null ? '' : v).trim()
      .replace(/[٠-٩]/g, function (d) { return String(AR_DIGITS.indexOf(d)); })
      .replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); })
      .replace(/[،,]/g, '.');
    return parseFloat(s);
  }

  function utf8Len(ch) {
    var c = ch.charCodeAt(0);
    return c < 128 ? 1 : c < 2048 ? 2 : 3;
  }

  function icsText(v) {
    return String(v).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  function icsFold(line) {
    var out = [], cur = '', bytes = 0;
    for (var i = 0; i < line.length; i++) {
      var b = utf8Len(line[i]);
      if (bytes + b > 73) { out.push(cur); cur = ' '; bytes = 1; }
      cur += line[i];
      bytes += b;
    }
    out.push(cur);
    return out.join('\r\n');
  }

  function icsLocal(d) {
    return '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00';
  }

  function icsUtc(d) {
    return '' + d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' +
      pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
  }

  function buildICS() {
    var now = new Date();
    var pt = prayerTimes(now);
    var stamp = icsUtc(now);
    var uid = String(now.getTime());
    var events = [];
    if (pt) {
      PRAYERS.forEach(function (p) { events.push({ name: 'صلاة ' + p.name, at: pt[p.key] }); });
    }
    var wird = (state.settings && state.settings.wird) || '20:30';
    var wp = wird.split(':');
    var wd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), +wp[0] || 20, +wp[1] || 30, 0);
    events.push({ name: 'الورد / القرآن', at: wd });

    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//adati//habit tracker//AR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + icsText('عاداتي - تنبيهات'),
      'X-WR-TIMEZONE:Africa/Cairo'
    ];
    events.forEach(function (ev, i) {
      lines.push('BEGIN:VEVENT');
      lines.push('UID:adati-' + uid + '-' + i + '@adati.local');
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART:' + icsLocal(ev.at));
      lines.push('DURATION:PT15M');
      lines.push('RRULE:FREQ=DAILY');
      lines.push('SUMMARY:' + icsText(ev.name));
      lines.push('DESCRIPTION:' + icsText(ev.name + ' — تنبيه يومي من تطبيق عاداتي'));
      lines.push('TRANSP:TRANSPARENT');
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push('DESCRIPTION:' + icsText(ev.name));
      lines.push('TRIGGER:PT0M');
      lines.push('END:VALARM');
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(icsFold).join('\r\n') + '\r\n';
  }

  function downloadICS() {
    if (!prayerTimes(new Date())) { toast('راجع خط العرض والطول الأول'); return; }
    var text = buildICS();
    var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'adati-reminders.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    toast('نزّلنا ملف التنبيهات · ضيفه في التقويم');
  }

  function exportData() {
    var payload = JSON.parse(JSON.stringify(state));
    payload.app = 'adati';
    payload.exportedAt = new Date().toISOString();
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'adati-backup-' + todayKey() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    state.lastExport = todayKey();
    if (!state.createdAt) state.createdAt = todayKey();
    save();
    renderSummary();
    var sumTab = document.querySelector('#tabbar .tab[data-tab="summary"]');
    if (sumTab) sumTab.classList.remove('has-nudge');
    toast('صدّرنا نسخة على جهازك');
  }

  $('#importFile').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try { data = JSON.parse(String(reader.result)); } catch (err) { toast('الملف مش مقروء'); return; }
      if (!data || !Array.isArray(data.habits) || !data.habits.length) { toast('الملف مش نسخة من عاداتي'); return; }
      var when = 'غير معروف';
      if (data.exportedAt) {
        var ed = new Date(data.exportedAt);
        if (!isNaN(ed)) when = A(ed.getDate()) + ' ' + AR_MONTHS[ed.getMonth()] + ' ' + A(ed.getFullYear());
      }
      var ok = window.confirm('هيتم استبدال كل بياناتك الحالية بنسخة ' + when + '. نكمل؟');
      if (!ok) return;
      state = normalize(data);
      save();
      renderAll();
      toast('تم استيراد النسخة');
    };
    reader.readAsText(file);
  });

  /* ---------------- boot ---------------- */

  function setAppbarDate() {
    var now = new Date();
    $('#appbarDate').textContent = A(now.getDate()) + ' ' + AR_MONTHS[now.getMonth()] + ' ' + A(now.getFullYear());
  }

  setAppbarDate();
  applyTheme();
  renderAll();
  renderSetup();
  setTab('today', false);
  positionPill(false);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { positionPill(false); });
  window.addEventListener('resize', function () { positionPill(false); }, { passive: true });
  window.addEventListener('orientationchange', function () { setTimeout(function () { positionPill(false); }, 120); }, { passive: true });

  /* the tab you touch reacts on the same frame, before any rendering happens */
  document.addEventListener('pointerdown', function (e) {
    var t = e.target.closest && e.target.closest('#tabbar .tab');
    if (!t) return;
    t.classList.add('is-pressed');
    var clear = function () { t.classList.remove('is-pressed'); };
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      t.addEventListener(ev, clear, { once: true, passive: true });
    });
  }, { passive: true });

  /* swipe left / right on the month screen */
  (function () {
    var host = document.getElementById('screen-month');
    var sx = null, sy = null;
    host.addEventListener('touchstart', function (e) {
      var t = e.changedTouches[0];
      sx = t.clientX; sy = t.clientY;
    }, { passive: true });
    host.addEventListener('touchend', function (e) {
      if (sx == null) return;
      var t = (e.changedTouches && e.changedTouches[0]) || null;
      var dx = (t ? t.clientX : sx) - sx, dy = (t ? t.clientY : sy) - sy;
      sx = null;
      if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      shiftMonth(dx < 0 ? 1 : -1);
    }, { passive: true });
  })();

  /* day rollover: if the app stays open past midnight, redraw */
  var dayKeyAtBoot = todayKey();
  function checkRollover() {
    if (todayKey() !== dayKeyAtBoot) {
      dayKeyAtBoot = todayKey();
      setAppbarDate();
      renderAll();
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { checkRollover(); setAppbarDate(); }
  });
  setInterval(checkRollover, 60000);

  /* service worker: offline shell */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () { /* offline still works from cache-less load */ });
    });
  }

})();
