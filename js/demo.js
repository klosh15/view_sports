/* Proveedor de demostración: genera datos YA NORMALIZADOS (mismo modelo que VS.normalize)
 * con equipos y jugadores ficticios. Se usa con ?demo=1 o automáticamente cuando la API
 * no responde (sin conexión). Los partidos "en directo" avanzan con el reloj real.
 */
VS.demo = (function () {
  var T = {
    soccer: [['Atlético Andino', 'AND'], ['Deportivo Pacífico', 'PAC'], ['Real Cordillera', 'COR'],
      ['Unión Costera', 'UCO'], ['Sporting Amazonas', 'AMA'], ['Club Altiplano', 'ALT'],
      ['Racing del Sur', 'RSU'], ['Juventud Minera', 'JMI']],
    basketball: [['Halcones', 'HAL'], ['Toros', 'TOR'], ['Cóndores', 'CON'], ['Pumas', 'PUM']],
    baseball: [['Tiburones', 'TIB'], ['Leones', 'LEO']],
    hockey: [['Glaciares', 'GLA'], ['Lobos', 'LOB']],
    football: [['Titanes', 'TIT'], ['Corsarios', 'CRS']]
  };
  var PLAYERS = ['M. Quispe', 'J. Rojas', 'L. Herrera', 'A. Castillo', 'D. Flores', 'R. Vargas',
    'C. Mendoza', 'E. Torres', 'S. Paredes', 'F. Salazar', 'G. Ríos', 'P. Navarro'];

  function seedRand(seed) {
    var s = seed % 2147483647; if (s <= 0) s += 2147483646;
    return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; };
  }
  function at(date, h, m) { var d = new Date(date); d.setHours(h, m, 0, 0); return d.toISOString(); }
  function team(pair, i) {
    return { id: 'd' + i + pair[1], name: pair[0], short: pair[0], abbr: pair[1], logo: null, flag: null,
      score: null, shootout: null, winner: false, homeAway: '', record: '', form: '', hits: null, errors: null,
      lines: [], stats: {}, yellow: 0, red: 0, seed: null, country: '' };
  }
  function base(sport, lkey, path, id, date, teams) {
    return { uid: 'demo:' + path + ':' + id, id: id, sportId: sport, kind: VS.config.sportById(sport).kind,
      leagueKey: lkey, leaguePath: path, name: teams.map(function (t) { return t.name; }).join(' - '),
      date: date, status: null, periods: 4, teams: teams, incidents: [], leaders: [],
      venue: 'Estadio Ficticio', city: 'Ciudad Demo', attendance: null, broadcasts: ['Canal Demo'],
      note: 'Datos de demostración', round: '', link: '', demo: true };
  }
  function st(state, label, period, clock) {
    return { state: state, code: state === 'in' ? 'STATUS_IN_PROGRESS' : (state === 'post' ? 'STATUS_FINAL' : 'STATUS_SCHEDULED'),
      label: label, clock: clock || '', period: period || 0, live: state === 'in', final: state === 'post', special: false, detail: '' };
  }

  /* Minuto "en directo" que avanza con el reloj: un ciclo de 90 minutos reales. */
  function liveMinute(offset) { return ((Math.floor(Date.now() / 60000) + offset) % 88) + 1; }

  function soccer(date) {
    var lk = 'demo/soccer#1', path = 'soccer/demo';
    var r = seedRand(VS.util.ymd(date) * 7);
    var evs = [];
    var specs = [[0, 1, 'post'], [2, 3, 'in'], [4, 5, 'in'], [6, 7, 'pre']];
    specs.forEach(function (s, n) {
      var a = team(T.soccer[s[0]], n), b = team(T.soccer[s[1]], n);
      var e = base('soccer', lk, path, 's' + n, at(date, 13 + n * 2, 0), [a, b]);
      var minute = s[2] === 'post' ? 90 : (s[2] === 'in' ? liveMinute(n * 25) : 0);
      e.status = s[2] === 'pre' ? st('pre', null) : (s[2] === 'post' ? st('post', 'Finalizado', 2) : st('in', minute + "'", minute > 45 ? 2 : 1, minute + "'"));
      if (s[2] !== 'pre') {
        var ga = 0, gb = 0;
        for (var k = 0; k < 6; k++) {
          var m = Math.floor(r() * 90) + 1;
          if (m > minute) continue;
          var side = r() < 0.5 ? 0 : 1;
          var type = r() < 0.45 ? 'goal' : (r() < 0.9 ? 'yellow' : 'red');
          e.incidents.push({ type: type, minute: m + "'", sort: m * 60, team: side,
            player: PLAYERS[Math.floor(r() * PLAYERS.length)], detail: type === 'goal' && r() < 0.15 ? 'pen.' : '' });
          if (type === 'goal') { if (side === 0) ga++; else gb++; }
          if (type === 'yellow') e.teams[side].yellow++;
          if (type === 'red') e.teams[side].red++;
        }
        e.incidents.sort(function (x, y) { return x.sort - y.sort; });
        a.score = String(ga); b.score = String(gb);
        if (s[2] === 'post') { a.winner = ga > gb; b.winner = gb > ga; }
        e.attendance = 18000 + Math.floor(r() * 30000);
      }
      evs.push(e);
    });
    return [{ key: lk, path: path, sportId: 'soccer', name: 'Liga Demo', sub: 'Demostración', logo: null, events: evs }];
  }

  function tennis(date) {
    var lk = 'demo/tennis#1', path = 'tennis/demo';
    var P = [['C. Alvarado', 'A. Montes'], ['R. Ibarra', 'T. Lagos'], ['N. Prado', 'V. Ortega']];
    var sets = [
      { state: 'post', a: [[7, 7], [3], [6]], b: [[6, 5], [6], [4]] },      // con tie-break 7-6(7-5)
      { state: 'in', a: [[6], [6, 4]], b: [[4], [7, 7]] },               // 6-4 6-7(4-7), 3.er set en juego
      { state: 'pre', a: [], b: [] }
    ];
    var evs = P.map(function (pp, n) {
      var a = team([pp[0], ''], n), b = team([pp[1], ''], n + 10);
      var e = base('tennis', lk, path, 't' + n, at(date, 10 + n * 2, 30), [a, b]);
      e.kind = 'tennis'; e.periods = 3; e.round = ['Cuartos de final', 'Semifinal', 'Final'][n];
      e.venue = 'Pista central';
      var sp = sets[n];
      a.lines = sp.a.map(function (x, i) { return { v: x[0], tb: x.length > 1 ? x[1] : null, w: sp.b[i] ? x[0] > sp.b[i][0] : null }; });
      b.lines = sp.b.map(function (x, i) { return { v: x[0], tb: x.length > 1 ? x[1] : null, w: sp.a[i] ? x[0] > sp.a[i][0] : null }; });
      if (sp.state === 'in') {
        var g = liveMinute(n) % 6;
        a.lines.push({ v: g, tb: null, w: null }); b.lines.push({ v: Math.max(0, g - 1), tb: null, w: null });
        e.status = st('in', 'Set 3', 3);
      } else if (sp.state === 'post') {
        a.winner = true; e.status = st('post', 'Finalizado', 3);
      } else e.status = st('pre', null);
      return e;
    });
    return [{ key: lk, path: path, sportId: 'tennis', name: 'Open Demo', sub: 'Individual masculino', logo: null, events: evs }];
  }

  function periods(sportId, date) {
    var sp = VS.config.sportById(sportId);
    var lk = 'demo/' + sportId + '#1', path = sportId + '/demo';
    var pairs = T[sportId];
    var r = seedRand(VS.util.ymd(date) + sportId.length);
    var evs = [];
    for (var n = 0; n < pairs.length; n += 2) {
      var a = team(pairs[n], n), b = team(pairs[n + 1], n);
      var e = base(sportId, lk, path, 'p' + n, at(date, 19 + n, 0), [a, b]);
      var reg = sp.kind === 'baseball' ? 9 : (sportId === 'hockey' ? 3 : 4);
      e.periods = reg; e.periodPrefix = sp.periodPrefix;
      var live = n === 0;
      var played = live ? 2 + (liveMinute(0) % (reg - 2)) : reg;
      var max = sportId === 'basketball' ? 32 : (sportId === 'football' ? 14 : 3);
      var ta = 0, tb = 0;
      for (var p = 0; p < played; p++) {
        var x = Math.floor(r() * max), y = Math.floor(r() * max);
        if (sportId === 'basketball') { x += 14; y += 14; }
        a.lines.push({ v: x, tb: null, w: null }); b.lines.push({ v: y, tb: null, w: null });
        ta += x; tb += y;
      }
      a.score = String(ta); b.score = String(tb);
      if (sp.kind === 'baseball') { a.hits = ta + 3; b.hits = tb + 2; a.errors = 0; b.errors = 1; }
      if (live) {
        e.status = st('in', sp.kind === 'baseball' ? '▲ Alta ' + played + '.ª' : played + (sp.periodPrefix || 'P') + ' · 05:12', played, '05:12');
      } else {
        e.status = st('post', 'Finalizado', reg); a.winner = ta > tb; b.winner = tb > ta;
      }
      e.leaders = [{ team: 0, stat: 'PTS', statName: 'Puntos', value: String(10 + Math.floor(r() * 25)), player: PLAYERS[n] },
        { team: 1, stat: 'PTS', statName: 'Puntos', value: String(10 + Math.floor(r() * 25)), player: PLAYERS[n + 3] }];
      evs.push(e);
    }
    return [{ key: lk, path: path, sportId: sportId, name: sp.name + ' Demo', sub: 'Demostración', logo: null, events: evs }];
  }

  function scoreboard(sportId, date) {
    var sp = VS.config.sportById(sportId);
    if (sp.kind === 'soccer') return soccer(date);
    if (sp.kind === 'tennis') return tennis(date);
    return periods(sportId, date);
  }

  function summary(event) {
    if (event.kind === 'soccer') {
      var timeline = [{ type: 'mark', minute: '', team: -1, label: 'Comienza el partido' }]
        .concat(event.incidents.map(function (i) { return { type: i.type, minute: i.minute, team: i.team, player: i.player, detail: i.detail, text: '' }; }));
      var lu = function (t) {
        return { formation: '4-3-3', starters: PLAYERS.slice(0, 11).map(function (p, i) { return { name: p, jersey: String(i + 1), pos: '', starter: true }; }),
          bench: PLAYERS.slice(11).map(function (p, i) { return { name: p, jersey: String(12 + i), pos: '', starter: false }; }) };
      };
      var r = seedRand(+String(event.id).replace(/\D/g, '') + 3);
      var poss = 35 + Math.floor(r() * 30);
      var stats = [['possessionPct', 'Posesión', poss, 100 - poss, '%'], ['totalShots', 'Tiros', 5 + Math.floor(r() * 12), 5 + Math.floor(r() * 12)],
        ['shotsOnTarget', 'Tiros a puerta', 1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6)],
        ['wonCorners', 'Saques de esquina', Math.floor(r() * 9), Math.floor(r() * 9)],
        ['foulsCommitted', 'Faltas', 6 + Math.floor(r() * 10), 6 + Math.floor(r() * 10)],
        ['yellowCards', 'Tarjetas amarillas', event.teams[0].yellow, event.teams[1].yellow],
        ['redCards', 'Tarjetas rojas', event.teams[0].red, event.teams[1].red]]
        .map(function (s) { return { key: s[0], label: s[1], home: String(s[2]), away: String(s[3]), unit: s[4] || '' }; });
      return { stats: stats, timeline: timeline, lineups: [lu(0), lu(1)],
        info: { venue: event.venue, city: event.city, attendance: event.attendance, officials: [{ name: 'Árbitro Demo', role: 'Árbitro principal' }] }, news: [] };
    }
    return { stats: [], leaders: event.leaders, timeline: [], lineups: null,
      info: { venue: event.venue, city: event.city, attendance: null, officials: [] }, news: [] };
  }

  function news() {
    return [1, 2, 3].map(function (i) {
      return { id: 'demo' + i, title: 'Noticia de demostración ' + i, description: 'Sin conexión con la API: este es un texto de ejemplo.',
        published: new Date().toISOString(), image: null, link: '' };
    });
  }

  return { scoreboard: scoreboard, summary: summary, news: news };
})();
