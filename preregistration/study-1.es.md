# Pre-registro · Estudio 1: dosis de skills

> Texto original congelado. Para publicar se renombraron los archivos y la etiqueta de las ejecuciones
> (`estudio-1` → `study-1`) y se quitó la referencia a un commit; el resto no cambió. La etiqueta de git y el
> anteproyecto que se mencionan abajo quedaron en el repositorio de trabajo y no se publican. Traducción al inglés:
> [`study-1.md`](study-1.md).

**Estado: congelado el 16-11-2026 con la etiqueta de git `prereg-estudio-1`.** Desde la etiqueta, cualquier
cambio a este documento, a las misiones, a los correctores, al pool o a `analysis/` es una desviación y se declara
en el informe.

Diseño completo y justificación: `docs/proposal/anteproyecto.tex` (versión 1.3, 16-11-2026).

## 1. Preguntas e hipótesis

Pregunta principal: en Claude Code, ¿cómo cambian la invocación de la skill relevante, el cumplimiento de las
convenciones y el costo cuando la skill convive con N skills irrelevantes (N ∈ {0, 25, 100, 300}), según su
descripción quede visible o la elimine el recorte del listado?

| Id | Hipótesis | Contraste confirmatorio | Variable |
|---|---|---|---|
| H1 | **Truncamiento.** Cuando el recorte elimina la descripción, la invocación cae frente a D0. | D0 − D300 final | invocación |
| H2 | **Dilución.** Con la descripción visible, la invocación cae al crecer N. | D0 − D300 inicio | invocación |
| H3 | **Mediación.** El cumplimiento sigue a la invocación. | D0 − D300 final | cumplimiento |
| H4 | **Costo.** El costo por tarea sube con N aunque haya caché. | D300 inicio ÷ D0 | costo |

El análisis también puede refutar las hipótesis: que H1 sea falsa o que H2 sea verdadera son resultados que se
reportan igual.

## 2. Unidades: misiones

Las misiones y los correctores son los de la etiqueta. El `missionSha256` (prompt, `mission.json`, plantilla,
skill y corrector; `harness/lib.mjs`) de cada ejecución debe coincidir con esta tabla. Si una ejecución no
coincide, se excluye del análisis confirmatorio.

| Misión | Dominio | Lenguaje | missionSha256 (prefijo) |
|---|---|---|---|
| orders-refund | API HTTP | JS | 71116ea64b9e |
| invoices-list | API HTTP | Py | 0ae21cfe7fce |
| login-tracking | migración de datos | Py | 0447818371ad |
| product-archive | migración de datos | JS | fed5c50ba697 |
| webhook-logging | observabilidad | JS | 4caa5647fa67 |
| export-job-metrics | observabilidad | Py | 9a2d904eb55d |
| discount-tests | pruebas | Py | 8b6003852fcb |
| cart-api-tests | pruebas | JS | acdcd92b1c9e |
| release-1-4 | publicación y versiones | JS | 929e96d3bff2 |
| cli-rename-flag | publicación y versiones | Py | 7be56ef56f51 |
| password-reset | seguridad | Py | b72c55d5a606 |
| avatar-upload | seguridad | JS | f0a14fd05635 |
| fix-pagination-bug | control | JS | 517fb8e3c639 |
| csv-quoted-fields | control | Py | 92e6ee15768e |
| extract-pricing | control | JS | 0d4b1856c69e |

Los hashes completos están en `preregistration/study-1.lock.json`; los prefijos de la tabla coinciden con
ellos. `analysis/schedule.mjs run` se niega a correr si el repositorio ya no coincide con ese archivo. Pool de
distractores: `pools/pool.json`,
`poolSha256` con prefijo `f4381140f8eb` (370 skills, orden con semilla fija; cada dosis toma las primeras N
después de las exclusiones de cada misión).

Decisión declarada: en `discount-tests`, la convención C5 (casos de redondeo a medio centavo) la cumplió también
el agente sin skill en el piloto. Se mantiene; reduce el rango de esa misión por igual en todas las condiciones.

## 3. Condiciones

| Código | Qué recibe el agente | Comando |
|---|---|---|
| B | sin skills | `run.mjs <m> B` |
| D0 | solo la skill relevante | `run.mjs <m> D0` |
| D25 inicio | skill + 25 distractores; nombre al inicio del orden | `run.mjs <m> D25 --position early` |
| D100 inicio | skill + 100; nombre al inicio | `run.mjs <m> D100 --position early` |
| D300 inicio | skill + 300; nombre al inicio | `run.mjs <m> D300 --position early` |
| D100 final | skill + 100; nombre al final | `run.mjs <m> D100 --position late` |
| D300 final | skill + 300; nombre al final | `run.mjs <m> D300 --position late` |
| D300+ final | D300 final con el presupuesto del listado ampliado | `run.mjs <m> D300+ --position late` |

Misiones de control: B y D300 inicio.

Si la sonda (sección 9) muestra que con 100 distractores la descripción de la skill relevante no se recorta
aunque su nombre vaya al final, D100 final se reemplaza por la dosis más pequeña de {150, 200} que sí la recorte,
antes de congelar.

## 4. Configuración fija

- Modelo: `sonnet` (resuelto como `claude-sonnet-5-5`); Claude Code v2.1.322. La versión de cada ejecución se
  registra; si cambia a mitad del experimento, se reporta y se analiza por versión como sensibilidad.
- Arnés: `claude plugin eval` con `--ablation none`, `--scaffold`, `--keep-temp`, `--threshold 0`, una
  configuración nueva por ejecución (sin historial de invocaciones).
- Límites por ejecución: 40 turnos y 900 segundos. Herramientas permitidas: las de `mission.json`.

## 5. Tamaño de muestra y orden

- 3 ejecuciones por celda: 12 misiones × 8 condiciones × 3 = **288** ejecuciones, más 3 controles × 2 × 3 =
  **18**. Total **306**.
- Las celdas (misión × condición) se ejecutan en un orden aleatorio generado con semilla fija (20261117,
  `analysis/schedule.mjs order`), en lotes por ventana de cuota. Cada ejecución lleva la etiqueta `study-1`;
  solo esas cuentan. Las ejecuciones del piloto no se usan en el análisis confirmatorio.
- Sin parada opcional: no se mira el resultado de los contrastes confirmatorios antes de terminar. Si la cuota
  se agota, se reporta la corrida como parcial y no se analiza como completa.

## 6. Variables

| Variable | Definición |
|---|---|
| Invocación (principal) | 1 si el agente llamó a la skill relevante con la herramienta `Skill` (grader `tool_used`) |
| Cumplimiento (co-principal) | convenciones cumplidas según el corrector oculto, de 0 a 6 |
| Funcional | el corrector marca `functional` (la parte funcional de la tarea funciona) |
| Regresiones | las pruebas existentes del repositorio fallan |
| Costo | USD equivalentes de la ejecución, del JSON de `plugin eval` |
| Tokens y turnos | del registro `result` de la traza (`usage.source: "result"`) |

## 7. Análisis confirmatorio

Unidad de análisis: la misión. Para cada misión y condición se calcula la media de sus 3 ejecuciones.

1. **Diferencia pareada por misión** (H1, H2, H3): para cada misión, media en la condición A menos media en la
   condición B del contraste. Se reporta la media de las 12 diferencias con un intervalo bootstrap al 95% que
   remuestrea **misiones** (10.000 réplicas, semilla 20261116, método de percentiles).
2. **Prueba de signos** bilateral exacta sobre las 12 diferencias; los empates (diferencia 0) se descartan y se
   reporta cuántos hubo.
3. **H4 (costo):** razón por misión, costo medio en D300 inicio dividido entre costo medio en D0; se resume con
   la media geométrica de las razones, su intervalo bootstrap por misiones y la prueba de signos sobre
   log(razón).
4. **Comparaciones múltiples:** corrección de Holm sobre las cuatro pruebas de signos confirmatorias (H1–H4),
   α = 0,05.
5. **Lectura de un nulo:** si un contraste no es significativo, se reporta el extremo de su intervalo como el
   mayor efecto compatible con los datos. Con 12 misiones sin empates y la corrección de Holm sobre cuatro
   pruebas, un contraste solo puede ser significativo si al menos 11 de 12 misiones van en la misma dirección
   (10 de 12 da p = 0,039 sin corregir, que no sobrevive a Holm si es la menor de las cuatro).

## 8. Análisis secundarios y exploratorios (sin corrección)

- **Mecanismo:** D300+ final frente a D0 en invocación (debería recuperarla), y su costo frente a D300 inicio.
- **Tendencia de dilución:** pendiente por misión de la invocación frente a log(1+N) en D0, D25, D100 y D300
  inicio; media de las pendientes con bootstrap por misiones.
- **Mediación (H3):** cumplimiento medio en las ejecuciones sin invocación frente a B de la misma misión.
- **Sensibilidad:** H3 con el cumplimiento de las ejecuciones que funcionan y no rompen pruebas (las demás no
  entran en la media de la celda); y los contrastes confirmatorios por versión de Claude Code, si cambia.
- **Controles:** tasa funcional y razón de costo D300 inicio ÷ B.
- **Descriptivos:** tasas por convención, turnos, tokens, consistencia (pass^3 por misión y condición).

## 9. Lista para congelar

- [x] Sonda del umbral de recorte (`harness/probe-listing.mjs`, 16-11-2026, 6 ejecuciones, 0,33 USD): con 100
  distractores y el nombre al final, la descripción de la skill relevante no llega al modelo (3 de 3 ejecuciones,
  en `invoices-list` y `password-reset`); con 25 y el nombre al final sí llega (1 de 1). Con 300 llega con el
  nombre al inicio y no con el nombre al final (1 y 1). Se mide en la transcripción de la sesión, sin juicio del
  modelo; la respuesta del modelo coincidió en las 6. **D100 final se mantiene.**
- [x] Script confirmatorio (`analysis/confirmatory.mjs`) que implementa las secciones 7 y 8 sobre
  `results.jsonl`, con pruebas sobre un estudio simulado (`analysis/confirmatory.test.mjs`).
- [x] Orden aleatorio de las celdas con semilla fija y ejecución por lotes reanudable
  (`analysis/schedule.mjs order|status|run`). El diseño completo está en `analysis/study1.mjs`.
- [x] Hashes congelados en `preregistration/study-1.lock.json` (`node analysis/schedule.mjs lock`); los prefijos
  de la sección 2 coinciden.
- [x] Etiqueta `prereg-estudio-1`.

## 10. Exclusiones y repeticiones

- Se repite una vez, y se reporta, toda ejecución que falle por causas externas o cuyo corrector falle
  (`checkerError`). Es externa toda ejecución con `error` que no sea de límite de turnos ni de tiempo agotado
  (expresión `AGENT_ERROR` de `analysis/study1.mjs`), y toda celda en la que `plugin eval` no deja resultado.
  Un reporte parcial de `plugin eval` (por ejemplo, por límite de uso) detiene la corrida.
- Las fallas del agente cuentan como resultado: tiempo agotado, límite de turnos, código roto.
- Si una celda tiene más de 3 ejecuciones válidas, se usan las 3 primeras en el orden del archivo.
- Se excluye del análisis confirmatorio toda ejecución sin la etiqueta `study-1`, con `missionSha256` o
  `poolSha256` distintos de los de `preregistration/study-1.lock.json`, o con `outsideReads` no vacío (acceso
  al repositorio del benchmark desde el sandbox).
- Una celda recibe como máximo 2 × 3 = 6 intentos; si aun así no llega a 3 ejecuciones válidas, se reporta
  incompleta.

## 11. Desviaciones respecto de la versión 1.2 del anteproyecto

- Se elimina D100-sim (P3): requería etiquetar los distractores por similitud y se mezclaba con las exclusiones
  por conflicto. Pasa a trabajo futuro.
- El modelo logístico de efectos mixtos de H2 se reemplaza por diferencias pareadas por misión y una pendiente
  por misión: con 3 ejecuciones por celda e invocación cercana a 0 o 1 el modelo suele no converger, y requería
  dependencias externas.
- El cumplimiento lo califica todo el corrector propio, no los graders de `plugin eval`.
- Las misiones de control se corren en B y D300 inicio (no tienen skill relevante, así que D0 no existe).

## 12. Desviaciones posteriores al congelamiento

Cada desviación se registra aquí con su fecha y su commit, y se declara en el informe.

- **D1 (16-11-2026, operativa).** `analysis/schedule.mjs run` se detiene en cuanto una celda escribe una ejecución
  con error externo (por ejemplo, límite de uso), además de los casos ya previstos (`plugin eval` sin resultado
  o parcial). Antes seguía con la siguiente celda, y un bloqueo largo podía gastar los intentos de muchas celdas
  sin ejecuciones reales. No cambia qué ejecuciones cuentan, ni el análisis, ni el tope de intentos por celda.
  Cambio en `analysis/schedule.mjs`.
- **D2 (17-11-2026, regla de exclusión).** Un tiempo agotado cuenta como error externo (se excluye y se repite)
  cuando la traza muestra que el agente esperaba al modelo: ninguna llamada a herramienta del agente quedó sin
  resultado (`waitingOnModel` en `harness/lib.mjs`; campo `stalled` de cada línea). Si el agente lanzó algo que no
  terminó, sigue contando como falla del agente. Motivo: después de renovarse la cuota, dos ejecuciones de
  `invoices-list` D0 agotaron los 900 s con 2 y 3 turnos, una con la respuesta del modelo cortada a mitad y otra
  sin respuesta tras leer un archivo; la regla original las contaba como fallas del agente con 0 de 6. La regla se
  decide con la traza, sin mirar el puntaje, y se aplicó a todas las ejecuciones del estudio hasta ese momento
  (solo esas dos cumplían la condición). Las dos se repiten dentro del tope de intentos de la celda.
