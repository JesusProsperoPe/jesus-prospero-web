# Arma src/_data/videos.json con los videos del canal de YouTube de Jesus Prospero.
#
# Uso (desde la carpeta del repositorio):
#   1. Bajar los datos de YouTube (sin descargar video):
#      yt-dlp --skip-download --write-info-json --extractor-args "youtube:lang=es" -o "<carpeta>/%(id)s" <enlaces o ids>
#   2. python scripts/videos_desde_youtube.py <carpeta>
#
# Conserva lo que ya estaba en videos.json (enlaces de Instagram, TikTok, X, Facebook
# y el campo "oculto"), así que se puede volver a correr cuando haya videos nuevos.
import json
import re
import sys
import unicodedata
from datetime import datetime, timezone, timedelta
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "src" / "_data" / "videos.json"
LIMA = timezone(timedelta(hours=-5))


def slug(texto, max_len=70):
    t = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().lower()
    t = re.sub(r"\|.*$", "", t)            # quita "| JESUS PROSPERO"
    t = re.sub(r"#\w+", "", t)             # quita hashtags del título
    t = re.sub(r"[^a-z0-9]+", "-", t).strip("-")
    if len(t) > max_len:
        t = t[:max_len].rsplit("-", 1)[0]
    return t or "video"


def limpiar_titulo(t):
    t = re.sub(r"\s*\|\s*JES[UÚ]S PR[OÓ]SPERO\s*$", "", t, flags=re.I)
    t = re.sub(r"\s*#\w+", "", t).strip()
    return t


def tipo_video(info):
    if "/shorts/" in (info.get("webpage_url") or "") or "/shorts/" in (info.get("original_url") or ""):
        return "short"
    w, h = info.get("width") or 0, info.get("height") or 0
    if h and w and h > w:
        # Los Shorts duran hasta 3 minutos; un video vertical más largo es un video normal
        return "short" if (info.get("duration") or 0) <= 180 else "vertical"
    return "video"


def miniatura(info, tipo):
    vid = info["id"]
    if tipo == "short":
        # Miniatura vertical de los Shorts
        for t in info.get("thumbnails") or []:
            if "oar2" in (t.get("url") or ""):
                return t["url"].split("?")[0]
        return f"https://i.ytimg.com/vi/{vid}/oar2.jpg"
    return f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"


def poner_enlaces(vid, pares):
    """python scripts/videos_desde_youtube.py --enlaces <id> instagram=<url> tiktok=<url> x=<url> facebook=<url>"""
    lista = json.loads(SALIDA.read_text(encoding="utf-8"))
    for v in lista:
        if v["id"] == vid:
            for par in pares:
                clave, _, valor = par.partition("=")
                if clave in ("instagram", "tiktok", "x", "facebook") and valor:
                    v[clave] = valor
            SALIDA.write_text(json.dumps(lista, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
            print(f"Enlaces puestos en /videos/{v['slug']}/")
            return
    sys.exit(f"No encontré el video {vid} en videos.json")


def main():
    if len(sys.argv) >= 3 and sys.argv[1] == "--enlaces":
        return poner_enlaces(sys.argv[2], sys.argv[3:])
    if len(sys.argv) < 2:
        sys.exit("Falta la carpeta con los .info.json")
    carpeta = Path(sys.argv[1])
    anteriores = {}
    if SALIDA.exists():
        for v in json.loads(SALIDA.read_text(encoding="utf-8")):
            anteriores[v["id"]] = v

    videos = dict(anteriores)
    usados = {v["slug"] for v in anteriores.values()}
    for archivo in sorted(carpeta.glob("*.info.json")):
        info = json.loads(archivo.read_text(encoding="utf-8"))
        if info.get("_type") == "playlist" or not info.get("id"):
            continue
        if info.get("availability") not in (None, "public"):
            continue
        vid = info["id"]
        previo = anteriores.get(vid, {})
        tipo = tipo_video(info)
        titulo = limpiar_titulo(info.get("title") or "")
        ts = info.get("timestamp") or info.get("release_timestamp")
        if ts:
            fecha = datetime.fromtimestamp(ts, LIMA)
        else:
            d = info.get("upload_date")
            if d:
                fecha = datetime(int(d[:4]), int(d[4:6]), int(d[6:]), 12, 0, tzinfo=LIMA)
            elif previo.get("fecha"):
                fecha = datetime.fromisoformat(previo["fecha"])
            else:
                print(f"AVISO: {vid} no trae fecha; no se agrega. Vuelve a bajar su .info.json")
                continue
        s = previo.get("slug")
        if not s:
            base = slug(titulo)
            s, n = base, 2
            while s in usados:
                s, n = f"{base}-{n}", n + 1
            usados.add(s)
        descripcion = (info.get("description") or "").strip()
        videos[vid] = {
            "id": vid,
            "slug": s,
            "titulo": titulo,
            "fecha": fecha.isoformat(),
            "tipo": tipo,
            "duracion": int(info.get("duration") or previo.get("duracion") or 0),
            "descripcion": descripcion,
            "miniatura": miniatura(info, tipo),
            "youtube": f"https://www.youtube.com/{'shorts/' if tipo == 'short' else 'watch?v='}{vid}",
            "instagram": previo.get("instagram", ""),
            "tiktok": previo.get("tiktok", ""),
            "x": previo.get("x", ""),
            "facebook": previo.get("facebook", ""),
            "oculto": previo.get("oculto", False),
        }

    lista = sorted(videos.values(), key=lambda v: v["fecha"], reverse=True)
    SALIDA.write_text(json.dumps(lista, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(lista)} videos en {SALIDA}")


if __name__ == "__main__":
    main()
