/* Utilidades puras (sin DOM ni red). */
VS.util = (function () {
  var DAYS = ['DO', 'LU', 'MA', 'MI', 'JU', 'VI', 'SA'];

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /* Fecha local → 'YYYYMMDD' (formato del parámetro dates de la API) */
  function ymd(d) { return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()); }
  function isoDay(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseIsoDay(s) {
    var p = String(s).split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function addDays(d, n) { var r = new Date(d); r.setDate(r.getDate() + n); return r; }
  function sameDay(a, b) { return ymd(a) === ymd(b); }
  function startOfToday() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function dateLabel(d) { return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' ' + DAYS[d.getDay()]; }
  function timeLabel(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function longDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) +
      ' · ' + timeLabel(iso);
  }
  function ago(ts) {
    if (!ts) return '';
    var s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return 'hace ' + s + ' s';
    var m = Math.round(s / 60);
    if (m < 60) return 'hace ' + m + ' min';
    return 'hace ' + Math.round(m / 60) + ' h';
  }
  function num(v) {
    var n = parseFloat(String(v).replace('%', ''));
    return isNaN(n) ? null : n;
  }
  function normText(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  return {
    esc: esc, pad: pad, ymd: ymd, isoDay: isoDay, parseIsoDay: parseIsoDay, addDays: addDays,
    sameDay: sameDay, startOfToday: startOfToday, dateLabel: dateLabel, timeLabel: timeLabel,
    longDate: longDate, ago: ago, num: num, normText: normText
  };
})();
