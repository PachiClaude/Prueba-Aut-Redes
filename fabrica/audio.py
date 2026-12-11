"""Musica espacial original y efectos de sonido sintetizados con numpy.

La musica es una composicion propia: acordes de organo lentos, un pulso suave
tipo reloj y un ostinato agudo que crece, con reverberacion larga. No usa ninguna
grabacion ni melodia existente.
"""
import subprocess
import wave

import numpy as np

SR = 44100


def note(name):
    names = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
    n, o = name[:-1], int(name[-1])
    return 440.0 * 2 ** ((names[n] + 12 * (o + 1) - 69) / 12)


def _t(d):
    return np.arange(int(d * SR)) / SR


def organ(freq, d, attack=1.2, release=1.5):
    t = _t(d)
    w = np.zeros_like(t)
    for h, a in zip([1, 2, 3, 4, 6, 8], [1.0, 0.55, 0.3, 0.22, 0.1, 0.06]):
        w += a * np.sin(2 * np.pi * freq * h * t + h)
    env = np.minimum(1, t / attack) * np.minimum(1, (d - t) / release).clip(0, 1)
    return w * env


def reverb(x, seconds=3.0, decay=1.3, seed=0, wet=0.45):
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR / decay * 3)
    ir /= np.sqrt((ir ** 2).sum())
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    y = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[: len(x)]
    return (1 - wet) * x + wet * y


def lowpass(x, cutoff):
    """Filtro paso bajo de un polo; cutoff puede ser un array (barrido)."""
    cutoff = np.broadcast_to(np.asarray(cutoff, dtype=float), x.shape)
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a[i]) * x[i] + a[i] * acc
        y[i] = acc
    return y


def music(total, seed=0):
    chords = [["A2", "A3", "C4", "E4"], ["F2", "F3", "A3", "C4", "E4"],
              ["C3", "G3", "C4", "E4"], ["E2", "E3", "G#3", "B3", "E4"]]
    seg = 4.0
    out = np.zeros(int((total + 4) * SR))
    i, pos = 0, 0.0
    while pos < total:
        ch = chords[i % len(chords)]
        buf = sum(organ(note(n), seg + 1.5) * (0.9 if k == 0 else 0.5) for k, n in enumerate(ch))
        s = int(pos * SR)
        out[s:s + len(buf)] += buf[: len(out) - s]
        pos += seg
        i += 1
    # Pulso tipo reloj (clic suave) cada 0.6 s.
    beat = 0.6
    click = np.random.default_rng(seed).standard_normal(int(0.03 * SR)) * np.exp(-np.arange(int(0.03 * SR)) / SR * 180)
    click = np.diff(np.concatenate([[0], click]))
    for k in range(int(total / beat)):
        s = int(k * beat * SR)
        out[s:s + len(click)] += click * 0.5
    # Ostinato agudo que entra a partir del 25 % y va creciendo.
    arp = ["A5", "E5", "C5", "E5", "A5", "E5", "C6", "E5"]
    step = beat / 2
    for k in range(int(total / step)):
        tpos = k * step
        if tpos < total * 0.25:
            continue
        f = note(arp[k % len(arp)])
        d = 0.5
        tt = _t(d)
        tone = (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(4 * np.pi * f * tt)) * np.exp(-tt * 6)
        gain = 0.08 + 0.17 * (tpos - total * 0.25) / (total * 0.75)
        s = int(tpos * SR)
        out[s:s + len(tone)] += tone[: len(out) - s] * gain
    out = out[: int(total * SR)]
    fade = int(2.0 * SR)
    out[-fade:] *= np.linspace(1, 0, fade)
    out[: int(1.0 * SR)] *= np.linspace(0, 1, int(1.0 * SR))
    out = reverb(out, seconds=3.5, decay=2.0, seed=seed, wet=0.5)
    return out / (np.abs(out).max() + 1e-9)


def sfx(kind, seed=0):
    rng = np.random.default_rng(seed)
    if kind == "whoosh":
        d = 0.9
        t = _t(d)
        env = np.sin(np.pi * t / d) ** 2
        cut = 300 + 3500 * env
        y = lowpass(rng.standard_normal(len(t)), cut) * env * 2.5
        return reverb(y, 1.5, 0.8, seed, 0.3)
    if kind == "boom":
        d = 2.5
        t = _t(d)
        f = 48 + 70 * np.exp(-t * 6)
        y = np.tanh(2.5 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-t * 2.2)
        y += lowpass(rng.standard_normal(len(t)), 400) * np.exp(-t * 9) * 2
        return reverb(y, 2.5, 1.5, seed, 0.35)
    if kind == "shimmer":
        d = 2.2
        t = _t(d)
        y = np.zeros_like(t)
        for n in ["C6", "E6", "G6", "B6", "D7", "E7"]:
            ph = rng.uniform(0, 6.28)
            y += np.sin(2 * np.pi * note(n) * t + ph) * (0.6 + 0.4 * np.sin(2 * np.pi * rng.uniform(4, 9) * t + ph))
        y *= np.minimum(1, t / 0.05) * np.exp(-t * 2.0) / 6
        return reverb(y, 3.0, 2.0, seed, 0.6)
    if kind == "riser":
        d = 1.6
        t = _t(d)
        env = (t / d) ** 2
        y = lowpass(rng.standard_normal(len(t)), 200 + 5000 * env) * env * 2
        y += np.sin(2 * np.pi * np.cumsum(200 + 600 * env) / SR) * env * 0.3
        return y
    if kind == "swell":  # barrido suave tipo platillo invertido
        d = 1.8
        t = _t(d)
        env = (t / d) ** 3
        y = lowpass(rng.standard_normal(len(t)), 800 + 7000 * env) * env
        y[-int(0.05 * SR):] *= np.linspace(1, 0, int(0.05 * SR))
        return reverb(y, 2.0, 1.2, seed, 0.4)
    if kind == "chime":  # campanita brillante para el cierre
        d = 3.0
        t = _t(d)
        y = np.zeros_like(t)
        for k, n in enumerate(["E6", "B6", "E7"]):
            f = note(n)
            st = k * 0.09
            tt = np.clip(t - st, 0, None)
            mod = np.sin(2 * np.pi * f * 3.5 * tt) * 2.0 * np.exp(-tt * 3)
            y += np.sin(2 * np.pi * f * tt + mod) * np.exp(-tt * 2.2) * (t >= st)
        return reverb(y / 3, 3.0, 2.2, seed, 0.5)
    raise ValueError(kind)


def read_audio(path):
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "s16le", "-ac", "1",
                          "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768


def write_wav(path, x):
    x = np.clip(x, -1, 1)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())


def mix(voice_path, total, cues, out_path, seed=0):
    """Mezcla voz + musica (que baja cuando hay voz) + efectos en sus tiempos."""
    n = int(total * SR)
    voice = np.zeros(n)
    v = read_audio(voice_path)[:n]
    voice[: len(v)] = v / (np.abs(v).max() + 1e-9) * 0.9
    # Envolvente de la voz para atenuar la musica bajo ella.
    win = int(0.25 * SR)
    env = np.convolve(np.abs(voice), np.ones(win) / win, mode="same")
    duck = 1 - 0.55 * np.clip(env / (env.max() * 0.25 + 1e-9), 0, 1)
    m = music(total, seed) * 0.30 * duck
    fx = np.zeros(n)
    for at, kind in cues:
        s = sfx(kind, seed)
        s = s / (np.abs(s).max() + 1e-9)
        start = int(max(0, at - (len(s) / SR if kind in ("riser", "swell") else 0)) * SR)
        end = min(n, start + len(s))
        fx[start:end] += s[: end - start] * 0.35
    out = voice * 1.0 + m + fx
    out /= max(1.0, np.abs(out).max() / 0.95)
    write_wav(out_path, out)
