import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {Astronauta, Cara, Gesto} from './Astronauta';

const AMARILLO = '#FFD500';
const FUENTE = 'Inter, "Inter Display", sans-serif';

export type Palabra = {text: string; start: number; end: number};
export type Dato = {
  tipo: 'numero' | 'linea' | 'etiqueta' | 'tachado' | 'siguenos';
  valor?: number;
  prefijo?: string;
  unidad?: string;
  texto?: string;
  sub?: string;
};
export type Escena = {
  start: number;
  end: number;
  dato?: Dato;
  personaje?: {cara: Cara; pos: 'izquierda' | 'derecha' | 'centro'; gesto?: Gesto};
};
export type Plano = {src: string; start: number; end: number};
export type ReelProps = {
  carpeta: string;
  planos: Plano[];
  escenas: Escena[];
  palabras: Palabra[];
  envolvente: number[];
  handle: string;
  duracion: number;
};

// ---------- Datos en pantalla ----------

const NumeroGrande: React.FC<{dato: Dato; f: number}> = ({dato, f}) => {
  const {fps} = useVideoConfig();
  const ent = spring({frame: f, fps, config: {damping: 13, mass: 0.8}});
  const giro = interpolate(ent, [0, 1], [95, 0]);
  const blur = interpolate(f, [0, 10], [18, 0], {extrapolateRight: 'clamp'});
  const cuenta = Math.round(
    interpolate(f, [0, 22], [0, dato.valor ?? 0], {extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)}),
  );
  const unidad = spring({frame: f - 8, fps, config: {damping: 15}});
  return (
    <div style={{position: 'absolute', top: 560, width: '100%', textAlign: 'center', perspective: 900}}>
      <div
        style={{
          fontFamily: FUENTE,
          fontWeight: 900,
          fontSize: 260,
          lineHeight: 1,
          color: 'white',
          transform: `rotateX(${giro}deg) scale(${interpolate(ent, [0, 1], [1.6, 1])})`,
          filter: `blur(${blur}px) drop-shadow(0 12px 30px rgba(0,0,0,0.8))`,
          letterSpacing: -6,
        }}
      >
        <span style={{color: AMARILLO}}>{dato.prefijo ?? ''}</span>
        {cuenta}
      </div>
      {dato.unidad ? (
        <div
          style={{
            fontFamily: FUENTE,
            fontWeight: 900,
            fontSize: 84,
            color: 'white',
            marginTop: 6,
            opacity: unidad,
            transform: `translateY(${interpolate(unidad, [0, 1], [40, 0])}px)`,
            textShadow: '0 6px 20px rgba(0,0,0,0.8)',
          }}
        >
          {dato.unidad}
        </div>
      ) : null}
      {dato.sub ? (
        <div style={{fontFamily: FUENTE, fontWeight: 800, fontSize: 52, color: AMARILLO, opacity: unidad, marginTop: 8}}>
          {dato.sub}
        </div>
      ) : null}
    </div>
  );
};

const LineaDiscontinua: React.FC<{f: number}> = ({f}) => {
  // Línea de medida: un tramo encima de la cifra y otro debajo, con remates
  const prog = interpolate(f, [0, 18], [0, 1], {extrapolateRight: 'clamp', easing: Easing.out(Easing.quad)});
  const tramos: [number, number][] = [[150, 520], [950, 1110]];
  return (
    <svg style={{position: 'absolute', left: 0, top: 0}} width={1080} height={1920}>
      {tramos.map(([a, b], i) => {
        const fin = i === 0 ? b - (b - a) * prog : a + (b - a) * prog;
        const ini = i === 0 ? b : a;
        return (
          <g key={i}>
            <line x1={540} y1={ini} x2={540} y2={fin} stroke={AMARILLO} strokeWidth={10} strokeDasharray="34 26" strokeDashoffset={-f * 2} strokeLinecap="round" />
            <circle cx={540} cy={fin} r={14 * prog} fill={AMARILLO} />
          </g>
        );
      })}
    </svg>
  );
};

const Etiqueta: React.FC<{dato: Dato; f: number}> = ({dato, f}) => {
  const {fps} = useVideoConfig();
  const s = spring({frame: f, fps, config: {damping: 11}});
  return (
    <div style={{position: 'absolute', top: 600, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
      <div
        style={{
          background: AMARILLO,
          color: '#10112a',
          fontFamily: FUENTE,
          fontWeight: 900,
          fontSize: 130,
          padding: '10px 48px',
          borderRadius: 28,
          transform: `scale(${s}) rotate(${interpolate(s, [0, 1], [-12, -3])}deg)`,
          boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
        }}
      >
        {dato.texto}
      </div>
      {dato.sub ? (
        <div
          style={{
            fontFamily: FUENTE,
            fontWeight: 900,
            fontSize: 92,
            color: 'white',
            marginTop: 26,
            letterSpacing: 4,
            opacity: interpolate(f, [8, 18], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
            textShadow: '0 6px 20px rgba(0,0,0,0.8)',
          }}
        >
          {dato.sub}
        </div>
      ) : null}
    </div>
  );
};

const Tachado: React.FC<{dato: Dato; f: number}> = ({dato, f}) => {
  const {fps} = useVideoConfig();
  const s = spring({frame: f, fps, config: {damping: 12}});
  const raya = interpolate(f, [22, 32], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const temblor = f > 32 && f < 42 ? Math.sin(f * 2.5) * 10 : 0;
  return (
    <div style={{position: 'absolute', top: 640, width: '100%', textAlign: 'center', transform: `translateX(${temblor}px)`}}>
      <div style={{display: 'inline-block', position: 'relative', transform: `scale(${s})`}}>
        <div style={{fontFamily: FUENTE, fontWeight: 900, fontSize: 170, color: 'white', textShadow: '0 8px 24px rgba(0,0,0,0.8)'}}>
          {dato.texto}
        </div>
        <div
          style={{
            position: 'absolute',
            left: -20,
            top: '50%',
            height: 26,
            width: `${raya * 110}%`,
            background: '#ff4d4d',
            borderRadius: 13,
            transform: 'rotate(-8deg)',
            boxShadow: '0 0 30px rgba(255,77,77,0.8)',
          }}
        />
      </div>
    </div>
  );
};

const Siguenos: React.FC<{f: number; handle: string}> = ({f, handle}) => {
  const {fps} = useVideoConfig();
  const s = spring({frame: f, fps, config: {damping: 8}});
  const pulso = 1 + 0.05 * Math.sin(f / 4);
  return (
    <div style={{position: 'absolute', top: 470, width: '100%', textAlign: 'center'}}>
      <div style={{fontFamily: FUENTE, fontWeight: 900, fontSize: 150, color: 'white', transform: `scale(${s})`, textShadow: '0 8px 30px rgba(0,0,0,0.9)'}}>
        SÍGUENOS
      </div>
      <div
        style={{
          display: 'inline-block',
          marginTop: 24,
          background: AMARILLO,
          color: '#10112a',
          fontFamily: FUENTE,
          fontWeight: 900,
          fontSize: 66,
          padding: '14px 40px',
          borderRadius: 60,
          transform: `scale(${interpolate(f, [6, 16], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) * pulso})`,
        }}
      >
        {handle}
      </div>
    </div>
  );
};

const DatoEnPantalla: React.FC<{dato: Dato; f: number; handle: string}> = ({dato, f, handle}) => {
  if (dato.tipo === 'numero') return <NumeroGrande dato={dato} f={f} />;
  if (dato.tipo === 'linea')
    return (
      <>
        <LineaDiscontinua f={f} />
        <NumeroGrande dato={dato} f={f - 6} />
      </>
    );
  if (dato.tipo === 'etiqueta') return <Etiqueta dato={dato} f={f} />;
  if (dato.tipo === 'tachado') return <Tachado dato={dato} f={f} />;
  return <Siguenos f={f} handle={handle} />;
};

// ---------- Subtítulos karaoke ----------

const Subtitulos: React.FC<{palabras: Palabra[]}> = ({palabras}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  // Grupos de hasta 3 palabras, cortando en pausas
  const grupos: Palabra[][] = [];
  let cur: Palabra[] = [];
  palabras.forEach((w, i) => {
    cur.push(w);
    const nx = palabras[i + 1];
    if (cur.length === 3 || !nx || nx.start - w.end > 0.25) {
      grupos.push(cur);
      cur = [];
    }
  });
  const g = grupos.find((gr, i) => t >= gr[0].start && t < (grupos[i + 1]?.[0].start ?? gr[gr.length - 1].end + 0.6));
  if (!g) return null;
  const desde = Math.round(g[0].start * fps);
  const pop = spring({frame: frame - desde, fps, config: {damping: 14, mass: 0.5}});
  return (
    <div style={{position: 'absolute', bottom: 700, width: '100%', textAlign: 'center', transform: `scale(${interpolate(pop, [0, 1], [0.85, 1])})`}}>
      {g.map((w, i) => (
        <span
          key={i}
          style={{
            fontFamily: FUENTE,
            fontWeight: 900,
            fontSize: 76,
            margin: '0 12px',
            color: t >= w.start && t < (g[i + 1]?.start ?? w.end + 0.3) ? AMARILLO : 'white',
            WebkitTextStroke: '3px black',
            paintOrder: 'stroke',
            textShadow: '0 6px 16px rgba(0,0,0,0.9)',
          }}
        >
          {w.text}
        </span>
      ))}
    </div>
  );
};

// ---------- Composición ----------

const POS = {izquierda: 230, derecha: 850, centro: 540};

export const Reel: React.FC<ReelProps> = ({carpeta, planos, escenas, palabras, envolvente, handle}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const idx = Math.max(0, escenas.findIndex((e) => t >= e.start && t < e.end));
  const esc = escenas[idx];
  const prev = escenas[Math.max(0, idx - 1)];
  const fEsc = frame - Math.round(esc.start * fps);
  // Personaje: se desplaza a su nueva posición al cambiar de escena
  const xA = POS[prev.personaje?.pos ?? 'izquierda'];
  const xB = POS[esc.personaje?.pos ?? 'izquierda'];
  const viaje = idx === 0 ? 1 : spring({frame: fEsc, fps, config: {damping: 16}});
  const x = interpolate(viaje, [0, 1], [xA, xB]);
  const flota = Math.sin(frame / 14) * 14;
  const entrada = spring({frame, fps, config: {damping: 14}});
  const habla = envolvente[Math.min(frame, envolvente.length - 1)] ?? 0;
  const mirando = x > 540 ? -1 : 1;

  return (
    <AbsoluteFill style={{backgroundColor: 'black'}}>
      {planos.map((p, i) => (
        <Sequence key={i} from={Math.round(p.start * fps)} durationInFrames={Math.max(1, Math.round((p.end - p.start) * fps))}>
          <OffthreadVideo src={staticFile(`${carpeta}/${p.src}`)} muted />
        </Sequence>
      ))}
      {/* Destello suave en cada cambio de escena */}
      <AbsoluteFill style={{background: 'white', opacity: interpolate(fEsc, [0, 6], [idx === 0 ? 0 : 0.35, 0], {extrapolateRight: 'clamp'})}} />
      {esc.dato ? (
        <Sequence key={`d${idx}`} from={Math.round(esc.start * fps)}>
          <DatoEnPantalla dato={esc.dato} f={fEsc} handle={handle} />
        </Sequence>
      ) : null}
      <Subtitulos palabras={palabras} />
      <div
        style={{
          position: 'absolute',
          left: x - 180,
          top: 1440 + flota + interpolate(entrada, [0, 1], [600, 0]),
          transform: `rotate(${Math.sin(frame / 20) * 4 + (viaje < 1 ? (xB - xA) * 0.02 * (1 - viaje) : 0)}deg) scale(1.0)`,
        }}
      >
        <Astronauta
          cara={esc.personaje?.cara ?? 'neutral'}
          gesto={esc.personaje?.gesto ?? 'ninguno'}
          habla={habla}
          mirando={mirando as 1 | -1}
          frameEscena={fEsc}
        />
      </div>
      <Audio src={staticFile(`${carpeta}/mezcla.wav`)} />
    </AbsoluteFill>
  );
};
