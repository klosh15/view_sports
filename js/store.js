/* Estado de la aplicación + persistencia en localStorage.
 * Un único objeto de estado; las vistas se redibujan a partir de él (VS.render).
 */
VS.store = (function () {
  var P = VS.config.storagePrefix;

  function load(key, def) {
    try { var v = localStorage.getItem(P + key); return v === null ? def : JSON.parse(v); }
    catch (e) { return def; }
  }
  function save(key, v) {
    try { localStorage.setItem(P + key, JSON.stringify(v)); } catch (e) { /* modo privado / sin espacio */ }
  }

  var params = new URLSearchParams(location.search);

  var state = {
    view: 'results',                       // 'results' | 'news'
    sportId: params.get('sport') || load('sport', 'soccer'),
    date: params.get('date') ? VS.util.parseIsoDay(params.get('date')) : VS.util.startOfToday(),
    filter: 'all',                         // all | live | finished | scheduled | favs
    query: '',
    favs: load('favs', []),                // uids de eventos favoritos
    collapsed: load('collapsed', []),      // claves de liga plegadas
    groups: [],                            // [{ key, name, sub, logo, events:[] }]
    loading: false,
    errors: [],                            // ligas que fallaron
    source: params.get('demo') === '1' ? 'demo' : 'espn',
    forceDemo: params.get('demo') === '1',
    online: navigator.onLine !== false,
    lastUpdate: 0,
    flash: {},                             // uid → true cuando cambió el marcador
    detail: null,                          // { uid, tab, summary, loading, error }
    news: { leaguePath: null, items: [], loading: false, error: null }
  };

  function setSport(id) { state.sportId = id; save('sport', id); }
  function isFav(uid) { return state.favs.indexOf(uid) >= 0; }
  function toggleFav(uid) {
    var i = state.favs.indexOf(uid);
    if (i >= 0) state.favs.splice(i, 1); else state.favs.push(uid);
    if (state.favs.length > 300) state.favs = state.favs.slice(-300);
    save('favs', state.favs);
  }
  function isCollapsed(key) { return state.collapsed.indexOf(key) >= 0; }
  function toggleCollapsed(key) {
    var i = state.collapsed.indexOf(key);
    if (i >= 0) state.collapsed.splice(i, 1); else state.collapsed.push(key);
    save('collapsed', state.collapsed);
  }
  function allEvents() {
    var out = [];
    state.groups.forEach(function (g) { out = out.concat(g.events); });
    return out;
  }
  function findEvent(uid) {
    return allEvents().find(function (e) { return e.uid === uid; }) || null;
  }

  /* Filtro de la barra de chips + búsqueda de texto */
  function matches(e) {
    var f = state.filter;
    if (f === 'live' && !e.status.live) return false;
    if (f === 'finished' && e.status.state !== 'post') return false;
    if (f === 'scheduled' && e.status.state !== 'pre') return false;
    if (f === 'favs' && !isFav(e.uid)) return false;
    if (state.query) {
      var q = VS.util.normText(state.query);
      var hay = VS.util.normText(e.teams.map(function (t) { return t.name + ' ' + t.abbr; }).join(' ') + ' ' + (e.tournament || ''));
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  }
  function counts() {
    var c = { all: 0, live: 0, finished: 0, scheduled: 0, favs: 0 };
    allEvents().forEach(function (e) {
      c.all++;
      if (e.status.live) c.live++;
      if (e.status.state === 'post') c.finished++;
      if (e.status.state === 'pre') c.scheduled++;
      if (isFav(e.uid)) c.favs++;
    });
    return c;
  }

  return {
    state: state, setSport: setSport, isFav: isFav, toggleFav: toggleFav,
    isCollapsed: isCollapsed, toggleCollapsed: toggleCollapsed,
    allEvents: allEvents, findEvent: findEvent, matches: matches, counts: counts
  };
})();
