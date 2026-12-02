# ViewSport: arquitectura de la aplicación

## 1. Visión general

ViewSport es una **aplicación web estática de una sola página (SPA)**. Corre íntegramente en el navegador y consume en tiempo real la API JSON pública de ESPN. No tiene backend propio, base de datos, compilación ni dependencias de npm.

```
┌──────────────────────────── Navegador ────────────────────────────┐
│                                                                    │
│  index.html + css/styles.css                                       │
│                                                                    │
│  ┌──────────┐   eventos DOM    ┌──────────┐    lee     ┌─────────┐ │
│  │ Usuario  │ ───────────────▶ │  app.js  │ ─────────▶ │store.js │ │
│  └──────────┘   (data-action)  │controlador│ ◀── escribe│ estado  │ │
│        ▲                       └────┬─────┘            └────┬────┘ │
│        │ HTML                       │ pide datos            │      │
│  ┌─────┴─────┐  cadenas HTML        ▼                       │      │
│  │ render.js │ ◀────────────── estado ──────────────────────┘      │
│  └───────────┘               ┌──────────┐  JSON ESPN  ┌──────────┐ │
│                              │  api.js  │ ──────────▶ │normalize │ │
│                              │fetch+caché│            │  .js     │ │
│                              └────┬─────┘            └────┬─────┘ │
│                                   │      modelo interno ◀─┘       │
│              (sin conexión) ┌─────┴────┐                           │
│                             │ demo.js  │ datos ficticios ya        │
│                             └──────────┘ normalizados              │
└───────────────────────────────────┬────────────────────────────────┘
                                    │ HTTPS GET (CORS *)
                                    ▼
              site.api.espn.com/apis/site/v2/sports/{deporte}/{liga}/…
                 /scoreboard?dates=AAAAMMDD   /summary?event=ID   /news
```

### Decisiones de diseño

| Decisión | Motivo |
|---|---|
| JS puro con `<script>` clásicos, sin módulos ES ni build | Funciona con doble clic (`file://`), igual que PatronCAD. No requiere toolchain y se despliega en cualquier hosting estático. |
| Espacio de nombres global único `VS` | Evita contaminar el global. El orden de carga define las dependencias. |
| API de ESPN como fuente | Es gratuita, no pide clave, devuelve `Access-Control-Allow-Origin: *` y cubre todos los deportes pedidos, con tarjetas, goleadores, sets y tie-breaks. Ver §8 para las alternativas evaluadas. |
| **Capa de normalización** separada | Aísla el formato de ESPN. Para cambiar de proveedor solo hay que reescribir `api.js` y `normalize.js`; la interfaz no se toca. |
| Estado único + render por cadenas HTML + delegación de eventos | Es simple y predecible, y no necesita framework. Cada cambio de estado redibuja las regiones afectadas. |
| Polling adaptativo, no WebSockets | La API solo admite HTTP. Se compensa con intervalos adaptativos, refresco parcial y pausa cuando la pestaña está oculta. |
| Proveedor de demostración | La app sigue siendo usable sin conexión y sirve para hacer demostraciones. |

## 2. Estructura de archivos

```
view_sports/
├── index.html              Esqueleto de la página y carga de scripts
├── Interface.jpg           Interfaz de referencia (diseño)
├── css/styles.css          Tema oscuro, fichas, panel de detalle, responsive
├── js/
│   ├── config.js           VS.config    deportes, ligas, intervalos, URL base
│   ├── util.js             VS.util      fechas, escape HTML, formato
│   ├── api.js              VS.api       fetch con timeout, caché y deduplicación
│   ├── normalize.js        VS.normalize JSON de ESPN → modelo interno
│   ├── demo.js             VS.demo      datos ficticios con el mismo modelo
│   ├── store.js            VS.store     estado, filtros, favoritos, localStorage
│   ├── render.js           VS.render    vistas: fichas, detalle, noticias
│   └── app.js              VS.app       controlador: carga, polling, acciones
├── tests/
│   ├── test_normalize.js   Pruebas en Node (vm), sin dependencias
│   └── fixtures/*.json     Respuestas reales recortadas de la API
├── README.md               Manual de usuario
└── docs/ARQUITECTURA.md    Este documento
```

**Orden de carga obligatorio:** `config → util → api → normalize → demo → store → render → app`. Cada script solo usa los anteriores. `app.js` arranca en `DOMContentLoaded`.

## 3. Capas y responsabilidades

| Capa | Archivo | Responsabilidad | Accede a red | Accede a DOM |
|---|---|---|---|---|
| Configuración | `config.js` | Qué deportes y ligas se consultan y con qué intervalos | No | No |
| Acceso a datos | `api.js` | HTTP GET, timeout de 12 s (`AbortController`), caché por URL (TTL 15 s), deduplicación de peticiones en curso | **Sí** | No |
| Dominio | `normalize.js` | Traduce el JSON de ESPN al modelo interno: estados en español, incidencias, tarjetas, sets y tie-breaks, estadísticas, alineaciones | No | No |
| Datos alternativos | `demo.js` | Genera grupos y eventos ya normalizados con equipos ficticios | No | No |
| Estado | `store.js` | Estado único, filtros, búsqueda, conteos, favoritos y ligas plegadas (persistidos) | No | No |
| Presentación | `render.js` | Funciones puras `estado → HTML` | No | No (devuelve cadenas) |
| Control | `app.js` | Orquesta la carga, aplica el resultado al estado, programa refrescos, detecta cambios y atiende acciones | Vía `api` | **Sí** |

`normalize`, `demo` y `store` son puros, por eso se prueban en Node sin navegador.

## 4. Modelo de datos interno

```js
Grupo (liga o cuadro de torneo) = {
  key, path, sportId,
  name,             // "Premier League" | "Wimbledon"
  sub,              // "Inglaterra"     | "Individual masculino"
  logo, events: [Evento]
}

Evento = {
  uid,              // único global: "soccer/eng.1:401879222" | "tennis:179904"
  id, sportId, kind,          // kind: soccer | tennis | periods | baseball
  leagueKey, leaguePath, date,             // ISO UTC
  status: { state: 'pre'|'in'|'post', code, label, clock, period, live, final, special, detail },
  periods, periodPrefix,      // nº de periodos reglamentarios (4 cuartos, 3 periodos, 9 entradas, 3/5 sets)
  teams: [Competidor, Competidor],     // fútbol: local primero; EE. UU.: visitante primero; tenis: orden del cuadro
  incidents: [{ type: 'goal'|'yellow'|'red', minute, team: 0|1, player, detail: 'pen.'|'p.p.' }],
  leaders:   [{ team, stat, statName, value, player }],
  venue, city, attendance, broadcasts: [], note, round, tournament, link
}

Competidor = {
  id, name, short, abbr, logo, flag, country, seed,
  score, shootout, winner, homeAway, record, form, hits, errors,
  lines: [{ v, tb, w }],      // por periodo / set; tb = puntos de tie-break; w = ganó el set
  stats: {}, yellow, red      // tarjetas contadas a partir de las incidencias
}

Resumen (detalle, /summary) = {
  stats:    [{ key, label, home, away, unit }],
  timeline: [{ type: goal|yellow|red|sub|mark|miss|var, minute, team, player, player2, detail, text, label }],
  lineups:  [{ formation, starters:[Jugador], bench:[Jugador] }, …] | null,
  leaders:  [...], info: { venue, city, attendance, officials:[{name, role}] }, news: [...]
}
```

### Particularidades por deporte

- **Fútbol.** Las incidencias del marcador vienen en `competitions[0].details`, con banderas `yellowCard`, `redCard`, `scoringPlay`, `penaltyKick` y `ownGoal`. De ahí salen los goleadores y el **conteo de tarjetas por equipo**. Las tandas de penaltis (`shootout`) se excluyen de los goles y el resultado de la tanda se guarda en `shootout`. El detalle usa `/summary`: `keyEvents` para la cronología, `boxscore.teams` para las estadísticas, `rosters` para las alineaciones y `gameInfo` para el estadio, la asistencia y los árbitros.
- **Tenis.** En ESPN, un evento es un torneo completo con `groupings` (individual o dobles, masculino o femenino) que contienen **todos** los partidos del torneo. `normalize` los filtra por el día elegido (los partidos en juego se muestran siempre), traduce la ronda y lee `linescores[].tiebreak`. Las parejas de dobles salen de `roster.displayName`. La clave del grupo no depende del feed, porque los feeds ATP y WTA pueden devolver el mismo torneo. `app.mergeInOrder` elimina esos duplicados.
- **Periodos y béisbol.** La tabla de periodos sale de `linescores`; en béisbol se añaden `hits` y `errors`. El estado en juego se traduce («▲ Alta 5.ª», «3C · 05:12», «Prórroga»). Las etiquetas de estadísticas se traducen con `LABEL_ES`.

## 5. Flujo de datos

### 5.1 Carga inicial o cambio de deporte o fecha

```
app.load({reset})
  ├─ para cada liga del deporte (en paralelo, Promise.allSettled):
  │     api.scoreboard(path, fecha) ──▶ normalize.scoreboard(json) ──▶ [Grupo]
  ├─ si TODAS fallan         ──▶ demo.scoreboard()    (state.source = 'demo')
  ├─ si fallan algunas       ──▶ se listan en state.errors (aviso al pie)
  ├─ mergeInOrder: quita duplicados y ordena según config
  └─ finish(): detecta cambios de marcador → flash, guarda el estado, paint(), schedule()
```

Un contador de secuencia (`loadSeq`) descarta respuestas de cargas antiguas. Así se evitan condiciones de carrera si el usuario cambia rápido de deporte o de fecha.

### 5.2 Refresco en vivo (polling adaptativo)

| Situación | Intervalo |
|---|---|
| Hay eventos en directo | 30 s (`refreshLiveMs`) |
| Hoy, sin directos | 120 s (`refreshIdleMs`) |
| Otra fecha, sin directos | 600 s |
| Pestaña oculta | No hace peticiones (`document.hidden`) |
| Vuelve a la pestaña, recupera la red o pulsa ⟳ | Refresco completo inmediato |

**Refresco parcial:** en los ciclos silenciosos solo se vuelven a pedir las ligas **activas**, es decir, las que tienen eventos en juego o que empiezan en menos de 15 minutos. Cada 5 ciclos (`fullRefreshEvery`) se recargan todas. Con 19 ligas de fútbol configuradas, se pasa de 19 a 1–3 peticiones cada 30 s.

**Detección de cambios:** para cada evento se guarda una firma (`marcador/rojas|estado`). Si cambia entre dos cargas, la ficha recibe la clase `flash` (animación). Si el detalle está abierto y el partido sigue en juego, también se vuelve a pedir `/summary`.

### 5.3 Detalle

`openDetail(uid)` muestra el panel al instante con los datos del marcador y pide `/summary` en segundo plano. El tenis no lo necesita, porque el marcador ya trae los sets. Se conserva la posición de scroll al redibujar.

## 6. Interfaz

- **Regiones del DOM** (`index.html`): `#conn` (estado de conexión), `#sports`, `#filters`, `#datebar`, `#search`, `#content` y `#detail`. `paint()` redibuja las regiones a partir del estado. La caja de búsqueda nunca se redibuja, así que no pierde el foco.
- **Delegación de eventos:** un único listener `click` en `document` busca el `[data-action]` más cercano y despacha a `actions[nombre]`. Las acciones son `view`, `sport`, `filter`, `day`, `today`, `fav`, `collapse`, `open`, `close`, `tab`, `refresh` y `news-league`.
- **Ficha por tipo**, en `render.card`:
  - `soccerCard`: escudos, marcador, insignias 🟨/🟥 con el conteo y pie con goleadores y expulsiones.
  - `tennisCard`: banderas, celdas por set con el tie-break en superíndice, set actual resaltado y ✓ para el ganador.
  - `periodsCard`: marcador y mini tabla por periodos (en béisbol, con C/H/E).
- **Panel de detalle:** pestañas según el deporte. Fútbol: Resumen, Estadísticas, Alineaciones e Información. Tenis: Marcador e Información. Resto: Marcador, Estadísticas, Destacados e Información.
- **Responsive:** rejilla `auto-fill minmax(300px,1fr)`. Por debajo de 760 px pasa a una columna y el panel ocupa toda la pantalla. Se respeta `prefers-reduced-motion`.
- **Accesibilidad:** las fichas tienen `tabindex` y se abren con Intro, Esc cierra el panel, hay `aria-label` y `aria-pressed` en los favoritos y `aria-live` en el estado de conexión.
- **Seguridad:** todo dato externo pasa por `VS.util.esc()` antes de insertarse como HTML. Los enlaces externos usan `rel="noopener"`.

## 7. Persistencia

`localStorage` con el prefijo `viewsport_`:

| Clave | Contenido |
|---|---|
| `viewsport_sport` | Último deporte abierto |
| `viewsport_favs` | `uid` de los eventos favoritos (máximo 300) |
| `viewsport_collapsed` | Claves de las ligas plegadas |

La URL (`?sport=…&date=AAAA-MM-DD&demo=1`) permite compartir una vista concreta.

## 8. Fuentes de datos evaluadas

Como pidió el usuario, se buscaron *skills* con `/find-skills` (`npx skills find sports`, `live scores`). Los resultados fueron de baja adopción y no verificados: `walrusquant/sports-leader-mcp@espn-api`, `zatkniz/sporty-group@thesportsdb-api` (2 instalaciones) y `smithery.ai@sports-oracle` (2 instalaciones). No se instalaron. Sí confirmaron que la API de ESPN es la opción habitual para este tipo de app, y se integró directamente.

| Fuente | Clave | CORS | Fútbol: tarjetas y goleadores | Tenis: sets y tie-break | Elección |
|---|---|---|---|---|---|
| **ESPN site API** | No | `*` | Sí | Sí | ✅ |
| TheSportsDB | Gratuita limitada; directo de pago | Sí | Parcial | Limitado | — |
| API-Football / API-Sports | Sí (cuota) | Requiere proxy para ocultar la clave | Sí | Producto aparte | — |
| football-data.org | Sí | Restringido | Solo fútbol | No | — |

## 9. Despliegue en línea

La aplicación es estática. Basta con publicar la carpeta (excepto `tests/`):

- **GitHub Pages:** subir a un repositorio, ir a *Settings → Pages* y elegir la rama principal.
- **Netlify / Cloudflare Pages / Vercel:** arrastrar la carpeta o conectar el repositorio. No hay comando de build y el directorio de publicación es `view_sports/`.
- **Servidor propio:** cualquier servidor HTTP (nginx, Apache, IIS). Conviene servir con HTTPS.

**Evolución recomendada si crece el tráfico:** añadir un pequeño *proxy/caché* propio (una función serverless o un worker) delante de ESPN con caché de 10–15 s. Así todos los usuarios comparten una sola petición por liga, se protege contra cambios o límites de la API y el proveedor se puede cambiar sin tocar el cliente. Solo cambiaría `VS.config.apiBase`. Con un proxy también podría añadirse *Server-Sent Events* para enviar los cambios en lugar de hacer polling.

## 10. Cómo extender

| Quiero… | Dónde |
|---|---|
| Añadir una liga | `config.js`, en la lista `leagues` del deporte |
| Añadir un deporte con periodos (p. ej. voleibol o rugby) | `config.js`, con `kind: 'periods'` y `periodPrefix`. Si la API usa otro formato, se adapta en `normalize.teamEvent`. |
| Traducir una estadística | `normalize.js`, en `LABEL_ES` (o en `SOCCER_STATS` para el fútbol) |
| Cambiar de proveedor de datos | Reescribir `api.js` y `normalize.js` para que produzcan el mismo modelo (§4). La interfaz no cambia. |
| Cambiar colores | Variables CSS en `:root` de `styles.css` |
| Cambiar intervalos de refresco | `config.js`: `refreshLiveMs`, `refreshIdleMs`, `fullRefreshEvery` |

## 11. Pruebas

- `node tests/test_normalize.js`: 18 pruebas sin dependencias. Cargan los scripts en un contexto `vm` (igual que el navegador, todo bajo `VS`) y comprueban contra *fixtures* reales que:
  - los goles de las incidencias cuadran con el marcador;
  - el conteo de tarjetas es correcto;
  - las estadísticas, la cronología y las alineaciones (11 titulares) se leen bien;
  - el tenis filtra por día, lee los tie-breaks, traduce la ronda y muestra los dobles;
  - los cuartos de la NBA suman el total;
  - el béisbol tiene entradas, hits y errores;
  - el modo demo funciona en todos los deportes;
  - los filtros y favoritos funcionan.
- Prueba manual en Chrome con datos reales del 02/12/2026:
  - fútbol en directo (LaLiga, Premier League…) con detalle, estadísticas y cronología;
  - tenis (Wimbledon 10/07/2026) con tie-break 7-6 (7-0);
  - NBA con cuartos y estadísticas;
  - noticias;
  - modo demo en los 6 deportes;
  - refresco silencioso parcial y completo.

  No hubo errores en la consola.
