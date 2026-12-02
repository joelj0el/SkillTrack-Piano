import {
  Ejercicio,
  IntentoGuardado,
  MiGrupo,
  MiProgreso,
  type SemanaDeProgreso,
} from "@skilltrack/contracts";
import { CLASES, PRM_22, type Clase } from "@skilltrack/core";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { z } from "zod";
import { pedir } from "../api.ts";
import { Cargado, fechaLegible, useCarga } from "../componentes.tsx";
import { NOMBRE_NIVEL, NOMBRE_VARIABLE } from "../captura/resultados.ts";
import { CeldaInteractiva } from "../graficos/cuadricula.tsx";
import {
  celdaDeError,
  celdasDeTendencia,
  celdasDesdeSemanas,
  ordenarYFiltrar,
  type CeldaTendencia,
  type Orden,
} from "../graficos/grupo.ts";
import { erroresRecurrentes } from "../graficos/datos.ts";
import { intentosDelEstudiante, type IntentoConEjercicio } from "../graficos/intentos.ts";
import { BarrasConteo, Figura, TablaDatos } from "../graficos/graficos.tsx";
import { BarraHerramientas, EstadoVista, PaginaCabecera } from "../ui/base.tsx";

/**
 * HU-15: tableros descriptivos. Solo tendencias del propio estudiante y errores recurrentes;
 * sin rankings, comparaciones entre estudiantes, estrellas ni puntajes globales.
 */

export interface FilaProgreso {
  semana: string;
  pct: Partial<Record<Clase, number>>;
}

/** Una fila por semana (de la más antigua a la más reciente) y una columna por variable con datos. */
export function filasDeProgreso(semanas: readonly SemanaDeProgreso[]): {
  clases: Clase[];
  filas: FilaProgreso[];
} {
  const porSemana = new Map<string, FilaProgreso>();
  for (const s of [...semanas].sort((a, b) => a.semana.localeCompare(b.semana))) {
    const fila = porSemana.get(s.semana) ?? { semana: s.semana, pct: {} };
    fila.pct[s.clase] = s.pct_promedio;
    porSemana.set(s.semana, fila);
  }
  const presentes = new Set(semanas.map((s) => s.clase));
  return {
    clases: CLASES.filter((c) => presentes.has(c)),
    filas: [...porSemana.values()],
  };
}

/** Cambio frente a la semana anterior con datos de la misma variable, en palabras. */
export function tendencia(actual: number | undefined, anterior: number | undefined): string | null {
  if (actual === undefined || anterior === undefined) return null;
  const d = Math.round((actual - anterior) * 10) / 10;
  if (d === 0) return "igual que la semana anterior";
  const puntos = Math.abs(d) === 1 ? "punto" : "puntos";
  return d > 0 ? `sube ${d} ${puntos}` : `baja ${-d} ${puntos}`;
}

/** Una serie por variable con su valor en cada semana (null si esa semana no tuvo dato). */
export function seriesSemanales(filas: readonly FilaProgreso[], clases: readonly Clase[]) {
  return clases.map((c) => {
    const valores = filas.map((f) => f.pct[c] ?? null);
    const i = valores.findLastIndex((v) => v !== null);
    const anterior = valores.slice(0, i).findLast((v) => v !== null) ?? undefined;
    const cambio = i >= 0 ? tendencia(valores[i]!, anterior) : null;
    return {
      clase: c,
      nombre: NOMBRE_VARIABLE[c],
      valores,
      ultimoTexto:
        i < 0
          ? "Sin datos"
          : `Semana del ${fechaLegible(filas[i]!.semana)}: ${valores[i]} %${cambio ? ` · ${cambio}` : ""}`,
    };
  });
}

/** Errores del propio estudiante en sus últimos intentos evaluados, en barras. */
export function ErroresFrecuentes({
  intentos,
  ultimos,
  titulo,
}: {
  intentos: IntentoGuardado[];
  ultimos: number;
  titulo: string;
}) {
  const { considerados, errores } = erroresRecurrentes(intentos, ultimos);
  if (considerados === 0) {
    return <p className="suave">Aún no hay intentos evaluados con errores registrados.</p>;
  }
  if (errores.length === 0) {
    return (
      <p className="suave">
        En los últimos {considerados} intentos evaluados no se registró ningún error.
      </p>
    );
  }
  return (
    <Figura
      titulo={titulo}
      data-figura="errores"
      nota={`Cuenta en cuántos de los últimos ${considerados} intentos evaluados apareció cada clase de error.`}
      tabla={
        <TablaDatos
          titulo="Errores por clase"
          columnas={["Clase de error", "Intentos con el error", "Intentos considerados"]}
          filas={errores.map((e) => ({
            clave: e.clase,
            celdas: [NOMBRE_VARIABLE[e.clase], e.intentos, considerados],
          }))}
        />
      }
    >
      <BarrasConteo
        total={considerados}
        filas={errores.map((e) => ({
          clave: e.clase,
          nombre: NOMBRE_VARIABLE[e.clase],
          n: e.intentos,
        }))}
      />
    </Figura>
  );
}

export function PaginaMiProgreso() {
  const { carga } = useCarga(
    () =>
      Promise.all([
        pedir("GET", "/tableros/mi-progreso", MiProgreso),
        // Los errores frecuentes son un agregado aparte: si fallan, el progreso igual se muestra.
        pedir("GET", "/mis-intentos", z.array(IntentoGuardado)).catch(() => null),
      ]),
    [],
  );
  return (
    <section>
      <PaginaCabecera
        titulo="Mi progreso"
        detalle="Promedio semanal del % de notas sin error en cada variable, en tus intentos evaluados."
      />
      <Cargado carga={carga}>
        {([{ semanas }, intentos]) => {
          if (!semanas.length) {
            return (
              <EstadoVista tipo="vacio" titulo="Aún no hay semanas con datos" data-vacio="true">
                <p>
                  Cuando practiques y tus intentos se evalúen, aquí verás cómo cambia cada variable.
                </p>
              </EstadoVista>
            );
          }
          const { clases, filas } = filasDeProgreso(semanas);
          return (
            <div className="pila-secciones">
              <TablaTendencia
                titulo="Tu % en cada variable, semana a semana"
                primera="Período"
                data-figura="progreso"
              >
                <FilaCeldas
                  data-progreso="ultima"
                  cabecera="Tu última semana"
                  celdas={celdasDesdeSemanas(semanas, "Tú")}
                />
              </TablaTendencia>
              <div className="tabla-contenedor" tabIndex={0} role="region" aria-label="Mi progreso">
                <table className="tabla" aria-label="Calificación por variable por semana">
                  <thead>
                    <tr>
                      <th>Semana del</th>
                      {clases.map((c) => (
                        <th key={c}>{NOMBRE_VARIABLE[c]}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((f, i) => (
                      <tr key={f.semana} data-semana={f.semana}>
                        <td>{fechaLegible(f.semana)}</td>
                        {clases.map((c) => {
                          const anterior = filas
                            .slice(0, i)
                            .findLast((x) => x.pct[c] !== undefined);
                          const cambio = tendencia(f.pct[c], anterior?.pct[c]);
                          return (
                            <td key={c} data-clase={c} data-pct={f.pct[c] ?? ""}>
                              {f.pct[c] === undefined ? "—" : `${f.pct[c]} %`}
                              {cambio && <span className="suave"> · {cambio}</span>}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h2>Tus errores más frecuentes</h2>
              {intentos === null ? (
                <p className="suave">No se pudieron cargar tus intentos.</p>
              ) : (
                <ErroresFrecuentes
                  intentos={intentos}
                  ultimos={10}
                  titulo="Errores en tus últimos 10 intentos evaluados"
                />
              )}
            </div>
          );
        }}
      </Cargado>
    </section>
  );
}

const OPCIONES_ULTIMOS = [5, 10, 20];

/** Período: últimos N intentos evaluados. */
function Periodo({ valor, alCambiar }: { valor: number; alCambiar: (n: number) => void }) {
  return (
    <label>
      Últimos intentos
      <select name="ultimos" value={valor} onChange={(e) => alCambiar(Number(e.target.value))}>
        {OPCIONES_ULTIMOS.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Ejercicio: todos o uno (código y nombre). */
function FiltroEjercicio({
  valor,
  opciones,
  alCambiar,
}: {
  valor: string;
  opciones: { codigo: string; nombre: string }[];
  alCambiar: (codigo: string) => void;
}) {
  return (
    <label>
      Ejercicio
      <select name="ejercicio" value={valor} onChange={(e) => alCambiar(e.target.value)}>
        <option value="">Todos</option>
        {opciones.map((o) => (
          <option key={o.codigo} value={o.codigo}>
            {o.codigo} · {o.nombre}
          </option>
        ))}
      </select>
    </label>
  );
}

const NOTA_NIVELES = `El nivel es el de la última semana con datos: Logrado desde ${PRM_22.logrado} %, En desarrollo desde ${PRM_22.enDesarrollo} %. Pasa el puntero o toca una celda para ver cada semana.`;

/** Fila de celdas de tendencia: una por variable, con su valor, su nivel y la serie al pasar. */
function FilaCeldas({
  cabecera,
  celdas,
  ficha,
  ...datos
}: {
  cabecera: ReactNode;
  celdas: Record<Clase, CeldaTendencia>;
  ficha?: { a: string; texto: string } | undefined;
} & Record<`data-${string}`, string | number>) {
  return (
    <tr {...datos}>
      <th scope="row">{cabecera}</th>
      {CLASES.map((c) => {
        const celda = celdas[c];
        return (
          <CeldaInteractiva
            key={c}
            clase={c}
            tono={`nivel-${celda.nivel}`}
            valor={celda.texto}
            apoyo={celda.nivel === "no-evaluado" ? undefined : NOMBRE_NIVEL[celda.nivel]}
            detalle={celda.detalle}
            ficha={ficha}
          />
        );
      })}
    </tr>
  );
}

/** Una fila de la tendencia: el % de la última semana de cada variable, con su nivel escrito. */
function FilaTendencia({
  id,
  nombre,
  intentos,
  conEnlace,
}: {
  id: number;
  nombre: string;
  intentos: IntentoGuardado[];
  conEnlace: boolean;
}) {
  const ficha = { a: `/estudiantes/${id}`, texto: `Ver la ficha de ${nombre}` };
  return (
    <FilaCeldas
      data-tendencia={id}
      cabecera={conEnlace ? <Link to={ficha.a}>{nombre}</Link> : nombre}
      celdas={celdasDeTendencia(intentos, nombre)}
      ficha={conEnlace ? ficha : undefined}
    />
  );
}

/** Tabla de tendencia (Mi grupo y la ficha): filas por estudiante y columnas por variable. */
function TablaTendencia({
  titulo,
  primera = "Estudiante",
  children,
  ...datos
}: { titulo: string; primera?: string; children: ReactNode } & Record<`data-${string}`, string>) {
  return (
    <Figura titulo={titulo} nota={NOTA_NIVELES} {...datos}>
      <div className="tabla-contenedor" tabIndex={0} role="region" aria-label={titulo}>
        <table className="tabla cuadricula" aria-label={titulo}>
          <thead>
            <tr>
              <th>{primera}</th>
              {CLASES.map((c) => (
                <th key={c}>{NOMBRE_VARIABLE[c]}</th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </Figura>
  );
}

/** Carga los intentos de un estudiante y dibuja su fila (Mi grupo). */
function FilaTendenciaDelGrupo({
  id,
  nombre,
  ejercicio,
  ultimos,
}: {
  id: number;
  nombre: string;
  ejercicio: string;
  ultimos: number;
}) {
  const { carga } = useCarga(() => intentosDelEstudiante(id), [id]);
  if (carga.tipo !== "listo") {
    return (
      <tr data-tendencia={id}>
        <th scope="row">{nombre}</th>
        <td colSpan={CLASES.length} className="suave">
          {carga.tipo === "cargando" ? "Cargando…" : "No se pudieron cargar sus intentos."}
        </td>
      </tr>
    );
  }
  return (
    <FilaTendencia
      id={id}
      nombre={nombre}
      intentos={delPeriodo(carga.datos, ejercicio, ultimos)}
      conEnlace
    />
  );
}

/** Intentos del ejercicio elegido (o de todos) y, de ellos, los últimos N evaluados. */
export function delPeriodo(
  intentos: readonly IntentoConEjercicio[],
  ejercicio: string,
  ultimos: number,
): IntentoConEjercicio[] {
  return intentos
    .filter((i) => i.estado === "evaluado" && (!ejercicio || i.ejercicio === ejercicio))
    .slice(0, ultimos);
}

export function PaginaMiGrupo() {
  const [ultimos, setUltimos] = useState(10);
  const [ejercicio, setEjercicio] = useState("");
  const [orden, setOrden] = useState<Orden>("az");
  const [conError, setConError] = useState<Clase | "">("");
  const consulta = `/tableros/mi-grupo?ultimos=${ultimos}${ejercicio ? `&ejercicio=${ejercicio}` : ""}`;
  const { carga } = useCarga(() => pedir("GET", consulta, MiGrupo), [consulta]);
  const catalogo = useCarga(() => pedir("GET", "/catalogo/ejercicios", z.array(Ejercicio)), []);
  const opciones = catalogo.carga.tipo === "listo" ? catalogo.carga.datos : [];
  return (
    <section className="pila-secciones">
      <PaginaCabecera
        titulo="Mi grupo"
        detalle="Errores recurrentes y tendencia de cada estudiante en sus últimos intentos evaluados. Se ordena solo por nombre: no es un ranking."
      />
      <BarraHerramientas>
        <Periodo valor={ultimos} alCambiar={setUltimos} />
        <FiltroEjercicio valor={ejercicio} opciones={opciones} alCambiar={setEjercicio} />
        <label>
          Orden
          <select value={orden} onChange={(e) => setOrden(e.target.value as Orden)}>
            <option value="az">Nombre, de la A a la Z</option>
            <option value="za">Nombre, de la Z a la A</option>
          </select>
        </label>
        <label>
          Solo quienes tienen
          <select value={conError} onChange={(e) => setConError(e.target.value as Clase | "")}>
            <option value="">Cualquier resultado</option>
            {CLASES.map((c) => (
              <option key={c} value={c}>
                Errores de {NOMBRE_VARIABLE[c].toLowerCase()}
              </option>
            ))}
          </select>
        </label>
      </BarraHerramientas>
      <Cargado carga={carga}>
        {({ estudiantes }) => {
          if (estudiantes.length === 0) {
            return (
              <EstadoVista tipo="vacio" titulo="Sin estudiantes asignados" data-vacio="true">
                <p>Cuando tengas estudiantes asignados, aquí verás sus errores recurrentes.</p>
              </EstadoVista>
            );
          }
          const lista = ordenarYFiltrar(estudiantes, orden, conError || null);
          if (lista.length === 0) {
            return <p className="suave">Nadie tiene ese error en el período elegido.</p>;
          }
          return (
            <>
              <Figura
                titulo="Errores recurrentes: en cuántos de los últimos intentos apareció cada clase de error"
                data-figura="mapa-calor"
                nota="Cada celda dice en cuántos de sus últimos intentos apareció el error; el tono más intenso acompaña a los valores más altos. Pasa el puntero o toca una celda para ver el detalle."
                tabla={
                  <TablaDatos
                    titulo="Datos por estudiante y variable"
                    columnas={["Estudiante", ...CLASES.map((c) => NOMBRE_VARIABLE[c])]}
                    filas={lista.map((e) => ({
                      clave: String(e.estudiante_id),
                      celdas: [e.nombre_visible, ...CLASES.map((c) => celdaDeError(e, c).texto)],
                    }))}
                  />
                }
              >
                <ul className="calor-leyenda" aria-label="Leyenda del mapa de calor">
                  <li>Sin el error</li>
                  <li className="calor-1">Hasta 1 de cada 4</li>
                  <li className="calor-2">Hasta 2 de cada 4</li>
                  <li className="calor-3">Hasta 3 de cada 4</li>
                  <li className="calor-4">Más de 3 de cada 4</li>
                </ul>
                <div className="tabla-contenedor" tabIndex={0} role="region" aria-label="Mi grupo">
                  <table
                    className="tabla cuadricula"
                    aria-label="Errores recurrentes por clase y estudiante"
                  >
                    <thead>
                      <tr>
                        <th>Estudiante</th>
                        {CLASES.map((c) => (
                          <th key={c}>{NOMBRE_VARIABLE[c]}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {lista.map((e) => {
                        const ficha = {
                          a: `/estudiantes/${e.estudiante_id}`,
                          texto: `Ver la ficha de ${e.nombre_visible}`,
                        };
                        return (
                          <tr key={e.estudiante_id} data-estudiante={e.estudiante_id}>
                            <th scope="row">
                              <Link to={ficha.a}>{e.nombre_visible}</Link>
                              <span className="suave">
                                {" "}
                                · {e.intentos_considerados}{" "}
                                {e.intentos_considerados === 1 ? "intento" : "intentos"}
                              </span>
                            </th>
                            {CLASES.map((c) => {
                              const celda = celdaDeError(e, c);
                              return (
                                <CeldaInteractiva
                                  key={c}
                                  clase={c}
                                  tono={celda.escalon ? `calor-${celda.escalon}` : undefined}
                                  valor={celda.texto}
                                  apoyo={celda.indicadores || undefined}
                                  detalle={celda.detalle}
                                  ficha={ficha}
                                  data-intentos={
                                    e.errores.find((x) => x.clase === c)?.intentos_con_error ?? 0
                                  }
                                />
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Figura>
              <TablaTendencia
                titulo="Tendencia de cada variable: % de la última semana"
                data-figura="tendencia-grupo"
              >
                {lista.map((e) => (
                  <FilaTendenciaDelGrupo
                    key={e.estudiante_id}
                    id={e.estudiante_id}
                    nombre={e.nombre_visible}
                    ejercicio={ejercicio}
                    ultimos={ultimos}
                  />
                ))}
              </TablaTendencia>
            </>
          );
        }}
      </Cargado>
    </section>
  );
}

/**
 * Progreso de un estudiante en su ficha (docente): filtros de período y de ejercicio, errores
 * recurrentes en barras y la tendencia de cada variable. Sin compararlo con otros.
 */
export function ProgresoDelEstudiante({ id, nombre }: { id: number; nombre: string }) {
  const { carga } = useCarga(() => intentosDelEstudiante(id), [id]);
  const [ultimos, setUltimos] = useState(10);
  const [ejercicio, setEjercicio] = useState("");
  return (
    <section className="tarjeta pila-secciones" aria-labelledby="ficha-progreso">
      <h2 id="ficha-progreso">Progreso</h2>
      <Cargado carga={carga}>
        {(intentos) => {
          const opciones = [
            ...new Map(
              intentos
                .filter((i) => i.ejercicio)
                .map((i) => [
                  i.ejercicio!,
                  { codigo: i.ejercicio!, nombre: i.nombreEjercicio ?? "" },
                ]),
            ).values(),
          ].sort((a, b) => a.codigo.localeCompare(b.codigo));
          const elegidos = delPeriodo(intentos, ejercicio, ultimos);
          return (
            <>
              <BarraHerramientas>
                <Periodo valor={ultimos} alCambiar={setUltimos} />
                <FiltroEjercicio valor={ejercicio} opciones={opciones} alCambiar={setEjercicio} />
              </BarraHerramientas>
              <ErroresFrecuentes
                intentos={elegidos}
                ultimos={ultimos}
                titulo={`Errores en los últimos ${ultimos} intentos evaluados de ${nombre}`}
              />
              <TablaTendencia
                titulo={`Tendencia de cada variable de ${nombre}: % de la última semana`}
                data-figura="tendencia"
              >
                <FilaTendencia id={id} nombre={nombre} intentos={elegidos} conEnlace={false} />
              </TablaTendencia>
            </>
          );
        }}
      </Cargado>
    </section>
  );
}
