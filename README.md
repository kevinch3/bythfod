# Bythfod via Eistedglobal

Simulación animada del **Programa del Día de un eisteddfod FICTICIO**
("Eisteddfod Bythfod · Porth Awel"): tres sesiones, 46 ítems, participantes,
piezas, autores y lugares todos inventados (estructura inspirada en los
programas reales de los eisteddfodau patagónicos, sin usar sus datos), jurado
con devoluciones, premios — todo escrito en vivo en la base de
[eistedglobal](../web/revamps/eistedglobal-revamp) (edición sandbox **2099**).

Tres piezas:

1. **Escenario** — la sala como una transmisión en vivo: el escenario ocupa
   toda la pantalla (escenografía y figuras en SVG, `render/stage.ts`), con un
   zócalo que nombra a quien está en escena. La demo NES original sigue en el
   commit `06c9095`; el sonido también dejó el chiptune (ver [Audio](#audio)).
2. **Jury cam** — recuadro del beirniad en su mesa, arriba a la derecha; se
   agranda durante la devolución y el anuncio de premios. Como en los
   eisteddfodau reales, el veredicto llega tarde: el jurado resuelve mientras
   se presentan entre una y tres competencias más, y lo lee en un intervalo
   (`verdictDelay` en `core/timeline.ts`). Entre acto y acto también se leen
   los resultados de competencias fuera de escena (tejido, cocina, arquería);
   los decide la sim y no viajan a la API. La jornada abre con
   el himno argentino y un homenaje a quien preside, y cierra con los premios
   del día y el himno galés. En las competencias de pieza libre en galés y de
   coro se cantan canciones tradicionales (`songs` en `core/program.ts`).
   La segunda y la tercera sesión empiezan con un himno que canta toda la sala
   (`render/hymns.ts`). Las dos ceremonias son una serie de escenas
   (`CEREMONY_SCENES` en `core/timeline.ts`): entra el círculo bárdico, la
   ceremonia de la espada (solo la principal), el veredicto, el llamado con la
   sala a oscuras, dos acompañantes que van a buscar a quien ganó y lo suben al
   sillón mientras se dice de dónde es, la lectura del poema, un himno de
   homenaje, la danza de las flores (solo la principal) y un regalo. El sillón,
   el círculo y el poeta quedan en escena toda la ceremonia. En la principal se
   llama a quien ganó por su seudónimo, hasta tres veces; en la del Arpa, una vez
   por su nombre. El orden sale de ceremonias reales del archivo amgueddfa; los
   lugares (`PLACES` en `core/names.ts`) y los versos (`core/verses.ts`) son
   inventados, y no hay oración ni minuto de silencio. El jurado a
   veces declara desierto el primer premio o comparte un premio entre dos
   (`settlePlacements` en `core/roster.ts`). La devolución
   le deja un consejo a cada participante, haya ganado o no. Una vez por día alguien no se presenta, falla un
   micrófono y alguien que viene tarde pasa al final (`drawMishaps` en
   `core/roster.ts`). Cuatro competencias individuales tienen preliminar: se
   anuncia cuántas personas se presentaron y quiénes llegan al escenario.
3. **Resultados** — la barra inferior muestra qué sigue y el último resultado;
   PROGRAMA abre el orden del día y los ganadores *confirmados por la base de
   datos* (el POST del premio viaja a SQLite y vuelve por polling ≤3 s).

## Correr

```bash
# 1. API eistedglobal (puerto 3000) — una sola vez: npm run seed
cd ../web/revamps/eistedglobal-revamp/api && npm run seed && npm run dev

# 2. La sim (puerto 8123)
cd bythfod && npm run serve                     # npx http-server -p 8123 -c-1

# 3. Abrir http://localhost:8123
#    → seed + credenciales del seed de eistedglobal → CONECTAR Y PREPARAR
#    → o COMENZAR (sin conexión) para correr sin API
```

El Angular admin (puerto 4200) puede correr en paralelo para **ver las tablas**
(login con las credenciales del seed → Competitions/Registrations/Works, año 2099):

```bash
cd ../web/revamps/eistedglobal-revamp/app && npx ng serve
```

Cambios hechos en eistedglobal (ambos solo-dev): `api/.env` permite ambos
orígenes (`CORS_ORIGIN=http://localhost:4200,http://localhost:8123`, con
`app.ts` aceptando lista separada por comas) y `app/src/environments/environment.ts`
ahora apunta al API local (`http://localhost:3000/api`) en vez del productivo —
revertir esa línea si querés que `ng serve` vuelva a pegarle al servidor real.

Controles: `Espacio` o PAUSA/SEGUIR · velocidad ×0.5–×4 · PROGRAMA abre el
listado (click en un ítem = saltar a él) · SONIDO on/off.

## Sin backend: el mock

`bythfod` incluye una implementación de la API de eistedglobal — mismo esquema
(`contract/schema.sql`, vendorizado byte a byte), mismo contrato, mismas rarezas.
No hace falta levantar la API real ni tener credenciales:

```bash
npm run mock                                  # esquema vacío en :3000
npm run mock -- --seed demo                   # un festival navegable
npm run mock -- --seed bythfod --plan-seed 42 # poblado POR LA SIM, sobre HTTP real
npm run mock -- --jwt-expires 5               # tokens cortos, para probar el re-login
```

El admin de Angular corre contra él sin cambiar nada (`environment.ts` ya apunta
a `localhost:3000`). El último modo es el interesante: levanta el mock y corre
`prepareSandbox` contra él con el `ApiClient` de siempre — el poblador y el
emulador son el mismo código, apuntado por URL.

## Herramientas headless

```bash
node --test                      # suite completa, incluye el contrato contra el mock
EISTED_USER=… EISTED_PASS=… node tools/e2e.mjs --seed 42   # login→reset→premiar
EISTED_USER=… EISTED_PASS=… node tools/verify.mjs          # tabla del sandbox
```

Correr `e2e` dos veces prueba la idempotencia del reset: la edición 2099 se
reutiliza (no hay DELETE de ediciones), las competencias `BY2099NN` se
actualizan por PUT (una competencia con inscripciones nunca puede borrarse:
FK + soft-drop), los works se borran y las inscripciones se dan de baja.
**Residuo esperado**: inscripciones dropped y participantes `SIM-*` inactivos se
acumulan invisibles para la UI — aceptable para un año sandbox.

## Arquitectura

```
js/core     rng · names · program (los 46 ítems ficticios) · roster (sorteo)
            timeline (ítem → segmentos) · engine (máquina de fases pura,
            emite efectos-datos) · feedback (frases del jurado, seam para LLM)
js/api      client (fetch tipado, re-login en 401, cola serializada)
            sandbox (categorías→edición→reset→publicar→premiar)
            poller (ventana rodante de works → tablero)
js/render   synth+music+stage (vendorizados de bythfod) · jury · board · hud
```

El engine es puro (`step(state, dt) → effects[]`): main.js interpreta los
efectos (piezas del sintetizador, POST de premios, líneas del jurado). La API
es la autoridad sobre resultados; el engine, sobre el tiempo.

## Audio

Sin chiptune y sin archivos de audio en el repo: todo llega por streaming o lo
pone el navegador.

- **Instrumentos** — [`smplr`](https://github.com/danigb/smplr) (fijado en
  `1.3.0`, cargado con `import()` desde unpkg) reproduce muestras General MIDI:
  `trumpet`, `choir_aahs`, `voice_oohs`, `violin`,
  `acoustic_guitar_nylon` y `applause`, ~3 MB cada una.
  Se decodifica solo una nota de cada tres, y solo del registro que se usa
  (`samplesFor`): completas ocupaban unos 500 MB y los teléfonos cerraban la
  página. Las piezas
  de `render/music.ts` conservan las notas originales (`[nota, tiempos]`) y
  solo eligen instrumento y velocidad (0–127).
- **Folklore argentino** — la "Chacarera del puerto" y la zamba "Ciudad de sal"
  son piezas originales de este proyecto (`render/folklore.ts`), con un bombo
  sintetizado.
- **Voces** — habla inventada, generada en el momento. `core/babble.ts` saca
  las sílabas del texto y `render/voice.ts` las hace sonar (un zumbido con las
  resonancias de cada vocal, y ruido para las consonantes). Presentadores,
  jurado y recitadores tienen timbres distintos.
- **Subtítulos** — lo que se dice, en su idioma, salen del mismo cálculo que la
  voz. El botón CC los apaga. Las líneas del jurado ya van en su recuadro.
- **Aplausos** — la muestra GM `applause`, en tomas superpuestas (dura ~3 s);
  mientras no llega, o sin internet, ruido blanco filtrado generado en el momento.

El primer click crea el `AudioContext` y espera al primer instrumento (hasta
8 s); los demás se suman cuando terminan de bajar, y una pieza cuyo instrumento
todavía no llegó simplemente no suena. Sin internet la función corre igual, con
voces y aplausos generados pero sin música. A velocidad mayor que ×1 los
presentadores y el jurado callan y quedan los subtítulos.

## TODO(vos) — contribuciones de aprendizaje

Cuatro funciones cortas quedan como stubs con contrato documentado y **tests en
rojo ya escritos** (`node --test` los lista como `# TODO`). Mientras tanto corren
fallbacks provisorios (orden impreso, gana el primero):

1. `drawPlacements` — js/core/roster.js — quién gana y cuándo queda desierto
2. `shuffleKeepingFixed` — js/core/roster.js — barajar sin mover las ceremonias
3. `pickFragment` — js/core/feedback.js — anti-repetición de frases del jurado
4. `nextPollDelay` — js/api/poller.js — backoff del polling (opcional)

Implementá una, corré `node --test`, y el fallback se retira solo.
