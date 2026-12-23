// Imágenes ligeras: las fotos de /img/uploads/ se guardan en 4K (casi 1 MB cada una).
// Al compilar se crean copias de 480 a 1600 px en /img/r/<ancho>/ y las páginas usan esas.
// Los originales no se tocan. Si "sharp" no está disponible, todo sigue con el original.
const fs = require("node:fs");
const path = require("node:path");
let sharp = null;
try { sharp = require("sharp"); } catch (e) { console.warn("[imagenes] sin sharp, se usan los originales:", e.message); }

const pendientes = new Map();
const VALIDA = /^\/img\/uploads\/[^?#]+\.(jpe?g|png)$/i;

// Dirección de la copia de ese ancho (y la deja anotada para crearla al final)
function copia(url, ancho, formato = "webp") {
  if (!sharp || !VALIDA.test(url || "")) return url;
  let limpia;
  try { limpia = decodeURI(url); } catch { return url; }
  const origen = path.join("src", limpia);
  if (!fs.existsSync(origen)) return url;
  const archivo = path.basename(limpia).replace(/\./g, "-") + "." + formato;
  pendientes.set(`${ancho}/${archivo}`, { origen, ancho, formato });
  return `/img/r/${ancho}/${encodeURI(archivo)}`;
}

// "…/480/a.webp 480w, …/900/a.webp 900w": el celular baja solo el tamaño que necesita
function srcset(url, anchos) {
  if (copia(url, anchos[0]) === url) return "";
  return anchos.map((a) => `${copia(url, a)} ${a}w`).join(", ");
}

// Cada foto se abre una sola vez y de ahí salen todos sus tamaños (compila mucho más rápido)
async function crear(salida) {
  const fotos = new Map();
  for (const [ruta, { origen, ancho, formato }] of pendientes) {
    const destino = path.join(salida, "img", "r", ruta);
    if (fs.existsSync(destino) && fs.statSync(destino).mtimeMs > fs.statSync(origen).mtimeMs) continue;
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    if (!fotos.has(origen)) fotos.set(origen, []);
    fotos.get(origen).push({ destino, ancho, formato });
  }
  const lista = [...fotos];
  const trabajar = async () => {
    for (let t; (t = lista.pop()); ) {
      const [origen, copias] = t;
      const mayor = Math.max(...copias.map((c) => c.ancho));
      let base = null;
      try {
        base = await sharp(origen, { failOn: "none" }).rotate()
          .resize({ width: mayor, withoutEnlargement: true }).toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
      } catch (e) { console.warn("[imagenes] no se pudo abrir", origen, e.message); }
      for (const { destino, ancho, formato } of copias) {
        try {
          const { width, height, channels } = base.info;
          const im = sharp(base.data, { raw: { width, height, channels } }).resize({ width: ancho, withoutEnlargement: true });
          await (formato === "jpg" ? im.flatten({ background: "#fff" }).jpeg({ quality: 82 }) : im.webp({ quality: 80, effort: 2 })).toFile(destino);
        } catch (e) {
          console.warn("[imagenes] se usa el original de", origen, e.message);
          fs.copyFileSync(origen, destino);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, trabajar));
}
module.exports = { copia, srcset, crear };