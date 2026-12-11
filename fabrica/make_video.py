#!/usr/bin/env python3
"""Fabrica de reels de Orbita Curiosa.

Uso: python3 fabrica/make_video.py guiones/01-geminidas.json [carpeta_salida]

Lee un guion JSON (escenas con texto + imagen de la NASA), genera la voz en
espanol, descarga las imagenes, monta un video vertical 1080x1920 con
movimiento lento y subtitulos karaoke (palabra actual en amarillo) y escribe
el MP4 y un TXT con la descripcion lista para pegar.
"""
import asyncio
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import edge_tts

sys.path.insert(0, str(Path(__file__).resolve().parent))

W, H, FPS = 1080, 1920, 30
FONT = "Inter ExtraBold"
YELLOW = "&H0000D5FF&"  # BGR de #FFD500
ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache"


def sh(cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def fetch(url, dest):
    if dest.exists() and dest.stat().st_size > 0:
        return dest
    req = urllib.request.Request(url, headers={"User-Agent": "orbita-fabrica/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r, open(dest, "wb") as f:
        f.write(r.read())
    return dest


def nasa_image(nasa_id):
    CACHE.mkdir(exist_ok=True)
    dest = CACHE / f"{nasa_id}.jpg"
    if dest.exists():
        return dest
    url = "https://images-api.nasa.gov/asset/" + urllib.parse.quote(nasa_id)
    with urllib.request.urlopen(url, timeout=60) as r:
        items = [i["href"] for i in json.load(r)["collection"]["items"]]
    jpgs = [u for u in items if u.lower().endswith((".jpg", ".jpeg", ".png"))]
    pick = next((u for u in jpgs if "~large" in u), None) or next(
        (u for u in jpgs if "~orig" in u), jpgs[0])
    return fetch(pick.replace("http://", "https://").replace(" ", "%20"), dest)


async def tts(text, voice, rate, out_mp3, pitch="+0Hz"):
    com = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary="WordBoundary",
                               proxy=os.environ.get("HTTPS_PROXY"))
    words = []
    with open(out_mp3, "wb") as f:
        async for ch in com.stream():
            if ch["type"] == "audio":
                f.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                s = ch["offset"] / 1e7
                words.append({"text": ch["text"], "start": s, "end": s + ch["duration"] / 1e7})
    return words


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    return float(out.stdout.strip())


def count_words(text):
    return len(re.findall(r"[\wáéíóúüñÁÉÍÓÚÜÑ]+", text))


def ass_time(t):
    t = max(t, 0)
    h, rem = divmod(t, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h)}:{int(m):02d}:{s:05.2f}"


def build_ass(words, path, total, end_card=None):
    # Grupos de hasta 3 palabras; se corta tambien en pausas largas.
    chunks, cur = [], []
    for i, w in enumerate(words):
        cur.append(w)
        nxt = words[i + 1] if i + 1 < len(words) else None
        if len(cur) == 3 or nxt is None or nxt["start"] - w["end"] > 0.25:
            chunks.append(cur)
            cur = []
    lines = [
        "[Script Info]", "ScriptType: v4.00+", f"PlayResX: {W}", f"PlayResY: {H}", "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, "
        "Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        f"Style: K,{FONT},84,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,6,3,2,80,80,560,1",
        f"Style: End,{FONT},96,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,6,3,8,60,60,330,1",
        f"Style: Handle,{FONT},70,&H0000D5FF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,5,3,8,60,60,460,1",
        "", "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    for ci, ch in enumerate(chunks):
        chunk_end = chunks[ci + 1][0]["start"] if ci + 1 < len(chunks) else total
        for wi, w in enumerate(ch):
            start = w["start"]
            end = ch[wi + 1]["start"] if wi + 1 < len(ch) else chunk_end
            parts = []
            for k, x in enumerate(ch):
                parts.append(f"{{\\c{YELLOW}}}{x['text']}{{\\c&H00FFFFFF&}}" if k == wi else x["text"])
            lines.append(f"Dialogue: 0,{ass_time(start)},{ass_time(end)},K,,0,0,0,,{' '.join(parts)}")
    if end_card and end_card[1]:
        st = ass_time(end_card[0])
        en = ass_time(total)
        lines.append(f"Dialogue: 1,{st},{en},End,,0,0,0,,{{\\fad(200,0)\\t(0,250,\\fscx115\\fscy115)\\t(250,450,\\fscx100\\fscy100)}}SÍGUENOS")
        lines.append(f"Dialogue: 1,{st},{en},Handle,,0,0,0,,{{\\fad(300,0)}}{end_card[1]}")
    Path(path).write_text("\n".join(lines) + "\n", encoding="utf-8")


def scene_clip(img, dur, idx, out, fast=True):
    # Escala la imagen para cubrir 9:16 con margen y la desplaza.
    frames = int(round(dur * FPS))
    k = 1.2 if fast else 1.12
    amp = 1.0 if fast else 0.6
    direction = 1 if idx % 2 == 0 else -1
    x_expr = f"(iw-{W})/2+{direction}*(iw-{W})/2*{amp}*(t/{dur:.3f}-0.5)"
    y_expr = f"(ih-{H})/2+{-direction}*(ih-{H})/2*0.8*(t/{dur:.3f}-0.5)"
    vf = (f"scale=-2:{int(H * k)},scale='max(iw,{W}*{k})':-2,"
          f"crop={W}:{H}:'{x_expr}':'{y_expr}',"
          f"eq=brightness=-0.04:saturation=1.15,vignette=PI/5,fps={FPS},format=yuv420p")
    sh(["ffmpeg", "-y", "-loop", "1", "-i", str(img), "-t", f"{dur:.3f}", "-vf", vf,
        "-frames:v", str(frames), "-c:v", "libx264", "-preset", "medium", "-crf", "18", str(out)])


def render_visual(v, dur, idx, out):
    """v: {"nasa_id"} | {"image"} | {"anim": road|warp|meteors} | {"overlay": nasa_id}"""
    import anim
    import render3d
    if "r3d" in v:
        render3d.render(v["r3d"], dur, out, seed=idx + 1)
    elif "anim" in v:
        anim.render(v["anim"], dur, out, seed=idx + 1)
    elif "overlay" in v:
        anim.render("overlay", dur, out, seed=idx + 1, bg=nasa_image(v["overlay"]))
    else:
        img = nasa_image(v["nasa_id"]) if "nasa_id" in v else ROOT / v["image"]
        scene_clip(img, dur, idx, out)


TRANSITIONS = ["fade", "smoothup", "fade", "circleopen", "fade", "smoothleft"]
XF = 0.3


def main():
    import audio
    spec_path = Path(sys.argv[1])
    out_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT.parent / "salida"
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    vid = spec["id"]
    work = out_dir / f"{vid}_work"
    work.mkdir(parents=True, exist_ok=True)

    text = " ".join(s["text"] for s in spec["scenes"])
    if spec.get("voice_engine") == "omnivoice":
        # Voz clonada: se genera con voz_omnivoice.py (entorno aparte, ver README).
        vdir = Path(os.environ.get("VOZ_DIR", work / "voz_clonada"))
        if not (vdir / "palabras.json").exists():
            py = os.environ.get("OMNIVOICE_PY", "python3")
            ref = os.environ["VOZ_REF"]
            subprocess.run([py, "-W", "ignore", str(ROOT / "voz_omnivoice.py"), str(spec_path), ref,
                            Path(ref).with_suffix(".txt").read_text(encoding="utf-8").strip(), str(vdir)], check=True)
        voice_mp3 = vdir / "voz.wav"
        words = json.loads((vdir / "palabras.json").read_text(encoding="utf-8"))
        scene_starts = json.loads((vdir / "escenas.json").read_text(encoding="utf-8"))
        total = duration(voice_mp3) + 1.2
        bounds = [0.0] + [max(0.0, x - 0.1) for x in scene_starts[1:]] + [total]
    else:
        voice_mp3 = work / "voz.mp3"
        words = asyncio.run(tts(text, spec.get("voice", "es-ES-AlvaroNeural"),
                                spec.get("rate", "+4%"), voice_mp3, spec.get("pitch", "+0Hz")))
        total = duration(voice_mp3) + 1.2
        # Usa la ortografia del guion en los subtitulos (la voz a veces devuelve palabras mal escritas).
        import difflib
        script_words = re.findall(r"[\wáéíóúüñÁÉÍÓÚÜÑ]+", text)
        sm = difflib.SequenceMatcher(a=[w["text"].lower() for w in words], b=[x.lower() for x in script_words], autojunk=False)
        for op, a0, a1, b0, b1 in sm.get_opcodes():
            if op in ("equal", "replace") and a1 - a0 == b1 - b0:
                for k in range(a1 - a0):
                    words[a0 + k]["text"] = script_words[b0 + k]
        # Tiempos de cada escena segun las palabras de su texto.
        bounds, wi = [], 0
        for s in spec["scenes"]:
            bounds.append(words[min(wi, len(words) - 1)]["start"] - 0.1 if bounds else 0.0)
            wi += count_words(s["text"])
        bounds.append(total)

    # Cada escena puede tener varios planos ("shots") para dar mas ritmo.
    shots, cues = [], []
    for i, s in enumerate(spec["scenes"]):
        vis = s.get("shots") or [s]
        d = (bounds[i + 1] - bounds[i]) / len(vis)
        for k, v in enumerate(vis):
            shots.append((v, d))
        if s.get("sfx"):
            cues.append((bounds[i], s["sfx"]))
    clips = []
    for j, (v, d) in enumerate(shots):
        clip = work / f"plano{j:02d}.mp4"
        render_visual(v, d + (XF if j < len(shots) - 1 else 0), j, clip)
        clips.append(clip)

    # Encadena los planos con transiciones cortas.
    inputs, filt, last, acc = [], [], "0:v", 0.0
    for j, c in enumerate(clips):
        inputs += ["-i", str(c)]
    for j in range(1, len(clips)):
        acc += shots[j - 1][1]
        tr = TRANSITIONS[j % len(TRANSITIONS)]
        filt.append(f"[{last}][{j}:v]xfade=transition={tr}:duration={XF}:offset={acc:.3f}[x{j}]")
        last = f"x{j}"
    sh(["ffmpeg", "-y", *inputs, "-filter_complex", ";".join(filt), "-map", f"[{last}]",
        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", str(work / "visual.mp4")])

    audio.mix(voice_mp3, total, cues, work / "mezcla.wav")
    build_ass(words, work / "subs.ass", total, end_card=(bounds[-2], spec.get("handle")))
    final = out_dir / f"{vid}.mp4"
    sh(["ffmpeg", "-y", "-i", str(work / "visual.mp4"), "-i", str(work / "mezcla.wav"),
        "-vf", f"ass={work / 'subs.ass'}", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "44100",
        "-c:a", "aac", "-b:a", "192k", "-t", f"{total:.3f}",
        "-movflags", "+faststart", str(final)])

    desc = spec.get("caption", "") + "\n\n" + " ".join(spec.get("hashtags", []))
    if spec.get("credits"):
        desc += "\n\n" + spec["credits"]
    (out_dir / f"{vid}.txt").write_text(desc.strip() + "\n", encoding="utf-8")
    print(final, f"{total:.1f}s")


if __name__ == "__main__":
    main()
