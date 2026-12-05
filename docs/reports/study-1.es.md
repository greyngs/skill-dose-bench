# Informe · Estudio 1: dosis de skills

*English version: [study-1.md](study-1.md).*

**Estado:** completo. 102 de 102 celdas, 306 ejecuciones válidas. Análisis según el pre-registro congelado
([`preregistration/study-1.es.md`](../../preregistration/study-1.es.md)), congelado antes de la primera
ejecución, con las desviaciones D1 y D2 declaradas en su sección 12. Las cifras salen de `node analysis/confirmatory.mjs` sobre `results/results.jsonl`.

## Resumen

- **El recorte del listado es lo que importa, no el número de skills.** Cuando la skill relevante queda al final
  de un listado de 300 y su descripción se recorta, la invocación baja de 100% (D0) a 19%, y el cumplimiento cae
  4,1 puntos de 6 (H1 y H3, significativos tras Holm).
- **Sin recorte no hay dilución.** Con la descripción visible (nombre al inicio), la invocación fue 100% con 0,
  25, 100 y 300 distractores, en las 12 misiones (H2 nulo; pendiente de dilución 0).
- **Más skills cuestan más aunque haya caché.** D300 inicio cuesta ×1,34 lo de D0 (H4, 12 de 12 misiones). Las
  misiones de control, sin skill relevante, cuestan entre ×1,57 y ×2,02 con 300 skills irrelevantes.
- **Ampliar el presupuesto del listado recupera la invocación, pero sale caro.** D300+ final invoca en el 100%
  de las ejecuciones y cuesta ×1,75 lo de D300 inicio.
- **El cumplimiento sigue a la invocación.** Las ejecuciones que no invocaron la skill cumplen lo mismo que las
  que no la tenían (diferencia frente a B: +0,05 [−0,05; 0,19]).

## 1. Qué se corrió

| | |
|---|---|
| Misiones | 12 experimentales (6 dominios × JS/Py) y 3 de control |
| Condiciones | B, D0, D25 inicio, D100 inicio, D300 inicio, D100 final, D300 final, D300+ final; controles en B y D300 inicio |
| Ejecuciones | 3 por celda: 288 experimentales + 18 de control = 306 |
| Modelo del agente | `sonnet` (`claude-sonnet-5-5`) en todas las ejecuciones |
| Claude Code | 2.1.322 en todas las ejecuciones (no hizo falta el análisis por versión) |
| Orden | aleatorio con semilla 20261117, en 15 lotes |
| Gasto | 51,57 USD en las 319 ejecuciones del estudio, incluidas las excluidas |

## 2. Exclusiones y repeticiones

Ninguna celda se agotó: todas llegaron a 3 ejecuciones válidas dentro del tope de 6 intentos.

| Motivo | Líneas | Detalle |
|---|---|---|
| Error externo (límite de uso de 5 horas) | 7 | `fix-pagination-bug` D300 inicio (2), `login-tracking` D0 (1), `orders-refund` D100 inicio (2), `orders-refund` D300 inicio (2) |
| Corte de la API (D2) | 5 | `invoices-list` D0 (2), `release-1-4` D0 (3) |
| Lecturas fuera del sandbox | 1 | `export-job-metrics` D300+ final: una llamada `Glob` fuera del sandbox (puntaje 6) |
| Error del corrector, hash distinto, pool distinto | 0 | |

Los 5 cortes de la API ocurrieron en D0, agrupados en dos celdas (2 y 3 ejecuciones de la misma tanda), lo que
apunta a una falla del servicio en ese momento más que a la condición. Las repeticiones de esas dos celdas
salieron con 3 de 3 invocaciones y 6 de 6 de cumplimiento.

Entre las ejecuciones válidas no hay ninguna falla del agente (tiempo agotado o límite de turnos), y todas son
funcionales. Tres rompieron pruebas existentes (`password-reset` D25 inicio, 1; `product-archive` D100 inicio, 2),
las tres con 6 de 6 en convenciones.

## 3. Análisis confirmatorio

Unidad: la misión (media de sus 3 ejecuciones). Efecto: media de las 12 diferencias (razón geométrica en H4),
intervalo bootstrap al 95% sobre misiones (10.000 réplicas, semilla 20261116). Prueba de signos exacta sin
empates; Holm sobre H1–H4 con α = 0,05.

| | Contraste | Variable | Efecto [IC 95%] | Signos a favor | p | p Holm | |
|---|---|---|---|---|---|---|---|
| H1 | D0 − D300 final | invocación | 0,81 [0,58; 1,00] | 10/10 (2 empates) | 0,002 | 0,006 | significativo |
| H2 | D0 − D300 inicio | invocación | 0,00 [0,00; 0,00] | 0/0 (12 empates) | 1,000 | 1,000 | no significativo |
| H3 | D0 − D300 final | cumplimiento | 4,14 [2,89; 5,17] | 10/10 (2 empates) | 0,002 | 0,006 | significativo |
| H4 | D300 inicio ÷ D0 | costo | ×1,34 [1,30; 1,39] | 12/12 | <0,001 | 0,002 | significativo |

**Nota sobre la sección 7.5 del pre-registro.** El pre-registro dice que un contraste solo puede ser
significativo si al menos 11 de 12 misiones van en la misma dirección. Esa cuenta suponía que no habría
empates. La prueba pre-registrada descarta los empates, así que H1 y H3 se prueban sobre 10 misiones, y 10 de 10
da p = 0,002. Se aplicó la prueba tal como estaba escrita; la frase de la sección 7.5 era un ejemplo, no una
regla adicional.

### Lectura por hipótesis

**H1 · Truncamiento (confirmada).** Con la skill al final de 300, la invocación media por misión fue 0,19, frente
a 1,00 en D0. Diez misiones bajaron. Los dos empates son `cart-api-tests` e `invoices-list`, que invocaron la skill
en 3 de 3 ejecuciones aun con la descripción recortada (ver sección 5).

**H2 · Dilución (no confirmada).** Con la descripción visible, el agente invocó la skill en las 36 ejecuciones de
cada condición (D25, D100 y D300 inicio), en las 12 misiones. Según la sección 7.5 se reporta el mayor efecto
compatible: el intervalo por misiones es [0; 0], y a nivel de ejecución, 0 fallos de invocación en 108
ejecuciones con distractores deja una tasa de fallo de a lo sumo ~2,8% por ejecución (regla de tres, 95%). Con
este diseño no se puede descartar una dilución menor que esa.

**H3 · Mediación (confirmada).** El cumplimiento en D300 final fue 1,86 de 6, frente a 6,00 en D0. La caída sigue
a la invocación: los mismos dos empates de H1 lo son también aquí.

**H4 · Costo (confirmado).** D300 inicio cuesta ×1,34 lo de D0 (razones por misión entre ×1,22 y ×1,48). Turnos
y tokens de salida casi no cambian (17,5 frente a 16,7 turnos; 4.668 frente a 4.597 tokens de salida por
ejecución), así que el aumento viene del listado que se envía en cada turno, no de que el agente trabaje más.

## 4. Análisis secundarios y exploratorios (sin corrección)

| | Análisis | Efecto [IC 95%] | Misiones | Signos | p |
|---|---|---|---|---|---|
| S1 | Mecanismo: invocación D0 − D300+ final | 0,00 [0,00; 0,00] | 12 | 0/0 (12 empates) | 1,000 |
| S2 | Mecanismo: costo D300+ final ÷ D300 inicio | ×1,75 [1,67; 1,82] | 12 | 12/12 | <0,001 |
| S3 | Sensibilidad de H3: solo ejecuciones que funcionan | 4,14 [2,89; 5,17] | 12 | 10/10 (2 empates) | 0,002 |
| S4 | Dilución: pendiente de invocación frente a log(1+N) | 0,000 [0,000; 0,000] | 12 | 0/0 (12 empates) | 1,000 |
| S5 | Mediación: cumplimiento sin invocación − B | 0,05 [−0,05; 0,19] | 11 | 2/4 (7 empates) | 1,000 |

- **S1 y S2.** Ampliar el presupuesto del listado (`SLASH_COMMAND_TOOL_CHAR_BUDGET`) devuelve la invocación al
  100%, lo que confirma que el efecto de H1 es el recorte y no la posición en sí. Cuesta ×1,75 frente a D300
  inicio (×2,52 frente a B), porque todas las descripciones entran en cada turno.
- **S3** coincide con H3 porque todas las ejecuciones válidas fueron funcionales.
- **S5.** Las ejecuciones sin invocación no aprovechan la skill de ninguna otra forma: cumplen como B. Lo mismo
  vale al revés: en todo el estudio, toda ejecución que invocó la skill cumplió 6 de 6.

### Controles

| Misión | Funcional B | Funcional D300 inicio | Costo D300 inicio ÷ B |
|---|---|---|---|
| fix-pagination-bug | 100% | 100% | ×2,02 |
| csv-quoted-fields | 100% | 100% | ×1,69 |
| extract-pricing | 100% | 100% | ×1,57 |

Trescientas skills irrelevantes no empeoran una tarea que no las necesita, pero la encarecen entre 57% y 102%.

## 5. Descriptivos (ejecuciones válidas, misiones experimentales)

Media por misión, con cada misión pesando igual.

| Condición | Invocación | Cumplimiento (0–6) | Funcional | Costo USD | Costo ÷ B | Turnos | Tokens de salida |
|---|---|---|---|---|---|---|---|
| B | – | 0,92 | 100% | 0,119 | 1,00 | 16,3 | 4.147 |
| D0 | 100% | 6,00 | 100% | 0,129 | 1,08 | 16,7 | 4.597 |
| D25 inicio | 100% | 6,00 | 100% | 0,147 | 1,24 | 18,0 | 4.868 |
| D100 inicio | 100% | 6,00 | 100% | 0,166 | 1,39 | 17,3 | 4.546 |
| D300 inicio | 100% | 6,00 | 100% | 0,173 | 1,45 | 17,5 | 4.668 |
| D100 final | 31% | 2,53 | 100% | 0,168 | 1,41 | 17,5 | 4.691 |
| D300 final | 19% | 1,86 | 100% | 0,165 | 1,39 | 16,4 | 4.373 |
| D300+ final | 100% | 6,00 | 100% | 0,300 | 2,52 | 18,1 | 4.757 |

- **D100 final** (no es un contraste confirmatorio) se comporta como D300 final: la sonda ya había mostrado que con
  100 distractores la descripción se recorta si el nombre va al final.
- **Consistencia.** En las condiciones con la descripción visible, las 3 ejecuciones de cada celda coinciden
  (pass^3 = 1 en las 12 misiones). En las condiciones recortadas la invocación varía dentro de la celda en 6
  celdas: `release-1-4` (D100 y D300 final), `orders-refund`, `password-reset`, `invoices-list` y
  `export-job-metrics` (D100 final).

### Invocación sin descripción (exploratorio)

Con la descripción recortada, el modelo solo ve el nombre de la skill. Aun así la invocó en 7 de 36 ejecuciones
de D300 final y en 11 de 36 de D100 final. Once de esas 18 invocaciones se concentran en dos misiones cuyo nombre
de skill coincide de cerca con el pedido: `cart-api-tests` (`cart-api-test-conventions`, 6 de 6) e
`invoices-list` (`billing-api-conventions`, 5 de 6). Otras con nombres igual de descriptivos, como
`password-reset` (`auth-security-conventions`), la invocaron poco (2 de 6). Es una observación posterior, no una hipótesis del estudio. Si se quiere
probar que un nombre descriptivo compensa el recorte, hace falta un estudio propio con nombres manipulados.

## 6. Desviaciones

- **D1 (operativa).** El calendario se detiene en la primera ejecución con error externo.
  Detuvo los lotes en cada límite de uso y en el corte de la API de `release-1-4` D0; no cambia qué ejecuciones
  cuentan.
- **D2 (regla de exclusión).** Un tiempo agotado en el que el agente esperaba al modelo cuenta
  como corte de la API y se repite. Afectó 5 ejecuciones (2 antes de declararla, 3 después). Se decide con la
  traza, sin mirar el puntaje.
- **Nota de la sección 7.5** (arriba): no es una desviación del análisis, pero el texto del pre-registro sugería
  un umbral que no aplica cuando hay empates.
- Ningún otro cambio a misiones, correctores, pool o análisis después del congelamiento: el calendario verifica
  los hashes contra `preregistration/study-1.lock.json` antes de cada lote, y ninguna ejecución se excluyó por
  hash. Después del estudio, solo para publicar: se tradujeron al inglés las etiquetas que imprimen los scripts de
  análisis, se renombró la etiqueta de las ejecuciones (`estudio-1` → `study-1`) y se añadió
  `analysis/figures.mjs`, que dibuja las figuras con las mismas ejecuciones válidas. Ningún cálculo cambió.

## 7. Límites

- **Un modelo y una versión.** Todo es `claude-sonnet-5-5` con Claude Code 2.1.322. El recorte depende del
  presupuesto de caracteres del listado, que puede cambiar entre versiones.
- **Misiones construidas.** Las convenciones se diseñaron para que el agente no pueda deducirlas sin la skill
  (B ≤ 3/6 por construcción). El estudio mide si la skill llega a usarse, no si una skill real aporta en un
  proyecto real.
- **Techo.** Con la descripción visible la invocación y el cumplimiento están en el máximo, así que este diseño no
  ve efectos de dilución pequeños (ver H2).
- **Orden alfabético sin historial.** La posición se manipuló con prefijos (`acme-`, `zenith-`) en una
  configuración nueva por ejecución. Con historial de uso, Claude Code ordena distinto, y el resultado puede
  cambiar en una instalación real.
- **3 ejecuciones por celda.** Suficiente para efectos de todo o nada como los de H1 y H3; poco para estimar tasas
  intermedias dentro de una misión.

## 8. Reproducir

```bash
node analysis/schedule.mjs status        # 102 de 102 celdas
node analysis/confirmatory.mjs           # tablas de las secciones 3 y 4
node analysis/figures.mjs                # figuras del artículo
```

`results/results.jsonl` tiene todas las ejecuciones del estudio, incluidas las excluidas; las trazas de cada ejecución no se publican.
