// Verifica el README: rutas locales de imágenes y enlaces, anclas del índice y peso de las imágenes.
// Uso: node tools/readme/verificar.mjs
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

const README = "README.md";
const texto = readFileSync(README, "utf8");
const MAX_IMAGEN = 1024 * 1024;
const errores = [];

const rutas = new Set();
for (const m of texto.matchAll(/\]\(([^)\s]+)\)/g)) rutas.add(m[1]);
for (const m of texto.matchAll(/(?:src|srcset|href)="([^"]+)"/g)) rutas.add(m[1]);
for (const ruta of rutas) {
  if (/^(https?:|mailto:|#)/.test(ruta)) continue;
  const local = join(dirname(README), decodeURI(ruta.split("#")[0]));
  if (!existsSync(local)) errores.push(`No existe: ${ruta}`);
  else if (/\.(png|gif|svg|jpe?g|webp)$/i.test(local) && statSync(local).size > MAX_IMAGEN)
    errores.push(`Pesa más de 1 MB: ${ruta}`);
}

const anclas = new Set(
  [...texto.matchAll(/^#{1,6} (.+)$/gm)].map((m) =>
    m[1]
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N} -]/gu, "")
      .replace(/ /g, "-"),
  ),
);
for (const m of texto.matchAll(/\]\(#([^)]+)\)/g))
  if (!anclas.has(decodeURIComponent(m[1]))) errores.push(`Ancla sin título: #${m[1]}`);

console.log(`${rutas.size} rutas revisadas, ${anclas.size} títulos.`);
if (errores.length) {
  console.error(errores.join("\n"));
  process.exit(1);
}
console.log("README correcto.");
