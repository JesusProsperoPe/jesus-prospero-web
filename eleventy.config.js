const markdownIt = require("markdown-it");
const imagenes = require("./imagenes.js");
const textosVideos = require("./src/_data/textosVideos.js");
const introTemas = require("./src/_data/introTemas.json");
const correcciones = require("./textos-videos/correcciones.json");
const md = markdownIt({ html: false, linkify: true, typographer: false });

module.exports = function (eleventyConfig) {
  // Para textos largos editados desde el panel (por ejemplo "Mi historia" en Sobre mí)
  eleventyConfig.addFilter("markdown", (texto) => (texto ? md.render(String(texto)) : ""));
  // Primer párrafo de un texto largo, para mostrarlo como resumen (por ejemplo en la portada)
  eleventyConfig.addFilter("primerParrafo", (texto) =>
    texto ? md.renderInline(String(texto).trim().split(/\n\s*\n/)[0]) : ""
  );

  // Una foto sola en su párrafo con título — ![texto](foto.jpg "Fuente: …") —
  // sale como <figure> con ese título como pie (la fuente de la imagen)
  eleventyConfig.amendLibrary("md", (lib) => {
    lib.core.ruler.push("figura_con_fuente", (state) => {
      const t = state.tokens;
      for (let i = 0; i + 2 < t.length; i++) {
        const hijos = t[i + 1].children || [];
        if (t[i].type !== "paragraph_open" || hijos.length !== 1 || hijos[0].type !== "image") continue;
        const fuente = hijos[0].attrGet("title");
        if (!fuente) continue;
        hijos[0].attrs = hijos[0].attrs.filter(([nombre]) => nombre !== "title");
        const pie = new state.Token("html_inline", "", 0);
        pie.content = "<figcaption>" + lib.utils.escapeHtml(fuente) + "</figcaption>";
        hijos.push(pie);
        t[i].tag = t[i + 2].tag = "figure";
        t[i].attrSet("class", "nota-figura");
      }
    });
  });

  // Fotos dentro del texto: copia ligera, tamaño según la pantalla y carga diferida
  eleventyConfig.amendLibrary("md", (lib) => {
    lib.core.ruler.push("fotos_ligeras", (state) => {
      for (const t of state.tokens) for (const h of t.children || []) {
        if (h.type !== "image") continue;
        const src = h.attrGet("src");
        const juego = imagenes.srcset(src, [480, 1200]);
        if (juego) {
          h.attrSet("src", imagenes.copia(src, 1200));
          h.attrSet("srcset", juego);
          h.attrSet("sizes", "(max-width: 820px) 100vw, 780px");
        }
        h.attrSet("loading", "lazy");
      }
    });
  });

  // Archivos que se copian tal cual al sitio final
  eleventyConfig.addPassthroughCopy({ "src/admin": "admin" });
  eleventyConfig.addPassthroughCopy({ "src/img": "img" });
  eleventyConfig.addPassthroughCopy({ "src/css": "css" });
  eleventyConfig.addPassthroughCopy({ "src/js": "js" });
  eleventyConfig.addPassthroughCopy({ "src/ads.txt": "ads.txt" });
  eleventyConfig.addPassthroughCopy({ "src/favicon.ico": "favicon.ico" });
  eleventyConfig.addPassthroughCopy({ "src/robots.txt": "robots.txt" });
  // Clave pública de IndexNow (avisa a Bing y otros buscadores de las páginas nuevas)
  eleventyConfig.addPassthroughCopy({ "src/8ad4e2c78b37e4bd599b4eea43c87595.txt": "8ad4e2c78b37e4bd599b4eea43c87595.txt" });
  eleventyConfig.addPassthroughCopy({ "src/_headers": "_headers" });

  // Nota vigente: ni superada por otra (nota_actual) ni de una fecha ya pasada (vencida).
  // Las de archivo conservan su página y sus enlaces, pero no salen en listados, temas ni portada.
  const vigente = (n) => !(n.data.nota_actual || n.data.vencida || n.data.noindex === true);
  // Un video tiene página si suma 300 palabras propias o más: su descripción (sin hashtags ni enlaces)
  // más el texto de textos-videos/<slug>.md
  const palabras = (t) => String(t || "").replace(/\]\([^)]*\)/g, "]").replace(/#\S+/g, "").replace(/https?:\/\/\S+/g, "").split(/\s+/).filter(Boolean).length;
  const conTexto = (v) => !!v && palabras(v.descripcion) + palabras(textosVideos[v.slug]) >= 300;

  // Todas las noticias, de la más nueva a la más antigua
  eleventyConfig.addCollection("noticias", (api) =>
    api.getFilteredByTag("noticia").sort((a, b) => b.date - a.date)
  );
  // Secciones del menú: "Noticias" solo lleva las de tipo Noticia; "Columnas", todo lo de opinión
  // (Columna, Análisis, Opinión). Las direcciones siguen siendo /noticias/… para no romper enlaces.
  eleventyConfig.addCollection("soloNoticias", (api) =>
    api.getFilteredByTag("noticia").filter((n) => n.data.tipo === "Noticia" && vigente(n)).sort((a, b) => b.date - a.date)
  );
  eleventyConfig.addCollection("columnas", (api) =>
    api.getFilteredByTag("noticia").filter((n) => n.data.tipo !== "Noticia" && vigente(n)).sort((a, b) => b.date - a.date)
  );
  // Notas con guion de carrusel para Instagram (campo "carrusel"), la más nueva primero
  eleventyConfig.addCollection("carruseles", (api) =>
    api.getFilteredByTag("noticia").filter((n) => (n.data.carrusel || []).length).sort((a, b) => b.date - a.date)
  );
  // Todas las fotos que usa el carrusel de una nota, sin repetir: [{ archivo, url, pie }].
  // Portada, fotos del texto, fotos propias de cada slide y, siempre, la foto de Jesus y su QR de Yape.
  eleventyConfig.addFilter("fotosCarrusel", (n) => {
    const texto = require("node:fs").readFileSync(n.inputPath, "utf8");
    const lista = [{ url: n.data.imagen, pie: n.data.imagen_texto }];
    for (const [, url, pie] of texto.matchAll(/!\[[^\]]*\]\((\/img\/uploads\/[^\s)]+)(?:\s+"([^"]*)")?\)/g)) lista.push({ url, pie });
    for (const s of n.data.carrusel || []) if (s.foto) lista.push({ url: s.foto, pie: s.foto_texto });
    lista.push({ url: "/img/jesus-prospero.jpg", pie: "foto de perfil de Jesus Prospero" });
    lista.push({ url: "/img/yape-qr.jpg", pie: "código QR de Yape de Jesus Prospero; reprodúcelo exacto, sin modificar" });
    const vistos = new Set();
    return lista.filter((f) => f.url && !vistos.has(f.url) && vistos.add(f.url))
      .map((f) => ({ archivo: f.url.split("/").pop(), url: f.url, pie: f.pie || "" }));
  });
  // Viñetas (humor gráfico), de la más nueva a la más antigua
  eleventyConfig.addCollection("vinetas", (api) =>
    api.getFilteredByTag("vineta").sort((a, b) => b.date - a.date)
  );
  // Trolletines (columnas de sátira), del más nuevo al más antiguo
  eleventyConfig.addCollection("trolletines", (api) =>
    api.getFilteredByTag("trolletin").sort((a, b) => b.date - a.date)
  );
  // Contador de mentiras retirado de la web el 05-11-2026 por pedido de Jesus (los casos siguen en src/mentiras)
  eleventyConfig.ignores.add("src/contador-keiko.njk");
  // Portada: columnas y noticias vigentes, de la más nueva a la más antigua (la sátira va solo en su sección)
  eleventyConfig.addCollection("portada", (api) =>
    api.getFilteredByTag("noticia").filter(vigente).sort((a, b) => b.date - a.date)
  );
  const destinoCorto = new Map();
  // Enlaces cortos jesusprospero.pe/n/<código>: dos notas, viñetas o trolletines no pueden compartir código
  eleventyConfig.addCollection("cortos", (api) => {
    const vistos = new Map();
    for (const n of [...api.getFilteredByTag("noticia"), ...api.getFilteredByTag("vineta"), ...api.getFilteredByTag("trolletin")]) {
      const c = n.data.enlaceCorto;
      if (vistos.has(c)) throw new Error(`El enlace corto "${c}" se repite en ${vistos.get(c)} y ${n.url}`);
      vistos.set(c, n.url);
      destinoCorto.set(c, n.url);
    }
    return [...vistos].map(([codigo, url]) => ({ codigo, url }));
  });
  // Dentro de la web, los enlaces /n/<código> van directo a la nota: sin redirección para el lector ni para
  // Google, y sin contarse como aperturas desde redes. Si el código no existe, la compilación falla.
  eleventyConfig.addTransform("enlaces-directos", function (html) {
    if (!String(this.page.outputPath || "").endsWith(".html")) return html;
    return html.replace(/href="(?:https:\/\/jesusprospero\.pe)?\/n\/([a-z0-9-]+)\/?(?:\?de=[a-z]+)?(#[^"]*)?"/g, (todo, codigo, ancla) => {
      if (!destinoCorto.has(codigo)) throw new Error(`Enlace corto sin nota: /n/${codigo} en ${this.page.inputPath}`);
      return `href="${destinoCorto.get(codigo)}${ancla || ""}"`;
    });
  });
  // Páginas por tema (/temas/<tema>/): solo los temas con 5 o más publicaciones vigentes
  // y una introducción escrita en _data/introTemas.json ({ "slug": "texto" }), para no crear páginas casi vacías. Los nombres repetidos de un mismo tema se juntan aquí.
  const ALIAS_TEMAS = {
    "fenomeno-el-nino": "El Niño", "nino-costero": "El Niño",
    "fiscalia": "Ministerio Público", "fiscalia-de-la-nacion": "Ministerio Público",
    "policia-nacional-del-peru": "Policía Nacional", "pnp": "Policía Nacional",
    "ley-de-amnistia": "Amnistía", "papa-leon-xiv": "León XIV",
    "mtpe": "Trabajo", "ministerio-de-trabajo": "Trabajo", "empleo-formal": "Trabajo", "derechos-laborales": "Trabajo",
    "salud": "Salud pública", "minsa": "Salud pública", "ministerio-de-salud": "Salud pública",
    "presupuesto-2027": "Presupuesto público", "inseguridad": "Seguridad ciudadana",
  };
  const temaDe = (nombre) => ALIAS_TEMAS[eleventyConfig.getFilter("slugify")(nombre)] || nombre;
  eleventyConfig.addCollection("temas", (api) => {
    const slugify = eleventyConfig.getFilter("slugify");
    const temas = new Map();
    for (const item of api.getFilteredByTag("noticia").filter(vigente)) {
      for (const nombre of new Set((item.data.temas || []).map(temaDe))) {
        const slug = slugify(nombre);
        if (!temas.has(slug)) temas.set(slug, { nombre, slug, items: [] });
        temas.get(slug).items.push(item);
      }
    }
    return [...temas.values()]
      .filter((t) => t.items.length >= 5 && introTemas[t.slug])
      .map((t) => ({ ...t, items: t.items.sort((a, b) => b.date - a.date) }))
      .sort((a, b) => b.items.length - a.items.length || a.nombre.localeCompare(b.nombre, "es"));
  });
  // Videos (src/_data/videos.json, lo arma scripts/videos_desde_youtube.py), del más nuevo al más antiguo.
  // Solo tienen página los que llevan texto propio (300 palabras o más): una página con el reproductor
  // y dos líneas es "contenido de bajo valor" para AdSense. Los demás redirigen a YouTube (src/redirects.njk)
  // y su página vuelve sola cuando se amplía su descripción.
  eleventyConfig.addCollection("videosVisibles", (api) => {
    const todo = api.getAll();
    const lista = (todo.length && todo[0].data.videos) || [];
    // En la web no se repite un dato que ya sabemos equivocado, aunque la descripción de YouTube aún lo tenga
    const corregido = (v) => {
      const c = correcciones[v.slug];
      if (!c) return v;
      return { ...v, descripcion: c.texto || c.cambios.reduce((t, [a, b]) => t.replace(a, b), v.descripcion) };
    };
    return lista.filter((v) => !v.oculto && conTexto(v)).map(corregido).sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  });
  eleventyConfig.addFilter("otrosVideos", (lista, id, n) => (lista || []).filter((v) => v.id !== id).slice(0, n));
  eleventyConfig.addFilter("duracion", (s) => {
    s = Number(s) || 0;
    const m = Math.floor(s / 60), r = s % 60;
    return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
  });
  eleventyConfig.addFilter("duracionIso", (s) => {
    s = Number(s) || 0;
    return `PT${Math.floor(s / 60)}M${s % 60}S`;
  });
  // Descripción del video: texto seguro, enlaces clicables, párrafos y saltos de línea
  const escapar = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  eleventyConfig.addFilter("textoVideo", (texto) =>
    String(texto || "").trim().split(/\n\s*\n/).map((p) =>
      "<p>" + escapar(p).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener nofollow">$1</a>').replace(/\n/g, "<br>") + "</p>"
    ).join("\n")
  );
  // Primeras líneas de la descripción (sin hashtags), para Google y redes
  eleventyConfig.addFilter("resumenVideo", (texto) => {
    const t = String(texto || "").replace(/#\S+/g, "").replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
    return t.length > 155 ? t.slice(0, 152).replace(/\s+\S*$/, "") + "…" : t;
  });
  eleventyConfig.addFilter("videoConTexto", conTexto);
  // "Lo más leído": rutas de _data/masleidos.json → notas publicadas (sin la actual)
  eleventyConfig.addFilter("masLeidas", (lista, rutas, url, n) => {
    const porUrl = new Map((lista || []).map((x) => [x.url, x]));
    return (rutas || []).filter((r) => r !== url).map((r) => porUrl.get(r)).filter((x) => x && !x.data.exclusivo && vigente(x)).slice(0, n);
  });

  // Nota con esa dirección; si no existe, la compilación falla (evita avisos con enlaces rotos)
  eleventyConfig.addFilter("porUrl", (lista, url) => {
    const n = (lista || []).find((x) => x.url === url);
    if (!n && (lista || []).length) throw new Error(`nota_actual apunta a una nota que no existe: ${url}`);
    return n;
  });

  // Video ↔ nota del mismo caso (_data/relacionados.json, elegidos a mano)
  eleventyConfig.addFilter("notasDelVideo", (notas, relacion, slug) => {
    const porUrl = new Map((notas || []).map((x) => [x.url, x]));
    return ((relacion && relacion.videos[slug]) || []).map((n) => porUrl.get(`/noticias/${n}/`)).filter(Boolean);
  });
  eleventyConfig.addFilter("videosDeLaNota", (videos, relacion, url) => {
    const nota = String(url).replace(/^\/noticias\/|\/$/g, "");
    return (videos || []).filter((v) => !v.oculto && ((relacion && relacion.videos[v.slug]) || []).includes(nota)).slice(0, 2);
  });

  // Casos del contador de Keiko, del más nuevo al más antiguo
  eleventyConfig.addCollection("mentiras", (api) =>
    api.getFilteredByTag("mentira").sort((a, b) => b.date - a.date)
  );
  // Publicaciones de las últimas 48 horas, para el mapa de Google Noticias
  eleventyConfig.addCollection("recientes", (api) => {
    const limite = Date.now() - 48 * 3600 * 1000;
    return [...api.getFilteredByTag("noticia"), ...api.getFilteredByTag("vineta")]
      .filter((n) => n.date.getTime() >= limite)
      .sort((a, b) => b.date - a.date);
  });
  eleventyConfig.addCollection("exclusivas", (api) =>
    api.getFilteredByTag("noticia").filter((n) => n.data.exclusivo)
  );

  // Notas exclusivas: la página pública trae solo los primeros párrafos.
  // El resto se publica aparte en /_premium/… y el Worker lo inserta solo para suscriptores (y Google).
  const PARRAFOS_GRATIS = 2;
  const corte = (html) => {
    let i = -1;
    for (let k = 0; k < PARRAFOS_GRATIS; k++) {
      i = html.indexOf("</p>", i + 1);
      if (i < 0) return html.length;
    }
    return i + 4;
  };
  eleventyConfig.addFilter("inicioGratis", (html) => String(html).slice(0, corte(String(html))));
  eleventyConfig.addFilter("restoExclusivo", (html) => String(html).slice(corte(String(html))));

  const zona = "America/Lima";
  const fmtFecha = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", year: "numeric", timeZone: zona });
  const fmtFechaHora = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: zona });

  eleventyConfig.addFilter("fecha", (d) => fmtFecha.format(new Date(d)));
  eleventyConfig.addFilter("fechaHora", (d) => fmtFechaHora.format(new Date(d)));
  eleventyConfig.addFilter("fechaIso", (d) => new Date(d).toISOString());
  // Casos del contador de una categoría ("Falso", "Engañoso", …)
  eleventyConfig.addFilter("porCategoria", (casos, categoria) =>
    (casos || []).filter((c) => c.data.categoria === categoria)
  );
  eleventyConfig.addFilter("combinar", (a, b) => ({ ...a, ...b }));
  // Temas de una nota que tienen página propia: [{ nombre, slug }]
  eleventyConfig.addFilter("temasConPagina", (nombres, todos) => {
    const slugify = eleventyConfig.getFilter("slugify");
    const conPagina = new Set((todos || []).map((t) => t.slug));
    return [...new Set((nombres || []).map(temaDe))].map((nombre) => ({ nombre, slug: slugify(nombre) })).filter((t) => conPagina.has(t.slug));
  });
  // Direcciones de temas que ya no tienen página: al tema con el que se juntaron o, si no hay, a Noticias
  eleventyConfig.addFilter("redirigirTemas", (antiguos, todos) => {
    const slugify = eleventyConfig.getFilter("slugify");
    const hay = new Set((todos || []).map((t) => t.slug));
    return (antiguos || []).filter((s) => !hay.has(s)).map((s) => {
      const junto = ALIAS_TEMAS[s] && slugify(ALIAS_TEMAS[s]);
      return { de: s, a: junto && hay.has(junto) ? `/temas/${junto}/` : "/noticias/" };
    });
  });
  eleventyConfig.addFilter("limite", (lista, n) => (lista || []).slice(0, n));
  eleventyConfig.addFilter("desde", (lista, n) => (lista || []).slice(n));
  eleventyConfig.addFilter("otras", (lista, url, n) => (lista || []).filter((x) => x.url !== url).slice(0, n));
  // "Sigue leyendo": primero las notas que comparten temas con la actual, y pesa más el tema menos común
  // (compartir "San Gabán" dice más que compartir "Keiko Fujimori"). Si faltan, se completa con las más nuevas.
  eleventyConfig.addFilter("mismoTema", (lista, temas, url, n) => {
    const de = (x) => [...new Set((x || []).map((t) => eleventyConfig.getFilter("slugify")(temaDe(t))))];
    const todas = (lista || []).map((x) => ({ x, t: de(x.data.temas) }));
    const cuantas = {};
    for (const { t } of todas) for (const s of t) cuantas[s] = (cuantas[s] || 0) + 1;
    const mias = new Set(de(temas));
    const suyas = todas.filter(({ x }) => x.url !== url)
      .map(({ x, t }) => ({ x, peso: t.filter((s) => mias.has(s)).reduce((p, s) => p + Math.log(todas.length / cuantas[s]), 0) }))
      .filter((r) => r.peso >= 3)
      .sort((a, b) => b.peso - a.peso || b.x.date - a.x.date).map((r) => r.x);
    return [...new Set([...suyas, ...(lista || []).filter((x) => x.url !== url)])].slice(0, n);
  });
  eleventyConfig.addFilter("soles", (monto) => "S/ " + Number(monto).toFixed(2));
  // "S/1", "S/5", "S/0.50": para textos y botones de aporte
  eleventyConfig.addFilter("solesCorto", (monto) => {
    const n = Number(monto);
    return "S/" + (Number.isInteger(n) ? n : n.toFixed(2));
  });

  // Copias ligeras de las fotos (ver imagenes.js); se crean al terminar de compilar
  eleventyConfig.addFilter("img", (url, ancho) => imagenes.copia(url, ancho || 1600));
  eleventyConfig.addFilter("imgRedes", (url) => imagenes.copia(url, 1200, "jpg"));
  eleventyConfig.addFilter("srcset", (url, ...anchos) => imagenes.srcset(url, anchos));
  eleventyConfig.on("eleventy.after", ({ dir }) => imagenes.crear(dir.output));

  eleventyConfig.addShortcode("anio", () => String(new Date().getFullYear()));

  return {
    dir: { input: "src", output: "_site", includes: "_includes", data: "_data" },
    templateFormats: ["md", "njk"],
    markdownTemplateEngine: false,
    htmlTemplateEngine: "njk",
  };
};
