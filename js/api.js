/* Capa de acceso a datos: peticiones HTTP a la API pública de ESPN.
 * - Tiempo máximo por petición (AbortController)
 * - Caché en memoria por URL con TTL corto
 * - Deduplicación de peticiones en curso a la misma URL
 * No transforma datos: eso lo hace VS.normalize.
 */
VS.api = (function () {
  var cache = {};     // url → { t, data }
  var inflight = {};  // url → Promise

  function getJSON(url, opts) {
    opts = opts || {};
    var ttl = opts.ttl === undefined ? VS.config.cacheTtlMs : opts.ttl;
    var hit = cache[url];
    if (hit && !opts.force && Date.now() - hit.t < ttl) return Promise.resolve(hit.data);
    if (inflight[url]) return inflight[url];

    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, VS.config.timeoutMs);

    var p = fetch(url, { signal: ctrl ? ctrl.signal : undefined, cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status + ' en ' + url);
        return r.json();
      })
      .then(function (data) {
        cache[url] = { t: Date.now(), data: data };
        return data;
      })
      .finally(function () {
        clearTimeout(timer);
        delete inflight[url];
      });
    inflight[url] = p;
    return p;
  }

  function base(path) { return VS.config.apiBase + path; }

  /* Marcador de una liga para un día local. */
  function scoreboard(path, date, opts) {
    return getJSON(base(path) + '/scoreboard?dates=' + VS.util.ymd(date), opts);
  }
  /* Detalle de un evento: estadísticas, incidencias, alineaciones… */
  function summary(path, eventId, opts) {
    return getJSON(base(path) + '/summary?event=' + encodeURIComponent(eventId), opts);
  }
  function news(path, limit) {
    return getJSON(base(path) + '/news?limit=' + (limit || 20), { ttl: 120000 });
  }
  function clearCache() { cache = {}; }

  return { getJSON: getJSON, scoreboard: scoreboard, summary: summary, news: news, clearCache: clearCache };
})();
