<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/logo-oscuro.svg">
  <img src="docs/readme/logo-claro.svg" alt="Logo de SkillTrack-Piano" width="112">
</picture>

# SkillTrack-Piano

**Tu práctica de piano, analizada en tu propio teléfono: mano, notas y ritmo, sin que el video ni el audio salgan del dispositivo.**

[![CI](https://github.com/joelj0el/SkillTrack-Piano/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/joelj0el/SkillTrack-Piano/actions/workflows/ci.yml)
![Node.js 24](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white)
![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)

</div>

## Índice

- [¿Qué es?](#qué-es)
- [Funciones por rol](#funciones-por-rol)
- [Capturas](#capturas)
- [Cómo funciona](#cómo-funciona)
- [Privacidad por diseño](#privacidad-por-diseño)
- [Tecnologías](#tecnologías)
- [Inicio rápido](#inicio-rápido)
- [Pruebas](#pruebas)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Documentación](#documentación)
- [Estado del proyecto](#estado-del-proyecto)
- [Contexto académico](#contexto-académico)

## ¿Qué es?

Quien empieza a estudiar piano pasa la mayor parte del tiempo practicando solo, sin nadie que le diga si usó el dedo correcto, si tocó la nota equivocada o si se apuró. SkillTrack-Piano es una aplicación web instalable (PWA) que, con la cámara y el micrófono del teléfono, analiza la mano, las notas y el ritmo de cada intento y devuelve una corrección clara. El análisis corre **en el dispositivo**: al servidor solo llegan números, y el docente sigue el avance de cada estudiante entre clase y clase.

## Funciones por rol

| Rol                                 | Qué puede hacer                                                                                                                                                                                          |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Estudiante**                      | Ver sus tareas, practicar con guía de encuadre, calibración y conteo previo, recibir el resultado nota por nota (o «no evaluable» con su motivo) y seguir su progreso semana a semana.                   |
| **Docente**                         | Asignar tareas (ejercicio, manos, tempo, plazo y repeticiones), ver los intentos y la ficha de cada estudiante, escribir observaciones, valorar tareas y revisar «Mi grupo» con los errores recurrentes. |
| **Administrador de la institución** | Crear docentes y estudiantes dentro del límite de su plan, asignar estudiantes a docentes y revisar su plan.                                                                                             |
| **Superadministrador**              | Gestionar planes y convenios, verificar pagos y activar cuentas, y atender las solicitudes de acceso.                                                                                                    |
| **Comprador**                       | Elegir un plan desde la página pública, crear su cuenta (docente independiente o institución) y pagar con QR.                                                                                            |

## Capturas

Datos de demostración (ficticios) en el diseño actual.

|                                                                                   |                                                                                          |
| :-------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------: |
| <img src="docs/readme/inicio-pc.png" alt="Página de inicio pública" width="100%"> | <img src="docs/readme/mi-progreso-pc.png" alt="Mi progreso del estudiante" width="100%"> |
|                             Página de inicio pública                              |                       Mi progreso: cada variable, semana a semana                        |
|  <img src="docs/readme/mi-grupo-pc.png" alt="Mi grupo del docente" width="100%">  |      <img src="docs/readme/pago-qr-pc.png" alt="Pago del plan con QR" width="100%">      |
|           Mi grupo: errores recurrentes y tendencia de cada estudiante            |                        Pago del plan con QR (código ilustrativo)                         |

**En el celular**

|                                                                                                  |                                                                                         |                                                                                               |
| :----------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------: |
| <img src="docs/readme/practica-celular.png" alt="Práctica con las manos detectadas" width="240"> | <img src="docs/readme/resultado-celular.png" alt="Resultado nota por nota" width="240"> | <img src="docs/readme/inicio-estudiante-celular.png" alt="Inicio del estudiante" width="240"> |
|                                Práctica con las manos detectadas                                 |                                 Resultado nota por nota                                 |                                     Inicio del estudiante                                     |

<details>
<summary><b>Recorrido animado: encuadre → calibración → práctica → resultado</b></summary>

<p align="center"><img src="docs/readme/flujo-practica.gif" alt="Recorrido de una práctica completa con cámara y micrófono simulados" width="300"></p>

Grabado con la prueba de extremo a extremo: la cámara y el micrófono son simulados (un teclado dibujado y una escala sintética).

</details>

## Cómo funciona

```mermaid
flowchart LR
    A["Encuadre<br/>guía en vivo"] --> B["Calibración<br/>4 toques"]
    B --> C["Práctica<br/>conteo y ejecución"]
    C --> D["Análisis en el Web Worker<br/>mano, notas y ritmo"]
    D --> E["Comparación con<br/>la referencia y las reglas"]
    E --> F["Resultado<br/>nota por nota"]
    F -.->|"solo números"| G[("Servidor")]
```

```mermaid
flowchart LR
    subgraph Dispositivo["Teléfono o PC (navegador)"]
        UI["PWA<br/>React + TypeScript"]
        Core["Núcleo de análisis<br/>TypeScript puro"]
        MP["Detector de la mano<br/>MediaPipe (WASM)"]
        UI <--> Core
        MP --> Core
    end
    subgraph Servidor["Servidor (Docker)"]
        Caddy["Caddy<br/>HTTPS, CSP de origen único"]
        API["API FastAPI<br/>8 módulos"]
        DB[("PostgreSQL 17")]
        Caddy --> API --> DB
    end
    UI -->|"HTTPS /api<br/>JSON sin medios"| Caddy
```

## Privacidad por diseño

- **El video y el audio no salen del dispositivo.** La cámara, el micrófono y el detector de la mano trabajan dentro del navegador; al servidor solo llega el resultado en números y textos.
- **La API rechaza medios.** Ningún endpoint acepta archivos binarios, y la política de seguridad del navegador solo permite conexiones al mismo origen (`connect-src 'self'`).
- **Datos mínimos de menores.** De cada estudiante se guardan su nombre, su usuario y los resultados de sus intentos; ni correo, ni teléfono, ni imágenes.
- **Las pruebas lo verifican.** Las pruebas de extremo a extremo recorren un intento completo y comprueban que ninguna petición lleva medios ni va a otro origen; otras pruebas revisan la configuración de la política de seguridad y que cada ruta exija sesión y permisos.

## Tecnologías

| Capa               | Tecnologías                                                            |
| ------------------ | ---------------------------------------------------------------------- |
| Cliente            | React, TypeScript, Vite, vite-plugin-pwa, MediaPipe (WASM autoalojado) |
| Núcleo de análisis | TypeScript puro en un Web Worker, sin dependencias del navegador       |
| Contratos          | Zod (fuente única) → Pydantic generado                                 |
| API                | FastAPI, SQLAlchemy 2.1, Alembic, uv                                   |
| Datos              | PostgreSQL 17                                                          |
| Infraestructura    | Docker Compose, Caddy                                                  |
| Pruebas            | Vitest, fast-check, pytest, httpx, testcontainers, Playwright          |

## Inicio rápido

**Requisitos:** Node.js 24, pnpm 12 (`corepack enable`), [uv](https://docs.astral.sh/uv/) y Docker Desktop con Compose.

1. Clona el repositorio:

   ```bash
   git clone https://github.com/joelj0el/SkillTrack-Piano.git
   cd SkillTrack-Piano
   ```

2. (Opcional) Crea la configuración local a partir del ejemplo. Sin ella, el sistema arranca con valores de desarrollo y el pago simulado:

   ```bash
   cp infra/.env.example infra/.env
   ```

3. Levanta el sistema completo:

   ```bash
   docker compose -f infra/docker-compose.yml up -d --build
   ```

4. Abre **<https://localhost>**. La API aplica sus migraciones al arrancar y responde en <https://localhost/api/health>.

5. Entra con un usuario de demostración. La contraseña es el valor de `SEMILLA_CLAVE` (sin `infra/.env`, `demo-piano-2026`):

   | Usuario             | Rol                             |
   | ------------------- | ------------------------------- |
   | `estudiante.demo`   | Estudiante                      |
   | `docente.demo`      | Docente                         |
   | `admin.demo`        | Administrador de la institución |
   | `superadmin.demo`   | Superadministrador              |
   | `investigador.demo` | Investigación                   |

<details>
<summary><b>Confiar en el certificado local (Windows)</b></summary>

Caddy firma `localhost` con una autoridad interna. Para que el navegador no lo marque como no confiable:

```bash
docker compose -f infra/docker-compose.yml cp web:/data/caddy/pki/authorities/local/root.crt "$HOME/caddy-local-root.crt"
certutil -user -addstore Root "$HOME/caddy-local-root.crt"
```

</details>

<details>
<summary><b>Variables de entorno</b></summary>

Valores de ejemplo ficticios. Los reales van en archivos `.env` que nunca se versionan: `infra/.env` (local), `apps/api/.env` (desarrollo de la API) y el `.env` del servidor en producción (ver `infra/produccion.env.example`).

| Variable                                         | Ejemplo                                                                                   | Para qué                                         |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `DATABASE_URL`                                   | `postgresql+psycopg://usuario:clave@localhost:5432/skilltrack`                            | Conexión de la API a PostgreSQL                  |
| `POSTGRES_PASSWORD`                              | `cambia-esta-clave`                                                                       | Contraseña de la base local (Docker)             |
| `SEMILLA_CLAVE`                                  | `clave-demo-local`                                                                        | Contraseña de los usuarios de demostración       |
| `PAGOS_PROVEEDOR`                                | `simulado`                                                                                | `simulado` o `baneco` (Banco Económico)          |
| `BANECO_API_URL`                                 | `https://apimktdesa.baneco.com.bo/ApiGateway/`                                            | Dirección del banco (certificación o producción) |
| `BANECO_USUARIO`                                 | `usuario-de-ejemplo`                                                                      | Usuario de la API del banco                      |
| `BANECO_CONTRASENA`                              | `contrasena-de-ejemplo`                                                                   | Contraseña de la API del banco                   |
| `BANECO_CUENTA`                                  | `0000000000`                                                                              | Cuenta donde se acredita el pago                 |
| `BANECO_LLAVE_AES`                               | `00000000000000000000000000000000`                                                        | Llave de cifrado (32 caracteres)                 |
| `BANECO_AVISO_ACTIVO`                            | `false`                                                                                   | Recibir el aviso de pago del banco               |
| `BANECO_AVISO_IPS`                               | `10.0.0.1,10.0.0.2`                                                                       | IPs del banco permitidas para el aviso           |
| `IMAGENES`, `ETIQUETA`, `DOMINIO`, `CORREO_ACME` | `usuario/skilltrack-piano`, `abc1234`, `ejemplo.cloudapp.azure.com`, `correo@ejemplo.org` | Solo producción                                  |

Con `PAGOS_PROVEEDOR=baneco`, si falta alguna variable `BANECO_` la API no arranca y el error nombra la variable, nunca su valor.

</details>

<details>
<summary><b>Comandos de desarrollo</b></summary>

```bash
pnpm install                        # dependencias de TypeScript
pnpm mediapipe                      # archivos del detector de la mano
uv sync --project apps/api          # dependencias de la API
uv sync --project research/python   # dependencias de la investigación
pnpm dev                            # PWA en modo desarrollo (Vite)
pnpm contracts:gen                  # Zod → JSON Schema → Pydantic (apps/api/app/contracts_gen/)
pnpm lint                           # ESLint
pnpm typecheck                      # TypeScript en todos los paquetes
pnpm deps:check                     # reglas de dependencias: el núcleo no importa DOM ni red
pnpm design:contraste               # contraste AA de los colores, en claro y oscuro
pnpm baneco:probar --monto 1        # prueba manual del pago real con el banco (requiere apps/api/.env)
```

Python se usa siempre a través de `uv run`. El código de `apps/api/app/contracts_gen/` se genera: no se edita a mano.

</details>

## Pruebas

**737 pruebas automáticas:** 461 de Vitest, 167 de pytest en la API, 23 de pytest en investigación y 86 de Playwright (en la última corrida, 83 aprobadas y 3 omitidas a propósito: requieren el banco real o un teléfono físico).

```bash
pnpm test                                  # Vitest + fast-check: núcleo, contratos, interfaz, investigación, herramientas
uv run --directory apps/api pytest         # API con PostgreSQL real (testcontainers; requiere Docker)
uv run --directory research/python pytest  # investigación
pnpm e2e                                   # Playwright con cámara y micrófono simulados (sistema levantado)
```

Cada prueba lleva un identificador (`PU-`, `PP-` o `PA-HUnn-kk`) que la enlaza con su módulo o con el criterio de aceptación de su historia. La integración continua corre todo en cada PR.

## Estructura del repositorio

<details>
<summary><b>Ver el árbol de carpetas</b></summary>

```text
SkillTrack-Piano/
├── apps/
│   ├── web/              # PWA: React + Vite + TypeScript (diseño en src/design/)
│   └── api/              # API: FastAPI + SQLAlchemy + Alembic
│       ├── app/modules/  # identity, institutions, catalog, pedagogy, attempts, analytics, plans, audit
│       └── migrations/   # 21 migraciones de Alembic
├── packages/
│   ├── core/             # núcleo de análisis en TypeScript puro
│   └── contracts/        # esquemas Zod: única fuente de los contratos
├── e2e/                  # pruebas de extremo a extremo (Playwright)
├── infra/                # Docker Compose, Caddy y archivos de producción
├── research/             # scripts de investigación (los datos no están en el repositorio)
├── tools/                # catálogo, identificadores de prueba, contraste y documentación
└── docs/                 # ADR, interfaz, despliegue e iteraciones
```

</details>

<details>
<summary><b>Rutas de la API (64)</b></summary>

Públicas, sin sesión: `/api/health`, `/api/auth/login`, `/api/planes`, `/api/solicitudes-acceso`, `/api/registro` y `/api/qrsimple/notifyPaymentQR` (apagada por defecto). Todas las demás exigen sesión.

| Método | Ruta                                                                      | Módulo                 |
| ------ | ------------------------------------------------------------------------- | ---------------------- |
|        | GET                                                                       | `/api/admin/convenios` | plans |
| POST   | `/api/admin/convenios`                                                    | plans                  |
| GET    | `/api/admin/cuentas-pendientes`                                           | plans                  |
| GET    | `/api/admin/instituciones`                                                | plans                  |
| POST   | `/api/admin/instituciones`                                                | plans                  |
| GET    | `/api/admin/pagos/resumen`                                                | plans                  |
| GET    | `/api/admin/planes`                                                       | plans                  |
| POST   | `/api/admin/planes`                                                       | plans                  |
| PATCH  | `/api/admin/planes/{plan_id}`                                             | plans                  |
| GET    | `/api/admin/solicitudes-acceso`                                           | plans                  |
| POST   | `/api/admin/solicitudes-acceso/{solicitud_id}/atender`                    | plans                  |
| GET    | `/api/admin/suscripciones`                                                | plans                  |
| POST   | `/api/admin/suscripciones`                                                | plans                  |
| PATCH  | `/api/admin/suscripciones/{suscripcion_id}`                               | plans                  |
| POST   | `/api/admin/suscripciones/{suscripcion_id}/activar`                       | plans                  |
| POST   | `/api/auth/cambiar-clave`                                                 | identity               |
| POST   | `/api/auth/login`                                                         | identity               |
| POST   | `/api/auth/logout`                                                        | identity               |
| GET    | `/api/auth/me`                                                            | identity               |
| GET    | `/api/catalogo/ejercicios`                                                | catalog                |
| GET    | `/api/catalogo/ejercicios/{codigo}`                                       | catalog                |
| POST   | `/api/catalogo/referencias`                                               | catalog                |
| GET    | `/api/catalogo/referencias/vigente`                                       | catalog                |
| POST   | `/api/catalogo/reglas`                                                    | catalog                |
| GET    | `/api/catalogo/reglas/vigente`                                            | catalog                |
| GET    | `/api/catalogo/taxonomia`                                                 | catalog                |
| GET    | `/api/estudiantes/{estudiante_id}`                                        | institutions           |
| POST   | `/api/estudiantes/{estudiante_id}/restablecer-clave`                      | institutions           |
| GET    | `/api/estudiantes/{estudiante_id}/tareas`                                 | pedagogy               |
| GET    | `/api/health`                                                             | salud                  |
| POST   | `/api/instituciones/{institucion_id}/asignaciones`                        | institutions           |
| GET    | `/api/instituciones/{institucion_id}/asignaciones`                        | institutions           |
| POST   | `/api/instituciones/{institucion_id}/asignaciones/{asignacion_id}/cerrar` | institutions           |
| GET    | `/api/instituciones/{institucion_id}/mi-plan`                             | plans                  |
| GET    | `/api/instituciones/{institucion_id}/pago`                                | plans                  |
| POST   | `/api/instituciones/{institucion_id}/pago/cancelar`                       | plans                  |
| POST   | `/api/instituciones/{institucion_id}/pago/qr`                             | plans                  |
| POST   | `/api/instituciones/{institucion_id}/pago/verificar`                      | plans                  |
| POST   | `/api/instituciones/{institucion_id}/usuarios`                            | institutions           |
| GET    | `/api/instituciones/{institucion_id}/usuarios`                            | institutions           |
| POST   | `/api/intentos`                                                           | attempts               |
| GET    | `/api/intentos/{intento_id}`                                              | attempts               |
| GET    | `/api/mi-pago`                                                            | plans                  |
| POST   | `/api/mi-pago/cancelar`                                                   | plans                  |
| POST   | `/api/mi-pago/qr`                                                         | plans                  |
| POST   | `/api/mi-pago/verificar`                                                  | plans                  |
| GET    | `/api/mis-estudiantes`                                                    | institutions           |
| GET    | `/api/mis-intentos`                                                       | attempts               |
| GET    | `/api/mis-tareas`                                                         | pedagogy               |
| POST   | `/api/observaciones`                                                      | pedagogy               |
| GET    | `/api/observaciones/{observacion_id}`                                     | pedagogy               |
| GET    | `/api/planes`                                                             | plans                  |
| POST   | `/api/qrsimple/notifyPaymentQR`                                           | plans                  |
| POST   | `/api/registro`                                                           | plans                  |
| POST   | `/api/solicitudes-acceso`                                                 | plans                  |
| GET    | `/api/tableros/mi-grupo`                                                  | analytics              |
| GET    | `/api/tableros/mi-progreso`                                               | analytics              |
| POST   | `/api/tareas`                                                             | pedagogy               |
| PATCH  | `/api/tareas/{tarea_id}`                                                  | pedagogy               |
| GET    | `/api/tareas/{tarea_id}`                                                  | pedagogy               |
| GET    | `/api/tareas/{tarea_id}/avance`                                           | pedagogy               |
| POST   | `/api/tareas/{tarea_id}/cancelar`                                         | pedagogy               |
| GET    | `/api/tareas/{tarea_id}/intentos`                                         | attempts               |
| POST   | `/api/tareas/{tarea_id}/valoracion`                                       | pedagogy               |       |

</details>

## Documentación

| Documento                                                                  | Contenido                                          |
| -------------------------------------------------------------------------- | -------------------------------------------------- |
| [`docs/adr/`](docs/adr/)                                                   | Decisiones de arquitectura (ADR-001 a ADR-006)     |
| [`docs/04-interfaz/sistema-diseno.md`](docs/04-interfaz/sistema-diseno.md) | Sistema de diseño: tokens, componentes y reglas    |
| [`docs/05-despliegue/azure.md`](docs/05-despliegue/azure.md)               | Despliegue en Azure paso a paso                    |
| [`docs/05-despliegue/pago-qr.md`](docs/05-despliegue/pago-qr.md)           | Pago por QR con el Banco Económico                 |
| [`docs/iteraciones/`](docs/iteraciones/)                                   | Requerimientos, diseño y pruebas de cada iteración |

## Estado del proyecto

- ✅ **Producto completo:** práctica con análisis en el dispositivo, tareas, seguimiento docente, tableros, planes, registro y pago con QR.
- ⏳ **Despliegue público pendiente:** el procedimiento para Azure está preparado (compose de producción, HTTPS con Let's Encrypt y flujo de despliegue), pero aún no se ejecutó.
- 🔬 **Validación en curso:** se están sumando grabaciones para validar el análisis con más estudiantes.

## Contexto académico

Proyecto de Grado de la carrera de **Ingeniería de Sistemas**, **Universidad Adventista de Bolivia**, 2026.

- **Autor:** Jhoel Titirico Charca
- **Tutora:** Ing. Ximena Ingrid Añaguaya Choque
