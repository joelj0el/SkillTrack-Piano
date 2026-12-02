# Sistema de diseño v3: "Azul marino y crema" e "Índigo y violeta"

La interfaz de SkillTrack-Piano toma su identidad del teclado. En el modo claro, fondo crema, menú lateral azul marino y el dorado solo como acento decorativo; en el oscuro, fondo azul noche con índigo y violeta. La página pública lleva un teclado ilustrado en perspectiva. El tono es elegante, musical y académico. No hay elementos de juego, estrellas, rachas, niveles ni puntajes globales.

La v3 conserva la paleta, los radios y el vidrio de la v2 ([ADR-003](../adr/ADR-003-diseno-v2.md)) y cambia la tipografía, los botones, el uso del espacio en PC, la navegación y la bienvenida ([ADR-006](../adr/ADR-006-diseno-v3.md)). Las capturas antes y después están en `capturas/v3/`.

La fuente de verdad son `apps/web/src/design/tokens.css` y `apps/web/src/design/base.css`. La ruta `/design` muestra todos los tokens y componentes en funcionamiento.

## Principios

1. **Una pantalla, un propósito.** Cada pantalla tiene un título claro, una acción principal y la información agrupada en tarjetas.
2. **Nada se comunica solo con color.** Todo estado lleva icono y texto.
3. **Frases cortas, en segunda persona y sin jerga.**
4. **El movimiento informa.** Confirma una acción, acompaña un cambio de pantalla o marca el pulso. Nunca decora.
5. **"No evaluable" antes que un diagnóstico dudoso.** Tiene su propia familia de color y su propia ilustración.
6. **Se practica de noche.** El modo oscuro es obligatorio y tiene los mismos controles de contraste que el claro.

## Tokens

### Tipografía

Una sola familia, Inter, autoalojada (OFL). Los tamaños semánticos crecen un paso en PC (≥ 64rem). El interlineado es 1,45 en el texto y 1,25 en los títulos (ADR-006).

| Token                   | Celular | PC    | Uso                                                      |
| ----------------------- | ------- | ----- | -------------------------------------------------------- |
| `--texto-secundario`    | 13 px   | 13 px | Texto secundario; 15 px en las pantallas del estudiante  |
| `--texto-cuerpo`        | 15 px   | 16 px | Texto principal                                          |
| `--texto-subtitulo`     | 17 px   | 20 px | Subtítulos y títulos de tarjeta                          |
| `--texto-titulo`        | 20 px   | 24 px | Títulos de sección y cifras de resumen                   |
| `--texto-titulo-grande` | 24 px   | 28 px | Título de pantalla (`h1`) y precios                      |
| `--texto-saludo`        | 20 px   | 20 px | Saludo del inicio                                        |
| `--texto-boton`         | 15 px   | 15 px | Botones                                                  |
| `--texto-campo`         | 16 px   | 16 px | Campos de formulario (el teléfono no amplía la página)   |
| `--texto-conteo`        | 34 px   | 34 px | Solo el número del conteo previo, que se lee a distancia |

Los tamaños fijos `--texto-xs` (13), `--texto-sm` (15), `--texto-md` (17) y `--texto-lg` (20) quedan para casos puntuales. Los pesos son 400, 600 y 700 (`--peso-normal`, `--peso-medio` y `--peso-fuerte`); los títulos van en 700.

### Espaciado, radios y sombras

- **Espaciado:** retícula de 4 px, con los valores 4, 8, 12, 16, 24, 32 y 48 (`--espacio-1` a `--espacio-12`). El margen lateral en el móvil es de 16 px y la separación entre secciones, de 32 px.
- **Radios (ADR-003):** 8 px en detalles (`--radio-sm`), 12 px en botones y campos (`--radio-md`), 16 px en tarjetas, portadas y vidrio (`--radio-lg`); los chips son totalmente redondos (`--radio-completo`).
- **Vidrio:** solo en inicio, entrada, paneles y resultados (`.vidrio`); siempre con un color sólido de respaldo que cumple AA. Nunca en la calibración ni en la práctica.
- **Sombras:** tres niveles suaves (`--sombra-1` a `--sombra-3`), con valores propios en el modo oscuro.
- **Botones (ADR-006):** se ven de 44 px en el celular y de 40 px en PC (`--alto-boton`), con texto de 15 px en peso 600 y relleno horizontal de 16 px. Ocupan todo el ancho solo en los formularios del celular.
- **Áreas táctiles:** al menos 48 px (`--alto-toque`); en los botones, un recuadro invisible completa la diferencia. "Cancelar" durante la ejecución mide al menos 56 px (`--alto-toque-grande`) y queda lejos de los bordes.
- **PC:** contenedor de hasta 1280 px (`--ancho-amplio`) con retícula de 12 columnas (`.reticula` y `.col-4`, `.col-6`, `.col-8`). Las listas de tarjetas van en dos o tres columnas y los formularios ponen dos campos cortos por fila. El texto corrido no pasa de `--ancho-lectura`.

### Color

Paleta completa en claro y en oscuro: neutros crema (claro) o azul noche (oscuro), el acento azul (claro) o índigo (oscuro), los colores propios del botón principal, del menú lateral y de la portada, y cinco familias semánticas. Cada familia tiene un color de texto y uno de fondo.

| Familia      | Tokens                                               | Significado                                  | Icono habitual |
| ------------ | ---------------------------------------------------- | -------------------------------------------- | -------------- |
| Correcto     | `--color-correcto`, `--color-correcto-fondo`         | La nota o el aspecto está bien               | Check          |
| Nota         | `--color-nota`, `--color-nota-fondo`                 | Nota equivocada (ER-A)                       | Music          |
| Tiempo       | `--color-tiempo`, `--color-tiempo-fondo`             | A destiempo o cambio de tempo (ER-B)         | Timer          |
| Mano y dedo  | `--color-mano`, `--color-mano-fondo`                 | Mano o digitación (ER-C a ER-F)              | Hand           |
| No evaluable | `--color-no-evaluable`, `--color-no-evaluable-fondo` | No se pudo analizar con suficiente confianza | EyeOff         |

`pnpm design:contraste` comprueba cada par de texto y fondo según WCAG 2.2 AA: 4,5:1 para el texto y 3:1 para los componentes. Sobre el vidrio, mezcla la superficie translúcida con cada fondo posible y toma el peor caso. El botón principal tiene un contorno propio (`--color-borde-boton`). Se ejecuta en la integración continua y falla si un par no cumple en alguno de los dos temas.

### Movimiento

- Duraciones de 150, 250 y 350 ms (`--duracion-corta`, `--duracion-media` y `--duracion-larga`) con la curva `--curva`.
- Solo se animan `transform` y `opacity`. Está prohibido `transition: all`.
- El conteo previo y el pulso del metrónomo van al tempo elegido, no a estas duraciones. Los bucles de espera (semáforo en ámbar y esqueletos) usan `--duracion-pulso-suave`.
- Con `prefers-reduced-motion` se eliminan los desplazamientos. El pulso del metrónomo se convierte en un parpadeo de opacidad.

### Iconos

Lucide (licencia ISC), en versión fijada. Son decorativos con `aria-hidden` cuando acompañan a un texto.

## Componentes

Cada componente define los estados normal, foco, pulsado, deshabilitado y cargando cuando le corresponden.

| Componente                | Implementación                                                                          |
| ------------------------- | --------------------------------------------------------------------------------------- |
| Botón primario            | `<button>` o `Boton`                                                                    |
| Botón secundario          | `button.secundario` o `Boton variante="secundario"`                                     |
| Botón de texto            | `button.texto` o `Boton variante="texto"`                                               |
| Botón de peligro          | `button.peligro` o `Boton variante="peligro"`                                           |
| Enlace con forma de botón | `EnlaceBoton`                                                                           |
| Campo, selector y fecha   | `label` con `input`, `select` o `input[type="date"]`                                    |
| Tarjeta                   | `.tarjeta`                                                                              |
| Lista                     | `.lista`, con aparición escalonada                                                      |
| Chip de estado            | `Chip`                                                                                  |
| Barra superior            | `.barra`: 56 px; el logo lleva al inicio del rol                                        |
| Navegación                | Pestañas inferiores en el celular (hasta 4 y «Más»), menú lateral en PC                 |
| Volver y migas de pan     | `.ruta`: en toda pantalla secundaria; migas solo en PC                                  |
| Saludo del inicio         | `Saludo`: una línea de 20 px, seguida del tablero                                       |
| Diálogo                   | `Dialogo`, sobre `<dialog>` nativo                                                      |
| Panel lateral             | `PanelLateral`: altas y ediciones; a la derecha en PC, ventana en el celular            |
| Barra de herramientas     | `BarraHerramientas`: búsqueda y filtros sobre una tabla                                 |
| Pestañas de página        | `.pestanas-pagina`: secciones de una misma pantalla (Planes · Convenios · Solicitudes)  |
| Cuadrícula de datos       | `CeldaInteractiva` en `table.cuadricula`: valor escrito, tono, detalle al pasar o tocar |
| Aviso tipo toast          | `ProveedorAvisos` y `useAviso`                                                          |
| Esqueleto de carga        | `Esqueleto`                                                                             |
| Estados de pantalla       | `EstadoVista`: vacío, error, sin conexión y no evaluable                                |

Las ilustraciones son originales, en SVG lineal, y toman sus colores de los tokens.

## Vida y transiciones

- Las pantallas cambian con la View Transitions API. Si el navegador no la tiene, el cambio es inmediato y el contenido aparece con un fundido.
- Listas y tarjetas aparecen de forma escalonada. Los botones responden al tocar con una escala.
- Las cargas muestran esqueletos en lugar de un texto.
- El semáforo de cámara y micrófono pulsa suavemente en ámbar y confirma con un check en verde.
- El conteo previo es grande y marca el tempo. El metrónomo se ve como un latido.
- El medidor del micrófono se mueve de forma continua.
- Durante la calibración se iluminan las teclas bajo cada dedo.

## Reglas para pantallas nuevas

1. Usa solo tokens: ningún color, tamaño ni duración sueltos.
2. Un `h1` por pantalla y una sola acción principal.
3. Agrupa la información en tarjetas.
4. Define los estados vacío, error, sin conexión y no evaluable cuando apliquen, con `EstadoVista`.
5. Comprueba el contraste con `pnpm design:contraste` y la accesibilidad con axe-core en claro y en oscuro.
6. La política de seguridad solo permite estilos del propio origen: los valores dinámicos se asignan por CSSOM (la propiedad `style` de React), nunca con etiquetas `<style>`.
