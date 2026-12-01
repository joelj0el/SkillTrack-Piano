# ADR-006 — Diseño v3: una sola familia, escala acotada, botones compactos y navegación por rol

**Estado:** aceptado (autor) · **Fecha:** 2026-12-01 · **Códigos:** DS-01, DS-05, DS-06, DS-15, RNF-16 · **Reemplaza en parte:** [ADR-003](ADR-003-diseno-v2.md) (tipografía y portada) · **Visto bueno de la tutora:** pendiente

## Contexto

El autor revisó la interfaz v2 en un celular y en una PC. Encontró:

- títulos y saludos demasiado grandes (34 y 44 px) y una segunda familia con serifa;
- botones altos;
- columnas angostas centradas en pantallas anchas;
- una barra inferior desproporcionada;
- un bloque de bienvenida que empuja el tablero fuera de la primera pantalla.

Las reglas vigentes que se conservan son tres:

- **DS-01:** 15 px como mínimo en lo que lee el estudiante.
- **DS-05:** áreas táctiles de al menos 48 × 48 px.
- **DS-06 / RNF-16:** contraste AA en claro y oscuro.

## Alternativas consideradas (criterios y evaluación)

| Alternativa                                                                       | Legibilidad y densidad                         | Reglas vigentes                       | Evaluación              |
| --------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------- | ----------------------- |
| **Escala acotada (24 px celular, 28 px PC) y solo Inter**                         | Alta: más contenido en la primera pantalla     | DS-01 se cumple; se retira 34 y 44 px | **Elegida**             |
| Mantener la escala v2 y bajar solo la portada                                     | Media                                          | Sin cambio                            | Descartada por el autor |
| **Botones de 44 px (celular) y 40 px (PC) con área táctil invisible hasta 48 px** | Alta: controles compactos                      | DS-05 se cumple sin cambiarlo         | **Elegida**             |
| Bajar el área táctil mínima a 44 px (WCAG 2.5.8 lo permite)                       | Alta                                           | Cambia DS-05                          | Descartada por el autor |
| **Texto secundario de 13 px salvo para el estudiante (15 px)**                    | Alta en las pantallas del docente y de gestión | DS-01 se cumple                       | **Elegida**             |
| Texto secundario de 13 px para todos                                              | Alta                                           | Cambia DS-01                          | Descartada por el autor |

## Decisión

- **Tipografía:**
  - Una sola familia, Inter, autoalojada (OFL); se retira DM Serif Display, también del logotipo.
  - Escala semántica:

    | Uso           | Celular | PC (≥ 64rem) |
    | ------------- | ------- | ------------ |
    | Cuerpo        | 15 px   | 16 px        |
    | Secundario    | 13 px   | 13 px        |
    | Subtítulo     | 17 px   | 20 px        |
    | Título        | 20 px   | 24 px        |
    | Título grande | 24 px   | 28 px        |

  - El texto secundario mide 15 px en las pantallas del estudiante (DS-01).
  - Interlineado: 1,45 en el texto y 1,25 en los títulos.
  - Los campos de formulario miden 16 px, para que el teléfono no amplíe la página al escribir.
  - Se retiran `--texto-xl`, `--texto-2xl`, `--texto-portada` y `--fuente-titulo`.
  - Excepción: el número del conteo previo de la práctica (`--texto-conteo`), que se lee a distancia, desde el piano.
- **Botones:**
  - Tres variantes: principal, secundario y de texto. El de peligro se mantiene.
  - Se ven de 44 px de alto en el celular y de 40 px en PC, con texto de 15 px en peso 600 y relleno horizontal de 16 px.
  - Un recuadro invisible (`::before`) lleva el área táctil a 48 × 48 px (DS-05).
  - Ocupan todo el ancho solo en los formularios del celular.
  - El botón principal tiene un contorno propio (`--color-borde-boton`) que lo separa de cualquier superficie, también del vidrio.
- **Contraste:** `pnpm design:contraste` verifica además los pares sobre el vidrio translúcido, mezclándolo con cada fondo posible y tomando el peor caso.
- **Espacio en PC:**
  - El contenedor llega a 1280 px y tiene una retícula de 12 columnas (`.reticula`, `.col-4`, `.col-6` y `.col-8`).
  - Las listas de tarjetas pasan a dos o tres columnas.
  - Los formularios ponen dos campos cortos por fila.
  - El texto corrido no pasa de `--ancho-lectura`.
- **Navegación:**
  - El logotipo lleva al inicio del rol.
  - Toda pantalla secundaria tiene «← Volver» a su pantalla padre y, en PC, migas de pan; las define `apps/web/src/navegacion.ts`.
  - En el celular, una barra superior de 56 px (el tema y la salida, solo con su ícono) y una barra inferior de pestañas con hasta 4 destinos del rol y «Más», que guarda el resto y el perfil.
  - En PC sigue el menú lateral.
- **Bienvenida:** el bloque grande con el teclado se reemplaza por una línea de saludo de 20 px y una frase corta, seguidas del tablero del rol. En PC lleva una ilustración pequeña; en el celular, ninguna. El teclado ilustrado queda solo en la página pública.

## Consecuencias (positivas / negativas / qué cambia en el perfil o en la Sección II)

- **Positivas:**
  - Más contenido en la primera pantalla y controles más compactos sin perder área táctil.
  - Una dependencia de fuentes menos.
  - Una navegación igual para todos los roles.
- **Negativas:**
  - En el celular, las etiquetas de las pestañas son cortas («Tareas», «Progreso»). Su nombre accesible es el completo («Mis tareas», «Mi progreso») y siempre contiene la etiqueta visible.
  - El área táctil invisible puede quedar tapada si otra sección con capa propia queda a menos de 4 px del botón.
- **Pruebas:**
  - Escala, botones y estudiante: PU-design-06 a 11.
  - Vidrio: PU-design-12.
  - Navegación: PU-nav-01 a 07.
  - Medidas reales, retícula y saludo: PU-diseno-05 a 07.
  - Variantes de botón: PU-ui-07.
- **Sección II:** el apartado del sistema de diseño describe la v3 y remite a este ADR.
