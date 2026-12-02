import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

/**
 * Celda de una cuadrícula de datos (diseño v3): el valor va siempre escrito y el tono solo lo
 * acompaña. Al pasar el puntero o enfocarla aparece el detalle (tooltip); al tocarla, el detalle
 * queda fijo con el enlace a la ficha. El cuadro flotante se ubica junto a la celda con CSSOM,
 * fuera del desplazamiento de la tabla para que no lo recorte.
 */
export function CeldaInteractiva({
  clase,
  tono,
  valor,
  apoyo,
  detalle,
  ficha,
  ...datos
}: {
  clase: string;
  tono?: string | undefined;
  valor: ReactNode;
  apoyo?: ReactNode | undefined;
  detalle: string;
  ficha?: { a: string; texto: string } | undefined;
} & Record<`data-${string}`, string | number | undefined>) {
  const id = useId();
  const boton = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const [fija, setFija] = useState(false);
  const [posicion, setPosicion] = useState({ left: 0, top: 0 });

  const ubicar = () => {
    const r = boton.current?.getBoundingClientRect();
    if (!r) return;
    const ancho = Math.min(window.innerWidth - 16, 288);
    setPosicion({
      left: Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8)),
      top: r.bottom + 4,
    });
  };
  const mostrar = () => {
    ubicar();
    setVisible(true);
  };

  // Al desplazar la página el cuadro se cierra: su posición quedaría desfasada.
  useEffect(() => {
    if (!visible && !fija) return;
    const cerrar = () => {
      setVisible(false);
      setFija(false);
    };
    window.addEventListener("scroll", cerrar, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", cerrar, { capture: true });
  }, [visible, fija]);

  return (
    <td className={["celda", tono].filter(Boolean).join(" ")} data-clase={clase} {...datos}>
      <button
        ref={boton}
        type="button"
        className="celda-boton"
        aria-describedby={id}
        aria-expanded={fija}
        onMouseEnter={mostrar}
        onMouseLeave={() => setVisible(false)}
        onFocus={mostrar}
        onBlur={() => setVisible(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setVisible(false);
            setFija(false);
          }
        }}
        onClick={() => {
          ubicar();
          setFija((f) => !f);
        }}
      >
        <span className="celda-valor">{valor}</span>
        {apoyo && <span className="celda-apoyo">{apoyo}</span>}
      </button>
      <span
        role="tooltip"
        id={id}
        className="celda-detalle"
        hidden={!visible || fija}
        style={posicion}
      >
        {detalle}
      </span>
      {fija && (
        <div className="celda-detalle celda-fija" style={posicion} data-fija="true">
          <p>{detalle}</p>
          {ficha && <Link to={ficha.a}>{ficha.texto}</Link>}
        </div>
      )}
    </td>
  );
}
