/* Controlador: carga de datos, refresco en vivo, detección de cambios y eventos de la interfaz. */
VS.app = (function () {
  var S = VS.store, st = S.state, R = VS.render, C = VS.config;
  var $ = function (id) { return document.getElementById(id); };
  var timer = null, tick = 0, loadSeq = 0;
  var lastScores = {};   // uid → "marcador|estado" para detectar goles / cambios

  /* ---------- Dibujo ---------- */
  function paint() {
    document.body.classList.toggle('view-news', st.view === 'news');
    document.querySelectorAll('[data-view]').forEach(function (b) { b.classList.toggle('on', b.dataset.view === st.view); });
    $('sports').innerHTML = R.sports(st);
    $('conn').innerHTML = R.conn(st);
    if (st.view === 'news') {
      $('content').innerHTML = R.newsView(st);
    } else {
      $('filters').innerHTML = R.filters(st);
      $('datebar').innerHTML = R.datebar(st);
      $('content').innerHTML = R.content(st);
    }
    paintDetail();
    var c = S.counts();
    document.title = (c.live ? '(' + c.live + ') ' : '') + 'ViewSport · ' + C.sportById(st.sportId).name;
  }
  function paintDetail() {
    var el = $('detail');
    var html = R.detail(st);
    // Conservar el desplazamiento del panel al redibujar durante el refresco en vivo
    var body = el.querySelector('.d-panel');
    var scroll = body ? body.scrollTop : 0;
    el.innerHTML = html;
    el.classList.toggle('open', !!html);
    document.body.classList.toggle('no-scroll', !!html);
    var nb = el.querySelector('.d-panel');
    if (nb) nb.scrollTop = scroll;
  }

  /* ---------- Carga de marcadores ---------- */
  function activeLeaguePaths() {
    // Ligas con algo en juego o que empieza en los próximos 15 minutos
    var soon = Date.now() + 15 * 60000;
    var set = {};
    S.allEvents().forEach(function (e) {
      if (e.status.live || (e.status.state === 'pre' && new Date(e.date).getTime() <= soon)) set[e.leaguePath] = true;
    });
    return Object.keys(set);
  }

  function load(opts) {
    opts = opts || {};
    var seq = ++loadSeq;
    var sport = C.sportById(st.sportId);
    var date = st.date;
    if (!opts.silent) { st.loading = true; if (opts.reset) { st.groups = []; st.errors = []; } paint(); }
    else { st.loading = true; $('conn').innerHTML = R.conn(st); }

    if (st.forceDemo) return Promise.resolve().then(function () { finish(seq, VS.demo.scoreboard(sport.id, date), [], 'demo'); });

    // Refresco silencioso parcial: solo ligas activas (salvo cada N ciclos)
    var leagues = sport.leagues;
    var partial = opts.silent && !opts.full && st.groups.length;
    if (partial) {
      var act = activeLeaguePaths();
      leagues = sport.leagues.filter(function (l) { return act.indexOf(l.path) >= 0; });
      if (!leagues.length) { st.loading = false; st.lastUpdate = Date.now(); paint(); return Promise.resolve(); }
    }

    return Promise.allSettled(leagues.map(function (l) {
      return VS.api.scoreboard(l.path, date, { force: !!opts.silent }).then(function (json) {
        return VS.normalize.scoreboard(json, sport, l, date);
      });
    })).then(function (res) {
      if (seq !== loadSeq) return;  // llegó una carga más reciente (cambio de deporte/fecha)
      var groups = [], errors = [], ok = 0;
      res.forEach(function (r, i) {
        if (r.status === 'fulfilled') { ok++; groups = groups.concat(r.value); }
        else { errors.push(leagues[i].name); console.warn('[ViewSport]', leagues[i].path, r.reason); }
      });
      if (!ok && !partial) {
        // Todo falló (sin red, API caída o bloqueada) → datos de demostración
        finish(seq, VS.demo.scoreboard(sport.id, date), [], 'demo');
        return;
      }
      if (partial) {
        // Sustituir solo los grupos de las ligas refrescadas
        var paths = leagues.map(function (l) { return l.path; });
        var kept = st.groups.filter(function (g) { return paths.indexOf(g.path) < 0; });
        groups = mergeInOrder(kept.concat(groups), sport);
        errors = st.errors;
      } else {
        groups = mergeInOrder(groups, sport);
      }
      finish(seq, groups, errors, 'espn');
    });
  }
  /* Mantiene el orden de ligas definido en la configuración */
  function mergeInOrder(groups, sport) {
    // Quita grupos duplicados (p. ej. el mismo torneo de tenis en los feeds ATP y WTA)
    var seen = {};
    groups = groups.filter(function (g) { if (seen[g.key]) return false; seen[g.key] = true; return true; });
    var order = sport.leagues.map(function (l) { return l.path; });
    return groups.sort(function (a, b) { return order.indexOf(a.path) - order.indexOf(b.path) || a.name.localeCompare(b.name); });
  }

  function finish(seq, groups, errors, source) {
    if (seq !== loadSeq) return;
    // Detección de cambios de marcador → animación "flash"
    st.flash = {};
    groups.forEach(function (g) {
      g.events.forEach(function (e) {
        var sig = e.teams.map(function (t) { return t.score + '/' + t.red; }).join('-') + '|' + e.status.state;
        if (lastScores[e.uid] !== undefined && lastScores[e.uid] !== sig) st.flash[e.uid] = true;
        lastScores[e.uid] = sig;
      });
    });
    st.groups = groups;
    st.errors = errors;
    st.source = source;
    st.loading = false;
    st.lastUpdate = Date.now();
    paint();
    if (st.detail) loadDetail(true);
    schedule();
    setTimeout(function () { st.flash = {}; }, 4000);
  }

  /* ---------- Refresco periódico ---------- */
  function schedule() {
    clearTimeout(timer);
    var anyLive = S.allEvents().some(function (e) { return e.status.live; });
    var isToday = Math.abs(st.date - VS.util.startOfToday()) < 864e5 * 1.5;
    var ms = anyLive ? C.refreshLiveMs : C.refreshIdleMs;
    if (!isToday && !anyLive) ms = C.refreshIdleMs * 5;
    timer = setTimeout(function () {
      if (document.hidden) { schedule(); return; }  // pestaña oculta: no gastar peticiones
      tick++;
      load({ silent: true, full: tick % C.fullRefreshEvery === 0 });
    }, ms);
  }

  /* ---------- Detalle ---------- */
  function openDetail(uid) {
    var e = S.findEvent(uid);
    if (!e) return;
    var tabs = { soccer: 'summary', tennis: 'score' };
    st.detail = { uid: uid, tab: tabs[e.kind] || 'score', summary: null, loading: false, error: null };
    paintDetail();
    loadDetail(false);
    var p = document.querySelector('.d-close'); if (p) p.focus();
  }
  function loadDetail(silent) {
    var d = st.detail;
    if (!d) return;
    var e = S.findEvent(d.uid);
    if (!e) return;
    if (e.kind === 'tennis') { paintDetail(); return; }   // el marcador ya trae todo
    if (e.demo || st.source === 'demo') { d.summary = VS.demo.summary(e); paintDetail(); return; }
    if (silent && !e.status.live && d.summary) { paintDetail(); return; }
    d.loading = true;
    if (!silent) paintDetail();
    VS.api.summary(e.leaguePath, e.id, { force: silent }).then(function (json) {
      if (st.detail !== d) return;
      d.summary = VS.normalize.summary(json, e);
      d.error = null;
    }).catch(function (err) {
      if (st.detail !== d) return;
      d.error = err.message || String(err);
    }).then(function () {
      if (st.detail !== d) return;
      d.loading = false;
      paintDetail();
    });
  }
  function closeDetail() { st.detail = null; paintDetail(); }

  /* ---------- Noticias ---------- */
  function loadNews() {
    var sp = C.sportById(st.sportId);
    var n = st.news;
    if (!n.leaguePath || !sp.leagues.some(function (l) { return l.path === n.leaguePath; })) n.leaguePath = sp.leagues[0].path;
    n.loading = true; n.error = null; paint();
    var path = n.leaguePath;
    var p = st.forceDemo ? Promise.resolve(null) : VS.api.news(path, 24);
    p.then(function (json) {
      if (n.leaguePath !== path) return;
      n.items = json ? VS.normalize.news(json) : VS.demo.news();
    }).catch(function (err) {
      n.items = VS.demo.news(); n.error = null;
      console.warn('[ViewSport] noticias', err);
    }).then(function () { n.loading = false; if (st.view === 'news') paint(); });
  }

  /* ---------- Acciones (delegación de eventos) ---------- */
  var actions = {
    view: function (el) { st.view = el.dataset.view; if (st.view === 'news') loadNews(); else paint(); },
    sport: function (el) {
      if (el.dataset.sport === st.sportId) return;
      S.setSport(el.dataset.sport); st.filter = st.filter === 'favs' ? 'favs' : 'all'; st.detail = null;
      if (st.view === 'news') loadNews(); else load({ reset: true });
      syncUrl();
    },
    filter: function (el) { st.filter = el.dataset.filter; paint(); },
    day: function (el) { setDate(VS.util.addDays(st.date, +el.dataset.delta)); },
    today: function () { setDate(VS.util.startOfToday()); },
    fav: function (el, ev) { ev.stopPropagation(); S.toggleFav(el.dataset.uid); paint(); },
    collapse: function (el) { S.toggleCollapsed(el.dataset.key); paint(); },
    open: function (el) { openDetail(el.dataset.uid); },
    close: closeDetail,
    tab: function (el) { if (st.detail) { st.detail.tab = el.dataset.tab; paintDetail(); } },
    refresh: function () { VS.api.clearCache(); if (st.view === 'news') loadNews(); else load({ silent: true, full: true }); },
    'news-league': function (el) { st.news.leaguePath = el.dataset.path; loadNews(); }
  };
  function setDate(d) {
    st.date = d; st.detail = null; lastScores = {};
    load({ reset: true }); syncUrl();
  }
  function syncUrl() {
    var p = new URLSearchParams(location.search);
    p.set('sport', st.sportId);
    if (VS.util.sameDay(st.date, new Date())) p.delete('date'); else p.set('date', VS.util.isoDay(st.date));
    try { history.replaceState(null, '', location.pathname + '?' + p.toString()); } catch (e) { /* file:// en algunos navegadores */ }
  }

  function bind() {
    document.addEventListener('click', function (ev) {
      var el = ev.target.closest('[data-action]');
      if (!el || el.tagName === 'INPUT') return;
      var fn = actions[el.dataset.action];
      if (fn) fn(el, ev);
    });
    document.addEventListener('change', function (ev) {
      if (ev.target.dataset && ev.target.dataset.action === 'date' && ev.target.value) setDate(VS.util.parseIsoDay(ev.target.value));
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && st.detail) closeDetail();
      if (ev.key === 'Enter' && ev.target.classList && ev.target.classList.contains('card')) openDetail(ev.target.dataset.uid);
    });
    var q = $('search'), qt;
    q.addEventListener('input', function () {
      clearTimeout(qt);
      qt = setTimeout(function () { st.query = q.value.trim(); $('content').innerHTML = R.content(st); $('filters').innerHTML = R.filters(st); }, 150);
    });
    window.addEventListener('online', function () { st.online = true; load({ silent: true, full: true }); });
    window.addEventListener('offline', function () { st.online = false; paint(); });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && Date.now() - st.lastUpdate > C.refreshLiveMs) load({ silent: true, full: true });
    });
    // Actualiza el texto "hace X s"
    setInterval(function () { $('conn').innerHTML = R.conn(st); }, 10000);
  }

  function start() {
    bind();
    syncUrl();
    load({ reset: true });
  }

  return { start: start, load: load, openDetail: openDetail };
})();

document.addEventListener('DOMContentLoaded', VS.app.start);
