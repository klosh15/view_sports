/* Vistas: funciones que reciben el estado y devuelven HTML (cadenas).
 * No hacen peticiones ni modifican el estado. Las acciones del usuario se declaran con
 * atributos data-action y las atiende VS.app mediante delegación de eventos.
 */
VS.render = (function () {
  var U = VS.util, esc = U.esc, S = VS.store;

  /* ---------- Piezas pequeñas ---------- */
  function logo(t, cls) {
    var src = t.logo || t.flag;
    var ini = esc((t.abbr || t.name || '?').replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ ]/g, '').split(' ')
      .map(function (w) { return w[0]; }).join('').slice(0, 3).toUpperCase());
    if (src) {
      return '<span class="logo ' + (cls || '') + (t.flag && !t.logo ? ' flag' : '') + '"><img loading="lazy" alt="" src="' + esc(src) +
        '" onerror="this.parentNode.textContent=\'' + ini + '\';this.remove()"></span>';
    }
    return '<span class="logo ph ' + (cls || '') + '">' + ini + '</span>';
  }
  function star(uid) {
    var on = S.isFav(uid);
    return '<button class="fav' + (on ? ' on' : '') + '" data-action="fav" data-uid="' + esc(uid) +
      '" title="' + (on ? 'Quitar de favoritos' : 'Añadir a favoritos') + '" aria-pressed="' + on + '">' + (on ? '★' : '☆') + '</button>';
  }
  function statusChip(e) {
    var s = e.status;
    if (s.live) return '<span class="st live"><span class="dot"></span>' + esc(s.label) + '</span>';
    if (s.special) return '<span class="st special">' + esc(s.label) + '</span>';
    if (s.state === 'post') return '<span class="st final">' + esc(s.label || 'Finalizado') + '</span>';
    return '<span class="st pre">' + esc(U.timeLabel(e.date)) + '</span>';
  }
  function cardsBadge(t) {
    var h = '';
    if (t.yellow) h += '<span class="yc" title="Tarjetas amarillas">' + t.yellow + '</span>';
    if (t.red) h += '<span class="rc" title="Tarjetas rojas">' + t.red + '</span>';
    return h ? '<span class="tcards">' + h + '</span>' : '';
  }
  function scoreOf(e, t) {
    if (e.status.state === 'pre' || t.score === null) return '';
    return esc(t.score) + (t.shootout !== null && t.shootout !== undefined ? '<sup class="so">(' + esc(t.shootout) + ')</sup>' : '');
  }

  /* ---------- Fichas (tarjetas) por tipo de deporte ---------- */
  function teamRow(e, t, extra) {
    var win = e.status.state === 'post' && t.winner;
    return '<div class="trow' + (win ? ' win' : '') + '">' + logo(t) +
      '<span class="tname" title="' + esc(t.name) + '">' + esc(t.name) +
      (t.seed ? ' <small class="seed">(' + t.seed + ')</small>' : '') + '</span>' +
      (extra || '') + '<span class="tscore">' + scoreOf(e, t) + '</span></div>';
  }

  function soccerCard(e) {
    var rows = e.teams.map(function (t) { return teamRow(e, t, cardsBadge(t)); }).join('');
    var goals = [[], []];
    e.incidents.forEach(function (i) {
      if (i.team < 0) return;
      if (i.type === 'goal') goals[i.team].push('<span class="g">' + esc(i.minute) + ' ' + esc(i.player) + (i.detail ? ' <em>' + esc(i.detail) + '</em>' : '') + '</span>');
      if (i.type === 'red') goals[i.team].push('<span class="g red"><i class="rc-i"></i>' + esc(i.minute) + ' ' + esc(i.player) + '</span>');
    });
    var foot = (goals[0].length || goals[1].length)
      ? '<div class="card-foot scorers"><div>' + goals[0].join('') + '</div><div class="r">' + goals[1].join('') + '</div></div>'
      : '';
    return { rows: rows, foot: foot };
  }

  function setCell(l, opp, current) {
    if (!l) return '<span class="set"></span>';
    var won = l.w === true || (l.w === null && opp && !current && l.v > opp.v);
    return '<span class="set' + (won ? ' won' : '') + (current ? ' cur' : '') + '">' + (l.v === null ? '' : esc(l.v)) +
      (l.tb !== null && l.tb !== undefined ? '<sup>' + esc(l.tb) + '</sup>' : '') + '</span>';
  }
  function tennisCard(e) {
    var n = Math.max(e.teams[0].lines.length, e.teams[1] ? e.teams[1].lines.length : 0);
    var rows = e.teams.map(function (t, ti) {
      var other = e.teams[1 - ti] || { lines: [] };
      var cells = '';
      for (var i = 0; i < n; i++) cells += setCell(t.lines[i], other.lines[i], e.status.live && i === n - 1);
      var setsWon = t.lines.filter(function (l, i) {
        var o = other.lines[i];
        return (l.w === true) || (l.w === null && o && !(e.status.live && i === n - 1) && l.v > o.v);
      }).length;
      var win = e.status.state === 'post' && t.winner;
      return '<div class="trow tennis' + (win ? ' win' : '') + '">' + logo(t, 'sm') +
        '<span class="tname" title="' + esc(t.name) + '">' + esc(t.short || t.name) +
        (t.seed ? ' <small class="seed">(' + t.seed + ')</small>' : '') + (win ? ' <span class="tick">✓</span>' : '') + '</span>' +
        '<span class="sets">' + cells + '</span>' +
        '<span class="tscore">' + (e.status.state === 'pre' ? '' : setsWon) + '</span></div>';
    }).join('');
    var foot = (e.round || e.venue) ? '<div class="card-foot muted">' + esc([e.round, e.venue].filter(Boolean).join(' · ')) + '</div>' : '';
    return { rows: rows, foot: foot };
  }

  function lineTable(e, compact) {
    var n = Math.max(e.periods || 0, e.teams[0].lines.length, e.teams[1] ? e.teams[1].lines.length : 0);
    if (!e.teams[0].lines.length) return '';
    var isBase = e.kind === 'baseball';
    var head = '<tr><th></th>';
    for (var i = 1; i <= n; i++) head += '<th>' + (i > (e.periods || 99) && !isBase ? 'OT' : i) + '</th>';
    head += '<th class="tot">' + (isBase ? 'C' : 'T') + '</th>' + (isBase ? '<th>H</th><th>E</th>' : '') + '</tr>';
    var body = e.teams.map(function (t) {
      var r = '<tr><td class="who">' + esc(compact ? (t.abbr || t.short) : t.name) + '</td>';
      for (var i = 0; i < n; i++) r += '<td>' + (t.lines[i] && t.lines[i].v !== null ? esc(t.lines[i].v) : '') + '</td>';
      r += '<td class="tot">' + esc(t.score || '') + '</td>';
      if (isBase) r += '<td>' + esc(t.hits === null ? '' : t.hits) + '</td><td>' + esc(t.errors === null ? '' : t.errors) + '</td>';
      return r + '</tr>';
    }).join('');
    return '<table class="lines' + (compact ? ' compact' : '') + '"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
  }
  function periodsCard(e) {
    var rows = e.teams.map(function (t) { return teamRow(e, t, ''); }).join('');
    var tbl = lineTable(e, true);
    return { rows: rows, foot: tbl ? '<div class="card-foot">' + tbl + '</div>' : '' };
  }

  function card(e) {
    var body = e.kind === 'soccer' ? soccerCard(e) : (e.kind === 'tennis' ? tennisCard(e) : periodsCard(e));
    var cls = 'card k-' + e.kind + (e.status.live ? ' is-live' : '') + (S.state.flash[e.uid] ? ' flash' : '');
    return '<article class="' + cls + '" data-action="open" data-uid="' + esc(e.uid) + '" tabindex="0" ' +
      'aria-label="' + esc(e.teams.map(function (t) { return t.name; }).join(' contra ')) + '">' +
      '<div class="card-head">' + statusChip(e) +
      (e.status.live ? '<span class="live-badge">LIVE</span>' : '') +
      (e.status.state === 'pre' && e.broadcasts.length ? '<span class="tv" title="Televisión">📺 ' + esc(e.broadcasts[0]) + '</span>' : '') +
      star(e.uid) + '</div>' +
      '<div class="card-body">' + body.rows + '</div>' + body.foot + '</article>';
  }

  /* ---------- Barras superiores ---------- */
  function sports(state) {
    return VS.config.sports.map(function (s) {
      return '<button class="sport' + (s.id === state.sportId ? ' on' : '') + '" data-action="sport" data-sport="' + s.id + '">' +
        '<span class="ico">' + s.icon + '</span>' + esc(s.name) + '</button>';
    }).join('');
  }
  function filters(state) {
    var c = S.counts();
    var defs = [['all', 'Todos'], ['live', 'En directo'], ['finished', 'Finalizados'], ['scheduled', 'Programados'], ['favs', '★ Favoritos']];
    return defs.map(function (d) {
      return '<button class="chip' + (state.filter === d[0] ? ' on' : '') + (d[0] === 'live' && c.live ? ' has-live' : '') +
        '" data-action="filter" data-filter="' + d[0] + '">' + d[1] + ' <span class="n">' + c[d[0]] + '</span></button>';
    }).join('');
  }
  function datebar(state) {
    var today = U.sameDay(state.date, new Date());
    return '<button class="nav" data-action="day" data-delta="-1" title="Día anterior">‹</button>' +
      '<label class="date"><span class="cal">📅</span><span>' + U.dateLabel(state.date) + (today ? ' · HOY' : '') + '</span>' +
      '<input type="date" data-action="date" value="' + U.isoDay(state.date) + '" aria-label="Elegir fecha"></label>' +
      '<button class="nav" data-action="day" data-delta="1" title="Día siguiente">›</button>' +
      (today ? '' : '<button class="today" data-action="today">Hoy</button>');
  }
  function conn(state) {
    var cls, txt;
    if (state.loading && !state.lastUpdate) { cls = 'load'; txt = 'Conectando…'; }
    else if (state.source === 'demo') { cls = 'demo'; txt = state.forceDemo ? 'Modo demostración' : 'Sin conexión · datos de demostración'; }
    else if (!state.online) { cls = 'off'; txt = 'Sin conexión'; }
    else { cls = 'on'; txt = 'En línea · ' + U.ago(state.lastUpdate); }
    return '<span class="conn-dot ' + cls + '"></span><span class="conn-txt">' + txt + '</span>' +
      '<button class="refresh' + (state.loading ? ' spin' : '') + '" data-action="refresh" title="Actualizar ahora">⟳</button>';
  }

  /* ---------- Listado agrupado por liga ---------- */
  function content(state) {
    if (state.loading && !state.groups.length) {
      return '<div class="grid skeleton">' + new Array(7).join('<div class="card sk"></div>') + '</div>';
    }
    var html = '';
    var shown = 0;
    // En directo primero, luego programados y finalizados
    var rank = function (e) { return e.status.live ? 0 : (e.status.state === 'pre' ? 1 : 2); };
    state.groups.forEach(function (g) {
      var evs = g.events.filter(S.matches).sort(function (a, b) {
        return rank(a) - rank(b) || new Date(a.date) - new Date(b.date);
      });
      if (!evs.length) return;
      shown += evs.length;
      var live = evs.filter(function (e) { return e.status.live; }).length;
      var col = S.isCollapsed(g.key);
      html += '<section class="league' + (col ? ' collapsed' : '') + '">' +
        '<header class="league-head" data-action="collapse" data-key="' + esc(g.key) + '">' +
        (g.logo ? '<img class="league-logo" alt="" src="' + esc(g.logo) + '" onerror="this.remove()">' : '<span class="league-logo ph">🏆</span>') +
        '<div class="league-name"><strong>' + esc(g.name) + '</strong><span>' + esc(g.sub || '') + '</span></div>' +
        (live ? '<span class="league-live">' + live + ' en directo</span>' : '') +
        '<span class="league-count">' + evs.length + '</span>' +
        '<span class="chev">' + (col ? '⌄' : '⌃') + '</span></header>' +
        (col ? '' : '<div class="grid">' + evs.map(card).join('') + '</div>') + '</section>';
    });
    if (!shown) {
      var msg = state.groups.length ? 'Ningún evento coincide con el filtro.' : 'No hay eventos para esta fecha en las ligas configuradas.';
      html = '<div class="empty"><div class="big">🗓️</div><p>' + msg + '</p>' +
        (state.groups.length ? '<button class="chip" data-action="filter" data-filter="all">Ver todos</button>' :
          '<button class="chip" data-action="day" data-delta="1">Ver el día siguiente ›</button>') + '</div>';
    }
    if (state.errors.length) {
      html += '<p class="warn">No se pudieron cargar: ' + esc(state.errors.join(', ')) + '.</p>';
    }
    return html;
  }

  /* ---------- Panel de detalle ---------- */
  var TABS = {
    soccer: [['summary', 'Resumen'], ['stats', 'Estadísticas'], ['lineups', 'Alineaciones'], ['info', 'Información']],
    tennis: [['score', 'Marcador'], ['info', 'Información']],
    periods: [['score', 'Marcador'], ['stats', 'Estadísticas'], ['leaders', 'Destacados'], ['info', 'Información']],
    baseball: [['score', 'Marcador'], ['stats', 'Estadísticas'], ['leaders', 'Destacados'], ['info', 'Información']]
  };
  function tabsFor(e) { return TABS[e.kind] || TABS.periods; }

  function detailHeader(e, group) {
    var a = e.teams[0], b = e.teams[1] || { name: '', score: null };
    var mid;
    if (e.kind === 'tennis') {
      mid = '<div class="big-score">' + (e.status.state === 'pre' ? U.timeLabel(e.date) : esc(setsWonText(e))) + '</div>';
    } else {
      mid = '<div class="big-score">' + (e.status.state === 'pre' ? U.timeLabel(e.date) :
        esc(a.score || '0') + '<span>–</span>' + esc(b.score || '0')) + '</div>';
      if (a.shootout !== null && a.shootout !== undefined) mid += '<div class="so-line">Penaltis ' + esc(a.shootout) + '–' + esc(b.shootout) + '</div>';
    }
    mid += '<div class="big-status">' + statusChip(e) + '</div>';
    var side = function (t) {
      return '<div class="side">' + logo(t, 'xl') + '<div class="side-name' + (e.status.state === 'post' && t.winner ? ' win' : '') + '">' + esc(t.name) +
        (t.seed ? ' <small>(' + t.seed + ')</small>' : '') + '</div>' +
        (t.record ? '<div class="side-rec">' + esc(t.record) + '</div>' : '') +
        (t.country ? '<div class="side-rec">' + esc(t.country) + '</div>' : '') +
        (e.kind === 'soccer' ? '<div class="side-cards">' + cardsBadge(t) + '</div>' : '') + '</div>';
    };
    var scorers = '';
    if (e.kind === 'soccer') {
      var g = [[], []];
      e.incidents.forEach(function (i) {
        if (i.type === 'goal' && i.team >= 0) g[i.team].push(esc(i.player) + ' ' + esc(i.minute) + (i.detail ? ' (' + esc(i.detail) + ')' : ''));
      });
      if (g[0].length || g[1].length) {
        scorers = '<div class="scorers-big"><div>' + g[0].map(function (x) { return '<span>⚽ ' + x + '</span>'; }).join('') +
          '</div><div class="r">' + g[1].map(function (x) { return '<span>' + x + ' ⚽</span>'; }).join('') + '</div></div>';
      }
    }
    return '<div class="d-league">' + (group && group.logo ? '<img alt="" src="' + esc(group.logo) + '" onerror="this.remove()">' : '') +
      '<span>' + esc(group ? group.name + (group.sub ? ' · ' + group.sub : '') : '') + '</span></div>' +
      '<div class="d-date">' + esc(U.longDate(e.date)) + (e.round ? ' · ' + esc(e.round) : '') + '</div>' +
      '<div class="d-board">' + side(a) + '<div class="mid">' + mid + '</div>' + side(b) + '</div>' + scorers;
  }
  function setsWonText(e) {
    var w = [0, 0];
    var n = e.teams[0].lines.length;
    for (var i = 0; i < n; i++) {
      if (e.status.live && i === n - 1) break;
      var x = e.teams[0].lines[i], y = e.teams[1] && e.teams[1].lines[i];
      if (!x || !y) continue;
      if (x.w === true || (x.w === null && x.v > y.v)) w[0]++; else w[1]++;
    }
    return w[0] + ' – ' + w[1];
  }

  function tennisTable(e) {
    var n = Math.max(e.periods || 3, e.teams[0].lines.length);
    var head = '<tr><th></th>';
    for (var i = 1; i <= n; i++) head += '<th>Set ' + i + '</th>';
    head += '</tr>';
    var body = e.teams.map(function (t, ti) {
      var o = e.teams[1 - ti] || { lines: [] };
      var r = '<tr class="' + (e.status.state === 'post' && t.winner ? 'win' : '') + '"><td class="who">' + logo(t, 'sm') + esc(t.name) + '</td>';
      for (var i = 0; i < n; i++) r += '<td>' + setCell(t.lines[i], o.lines[i], e.status.live && i === t.lines.length - 1) + '</td>';
      return r + '</tr>';
    }).join('');
    var tbs = [];
    e.teams[0].lines.forEach(function (l, i) {
      var o = e.teams[1] && e.teams[1].lines[i];
      if ((l.tb !== null && l.tb !== undefined) || (o && o.tb !== null && o.tb !== undefined)) {
        tbs.push('Set ' + (i + 1) + ': ' + l.v + '-' + (o ? o.v : '') + ' (tie-break ' + (l.tb === null ? '–' : l.tb) + '-' + (o && o.tb !== null ? o.tb : '–') + ')');
      }
    });
    return '<table class="lines big tennis-t"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>' +
      (tbs.length ? '<div class="tb-list"><h4>Tie-breaks</h4>' + tbs.map(function (t) { return '<div>' + esc(t) + '</div>'; }).join('') + '</div>' :
        '<p class="muted small">Sin tie-breaks en este partido.</p>') +
      (e.note ? '<p class="note">' + esc(e.note) + '</p>' : '') +
      '<p class="muted small">Los superíndices indican los puntos del tie-break. El set en juego aparece resaltado.</p>';
  }

  function timeline(sum, e) {
    var items = (sum && sum.timeline && sum.timeline.length) ? sum.timeline : e.incidents;
    if (!items.length) return '<p class="muted">Sin incidencias registradas todavía.</p>';
    var icon = { goal: '⚽', yellow: '<i class="yc-i"></i>', red: '<i class="rc-i"></i>', sub: '🔄', miss: '❌', var: '📺' };
    return '<ol class="timeline">' + items.map(function (i) {
      if (i.type === 'mark') return '<li class="mark"><span>' + esc(i.minute ? i.minute + ' · ' : '') + esc(i.label || i.text) + '</span></li>';
      var who = '<strong>' + esc(i.player) + '</strong>' + (i.detail ? ' <em>(' + esc(i.detail) + ')</em>' : '') +
        (i.type === 'sub' && i.player2 ? '<small>sale ' + esc(i.player2) + '</small>' : '');
      var side = i.team === 1 ? 'away' : 'home';
      return '<li class="ev ' + side + ' t-' + i.type + '" title="' + esc(i.text || '') + '"><span class="min">' + esc(i.minute) + '</span>' +
        '<span class="ico">' + (icon[i.type] || '•') + '</span><span class="who">' + who + '</span></li>';
    }).join('') + '</ol>';
  }

  function statsBars(stats, e) {
    if (!stats || !stats.length) return '<p class="muted">Estadísticas no disponibles para este evento.</p>';
    return '<div class="team-legend"><span>' + esc(e.teams[0].name) + '</span><span>' + esc(e.teams[1] ? e.teams[1].name : '') + '</span></div>' +
      stats.map(function (s) {
        var a = U.num(s.home), b = U.num(s.away);
        var tot = (a || 0) + (b || 0);
        var pa = tot ? (a || 0) / tot * 100 : 50;
        var better = a === null || b === null ? '' : (a > b ? 'l' : (b > a ? 'r' : ''));
        return '<div class="stat"><div class="stat-top"><span class="' + (better === 'l' ? 'hi' : '') + '">' + esc(s.home) + esc(s.unit) + '</span>' +
          '<span class="lbl">' + esc(s.label) + '</span><span class="' + (better === 'r' ? 'hi' : '') + '">' + esc(s.away) + esc(s.unit) + '</span></div>' +
          ((a !== null && b !== null) ? '<div class="bar"><i style="width:' + pa.toFixed(1) + '%"></i><b style="width:' + (100 - pa).toFixed(1) + '%"></b></div>' : '') + '</div>';
      }).join('');
  }

  function lineups(sum, e) {
    if (!sum || !sum.lineups) return '<p class="muted">Las alineaciones aún no están disponibles.</p>';
    return '<div class="lineups">' + sum.lineups.map(function (l, i) {
      if (!l) return '<div></div>';
      var pl = function (p) {
        return '<li class="' + (p.subOut ? 'out' : '') + (p.subIn ? ' in' : '') + '"><span class="num">' + esc(p.jersey) + '</span>' + esc(p.name) +
          (p.pos ? ' <small>' + esc(p.pos) + '</small>' : '') + (p.subIn ? ' <span title="Entró">▲</span>' : '') + (p.subOut ? ' <span title="Salió">▼</span>' : '') + '</li>';
      };
      return '<div class="lu"><h4>' + logo(e.teams[i], 'sm') + esc(e.teams[i].name) + (l.formation ? ' <span class="form">' + esc(l.formation) + '</span>' : '') + '</h4>' +
        '<h5>Titulares</h5><ul>' + l.starters.map(pl).join('') + '</ul>' +
        (l.bench.length ? '<h5>Suplentes</h5><ul class="bench">' + l.bench.map(pl).join('') + '</ul>' : '') + '</div>';
    }).join('') + '</div>';
  }

  function leaders(sum, e) {
    var list = (sum && sum.leaders && sum.leaders.length) ? sum.leaders : e.leaders;
    if (!list || !list.length) return '<p class="muted">Sin jugadores destacados disponibles.</p>';
    return '<div class="leaders">' + [0, 1].map(function (ti) {
      var t = e.teams[ti]; if (!t) return '';
      return '<div><h4>' + logo(t, 'sm') + esc(t.name) + '</h4><ul>' + list.filter(function (l) { return l.team === ti; }).map(function (l) {
        return '<li><span class="lv">' + esc(l.value) + '</span><span><strong>' + esc(l.player) + '</strong><small>' + esc(l.statName || l.stat) + '</small></span></li>';
      }).join('') + '</ul></div>';
    }).join('') + '</div>';
  }

  function info(sum, e) {
    var inf = (sum && sum.info) || { venue: e.venue, city: e.city, attendance: e.attendance, officials: [] };
    var rows = [
      ['Fecha', U.longDate(e.date)],
      ['Competición', e.tournament || ''],
      ['Ronda', e.round],
      [e.kind === 'tennis' ? 'Pista' : 'Estadio', inf.venue],
      ['Ciudad', inf.city],
      ['Asistencia', inf.attendance ? Number(inf.attendance).toLocaleString('es') + ' espectadores' : ''],
      ['Árbitros', (inf.officials || []).map(function (o) { return o.name + (o.role ? ' (' + o.role + ')' : ''); }).join(', ')],
      ['Televisión', e.broadcasts.join(', ')],
      ['Estado', e.status.detail || e.status.label || ''],
      ['Nota', e.note]
    ].filter(function (r) { return r[1]; });
    var t = e.teams;
    if (t[0].form || (t[1] && t[1].form)) rows.push(['Forma reciente', t.map(function (x) { return x.abbr + ' ' + formDots(x.form); }).join('   ')]);
    return '<dl class="info">' + rows.map(function (r) {
      return '<dt>' + esc(r[0]) + '</dt><dd>' + (r[0] === 'Forma reciente' ? r[1] : esc(r[1])) + '</dd>';
    }).join('') + '</dl>' + (e.link ? '<p><a class="ext" href="' + esc(e.link) + '" target="_blank" rel="noopener">Ver en la fuente original ↗</a></p>' : '') +
      newsMini(sum);
  }
  function formDots(f) {
    return String(f || '').split('').map(function (c) {
      var m = { W: ['G', 'w'], D: ['E', 'd'], L: ['P', 'l'] }[c] || [c, ''];
      return '<span class="fd ' + m[1] + '">' + m[0] + '</span>';
    }).join('');
  }
  function newsMini(sum) {
    if (!sum || !sum.news || !sum.news.length) return '';
    return '<h4 class="sec">Noticias relacionadas</h4><ul class="news-mini">' + sum.news.slice(0, 4).map(function (n) {
      return '<li><a href="' + esc(n.link) + '" target="_blank" rel="noopener">' + esc(n.title) + '</a></li>';
    }).join('') + '</ul>';
  }

  function detail(state) {
    var d = state.detail;
    if (!d) return '';
    var e = S.findEvent(d.uid);
    if (!e) return '';
    var group = state.groups.find(function (g) { return g.key === e.leagueKey; });
    var tabs = tabsFor(e);
    var tab = tabs.some(function (t) { return t[0] === d.tab; }) ? d.tab : tabs[0][0];
    var sum = d.summary;
    var body;
    if (d.loading && !sum && tab !== 'score' && tab !== 'info') body = '<p class="muted">Cargando detalle…</p>';
    else if (tab === 'summary') body = timeline(sum, e);
    else if (tab === 'stats') body = statsBars(sum && sum.stats, e);
    else if (tab === 'lineups') body = lineups(sum, e);
    else if (tab === 'leaders') body = leaders(sum, e);
    else if (tab === 'score') body = e.kind === 'tennis' ? tennisTable(e) : (lineTable(e, false) || '<p class="muted">El marcador por periodos aparecerá cuando empiece el partido.</p>');
    else body = info(sum, e);
    if (d.error && !sum && tab !== 'score' && tab !== 'info') body = '<p class="warn">No se pudo cargar el detalle: ' + esc(d.error) + '</p>' + body;

    return '<div class="d-backdrop" data-action="close"></div>' +
      '<aside class="d-panel' + (e.status.live ? ' is-live' : '') + '" role="dialog" aria-modal="true" aria-label="Detalle del evento">' +
      '<div class="d-top">' + star(e.uid) + '<button class="d-close" data-action="close" title="Cerrar (Esc)">✕</button></div>' +
      detailHeader(e, group) +
      '<nav class="d-tabs">' + tabs.map(function (t) {
        return '<button class="' + (t[0] === tab ? 'on' : '') + '" data-action="tab" data-tab="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</nav><div class="d-body">' + body + '</div></aside>';
  }

  /* ---------- Noticias ---------- */
  function newsView(state) {
    var sp = VS.config.sportById(state.sportId);
    var n = state.news;
    var chips = '<div class="chips news-chips">' + sp.leagues.map(function (l) {
      return '<button class="chip' + (l.path === n.leaguePath ? ' on' : '') + '" data-action="news-league" data-path="' + esc(l.path) + '">' + esc(l.name) + '</button>';
    }).join('') + '</div>';
    var body;
    if (n.loading) body = '<div class="grid news skeleton">' + new Array(5).join('<div class="card sk"></div>') + '</div>';
    else if (n.error) body = '<p class="warn">No se pudieron cargar las noticias: ' + esc(n.error) + '</p>';
    else if (!n.items.length) body = '<div class="empty"><p>No hay noticias.</p></div>';
    else body = '<div class="grid news">' + n.items.map(function (a) {
      return '<a class="news-card" ' + (a.link ? 'href="' + esc(a.link) + '" target="_blank" rel="noopener"' : '') + '>' +
        (a.image ? '<img loading="lazy" alt="" src="' + esc(a.image) + '">' : '<div class="img-ph">📰</div>') +
        '<div class="nc-body"><h3>' + esc(a.title) + '</h3><p>' + esc(a.description) + '</p><time>' + esc(a.published ? U.longDate(a.published) : '') + '</time></div></a>';
    }).join('') + '</div>';
    return chips + body;
  }

  return {
    sports: sports, filters: filters, datebar: datebar, conn: conn, content: content,
    detail: detail, newsView: newsView, card: card
  };
})();
