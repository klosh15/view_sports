/* ViewSport — configuración global.
 * Todo el código vive en el espacio de nombres global `VS` (scripts clásicos, sin módulos).
 * Orden de carga: config → util → api → normalize → demo → store → render → app
 */
var VS = window.VS || {};

VS.config = {
  apiBase: 'https://site.api.espn.com/apis/site/v2/sports/',
  timeoutMs: 12000,          // tiempo máximo por petición
  cacheTtlMs: 15000,         // caché en memoria por URL
  refreshLiveMs: 30000,      // refresco cuando hay eventos en directo
  refreshIdleMs: 120000,     // refresco cuando no hay nada en directo
  fullRefreshEvery: 5,       // cada N refrescos silenciosos se recargan todas las ligas
  storagePrefix: 'viewsport_',

  /* kind: determina cómo se normaliza y dibuja cada deporte
   *   soccer   → goles, tarjetas, estadísticas, alineaciones
   *   tennis   → sets con tie-break
   *   periods  → marcador por cuartos / periodos (baloncesto, hockey, fútbol americano)
   *   baseball → entradas (innings) + carreras / hits / errores
   */
  sports: [
    {
      id: 'soccer', name: 'Fútbol', icon: '⚽', kind: 'soccer',
      leagues: [
        { path: 'soccer/esp.1', name: 'LaLiga', country: 'España' },
        { path: 'soccer/eng.1', name: 'Premier League', country: 'Inglaterra' },
        { path: 'soccer/ita.1', name: 'Serie A', country: 'Italia' },
        { path: 'soccer/ger.1', name: 'Bundesliga', country: 'Alemania' },
        { path: 'soccer/fra.1', name: 'Ligue 1', country: 'Francia' },
        { path: 'soccer/por.1', name: 'Primeira Liga', country: 'Portugal' },
        { path: 'soccer/ned.1', name: 'Eredivisie', country: 'Países Bajos' },
        { path: 'soccer/uefa.champions', name: 'Champions League', country: 'Europa' },
        { path: 'soccer/uefa.europa', name: 'Europa League', country: 'Europa' },
        { path: 'soccer/conmebol.libertadores', name: 'Copa Libertadores', country: 'Sudamérica' },
        { path: 'soccer/conmebol.sudamericana', name: 'Copa Sudamericana', country: 'Sudamérica' },
        { path: 'soccer/per.1', name: 'Liga 1', country: 'Perú' },
        { path: 'soccer/arg.1', name: 'Liga Profesional', country: 'Argentina' },
        { path: 'soccer/bra.1', name: 'Brasileirão', country: 'Brasil' },
        { path: 'soccer/mex.1', name: 'Liga MX', country: 'México' },
        { path: 'soccer/col.1', name: 'Primera A', country: 'Colombia' },
        { path: 'soccer/chi.1', name: 'Primera División', country: 'Chile' },
        { path: 'soccer/usa.1', name: 'MLS', country: 'EE. UU.' },
        { path: 'soccer/fifa.world', name: 'Copa del Mundo', country: 'Mundial' }
      ]
    },
    {
      id: 'basketball', name: 'Baloncesto', icon: '🏀', kind: 'periods',
      periodPrefix: 'C', periodName: 'Cuarto',
      leagues: [
        { path: 'basketball/nba', name: 'NBA', country: 'EE. UU.' },
        { path: 'basketball/wnba', name: 'WNBA', country: 'EE. UU.' },
        { path: 'basketball/mens-college-basketball', name: 'NCAA', country: 'EE. UU.', periodPrefix: 'T', periodName: 'Tiempo' }
      ]
    },
    {
      id: 'tennis', name: 'Tenis', icon: '🎾', kind: 'tennis',
      leagues: [
        { path: 'tennis/atp', name: 'ATP', country: 'Circuito masculino' },
        { path: 'tennis/wta', name: 'WTA', country: 'Circuito femenino' }
      ]
    },
    {
      id: 'baseball', name: 'Béisbol', icon: '⚾', kind: 'baseball',
      leagues: [{ path: 'baseball/mlb', name: 'MLB', country: 'EE. UU.' }]
    },
    {
      id: 'hockey', name: 'Hockey', icon: '🏒', kind: 'periods',
      periodPrefix: 'P', periodName: 'Periodo',
      leagues: [{ path: 'hockey/nhl', name: 'NHL', country: 'EE. UU.' }]
    },
    {
      id: 'football', name: 'Fútbol americano', icon: '🏈', kind: 'periods',
      periodPrefix: 'C', periodName: 'Cuarto',
      leagues: [
        { path: 'football/nfl', name: 'NFL', country: 'EE. UU.' },
        { path: 'football/college-football', name: 'NCAA', country: 'EE. UU.' }
      ]
    }
  ]
};

VS.config.sportById = function (id) {
  return VS.config.sports.find(function (s) { return s.id === id; }) || VS.config.sports[0];
};
