# Ceremonias con escenas: diseño

## Intención

Hoy las dos ceremonias del día (Gwobr y Delyn Arian, slot 6, y Premio Bythfod,
slot 12) duran unos 55 s, menos que una competencia, y en escena hay un sillón,
una trompeta y cinco bailarines. Lo que más molesta a quien pidió el cambio: el
poeta se para en el borde del escenario, desaparece y reaparece sentado. En una
ceremonia real lo buscan acompañantes jóvenes, sube las escaleras y lo llevan al
sillón; además se dice de dónde es, se lee el poema y hay homenajes (canción,
danza de las flores, regalo) con el círculo bárdico de fondo.

La referencia son tres ceremonias de 2017 del archivo amgueddfa (Sillón, Corona,
Medalla de Plata: transcripciones y capturas de YouTube). De ahí salen solo el
orden de las escenas y las proporciones; ningún nombre, frase ni verso real.

## Objetivos

- Cada ceremonia es una secuencia de escenas, en este orden:
  1. `court` — entra el círculo bárdico: semicírculo de túnicas detrás del sillón vacío.
  2. `sword` — ceremonia de la espada: tres veces "¿hay paz?" y la sala responde.
  3. `verdict` — el jurado lee el veredicto.
  4. `summon` — (existe) fanfarria, sala a oscuras, foco que recorre al público; hasta tres llamados.
  5. `escort` — el poeta se pone de pie entre el público; dos acompañantes jóvenes
     van hasta él, suben las escaleras con él y lo sientan en el sillón. Mientras
     tanto se dice de dónde es.
  6. `poem` — se leen versos del poema ganador; el poeta está sentado.
  7. `song` — canción de homenaje con el coro.
  8. `flowers` — danza de las flores: niñas con flores en ronda frente al sillón.
  9. `gift` — entrega de un regalo.
  10. aplausos (segmento `applause` existente).
- El poeta, el sillón y el círculo **persisten** entre escenas: nunca desaparecen
  y reaparecen. Tras `escort`, el poeta queda sentado hasta el final.
- La ceremonia principal dura unos 2 min (115–125 s según los llamados; ≈ el
  doble que una competencia). La Delyn Arian es más corta: sin `sword` ni
  `flowers`. Su ganador no tiene seudónimo: se lo llama **una sola vez, por su
  nombre**, con un segmento `summon` (misma fanfarria, sala a oscuras y foco), y
  después viene `escort` igual que en la principal.
- Se mantiene el `intro` de 6 s antes de `court`.

## No objetivos

- Duraciones reales (20–35 min).
- Procesión entrando por el pasillo; tercer tipo de ceremonia (Medalla).
- Cambiar competencias, el cierre o la apertura.

## Anti-objetivos (sería un fracaso aunque funcione)

- Oración del Gorsedd o minuto de silencio (prohibidos por las reglas).
- Cualquier nombre, verso o frase real del archivo; TTS.
- Que cambien nombres, ganadores o música de las competencias en las seeds actuales.
- Que el poeta vuelva a "teletransportarse".

## Restricciones

- Motor puro sobre `Segment[]`; efectos interpretados en `src/main.ts`.
- Flujo aleatorio propio: `root.split('ceremony')` para todo lo nuevo (lugar de
  origen, versos, duraciones). `root.split('summons')` sigue igual.
- No implementar los stubs del usuario (drawPlacements, shuffleKeepingFixed,
  pickFragment, nextPollDelay); siguen exactamente 10 tests TODO.
- Habla inventada (babble) con subtítulos; música solo dominio público o CC0,
  con la fuente anotada; nada descargado.
- PR contra `main`; typecheck, tests, build:pages y prueba headless con capturas.

## Enfoques considerados

- **A. Cada escena es un segmento propio (elegido por el usuario).** Nuevo
  `Segment.kind: 'scene'` con `scene: CeremonyScene`. Cada escena tiene su
  subtítulo, lower third, música y test. Una tabla por ceremonia dice qué
  escenas lleva y cuánto duran. El escenario mantiene el decorado entre escenas.
- B. Una sola escena larga con coreografía por segundos dentro de `_ceremoni`.
  Más rápido, pero subtítulos y carteles atados a segundos, difícil de probar,
  no se puede saltar a un momento. Descartado.

## Diseño (decidido)

### Motor
- `types`/`timeline.ts`: `type CeremonyScene = 'court' | 'sword' | 'verdict' | 'escort' | 'poem' | 'song' | 'flowers' | 'gift'`.
  `Segment.kind` suma `'scene'` y `scene?: CeremonyScene`. El kind `'rise'` se
  reemplaza por `escort`; el segmento `'ceremony'` de 30 s desaparece.
- `StageDirection` suma `scene?: CeremonyScene` (y `'summon'` usa la misma
  dirección `ceremoni` con `scene: 'summon'`-equivalente para que el decorado no
  se rehaga). Todas las escenas usan `actType: 'ceremoni'`.
- Tabla `CEREMONY_SCENES: Record<'bythfod' | 'delyn', CeremonyScene[]>` y
  duraciones **fijas** (sin azar; decisión de quien diseñó): court 8, sword 12, verdict 14, summon 5 por llamado, escort 14,
  poem 14, song = largo de la melodía (≈16), flowers 14, gift 6, applause 6.
- `Entrant.hometown?: string` (se exporta `PLACES` de names.ts) para el ganador de cada ceremonia, sacado de
  `PLACES` (names.ts, ficticios) con `split('ceremony')`.
- `engine.ts`: efectos por escena (música, babble, ruido de sala). `announce.ts`:
  una línea por escena (`sceneLine`).
- Versos: banco nuevo de versos inventados en castellano y galés falso
  (`src/core/verses.ts`), se eligen 3 por ceremonia con `split('ceremony')`.

### Escenario (`stage.ts`)
- `render` ya no reconstruye performers cuando cambian `scene` o `phase` dentro de
  `ceremoni` (summon y applause de la ceremonia también llevan `scene`): llama a `_ceremonyScene(scene)`, que muestra u oculta actores sobre
  un decorado fijo (sillón, círculo de 8–10 túnicas en semicírculo detrás,
  escalones al frente del escenario).
- El poeta tiene estados: oculto → de pie en el público (summon/escort inicio) →
  camina con dos acompañantes jóvenes (figuras más chicas) hasta los escalones,
  sube, llega al sillón → sentado (desde el fin de `escort` hasta el aplauso).
- `summon`: overlay oscuro sobre la sala y un foco que barre el público.
- `sword`: dos figuras con una espada sostenida a medio desenvainar al centro.
- `verdict`: el jurado en un atril al costado. `poem`: lector en el atril.
- `song`: el círculo se balancea; `flowers`: ronda de niñas con flores frente al
  sillón; `gift`: una figura entrega un objeto al poeta.

### Música (dominio público, ya en el repo)
- Fanfarria: la llamada de trompeta de `ceremoni` existente.
- `song`: un himno de `HYMNS` ya incluido (dominio público, fuente anotada allí).
- `flowers`: una melodía de danza folclórica ya incluida en `MUSIC_BY_KIND.dawns`.

### Lower thirds y subtítulos
- Una etiqueta por escena (p. ej. "Cleddyf", "Beirniadaeth", "Bardd", "Cerdd",
  "Teyrnged"); en `escort`, nombre del poeta y "De {hometown}".

### Seeds
- Se comparan 30 seeds con `main`: nombres y ganadores iguales; música de
  competencias igual; cambian solo los horarios posteriores a cada ceremonia.

## A cargo de quien construya
- Coordenadas y animaciones exactas de figuras, escalones y foco.
- Texto de cada subtítulo y del banco de versos (inventado).
- Qué himno y qué danza exactos se usan.
