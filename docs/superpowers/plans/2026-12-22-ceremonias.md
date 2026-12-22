# Ceremonias con escenas: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Las dos ceremonias del día se vuelven una serie de escenas (círculo, espada, veredicto, llamado, acompañantes, poema, canción, flores, regalo) con el decorado y el poeta persistentes entre escenas.

**Architecture:** Nuevo `Segment.kind: 'scene'` con `scene: CeremonyScene`, generado por `timeline.ts` desde una tabla por ceremonia. `engine.ts` traduce cada escena a efectos; `main.ts` los interpreta (subtítulos, lower thirds). `stage.ts` mantiene un decorado fijo de ceremonia y cambia solo los actores por escena.

**Tech Stack:** TypeScript sin framework, tests con `node --test` (type-stripping), Web Audio/smplr ya existentes.

**Spec:** `docs/superpowers/specs/2026-12-22-ceremonias-design.md`

## Global Constraints

- Flujo aleatorio nuevo: `root.split('ceremony')`; `root.split('summons')` no cambia.
- No implementar drawPlacements, shuffleKeepingFixed, pickFragment, nextPollDelay; exactamente 10 tests TODO.
- Habla inventada con subtítulos, nunca TTS. Sin oración ni minuto de silencio.
- Nada real del archivo amgueddfa: lugares de `PLACES` (ficticios), versos inventados.
- Música solo la ya incluida (dominio público, fuente anotada en `hymns.ts`/`music.ts`).
- Duraciones fijas (s): intro 6, court 8, sword 12, verdict 14, summon 5 por llamado, escort 14, poem 14, song 16, flowers 14, gift 6, applause 6.
- Escenas: bythfod = court, sword, verdict, summon×(1–3), escort, poem, song, flowers, gift; delyn = court, verdict, summon×1, escort, poem, song, gift.
- PR contra `main`; antes de mergear: `npm run typecheck`, `npm test`, `npm run build:pages` limpios y prueba headless con capturas.
- Commits terminan con `Claude-Session: https://claude.ai/code/session_013nABEn2w4VZrjddkYm2LP4`.

## Review Focus

- Saltar a una ceremonia desde el programa a mitad de escena (p. ej. directo a `poem`): el poeta debe aparecer ya sentado, no oculto.
- Pausar y cambiar de velocidad durante `escort`: la caminata depende de `actT`, no de frames.
- Seed donde el primer premio de otra competencia queda desierto: el cierre y el tablero no deben mezclar la ceremonia.
- Ganador de la Delyn sin seudónimo: el llamado usa su nombre, nunca `«undefined»`.
- Modo conectado (sandbox): el resultado de la ceremonia se registra una sola vez (efecto `award` en `escort`, no en dos escenas).

---

### Task 1: Lugar de origen y versos

**Files:**
- Modify: `src/core/names.ts` (exportar `PLACES`)
- Create: `src/core/verses.ts`
- Modify: `src/core/types.ts` (`Entrant.hometown?: string`, `ItemPlan.verses?: string[]`)
- Modify: `src/core/roster.ts` (nueva `dressCeremonies`, llamada en el armado del día)
- Test: `test/roster.test.js`

**Interfaces:**
- Produces: `export const PLACES: string[]`; `export const VERSES: string[]` (≥ 12 versos inventados, castellano); `export function dressCeremonies(items: ItemPlan[], rng: Rng): void` — para cada ítem `kind === 'ceremony'` pone `entrants[0].hometown` (de `PLACES`) e `item.verses` (3 versos distintos de `VERSES`), usando `rng.split(`item${ordinal}`)`.

- [ ] **Step 1: Tests que fallan** en `test/roster.test.js`:
  - `'each ceremony winner has a fictional hometown and three verses'`: para seeds 1..20, cada ítem ceremonia tiene `entrants[0].hometown` en `PLACES` e `item.verses.length === 3` con versos distintos, todos en `VERSES`.
  - `'dressing the ceremonies changes no names or winners'`: para seeds 1..30, `(ordinal, displayName[], placements)` de todos los ítems es igual a la fixture `test/fixtures/day-names.json`, generada desde `main` (antes de tocar código) en este mismo paso.
- [ ] **Step 2:** `npm test` → FAIL (`dressCeremonies` / `hometown` no existen).
- [ ] **Step 3:** Implementar; en `roster.ts` llamar `dressCeremonies(allItems, root.split('ceremony'))` después de `drawMishaps`.
- [ ] **Step 4:** `npm test` → PASS, 10 TODO.
- [ ] **Step 5:** Commit `feat: ceremony winners get a hometown and verses`.

### Task 2: Escenas en el timeline

**Files:**
- Modify: `src/core/timeline.ts`
- Test: `test/timeline.test.js` (reemplaza los tests de `'ceremony items expand to intro, ceremony, applause'` y `'the main ceremony calls its hidden winner…'`)

**Interfaces:**
- Consumes: `ItemPlan.program.ceremony: 'bythfod' | 'delyn'`, `HYMNS` keys.
- Produces:
  - `export type CeremonyScene = 'court' | 'sword' | 'verdict' | 'escort' | 'poem' | 'song' | 'flowers' | 'gift'`
  - `export const CEREMONY_SCENES: Record<string, CeremonyScene[]>` (sin `summon`: el llamado se inserta entre `verdict` y `escort`)
  - `export const SCENE_DUR: Record<CeremonyScene, number>`
  - `Segment.kind` suma `'scene'`, quita `'rise'` y `'ceremony'`; `Segment.scene?: CeremonyScene`; `StageDirection.scene?: CeremonyScene | 'summon' | 'applause'`.
  - Todas las direcciones de escenario de una ceremonia (incluidos `summon` y su `applause`) tienen `actType: 'ceremoni'` y `scene` puesto.
  - Música: `court` → `'ceremoni'`; `song` → una clave de `HYMNS` elegida con `root.split('ceremony').split(`song${ordinal}`)`; `flowers` → `'delynnewydd'`.
  - Delyn: un solo `summon` con `call: 1` aunque no haya seudónimo.

- [ ] **Step 1: Tests que fallan:**
  - `'the main ceremony runs its scenes in order'`: para seeds 1..20, los kinds/escenas del ítem bythfod son `intro, court, sword, verdict, summon×c, escort, poem, song, flowers, gift, applause` con `1 ≤ c ≤ 3`, y la suma de `dur` es `110 + 5c`.
  - `'the harp ceremony is shorter, with one call by name'`: ítem delyn = `intro, court, verdict, summon, escort, poem, song, gift, applause`, suma 89, un solo summon.
  - `'a ceremony keeps one set on stage'`: todos los segmentos de un ítem ceremonia salvo `intro` tienen `stage.actType === 'ceremoni'` y `stage.scene` definido.
  - `'competitions keep their music and order'`: para seeds 1..30, la lista `(itemOrdinal, kind, entrantIdx, music)` de segmentos `perform` es idéntica a la de antes del cambio (guardar una fixture JSON generada desde `main` en `test/fixtures/perform-music.json` en este mismo paso).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar en `buildTimeline` la rama `kind === 'ceremony'` desde `CEREMONY_SCENES[item.program.ceremony]`.
- [ ] **Step 4:** `npm test` → PASS (los tests de engine/main que usen `'rise'`/`'ceremony'` se arreglan en Task 3; si `typecheck` falla por eso, se resuelve allí).
- [ ] **Step 5:** Commit `feat: ceremonies become a run of scenes`.

### Task 3: Efectos del motor y líneas

**Files:**
- Modify: `src/core/engine.ts`, `src/core/announce.ts`
- Test: `test/engine.test.js`, `test/announce.test.js`

**Interfaces:**
- Consumes: Task 1 (`hometown`, `verses`), Task 2 (`'scene'`, `CeremonyScene`).
- Produces:
  - `Effect` suma `{ type: 'scene'; scene: CeremonyScene; itemOrdinal: number }`.
  - `enterSegment` para `'scene'`: `[s.music ? music : silence, { type:'scene', … }]`, y en `escort` además `{type:'noise'}` y `{type:'award', itemOrdinal}` (único lugar donde una ceremonia emite `award`).
  - `stageState` para `'scene'`: `actType/n/spotMode` del stage, `phase: 'performing'`, `overlay: 0`, `actT: st.timer`, y nuevo campo `scene` en `StageView` (también para `summon` y `applause` cuando el stage trae `scene`). En `summon` de ceremonia `overlay: 0.45` (sala a oscuras).
  - `juryState` para `'scene'`: `listening`.
  - `export function sceneLine(scene: CeremonyScene, item: ItemPlan): Announcement | null` en `announce.ts`: `sword` → pregunta "¿Hay paz?" tres veces con respuesta "Heddwch" (texto fijo inventado); `verdict` → línea del jurado sin nombrar al ganador; `escort` → nombre y `De ${hometown}`; `poem` → los 3 `item.verses` unidos; `gift` → entrega; `court`, `song`, `flowers` → `null`. Idioma: el del programa.
  - `summonLine(nameOrPseudonym: string, call: number, byName = false)`: con `byName`, texto `Pedimos a ${name} que se acerque al escenario.`.

- [ ] **Step 1: Tests que fallan:**
  - engine: `'a ceremony records its result once, when the poet is fetched'` — recorriendo el timeline de seed 42 con `step`, los efectos `award` del ítem bythfod son exactamente 1 y llegan al entrar en `escort`.
  - engine: `'the hall goes dark while the poet is called'` — `stageState` durante un `summon` de ceremonia tiene `overlay` 0.45 y `scene: 'summon'`.
  - announce: `'scene lines never name a real place and read the chosen verses'` — `sceneLine('escort', item).text` contiene `item.entrants[0].hometown`; `sceneLine('poem', item).text` contiene los 3 versos; `sceneLine('song', item) === null`; ninguna línea contiene "silencio" ni "oración"/"gweddi".
  - announce: `'the harp winner is called by name'` — `summonLine('Ana Rees', 1, true).text` contiene `Ana Rees` y no `«`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar; quitar las ramas `'rise'` y `'ceremony'`.
- [ ] **Step 4:** `npm run typecheck && npm test` → limpio salvo `main.ts`/`stage.ts` (Task 4–5).
- [ ] **Step 5:** Commit `feat: the engine speaks each ceremony scene`.

### Task 4: main.ts — subtítulos y lower thirds

**Files:**
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: Effect `'scene'`, `sceneLine`, `summonLine(…, byName)`, `StageView.scene`.
- Produces: en `interpret`, `case 'scene'` → `hostSays(sceneLine(...))` si no es null; `case 'summon'` usa `byName` cuando el ganador no tiene seudónimo. Lower third por escena: `court` "Gorsedd" / nombre de la ceremonia; `sword` "Cleddyf" / "¿Hay paz?"; `verdict` "Beirniadaeth" / jurado; `summon` igual que hoy (o nombre en la Delyn); `escort` "Bardd" / nombre / `De ${hometown}`; `poem` "Cerdd" / primer verso; `song` "Teyrnged" / título del himno; `flowers` "Dawns y Blodau"; `gift` "Rhodd". Quitar referencias a `'rise'`/`'ceremony'` (incluida la lista de `show` y las etiquetas de la línea 326).

- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** `npm run typecheck` → limpio (salvo `stage.ts` si aún no compila).
- [ ] **Step 3:** Commit `feat: captions and lower thirds for each scene`.

### Task 5: Escenario persistente

**Files:**
- Modify: `src/render/stage.ts` (y `css` si hace falta una clase para figuras chicas o el foco que barre)

**Interfaces:**
- Consumes: `StageState.scene`, `actT`, `phase`.
- Produces:
  - `render`: si `actType === 'ceremoni'` y ya estaba armado, un cambio de `scene` o `phase` llama `_ceremonyScene(scene)` en vez de `_buildPerfs`.
  - `_ceremonySet()`: sillón al centro (`throne` en x=128), círculo de 9 túnicas en semicírculo detrás, atril a la derecha, escalones al frente centro-derecha. Se construye una vez.
  - `_ceremonyScene(scene)`: muestra/oculta actores por escena. Estado del poeta derivado **solo de la escena actual** (para soportar saltos): antes de `escort` oculto (en `summon`, de pie en el público solo en el último llamado); en `escort` camina con dos acompañantes chicos desde el público (y≈187) a los escalones y al sillón según `actT / SCENE_DUR.escort`; desde `poem` hasta `applause`, sentado.
  - `summon`: foco que recorre la fila de público (anim por `actT`).
  - `sword`: dos figuras con espada al centro; `verdict`/`poem`: figura en el atril; `song`: el círculo se balancea; `flowers`: 6 niñas en ronda frente al sillón; `gift`: una figura frente al poeta con un objeto.
  - Se elimina `_poetRises` y la coreografía vieja de `_ceremoni`.

- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** `npm run typecheck && npm test && npm run build:pages` → limpio, 10 TODO.
- [ ] **Step 3:** Prueba headless (`/tmp/claude-1000/s/585438465886/scratchpad/drive.mjs` con un script nuevo): capturas de cada escena del Premio Bythfod y de la Delyn, más un salto directo a `poem`; sin errores de consola. Revisar que el poeta nunca desaparece.
- [ ] **Step 4:** Commit `feat: a stage set that stays for the whole ceremony`.

### Task 6: Verificación, README y publicación

**Files:**
- Modify: `README.md` (sección de ceremonias: escenas y decisiones)
- Include: `docs/superpowers/specs/…`, `docs/superpowers/plans/…`

- [ ] **Step 1:** Comparar 30 seeds con `main` (script `stable.mjs` del scratchpad): nombres, ganadores y música de competencias sin cambios; reportar cuánto se corren los horarios.
- [ ] **Step 2:** README actualizado; commit `docs: ceremonies in scenes`.
- [ ] **Step 3:** Push, PR contra `main` (cuerpo termina con `https://claude.ai/code/session_013nABEn2w4VZrjddkYm2LP4`), esperar CI, mergear, confirmar el deploy de Pages y abrir el sitio publicado sin errores.
