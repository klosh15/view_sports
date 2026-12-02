/* Pruebas de la capa de normalización y del proveedor de demostración.
 * Ejecutar desde view_sports/:   node tests/test_normalize.js
 * Carga los scripts clásicos del navegador en un contexto vm (igual que en el navegador,
 * todo cuelga del global VS) y los ejecuta contra respuestas reales de la API guardadas en fixtures/.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const ctx = {
  window: {}, console, Date, Math, JSON, String, Number, Promise, URLSearchParams,
  location: { search: '' }, navigator: { onLine: true },
  localStorage: { _d: {}, getItem(k) { return k in this._d ? this._d[k] : null; }, setItem(k, v) { this._d[k] = String(v); } }
};
ctx.window = ctx;
vm.createContext(ctx);
['config', 'util', 'normalize', 'demo', 'store'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
});
const VS = ctx.VS;
const fx = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8'));

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failed++; console.log('  ✗ ' + name + '\n    ' + (e.stack || e).toString().split('\n').slice(0, 3).join('\n    ')); }
}

const soccer = VS.config.sportById('soccer');
const eng = soccer.leagues.find((l) => l.path === 'soccer/eng.1');

console.log('Fútbol');
const sGroups = VS.normalize.scoreboard(fx('soccer_scoreboard.json'), soccer, eng, new Date(2026, 11, 2));
test('genera un grupo de liga con eventos', () => {
  assert.strictEqual(sGroups.length, 1);
  assert.ok(sGroups[0].events.length > 0);
  assert.strictEqual(sGroups[0].name, 'Premier League');
  assert.ok(sGroups[0].logo, 'logo de la liga');
});
test('cada evento tiene dos equipos, local primero', () => {
  sGroups[0].events.forEach((e) => {
    assert.strictEqual(e.teams.length, 2);
    assert.strictEqual(e.teams[0].homeAway, 'home');
    assert.ok(['pre', 'in', 'post'].includes(e.status.state));
  });
});
test('los goles de las incidencias cuadran con el marcador (eventos iniciados)', () => {
  sGroups[0].events.filter((e) => e.status.state !== 'pre').forEach((e) => {
    const g = [0, 0];
    e.incidents.filter((i) => i.type === 'goal').forEach((i) => g[i.team]++);
    if (e.incidents.length) assert.deepStrictEqual(g.map(String), e.teams.map((t) => t.score), e.name);
  });
});
test('cuenta tarjetas amarillas y rojas por equipo', () => {
  sGroups[0].events.forEach((e) => {
    const y = e.incidents.filter((i) => i.type === 'yellow').length;
    const r = e.incidents.filter((i) => i.type === 'red').length;
    assert.strictEqual(e.teams[0].yellow + e.teams[1].yellow, y);
    assert.strictEqual(e.teams[0].red + e.teams[1].red, r);
  });
});
test('estado traducido al español', () => {
  const st = VS.normalize.status({ type: { name: 'STATUS_HALFTIME', state: 'in' } }, 'soccer');
  assert.strictEqual(st.label, 'Descanso');
  assert.strictEqual(VS.normalize.status({ type: { name: 'STATUS_FINAL_PEN', state: 'post' } }, 'soccer').label, 'Final (penaltis)');
  assert.strictEqual(VS.normalize.status({ type: { name: 'STATUS_POSTPONED', state: 'post' } }, 'soccer').special, true);
  assert.strictEqual(VS.normalize.status({ displayClock: "67'", type: { name: 'STATUS_SECOND_HALF', state: 'in' } }, 'soccer').label, "67'");
});

console.log('Resumen de fútbol (/summary)');
const sumJson = fx('soccer_summary.json');
const hdr = sumJson.header.competitions[0];
// Evento mínimo con los ids de equipo del resumen
const sEv = { kind: 'soccer', teams: hdr.competitors.slice().sort((a, b) => (a.homeAway === 'home' ? -1 : 1)).map((c) => ({ id: String(c.id), name: c.team.displayName })), incidents: [], venue: '', city: '', attendance: null };
const sum = VS.normalize.summary(sumJson, sEv);
test('estadísticas con posesión, tiros y tarjetas', () => {
  const keys = sum.stats.map((s) => s.key);
  ['possessionPct', 'totalShots', 'shotsOnTarget', 'yellowCards', 'redCards'].forEach((k) => assert.ok(keys.includes(k), k));
  const pos = sum.stats.find((s) => s.key === 'possessionPct');
  assert.ok(Math.abs(parseFloat(pos.home) + parseFloat(pos.away) - 100) < 1, 'posesión suma 100');
});
test('cronología con goles / tarjetas / cambios', () => {
  assert.ok(sum.timeline.length > 0);
  assert.ok(sum.timeline.some((t) => t.type === 'yellow'));
  assert.ok(sum.timeline.every((t) => ['goal', 'yellow', 'red', 'sub', 'mark', 'miss', 'var'].includes(t.type)));
});
test('alineaciones con 11 titulares y formación', () => {
  assert.ok(sum.lineups);
  sum.lineups.forEach((l) => { assert.strictEqual(l.starters.length, 11); assert.ok(l.formation); });
});
test('información del estadio', () => { assert.ok(sum.info.venue); });

console.log('Tenis');
const tennis = VS.config.sportById('tennis');
const tFix = fx('tennis_scoreboard.json');
const tGroups = VS.normalize.scoreboard(tFix, tennis, tennis.leagues[0], new Date(2026, 5, 22));
test('filtra los partidos del día y agrupa por cuadro', () => {
  assert.strictEqual(tGroups.length, 1, 'solo individual masculino juega el 22/06');
  assert.ok(/Individual masculino/.test(tGroups[0].sub));
  assert.strictEqual(tGroups[0].name, 'Wimbledon');
});
test('sets con tie-break', () => {
  const e = tGroups[0].events.find((x) => x.teams.some((t) => t.lines.some((l) => l.tb !== null)));
  assert.ok(e, 'hay un partido con tie-break');
  const l = e.teams[0].lines.find((x) => x.tb !== null);
  assert.ok(l.v === 6 || l.v === 7);
});
test('ronda traducida', () => {
  assert.ok(tGroups[0].events.every((e) => !/Round/.test(e.round)), tGroups[0].events[0].round);
  assert.strictEqual(VS.normalize.translateRound('Quarterfinal'), 'Cuartos de final');
});
test('dobles: nombre de la pareja', () => {
  const d = VS.normalize.scoreboard(tFix, tennis, tennis.leagues[0], new Date(2026, 6, 1));
  const ev = d.find((g) => /Dobles/.test(g.sub)).events[0];
  assert.ok(ev.teams[0].name.includes(' / '), ev.teams[0].name);
});

console.log('Baloncesto y béisbol');
const bb = VS.config.sportById('basketball');
const nGroups = VS.normalize.scoreboard(fx('nba_scoreboard.json'), bb, bb.leagues[0], null);
test('marcador por cuartos suma el total', () => {
  nGroups[0].events.filter((e) => e.status.state === 'post').forEach((e) => {
    e.teams.forEach((t) => assert.strictEqual(t.lines.reduce((a, l) => a + l.v, 0), +t.score));
  });
});
test('visitante primero (estilo norteamericano) y líderes', () => {
  const e = nGroups[0].events[0];
  assert.strictEqual(e.teams[0].homeAway, 'away');
  assert.ok(e.leaders.length > 0);
});
const mlb = VS.config.sportById('baseball');
const mGroups = VS.normalize.scoreboard(fx('mlb_scoreboard.json'), mlb, mlb.leagues[0], null);
test('béisbol: entradas, hits y errores', () => {
  const t = mGroups[0].events[0].teams[0];
  assert.ok(t.lines.length >= 9);
  assert.ok(t.hits !== null && t.errors !== null);
  assert.strictEqual(VS.normalize.status({ period: 5, type: { name: 'STATUS_IN_PROGRESS', state: 'in', shortDetail: 'Bot 5th' } }, 'baseball').label, '▼ Baja 5.ª');
});

console.log('Demostración y estado');
test('el proveedor demo genera datos para todos los deportes', () => {
  VS.config.sports.forEach((s) => {
    const g = VS.demo.scoreboard(s.id, new Date());
    assert.ok(g.length && g[0].events.length, s.id);
    g[0].events.forEach((e) => { assert.strictEqual(e.teams.length, 2); assert.ok(e.status); });
    const sm = VS.demo.summary(g[0].events[0]);
    assert.ok(sm.info);
  });
});
test('filtros y favoritos', () => {
  VS.store.state.groups = VS.demo.scoreboard('soccer', new Date());
  const c = VS.store.counts();
  assert.strictEqual(c.all, c.live + c.finished + c.scheduled);
  const uid = VS.store.allEvents()[0].uid;
  VS.store.toggleFav(uid);
  assert.ok(VS.store.isFav(uid));
  VS.store.state.filter = 'favs';
  assert.strictEqual(VS.store.allEvents().filter(VS.store.matches).length, 1);
  VS.store.toggleFav(uid);
  VS.store.state.filter = 'all';
  VS.store.state.query = 'andino';
  assert.strictEqual(VS.store.allEvents().filter(VS.store.matches).length, 1);
});

console.log('\n' + passed + ' correctas, ' + failed + ' fallidas');
process.exit(failed ? 1 : 0);
