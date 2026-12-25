// Texto propio de cada página de video: textos-videos/<slug>.md (lo que hay detrás del video, con fuentes).
// Va aparte de videos.json porque ese archivo lo regenera scripts/videos_desde_youtube.py.
const fs = require("node:fs");
const path = require("node:path");
const carpeta = path.join(__dirname, "..", "..", "textos-videos");

module.exports = Object.fromEntries(
  (fs.existsSync(carpeta) ? fs.readdirSync(carpeta) : [])
    .filter((a) => a.endsWith(".md"))
    .map((a) => [a.slice(0, -3), fs.readFileSync(path.join(carpeta, a), "utf8").trim()])
);
