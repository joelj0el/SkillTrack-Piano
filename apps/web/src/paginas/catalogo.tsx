import { Ejercicio, TEMPO_PRACTICA_LENTA_MIN, type EventoEsperado } from "@skilltrack/contracts";
import { nombreNota, notasEsperadas } from "@skilltrack/core";
import { FileClock } from "lucide-react";
import { Link, useParams } from "react-router";
import { z } from "zod";
import { pedir } from "../api.ts";
import { Pentagrama } from "../partitura/Pentagrama.tsx";
import { Cargado, NOMBRE_MANOS, useCarga } from "../componentes.tsx";
import { Chip, PaginaCabecera } from "../ui/base.tsx";

export function Catalogo() {
  const { carga } = useCarga(() => pedir("GET", "/catalogo/ejercicios", z.array(Ejercicio)), []);
  return (
    <section>
      <PaginaCabecera titulo="Catálogo de ejercicios" />
      <Cargado carga={carga}>
        {(ejercicios) => (
          <ul className="lista">
            {ejercicios.map((e) => (
              <li key={e.id}>
                <Link className="tarjeta" to={`/catalogo/${e.codigo}`}>
                  <span className="tarjeta-titulo">
                    {e.codigo} · {e.nombre}
                  </span>
                  <div className="suave">
                    {e.tonalidad} · {e.compas} · {e.figura} · {e.fuente}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Cargado>
    </section>
  );
}

const PENDIENTE_PANEL = "Pendiente de aprobación del panel.";

const APARTADOS_GUIA = [
  { clave: "muneca", titulo: "Muñeca" },
  { clave: "separacion", titulo: "Separación entre dedos" },
  { clave: "curvatura", titulo: "Curvatura" },
] as const;

const NOMBRE_MANO = { MD: "Mano derecha", MI: "Mano izquierda" } as const;

/** Digitación de la partitura importada, nota por nota y por mano. */
function Digitacion({ eventos }: { eventos: EventoEsperado[] }) {
  const manos = (["MD", "MI"] as const).filter((m) => eventos.some((e) => e.mano === m));
  return (
    <div className="tarjeta" data-digitacion="importada">
      {manos.map((mano) => (
        <section key={mano} aria-label={`Digitación de la ${NOMBRE_MANO[mano].toLowerCase()}`}>
          <h3>{NOMBRE_MANO[mano]}</h3>
          <ol className="digitacion">
            {eventos
              .filter((e) => e.mano === mano)
              .map((e) => (
                <li key={e.idx}>
                  {nombreNota(e.midi)}
                  <span className="dedo">
                    <span className="visualmente-oculto">, dedo </span>
                    {e.dedo}
                  </span>
                </li>
              ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/**
 * Partitura dibujada a partir de las notas del catálogo: las de la partitura transcrita si
 * existen (con digitación) o, si no, la escala provisional a manos juntas, sin digitación.
 */
function PartituraDelCatalogo({ ejercicio: e }: { ejercicio: Ejercicio }) {
  const v = e.version_vigente;
  const { esperadas, secuencia } = notasEsperadas(v.eventos_esperados, e.tonalidad, "juntas");
  return (
    <>
      {/* Región enfocable: en el teléfono la partitura se desplaza hacia los lados. */}
      <div
        className="partitura"
        tabIndex={0}
        role="region"
        aria-label={`Partitura de ${e.nombre}, desplazable hacia los lados`}
      >
        <figure
          className="partitura-figura"
          role="img"
          aria-label={`Partitura de ${e.nombre}: ${
            secuencia === "partitura"
              ? "notas de la partitura transcrita, con la digitación"
              : `escala de ${e.tonalidad}, dos octavas de subida y bajada a manos juntas, en octavas`
          }`}
          data-partitura="generada"
          data-secuencia={secuencia}
        >
          <Pentagrama
            notas={esperadas}
            tonalidad={e.tonalidad}
            compas={e.compas}
            titulo={e.codigo}
          />
        </figure>
      </div>
      {secuencia === "provisional" && (
        <p className="suave" data-pendiente="digitacion-partitura">
          Escala generada a partir del catálogo. La digitación aparecerá cuando el panel transcriba
          la partitura y un docente la verifique nota por nota.
        </p>
      )}
    </>
  );
}

/** P-33: detalle del ejercicio con partitura, digitación, tempo y guía de posición. */
export function DetalleEjercicio() {
  const { codigo } = useParams();
  const { carga } = useCarga(
    () => pedir("GET", `/catalogo/ejercicios/${codigo}`, Ejercicio),
    [codigo],
  );
  return (
    <Cargado carga={carga}>
      {(e) => {
        const v = e.version_vigente;
        return (
          <section>
            <PaginaCabecera
              titulo={e.nombre}
              detalle={
                <>
                  {e.codigo} · {e.fuente} · {e.tonalidad} · {e.compas} en {e.figura}s · versión{" "}
                  {v.version}
                </>
              }
            />
            <h2>Partitura</h2>
            {v.partitura_svg ? (
              <>
                {v.transcripcion === "importada" && (
                  <p>
                    <Chip icono={FileClock} data-estado="importada">
                      Pendiente de revisión del panel nota por nota
                    </Chip>
                  </p>
                )}
                {/* SVG saneado al importarlo: sin estilos, scripts ni enlaces externos. */}
                <figure
                  className="partitura"
                  role="img"
                  aria-label={`Partitura de ${e.nombre} con la digitación`}
                  data-partitura="svg"
                  dangerouslySetInnerHTML={{ __html: v.partitura_svg }}
                />
              </>
            ) : (
              <PartituraDelCatalogo ejercicio={e} />
            )}
            <h2>Digitación</h2>
            {v.eventos_esperados.length ? (
              <Digitacion eventos={v.eventos_esperados} />
            ) : (
              <p className="partitura-pendiente" data-pendiente="digitacion">
                Digitación pendiente de transcripción.
              </p>
            )}
            <h2>Tempo</h2>
            <p className="tarjeta">
              Tu docente asigna un tempo entre ♩ = {v.tempo_min_permitido_bpm} y ♩ ={" "}
              {v.tempo_max_permitido_bpm}. Para practicar lento puedes bajar hasta ♩ ={" "}
              {TEMPO_PRACTICA_LENTA_MIN}.
            </p>
            <h2>Variantes de manos</h2>
            <p className="tarjeta">{e.variantes_manos.map((m) => NOMBRE_MANOS[m]).join(" · ")}</p>
            <h2>Guía de posición</h2>
            <div className="guia">
              {APARTADOS_GUIA.map((a) => (
                <article key={a.clave} className="tarjeta" data-apartado={a.clave}>
                  <h3>{a.titulo}</h3>
                  <div
                    className="ilustracion-reservada"
                    role="img"
                    aria-label={`Ilustración de ${a.titulo.toLowerCase()}: pendiente`}
                    data-ilustracion="pendiente"
                  >
                    Ilustración pendiente
                  </div>
                  <p className="suave">{PENDIENTE_PANEL}</p>
                </article>
              ))}
            </div>
          </section>
        );
      }}
    </Cargado>
  );
}
