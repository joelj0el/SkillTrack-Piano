// Herramienta local para calibrar el teclado de una sesión. Uso:
//   pnpm calibrar --sesion <carpeta de paquetes de la sesión> [--catalogo <catalogo.json>] [--puerto 5180]
// Con --catalogo, el rango que se pide sale de las notas de la partitura importada; sin él, de la
// escala provisional (la misma regla que usa pnpm reprocesar).
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { Ejercicio } from "@skilltrack/contracts";
import { revisarCalibraciones } from "./calibracion.ts";
import { crearServidor } from "./servidor.ts";

const { values } = parseArgs({
  options: {
    sesion: { type: "string" },
    catalogo: { type: "string" },
    puerto: { type: "string", default: "5180" },
  },
});

if (!values.sesion) {
  console.error("Falta --sesion <carpeta de paquetes de la sesión>");
  process.exit(2);
}
const carpeta = resolve(values.sesion);
if (!existsSync(resolve(carpeta, "calibracion"))) {
  console.error(`En ${carpeta} no hay clips de calibración: ejecuta antes la ingesta.`);
  process.exit(2);
}
const catalogo = values.catalogo
  ? Ejercicio.array().parse(JSON.parse(readFileSync(resolve(values.catalogo), "utf8")))
  : [];

// Las calibraciones ya guardadas pueden quedar cortas (otro catálogo, tomas nuevas): se avisa.
const avisos = await revisarCalibraciones(carpeta, catalogo);
if (avisos.length) {
  console.warn("\nCALIBRACIONES QUE NO CUBREN SUS TOMAS:");
  avisos.forEach((a) => console.warn(`  ${a}`));
  console.warn("");
}

crearServidor(carpeta, () => new Date(), catalogo).listen(
  Number(values.puerto),
  "127.0.0.1",
  () => {
    console.log(`Abre http://127.0.0.1:${values.puerto} en Chrome o Edge (Ctrl+C para terminar).`);
  },
);
