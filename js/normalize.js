/* Normalización: convierte las respuestas de ESPN al modelo interno de ViewSport.
 * Es código puro (sin DOM ni red), por eso se prueba en Node (tests/test_normalize.js).
 *
 * Modelo de evento (ver docs/ARQUITECTURA.md §4):
 * {
 *   uid, id, sportId, kind, leagueKey, leaguePath, date,
 *   status: { state:'pre'|'in'|'post', code, label, clock, period, live, final },
 *   teams: [ { id, name, short, abbr, logo, flag, score, shootout, winner, record, form,
 *              lines:[{ v, tb, w }], stats:{}, yellow, red } ],   // teams[0] = local / jugador 1
 *   incidents: [ { type, minute, team, player, detail } ],         // fútbol
 *   leaders: [ { team, stat, value, player } ],
 *   venue, city, attendance, broadcasts:[], note, round, link
 * }
 */
VS.normalize = (function () {

  var STATUS_ES = {
    STATUS_SCHEDULED: 'Programado', STATUS_FIRST_HALF: '1.ª parte', STATUS_SECOND_HALF: '2.ª parte',
    STATUS_HALFTIME: 'Descanso', STATUS_FULL_TIME: 'Finalizado', STATUS_FINAL: 'Finalizado',
    STATUS_FINAL_AET: 'Final (prórroga)', STATUS_FINAL_PEN: 'Final (penaltis)',
    STATUS_OVERTIME: 'Prórroga', STATUS_EXTRA_TIME: 'Prórroga', STATUS_END_OF_EXTRATIME: 'Fin de la prórroga',
    STATUS_SHOOTOUT: 'Penaltis', STATUS_POSTPONED: 'Aplazado', STATUS_CANCELED: 'Cancelado',
    STATUS_SUSPENDED: 'Suspendido', STATUS_DELAYED: 'Retrasado', STATUS_ABANDONED: 'Abandonado',
    STATUS_RAIN_DELAY: 'Retraso por lluvia', STATUS_END_PERIOD: 'Fin del periodo',
    STATUS_IN_PROGRESS: 'En juego', STATUS_FORFEIT: 'Walkover', STATUS_RETIRED: 'Retirada',
    STATUS_WALKOVER: 'Walkover', STATUS_HALF_TIME: 'Descanso', STATUS_END_OF_REGULATION: 'Fin del tiempo reglamentario'
  };
  var SPECIAL = ['STATUS_POSTPONED', 'STATUS_CANCELED', 'STATUS_SUSPENDED', 'STATUS_DELAYED',
    'STATUS_ABANDONED', 'STATUS_RAIN_DELAY', 'STATUS_FORFEIT'];

  function leagueKey(path, sub) { return path + (sub ? '#' + sub : ''); }

  /* ---------- Estado del partido ---------- */
  function status(st, kind, opts) {
    st = st || {};
    var t = st.type || {};
    var code = t.name || '';
    var state = t.state || 'pre';
    var period = st.period || 0;
    var clock = st.displayClock || '';
    var label;
    opts = opts || {};

    if (SPECIAL.indexOf(code) >= 0) {
      label = STATUS_ES[code];
    } else if (state === 'pre') {
      label = null; // se muestra la hora de inicio
    } else if (state === 'post') {
      label = STATUS_ES[code] || 'Finalizado';
    } else if (code === 'STATUS_HALFTIME' || code === 'STATUS_HALF_TIME') {
      label = 'Descanso';
    } else if (code === 'STATUS_END_PERIOD') {
      label = 'Fin ' + periodShort(period, opts);
    } else if (kind === 'soccer') {
      label = clock || t.shortDetail || 'En juego';
      if (code === 'STATUS_SHOOTOUT') label = 'Penaltis';
    } else if (kind === 'tennis') {
      label = period ? 'Set ' + period : 'En juego';
    } else if (kind === 'baseball') {
      label = baseballInning(t.shortDetail || t.detail || '', period);
    } else {
      label = periodShort(period, opts) + (clock ? ' · ' + clock : '');
    }
    return {
      state: state, code: code, label: label, clock: clock, period: period,
      live: state === 'in', final: state === 'post' && SPECIAL.indexOf(code) < 0,
      special: SPECIAL.indexOf(code) >= 0,
      detail: t.detail || t.description || ''
    };
  }
  function periodShort(p, opts) {
    var reg = opts.periods || 4;
    if (!p) return '';
    if (p > reg) return 'Prórroga' + (p - reg > 1 ? ' ' + (p - reg) : '');
    return p + (opts.periodPrefix || 'P');
  }
  function baseballInning(detail, period) {
    var m = /^(Top|Bot|Bottom|Mid|Middle|End)\s+(\d+)/i.exec(detail);
    if (!m) return period ? 'Entrada ' + period : 'En juego';
    var w = m[1].toLowerCase();
    var pre = w === 'top' ? '▲ Alta ' : (w.indexOf('bot') === 0 ? '▼ Baja ' : (w.indexOf('mid') === 0 ? 'Mitad ' : 'Fin '));
    return pre + m[2] + '.ª';
  }

  /* ---------- Competidor (equipo / jugador / pareja) ---------- */
  function competitor(c) {
    var team = c.team || {};
    var ath = c.athlete || null;
    var roster = c.roster || null;
    var name = team.displayName || (ath && ath.displayName) || (roster && roster.displayName) || '—';
    var short = team.shortDisplayName || (ath && ath.shortName) || (roster && roster.shortDisplayName) || name;
    var flag = (ath && ath.flag && ath.flag.href) ||
      (roster && roster.athletes && roster.athletes[0] && roster.athletes[0].flag && roster.athletes[0].flag.href) || null;
    var stats = {};
    (c.statistics || []).forEach(function (s) { if (s && s.name) stats[s.name] = s.displayValue; });
    var rec = (c.records || [])[0];
    return {
      id: String(c.id || team.id || ''),
      name: name,
      short: short,
      abbr: team.abbreviation || '',
      logo: team.logo || (team.logos && team.logos[0] && team.logos[0].href) || null,
      flag: flag,
      country: (ath && ath.flag && ath.flag.alt) || '',
      seed: c.curatedRank && c.curatedRank.current && c.curatedRank.current < 99 ? c.curatedRank.current : null,
      score: c.score !== undefined && c.score !== null && c.score !== '' ? String(c.score) : null,
      shootout: c.shootoutScore !== undefined ? c.shootoutScore : null,
      winner: !!c.winner,
      homeAway: c.homeAway || '',
      record: rec ? rec.summary : '',
      form: c.form || '',
      hits: c.hits !== undefined ? c.hits : null,
      errors: c.errors !== undefined ? c.errors : null,
      lines: (c.linescores || []).map(function (l) {
        return {
          v: l.value !== undefined ? l.value : (l.displayValue !== undefined ? +l.displayValue : null),
          tb: l.tiebreak !== undefined ? l.tiebreak : null,
          w: l.winner === undefined ? null : !!l.winner
        };
      }),
      stats: stats,
      yellow: 0,
      red: 0
    };
  }

  /* ---------- Incidencias de fútbol (marcador) ---------- */
  function soccerIncidents(details, teams) {
    var out = [];
    (details || []).forEach(function (d) {
      if (d.shootout) return;
      var tIdx = teams.findIndex(function (t) { return d.team && t.id === String(d.team.id); });
      var who = (d.athletesInvolved || [])[0];
      var player = who ? (who.shortName || who.displayName) : '';
      var minute = d.clock ? d.clock.displayValue : '';
      var type = null, detail = '';
      if (d.redCard) type = 'red';
      else if (d.yellowCard) type = 'yellow';
      else if (d.scoringPlay || /goal/i.test((d.type && d.type.text) || '')) {
        type = 'goal';
        if (d.ownGoal) detail = 'p.p.';
        else if (d.penaltyKick) detail = 'pen.';
      }
      if (!type) return;
      out.push({ type: type, minute: minute, sort: d.clock ? d.clock.value : 0, team: tIdx, player: player, detail: detail });
    });
    out.sort(function (a, b) { return a.sort - b.sort; });
    // Contadores de tarjetas por equipo
    out.forEach(function (i) {
      if (i.team < 0) return;
      if (i.type === 'yellow') teams[i.team].yellow++;
      if (i.type === 'red') teams[i.team].red++;
    });
    return out;
  }

  function leadersOf(comp, teams) {
    var out = [];
    (comp.competitors || []).forEach(function (c, idx) {
      (c.leaders || []).forEach(function (cat) {
        var l = (cat.leaders || [])[0];
        if (!l || !l.athlete) return;
        out.push({ team: idx, stat: cat.shortDisplayName || cat.abbreviation || cat.displayName,
          statName: labelEs(cat.displayName), value: l.displayValue, player: l.athlete.shortName || l.athlete.displayName });
      });
    });
    return out;
  }

  function orderTeams(comp, kind) {
    var cs = (comp.competitors || []).slice();
    if (kind === 'tennis') {
      cs.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    } else if (kind === 'soccer') {
      // Estilo europeo: local arriba
      cs.sort(function (a, b) { return (a.homeAway === 'home' ? 0 : 1) - (b.homeAway === 'home' ? 0 : 1); });
    } else {
      // Estilo norteamericano: visitante arriba
      cs.sort(function (a, b) { return (a.homeAway === 'away' ? 0 : 1) - (b.homeAway === 'away' ? 0 : 1); });
    }
    return cs;
  }

  /* ---------- Evento con equipos (fútbol, baloncesto, béisbol, hockey…) ---------- */
  function teamEvent(ev, sport, league, lkey) {
    var comp = (ev.competitions || [])[0] || {};
    var kind = sport.kind;
    var opts = {
      periodPrefix: league.periodPrefix || sport.periodPrefix,
      periods: (comp.format && comp.format.regulation && comp.format.regulation.periods) || (kind === 'baseball' ? 9 : 4)
    };
    var ordered = orderTeams(comp, kind);
    var teams = ordered.map(competitor);
    var e = {
      uid: league.path + ':' + ev.id,
      id: String(ev.id),
      sportId: sport.id,
      kind: kind,
      leagueKey: lkey,
      leaguePath: league.path,
      name: ev.name || '',
      date: comp.date || ev.date,
      status: status(comp.status || ev.status, kind, opts),
      periods: opts.periods,
      periodPrefix: opts.periodPrefix,
      teams: teams,
      incidents: kind === 'soccer' ? soccerIncidents(comp.details, teams) : [],
      leaders: kind === 'soccer' ? [] : leadersOf({ competitors: ordered }, teams),
      venue: comp.venue ? comp.venue.fullName : '',
      city: comp.venue && comp.venue.address ? [comp.venue.address.city, comp.venue.address.country].filter(Boolean).join(', ') : '',
      attendance: comp.attendance || null,
      broadcasts: [].concat.apply([], (comp.broadcasts || []).map(function (b) { return b.names || []; })),
      note: ((comp.notes || [])[0] || {}).headline || comp.altGameNote || '',
      round: '',
      link: linkOf(ev.links)
    };
    return e;
  }
  function linkOf(links) {
    var l = (links || []).find(function (x) { return x.rel && x.rel.indexOf('desktop') >= 0; });
    return l ? l.href : '';
  }

  /* ---------- Tenis: un evento ESPN = un torneo con muchos partidos ---------- */
  var GROUP_ES = {
    'mens-singles': 'Individual masculino', 'womens-singles': 'Individual femenino',
    'mens-doubles': 'Dobles masculino', 'womens-doubles': 'Dobles femenino', 'mixed-doubles': 'Dobles mixto'
  };
  function translateRound(r) {
    if (!r) return '';
    var map = [
      [/^Final$/i, 'Final'], [/Semifinal/i, 'Semifinal'], [/Quarterfinal/i, 'Cuartos de final'],
      [/Round of 16/i, 'Octavos de final'], [/Qualifying (\d)\w* Round/i, 'Clasificación, ronda $1'],
      [/^(\d)\w* Round/i, 'Ronda $1'], [/Round Robin/i, 'Fase de grupos']
    ];
    for (var i = 0; i < map.length; i++) if (map[i][0].test(r)) return r.replace(map[i][0], map[i][1]);
    return r;
  }
  function tennisTournament(ev, sport, league, date) {
    var groups = [];
    (ev.groupings || []).forEach(function (g) {
      var slug = (g.grouping && g.grouping.slug) || '';
      var gname = GROUP_ES[slug] || (g.grouping && g.grouping.displayName) || '';
      // Clave independiente de la liga: los feeds ATP y WTA pueden traer el mismo torneo
      var lkey = 'tennis#' + ev.id + '/' + slug;
      var events = [];
      (g.competitions || []).forEach(function (comp) {
        var st = comp.status || {};
        var live = st.type && st.type.state === 'in';
        // El marcador de tenis trae el torneo completo: se filtran los partidos del día elegido
        // (y siempre los que están en juego).
        if (date && !live && !VS.util.sameDay(new Date(comp.date), date)) return;
        var ordered = orderTeams(comp, 'tennis');
        var teams = ordered.map(competitor);
        events.push({
          uid: 'tennis:' + comp.id,
          id: String(comp.id),
          sportId: sport.id,
          kind: 'tennis',
          leagueKey: lkey,
          leaguePath: league.path,
          name: teams.map(function (t) { return t.name; }).join(' vs '),
          date: comp.date,
          status: status(st, 'tennis'),
          periods: (comp.format && comp.format.regulation && comp.format.regulation.periods) || 3,
          teams: teams,
          incidents: [], leaders: [],
          venue: comp.venue ? comp.venue.court || '' : '',
          city: comp.venue ? comp.venue.fullName || '' : '',
          attendance: null,
          broadcasts: [].concat.apply([], (comp.broadcasts || []).map(function (b) { return b.names || []; })),
          note: (((comp.notes || [])[0] || {}).text || '').replace(/ bt /, ' venció a ').replace(/\sret\.?$/, ' (retirada)'),
          round: translateRound(comp.round && comp.round.displayName),
          tournament: ev.name,
          link: ''
        });
      });
      if (events.length) {
        groups.push({
          key: lkey, path: league.path, sportId: sport.id,
          name: ev.shortName || ev.name, sub: gname,
          logo: null, events: events
        });
      }
    });
    return groups;
  }

  /* ---------- Punto de entrada: respuesta /scoreboard → grupos de liga ---------- */
  function scoreboard(json, sport, league, date) {
    json = json || {};
    if (sport.kind === 'tennis') {
      var all = [];
      (json.events || []).forEach(function (ev) { all = all.concat(tennisTournament(ev, sport, league, date)); });
      return all;
    }
    var L = (json.leagues || [])[0] || {};
    var logo = null;
    (L.logos || []).forEach(function (lg) {
      if (!logo || (lg.rel && lg.rel.indexOf('dark') >= 0)) logo = lg.href;
    });
    var lkey = leagueKey(league.path);
    var events = (json.events || []).map(function (ev) { return teamEvent(ev, sport, league, lkey); });
    if (!events.length) return [];
    return [{
      key: lkey, path: league.path, sportId: sport.id,
      name: league.name || L.abbreviation || L.name, sub: league.country || '',
      fullName: L.name || '', logo: logo, events: events
    }];
  }

  /* ---------- /summary de fútbol ---------- */
  var SOCCER_STATS = [
    ['possessionPct', 'Posesión', '%'], ['totalShots', 'Tiros'], ['shotsOnTarget', 'Tiros a puerta'],
    ['blockedShots', 'Tiros bloqueados'], ['wonCorners', 'Saques de esquina'], ['offsides', 'Fueras de juego'],
    ['foulsCommitted', 'Faltas'], ['yellowCards', 'Tarjetas amarillas'], ['redCards', 'Tarjetas rojas'],
    ['saves', 'Paradas'], ['totalPasses', 'Pases'], ['accuratePasses', 'Pases precisos'],
    ['totalCrosses', 'Centros'], ['totalTackles', 'Entradas'], ['interceptions', 'Intercepciones'],
    ['effectiveClearance', 'Despejes']
  ];
  var KEY_TYPES = {
    'goal': 'goal', 'own-goal': 'goal', 'penalty---scored': 'goal', 'yellow-card': 'yellow', 'red-card': 'red',
    'substitution': 'sub', 'kickoff': 'mark', 'halftime': 'mark', 'start-2nd-half': 'mark', 'end-regular-time': 'mark',
    'full-time': 'mark', 'penalty---missed': 'miss', 'penalty---saved': 'miss', 'var': 'var'
  };
  var MARK_ES = {
    'kickoff': 'Comienza el partido', 'halftime': 'Descanso', 'start-2nd-half': 'Comienza la 2.ª parte',
    'end-regular-time': 'Fin del tiempo reglamentario', 'full-time': 'Final del partido',
    'start-extra-time': 'Comienza la prórroga', 'start-delay': 'Interrupción', 'end-delay': 'Se reanuda el juego'
  };

  /* Traducción de etiquetas de estadísticas de otros deportes (la API las da en inglés) */
  var LABEL_ES = {
    'FG': 'Tiros de campo', 'Field Goal %': '% tiros de campo', '3PT': 'Triples', 'Three Point %': '% triples',
    'FT': 'Tiros libres', 'Free Throw %': '% tiros libres', 'Rebounds': 'Rebotes', 'Offensive Rebounds': 'Rebotes ofensivos',
    'Defensive Rebounds': 'Rebotes defensivos', 'Assists': 'Asistencias', 'Steals': 'Robos', 'Blocks': 'Tapones',
    'Turnovers': 'Pérdidas', 'Team Turnovers': 'Pérdidas de equipo', 'Total Turnovers': 'Pérdidas totales',
    'Technical Fouls': 'Faltas técnicas', 'Total Technical Fouls': 'Faltas técnicas', 'Flagrant Fouls': 'Faltas flagrantes',
    'Fouls': 'Faltas', 'Points Off Turnovers': 'Puntos tras pérdida', 'Fast Break Points': 'Puntos de contraataque',
    'Points in Paint': 'Puntos en la pintura', 'Largest Lead': 'Mayor ventaja', 'Lead Changes': 'Cambios de líder',
    'Lead Percentage': '% tiempo por delante', 'Points': 'Puntos',
    'Shots': 'Tiros', 'Hits': 'Hits', 'Blocked Shots': 'Tiros bloqueados', 'Faceoffs Won': 'Saques neutrales ganados',
    'Faceoff Win Percentage': '% saques neutrales', 'Power Play Goals': 'Goles en power play',
    'Power Play Opportunities': 'Oportunidades de power play', 'Power Play Percentage': '% power play',
    'Short Handed Goals': 'Goles en inferioridad', 'Shootout Goals': 'Goles en tanda', 'Penalties': 'Penalizaciones',
    'Penalty Minutes': 'Minutos de penalización', 'Takeaways': 'Recuperaciones', 'Giveaways': 'Pérdidas', 'Goals': 'Goles',
    'Saves': 'Paradas', 'Save Percentage': '% paradas',
    '1st Downs': 'Primeros downs', 'First Downs': 'Primeros downs', 'Total Yards': 'Yardas totales', 'Passing': 'Yardas por pase',
    'Rushing': 'Yardas por carrera', 'Possession': 'Posesión', '3rd down efficiency': 'Eficacia en 3.er down',
    '4th down efficiency': 'Eficacia en 4.º down', 'Total Plays': 'Jugadas totales', 'Yards per Play': 'Yardas por jugada',
    'Interceptions thrown': 'Intercepciones lanzadas', 'Fumbles lost': 'Balones sueltos perdidos', 'Sacks-Yards Lost': 'Capturas-yardas',
    'Red Zone (Made-Att)': 'Zona roja (anot.-int.)', 'Penalties-Yards': 'Castigos-yardas', 'Defensive / Special Teams TDs': 'TD defensa / equipos especiales',
    'Comp/Att': 'Pases completos/intentos', 'Yards per pass': 'Yardas por pase', 'Rushing Attempts': 'Intentos de carrera',
    'Yards per rush': 'Yardas por carrera', 'Turnovers ': 'Pérdidas',
    'Runs': 'Carreras', 'Errors': 'Errores', 'At Bats': 'Turnos al bate', 'Home Runs': 'Jonrones', 'Strikeouts': 'Ponches',
    'Walks': 'Bases por bolas', 'Batting Average': 'Promedio de bateo', 'Left on Base': 'Dejados en base', 'RBIs': 'Carreras impulsadas',
    'Rebounds per game': 'Rebotes', 'Assists per game': 'Asistencias', 'Points per game': 'Puntos'
  };
  function labelEs(l) { return LABEL_ES[l] || LABEL_ES[String(l).trim()] || l; }

  function teamIndexer(event) {
    return function (teamId) {
      if (teamId === undefined || teamId === null) return -1;
      return event.teams.findIndex(function (t) { return t.id === String(teamId); });
    };
  }

  function boxStats(json, event, defs) {
    var idx = teamIndexer(event);
    var byTeam = [{}, {}];
    var labels = {};
    ((json.boxscore && json.boxscore.teams) || []).forEach(function (bt) {
      var i = idx(bt.team && bt.team.id);
      if (i < 0) return;
      (bt.statistics || []).forEach(function (s) {
        var key = s.name || s.label;
        byTeam[i][key] = s.displayValue;
        labels[key] = labelEs(s.label || s.displayName || key);
      });
    });
    var list = defs ? defs.map(function (d) { return { key: d[0], label: d[1], unit: d[2] || '' }; })
      : Object.keys(labels).map(function (k) { return { key: k, label: labels[k], unit: '' }; });
    return list.filter(function (d) {
      return byTeam[0][d.key] !== undefined || byTeam[1][d.key] !== undefined;
    }).map(function (d) {
      var a = byTeam[0][d.key], b = byTeam[1][d.key];
      // Porcentajes en fracción (0.4) → 40 %
      if (/Pct$/.test(d.key) && d.key !== 'possessionPct' && VS.util.num(a) !== null && VS.util.num(a) <= 1) {
        a = Math.round(VS.util.num(a) * 100) + ''; b = Math.round(VS.util.num(b) * 100) + ''; d.unit = '%';
      }
      return { key: d.key, label: d.label, unit: d.unit, home: a === undefined ? '–' : a, away: b === undefined ? '–' : b };
    });
  }

  function soccerSummary(json, event) {
    json = json || {};
    var idx = teamIndexer(event);
    var timeline = (json.keyEvents || []).map(function (k) {
      var tt = (k.type && k.type.type) || '';
      var kind = KEY_TYPES[tt] || (k.scoringPlay ? 'goal' : (MARK_ES[tt] ? 'mark' : 'other'));
      var parts = (k.participants || []).map(function (p) { return p.athlete && p.athlete.displayName; }).filter(Boolean);
      var item = {
        type: kind,
        minute: k.clock ? k.clock.displayValue : '',
        team: idx(k.team && k.team.id),
        player: parts[0] || '',
        player2: parts[1] || '',
        text: k.text || '',
        label: MARK_ES[tt] || ''
      };
      if (tt === 'own-goal') item.detail = 'p.p.';
      if (tt === 'penalty---scored') item.detail = 'pen.';
      if (kind === 'goal' && /own goal/i.test(k.text || '')) item.detail = 'p.p.';
      if (kind === 'goal' && /penalty/i.test(k.text || '') && !item.detail) item.detail = 'pen.';
      return item;
    }).filter(function (i) { return i.type !== 'other'; });

    var lineups = [null, null];
    (json.rosters || []).forEach(function (r) {
      var i = idx(r.team && r.team.id);
      if (i < 0) return;
      var pl = (r.roster || []).map(function (p) {
        return {
          name: (p.athlete && (p.athlete.displayName || p.athlete.fullName)) || '',
          jersey: p.jersey || '',
          pos: p.position ? p.position.abbreviation : '',
          starter: !!p.starter, subIn: !!p.subbedIn, subOut: !!p.subbedOut
        };
      });
      lineups[i] = {
        formation: r.formation || '',
        starters: pl.filter(function (p) { return p.starter; }),
        bench: pl.filter(function (p) { return !p.starter; })
      };
    });

    var gi = json.gameInfo || {};
    var officials = (gi.officials || []).map(function (o) {
      return { name: o.displayName || o.fullName, role: (o.position && (o.position.displayName || o.position.name)) || '' };
    });
    return {
      stats: boxStats(json, event, SOCCER_STATS),
      timeline: timeline,
      lineups: lineups[0] || lineups[1] ? lineups : null,
      info: {
        venue: gi.venue ? gi.venue.fullName : event.venue,
        city: gi.venue && gi.venue.address ? [gi.venue.address.city, gi.venue.address.country].filter(Boolean).join(', ') : event.city,
        attendance: gi.attendance || event.attendance,
        officials: officials
      },
      news: newsList(json.news && json.news.articles)
    };
  }

  /* ---------- /summary genérico (baloncesto, hockey, béisbol, NFL) ---------- */
  function genericSummary(json, event) {
    json = json || {};
    var idx = teamIndexer(event);
    var leaders = [];
    (json.leaders || []).forEach(function (tl) {
      var i = idx(tl.team && tl.team.id);
      (tl.leaders || []).forEach(function (cat) {
        var l = (cat.leaders || [])[0];
        if (!l || !l.athlete) return;
        leaders.push({ team: i, stat: labelEs(cat.displayName || cat.name), value: l.displayValue,
          player: l.athlete.displayName || l.athlete.shortName });
      });
    });
    var gi = json.gameInfo || {};
    return {
      stats: boxStats(json, event, null).slice(0, 20),
      leaders: leaders,
      timeline: [],
      lineups: null,
      info: {
        venue: gi.venue ? gi.venue.fullName : event.venue,
        city: gi.venue && gi.venue.address ? [gi.venue.address.city, gi.venue.address.state || gi.venue.address.country].filter(Boolean).join(', ') : event.city,
        attendance: gi.attendance || event.attendance,
        officials: (gi.officials || []).map(function (o) { return { name: o.displayName || o.fullName, role: '' }; })
      },
      news: newsList(json.news && json.news.articles)
    };
  }

  function summary(json, event) {
    return event.kind === 'soccer' ? soccerSummary(json, event) : genericSummary(json, event);
  }

  /* ---------- /news ---------- */
  function newsList(articles) {
    return (articles || []).map(function (a) {
      var img = (a.images || [])[0];
      var link = a.links && a.links.web ? a.links.web.href : '';
      return {
        id: String(a.id || a.headline),
        title: a.headline || '',
        description: a.description || '',
        published: a.published || a.lastModified || '',
        image: img ? img.url : null,
        link: link
      };
    }).filter(function (n) { return n.title; });
  }
  function news(json) { return newsList((json || {}).articles); }

  return {
    status: status, competitor: competitor, scoreboard: scoreboard, summary: summary,
    soccerSummary: soccerSummary, genericSummary: genericSummary, news: news,
    translateRound: translateRound, STATUS_ES: STATUS_ES
  };
})();
