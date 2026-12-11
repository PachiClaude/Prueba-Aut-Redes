# Órbita Curiosa: fábrica de reels

Genera reels verticales (1080x1920) de curiosidades del espacio a partir de un guion JSON:
voz IA en español de España, imágenes de la NASA con movimiento lento y subtítulos karaoke
(palabra actual en amarillo).

```
pip install edge-tts
python3 fabrica/make_video.py guiones/01-geminidas.json
```

El vídeo y su descripción (`.txt`) salen en `salida/`.
Necesita `ffmpeg` y acceso a `images-api.nasa.gov`, `images-assets.nasa.gov` y `speech.platform.bing.com`.

## Remotion

En `remotion/` hay un proyecto de [Remotion](https://www.remotion.dev) (vídeos con React) para animaciones más elaboradas.

```
cd remotion && npm install
npm run render -- Prueba out/prueba.mp4
```

Las skills oficiales de Remotion ([remotion-dev/skills](https://github.com/remotion-dev/skills)) están en `.claude/skills/`, así que Claude las usa automáticamente al trabajar en este repositorio.
