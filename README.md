# ViewSport: resultados deportivos en vivo

ViewSport muestra en **fichas** los eventos deportivos del día y sus datos en línea: marcador, estado y minuto, incidencias e información del evento. Los datos vienen de la API pública de ESPN y se actualizan solos.

| Deporte | Qué muestra la ficha | Qué muestra el detalle |
|---|---|---|
| **Fútbol** | Marcador, minuto, tarjetas amarillas y rojas por equipo, goleadores (con penalti o gol en propia puerta) y expulsiones | Cronología (goles, tarjetas, cambios), estadísticas (posesión, tiros, córners, faltas, tarjetas…), alineaciones con formación, estadio, asistencia, árbitros, TV y forma reciente |
| **Tenis** | Juegos de cada set, puntos del **tie-break** en superíndice, set en juego resaltado, sets ganados, cabeza de serie, ronda y pista | Tabla de sets, lista de tie-breaks y resultado final |
| **Baloncesto** (NBA, WNBA, NCAA) | Marcador y tabla por cuartos | Cuartos, estadísticas por equipo y jugadores destacados |
| **Béisbol** (MLB) | Carreras por entrada, más C/H/E | Entradas, estadísticas y destacados |
| **Hockey** (NHL) | Marcador por periodos | Periodos, estadísticas y destacados |
| **Fútbol americano** (NFL, NCAA) | Marcador por cuartos | Cuartos, estadísticas y destacados |

El diseño sigue la interfaz de referencia `Interface.jpg`: tema oscuro, pestañas **Resultados / Noticias**, pestañas por deporte, filtros, selector de fecha, ligas agrupadas y etiqueta **LIVE**.

## Cómo abrirla

Requiere conexión a internet para ver datos reales. No hay que instalar nada ni compilar.

- **Opción 1: doble clic en `index.html`.** Funciona con `file://`, porque la API permite CORS desde cualquier origen.
- **Opción 2: con un servidor local** (recomendada):
  ```
  cd view_sports
  npx http-server -p 8080        # o:  py -m http.server 8080
  ```
  Después abra http://localhost:8080.
- **Publicarla en línea:** como es un sitio estático, basta con subir la carpeta (sin `tests/`) a GitHub Pages, Netlify, Vercel, Cloudflare Pages o cualquier hosting. Ver `docs/ARQUITECTURA.md` §9.

## Uso

| Acción | Cómo |
|---|---|
| Cambiar de deporte | Pestañas Fútbol, Baloncesto, Tenis… |
| Filtrar | Chips **Todos / En directo / Finalizados / Programados / ★ Favoritos**. Cada uno muestra cuántos eventos tiene. |
| Cambiar de día | Flechas ‹ ›, clic en la fecha para abrir el calendario, o botón **Hoy** |
| Buscar | Escriba un equipo o jugador en la caja de búsqueda; no distingue tildes |
| Ver el detalle | Clic (o Intro) sobre una ficha. Se cierra con ✕, con Esc o con un clic fuera del panel. |
| Favoritos | ☆ en la ficha o en el detalle. Se guardan en el navegador. |
| Plegar una liga | Clic en la cabecera de la liga. El estado se recuerda. |
| Actualizar ya | Botón ⟳ arriba a la derecha |
| Noticias | Pestaña **Noticias** y luego la liga (las noticias de ESPN vienen en inglés) |

### Actualización en vivo

- Si hay eventos **en directo**, los datos se refrescan cada **30 s**. Si no, cada 2 min. Para fechas pasadas o futuras sin directos, cada 10 min.
- Cuando cambia un marcador o hay una expulsión, la ficha **parpadea**.
- El título de la pestaña muestra el número de partidos en directo, por ejemplo `(5) ViewSport · Fútbol`.
- Si el panel de detalle está abierto y el partido sigue en juego, el detalle también se refresca.
- Si la pestaña está oculta, la app no hace peticiones. Al volver a ella, se actualiza.
- El indicador superior muestra el estado: 🟢 **En línea · hace X s**, 🟡 **Datos de demostración**, 🔴 **Sin conexión**.

### Modo demostración

Si la API no responde (sin internet, bloqueo de red), la app muestra automáticamente datos **ficticios** para que la interfaz siga siendo usable. También se puede forzar con `index.html?demo=1`. En ese modo, los partidos «en directo» avanzan con el reloj.

### Enlaces directos

La URL guarda el deporte y la fecha. Por ejemplo, `index.html?sport=tennis&date=2026-07-10` abre el tenis del 10 de julio de 2026 (Wimbledon).

## Configurar ligas

Edite `js/config.js`. Cada deporte tiene una lista `leagues` con la ruta de ESPN (`deporte/liga`), un nombre y un país:

```js
{ path: 'soccer/per.1', name: 'Liga 1', country: 'Perú' }
```

Algunas rutas útiles: `soccer/esp.2`, `soccer/ecu.1`, `soccer/uru.1`, `soccer/uefa.europa.conf`, `soccer/conmebol.america`, `basketball/fiba`.

## Pruebas

```
cd view_sports
node tests/test_normalize.js
```

Son 18 pruebas de la normalización con respuestas reales de la API guardadas en `tests/fixtures/`: fútbol, resumen de fútbol, tenis con tie-break y dobles, NBA y MLB. También cubren el modo demostración y los filtros y favoritos.

## Limitaciones

- La API de ESPN es **pública pero no oficial**: no requiere clave, pero puede cambiar sin aviso. Todo el acceso a ella está aislado en `js/api.js` y `js/normalize.js`.
- En el tenis no hay marcador punto a punto (15-30-40) en vivo: se ven los juegos por set y los puntos de los tie-breaks.
- Las noticias y algunas notas vienen en inglés, tal como las publica la fuente.
- Las horas se muestran en la zona horaria del navegador.

Documentación técnica: [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md).
