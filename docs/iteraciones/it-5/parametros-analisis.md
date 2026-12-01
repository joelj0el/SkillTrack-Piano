# Parámetros del análisis ajustados con las primeras tomas reales

Rama `it-5/datos-reales`. Las tomas reprocesadas de las sesiones del 23 y del 24 de noviembre de 2026 salieron todas con 0 % evaluable. El diagnóstico del reporte del reprocesamiento señaló cuatro causas:

1. Ningún ataque oído superó el umbral fijo de energía.
2. Con audio, la visión no se tenía en cuenta.
3. Se detectaban muchos más ataques que notas esperadas.
4. Hubo tomas con todos los eventos visuales «sin tecla».

Este documento registra los parámetros que cambiaron, con su identificador y versión, y el criterio de cada uno.

Ningún valor se eligió mirando esas tomas. Las sesiones reales alimentan las bandas de referencia, así que ajustar un umbral para subir su % evaluable sesgaría la referencia. Cada valor se fijó con un criterio decidido de antemano y señales sintéticas con ruido. Las pruebas que lo justifican calculan las cifras en cada corrida.

## Versiones

| Artefacto                             | Antes | Ahora | Efecto                                                                        |
| ------------------------------------- | ----- | ----- | ----------------------------------------------------------------------------- |
| Núcleo (`VERSION_NUCLEO`)             | 0.1.0 | 0.2.0 | Cada intento y cada resultado del reprocesamiento registran la versión nueva. |
| Reprocesamiento (`VERSION_REPROCESO`) | 1.2.0 | 1.3.0 | Las tomas ya procesadas se repiten solas en la próxima corrida.               |

## Parámetros

| ID     | Versión | Qué fija                                            | Valor                                                                                                          | Antes                                      |
| ------ | ------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| PRM-16 | v2      | Qué nota esperada cuenta como evaluable             | La que resuelve el audio (correcta o incorrecta) **o** la visión (dedo sobre su tecla); mínimo 70 % sin cambio | v1: con audio solo contaban las oídas      |
| PRM-26 | v1      | Umbral de energía para decidir la clase de una nota | Mediana + k · 1,4826 · MAD de la energía del ruido de fondo, con k = 6                                         | Valor fijo `ENERGIA_MINIMA` = 1e-3, sin ID |
| PRM-27 | v1      | Ruido de referencia                                 | Clip de calibración (teclado vacío) o, si no hay, lo grabado antes del primer ataque; al menos 0,5 s           | No existía                                 |
| PRM-28 | v1      | Separación mínima entre ataques                     | La mayor entre 60 ms y 0,4 × el intervalo esperado más corto al tempo de la toma                               | 60 ms fijos                                |

PRM-26, PRM-27 y PRM-28 son identificadores nuevos, a continuación de PRM-25.

### PRM-16 v2: nota evaluable por audio o por visión

- **Problema.** Con audio, `fraccionEvaluable` contaba solo las notas oídas. Una toma con todas sus notas vistas daba 0 % si el audio las dejaba dudosas.
- **Regla.** Cada nota esperada cuenta si el audio la resuelve o si la resuelve la visión.
  - Una nota resuelta por audio se oyó con clase, sea correcta o incorrecta.
  - Una nota resuelta por visión es aquella en que el dedo bajó sobre su tecla.
- **Registro por nota.** Queda la modalidad: `A`, `V`, `VA` o ninguna.
  - Está en `RespuestaAnalisis.resolucion` y en `analisis.resolucion` del `resultado.json`.
  - El reporte del reprocesamiento la resume por toma.
- **Manos juntas.** El audio da un estado por instante. La otra mano lo comparte solo si en ese instante espera la misma clase de altura (octava paralela).
- **El mínimo no cambia.** Sigue en el 70 % (`MINIMO_EVALUABLE`).
- **En la app.** El mismo cálculo decide `estado` y `pct_eventos_evaluables` del intento (`resumenEvaluable`). La modalidad por nota no se guarda en el intento: el contrato `ResultadoIntento` no cambió. Los eventos v2 siguen llevando su propia modalidad.
- **Pruebas:** PU-cadena-03, 06 y 07; PU-web-55 y 56; PU-research-94.

### PRM-26 v1: umbral de energía relativo al ruido

- **Problema.** La energía de la croma es la subida de energía entre 60 y 2000 Hz al comenzar la nota. Con micrófonos de teléfono queda muy por debajo del valor fijo 1e-3, así que toda nota quedaba «dudosa».
- **Regla.** El umbral se mide en el ruido de la propia grabación. Una nota tiene clase solo si su subida supera ese umbral.
  - La fórmula es mediana + k · 1,4826 · MAD. La MAD escalada equivale a la desviación típica en una normal y no la arrastran los valores extremos.
  - Si no hay umbral, la nota queda dudosa, nunca incorrecta.
- **Elección de k.** Criterio fijado antes de elegir: a lo sumo el 1 % del ruido debe pasar como nota.
  - La rejilla candidata es 2; 2,5; 3; 4; 5; 6; 8.
  - El banco sintético tiene ruido blanco y coloreado, tres niveles y cinco semillas.
  - k es el menor valor de la rejilla que cumple el criterio en el peor caso del banco.
  - La subida de energía del ruido tiene cola larga: el 3σ habitual no alcanza.
- **Pruebas:**
  - PU-audio-26 calcula la elección; PU-audio-27 comprueba que el valor anterior de la rejilla falla.
  - PU-audio-28: una escala suave con ruido se oye entera.
  - PU-audio-29: el ruido solo no recibe clase.
  - PU-audio-31: silencio digital.
  - PU-audio-20, PU-cadena-08 y 09.
- **Ataques.** El mismo criterio, aplicado al flujo espectral del ruido, es el piso para aceptar un ataque: `flujoMinimo`.

### PRM-27 v1: de dónde sale el ruido de referencia

- **Reprocesamiento.** Usa el audio del clip de calibración de la sesión (`calibracion/<clip>`), grabado con el teclado vacío.
- **App.** Usa el último segundo y medio que oyó el micrófono antes de los clics del conteo (`useMicrofono().reciente()`).
- **Respaldo.** Si no hay ninguno de los dos, o su tasa no coincide con la de la toma, se usa lo grabado antes del primer ataque, menos 50 ms.
- **Mínimo.** Hacen falta 0,5 s, que dan suficientes posiciones de medida con ventanas de 4096 muestras. Con menos no hay umbral y las notas oídas quedan dudosas (invariante «no evaluable antes que un diagnóstico dudoso»).
- **Registro.** El resultado guarda la fuente y los dos umbrales en `acustico.ruido`.
- **Pruebas:** PU-audio-30; PU-cadena-08 y 09; PU-research-95; PU-web-57.

### PRM-28 v1: separación mínima entre ataques

- **Problema.** Se detectaban muchos más ataques que notas esperadas.
- **Regla.** Hay tres partes:
  - La separación mínima es 0,4 × el intervalo esperado más corto al tempo de la toma. Las notas simultáneas no cuentan como intervalo.
  - Entre picos más cercanos que esa separación se queda el más fuerte, no el primero.
  - Un ataque debe superar el piso de ruido de PRM-26.
- **Por qué 0,4.** PRM-10 tolera que cada ataque se desvíe ±25 % de su intervalo. Dos notas seguidas pueden quedar, en el peor caso permitido, a 0,5 intervalos. 0,4 queda por debajo, con margen, y no suprime ninguna nota que PRM-10 acepte.
- **Piso fijo.** Se conservan 60 ms como mínimo para tempos rápidos o tomas sin tempo.
- **Pruebas:**
  - PU-audio-32 y 33.
  - PU-audio-34 y 35: escalas de 29 notas con resonancia (dos cuerdas desafinadas que baten) y varios segundos de solo ruido antes y después.
    - Comprueban que antes el detector daba más del doble de ataques.
    - Comprueban que ahora el F1 llega a 0,95 con ruido blanco.
    - Con ruido coloreado fuerte, lo detectado son notas; las más débiles quedan sin ataque y, por PRM-16 v2, pueden resolverse por visión.
  - PU-audio-36: el ruido solo no da ataques.
- **Residuo conocido.** Con batidos rápidos, la resonancia puede dar un pico a media distancia entre dos notas. Queda por encima de la separación y no se suprime.

## Rango de la calibración

No es un parámetro nuevo: es una verificación que faltaba.

- **Problema.** Una toma tuvo todos sus eventos visuales «sin tecla».
- **Al guardar** (`pnpm calibrar`):
  - La calibración se rechaza si su tramo no cubre las notas de las tomas asociadas, como antes.
  - El mensaje ahora dice qué teclas marcar: la blanca más grave y la más aguda, con su número MIDI.
  - También dice el rango de cada ejercicio y mano.
  - Con `--catalogo`, el rango sale de la partitura importada.
- **Al abrir la sesión.** `pnpm calibrar` revisa las calibraciones ya guardadas y avisa de las que no cubren sus tomas. Puede pasar por un catálogo nuevo o por una calibración anterior a esta verificación.
- **En el reprocesamiento**, cada toma se compara con su calibración:
  - si no la cubre, aparece en `rango_insuficiente` con las teclas a marcar, y se procesa igual;
  - además, por toma, los eventos sin tecla se cuentan según el lado por el que se salieron del tramo: graves, agudas o delante del borde frontal (`sin_tecla`).
  - Si casi todos quedan «delante» con un rango que sí cubre, el problema está en los toques de la calibración (el borde frontal), no en el rango.
- **Pruebas:** PU-geometry-15 y 16; PU-research-96 a 99; PU-calibracion-01.
