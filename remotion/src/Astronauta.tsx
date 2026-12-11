import React from 'react';
import {useCurrentFrame} from 'remotion';

export type Cara = 'neutral' | 'feliz' | 'sorpresa' | 'pensando' | 'guino' | 'cerrados';
export type Prop = 'ninguno' | 'cinta' | 'lupa' | 'bandera' | 'guisante';

// Postura completa del astronauta. Cada escena la calcula fotograma a fotograma.
export type Pose = {
  x: number; // centro del personaje en el lienzo 1080x1920
  y: number;
  rot: number; // giro de todo el cuerpo (grados)
  escala: number;
  mirando: 1 | -1; // 1 = brazo "derecho" hacia la derecha de la pantalla
  cara: Cara;
  brazoD: number; // elevación: 0 colgando, 90 horizontal, 160 arriba; negativo = hacia la cara
  brazoI: number;
  cabeza: number; // inclinación de la cabeza (grados)
  miradaX: number;
  miradaY: number;
  sentado: number; // 0 de pie, 1 sentado
  paso: number; // ciclo de caminar (radianes); NaN = quieto
  jet: number; // 0..1 llama de la mochila
  prop: Prop;
};

export const POSE_BASE: Pose = {
  x: 250,
  y: 1500,
  rot: 0,
  escala: 1,
  mirando: 1,
  cara: 'neutral',
  brazoD: 15,
  brazoI: 15,
  cabeza: 0,
  miradaX: 0,
  miradaY: 0,
  sentado: 0,
  paso: NaN,
  jet: 0,
  prop: 'ninguno',
};

const Objeto: React.FC<{prop: Prop}> = ({prop}) => {
  if (prop === 'cinta')
    return (
      <g transform="translate(86 118)">
        <rect x={-26} y={-26} width={52} height={52} rx={12} fill="#FFD500" stroke="#2b2e55" strokeWidth={5} />
        <circle r={11} fill="#2b2e55" />
      </g>
    );
  if (prop === 'lupa')
    return (
      <g transform="translate(86 112) rotate(180)">
        <rect x={-7} y={-10} width={14} height={60} rx={6} fill="#2b2e55" />
        <circle cx={0} cy={-46} r={38} fill="rgba(180,220,255,0.35)" stroke="#2b2e55" strokeWidth={9} />
        <path d="M -18 -60 Q -8 -72 6 -70" stroke="white" strokeWidth={5} fill="none" opacity={0.8} />
      </g>
    );
  if (prop === 'bandera')
    return (
      <g transform="translate(86 112) rotate(180)">
        <rect x={-5} y={-10} width={10} height={170} rx={5} fill="#d9dbe9" />
        {[0, 1, 2, 3].map((i) =>
          [0, 1, 2].map((j) => (
            <rect key={`${i}${j}`} x={5 + i * 24} y={110 + j * 22} width={24} height={22} fill={(i + j) % 2 ? '#111' : '#fff'} />
          )),
        )}
      </g>
    );
  if (prop === 'guisante')
    return (
      <g transform="translate(86 80)">
        <circle r={24} fill="#5cc84a" />
        <circle cx={-8} cy={-8} r={7} fill="white" opacity={0.6} />
      </g>
    );
  return null;
};

// Astronauta ilustrado original de Órbita Curiosa (SVG). Boca sincronizada con la voz (habla 0..1).
export const Astronauta: React.FC<{pose: Pose; habla: number}> = ({pose, habla}) => {
  const frame = useCurrentFrame();
  const {cara} = pose;
  const ciclo = frame % 96;
  const parpadeo = cara === 'cerrados' ? 0 : ciclo > 90 ? 0.1 : 1;
  const ojoY = cara === 'sorpresa' ? 1.35 : 1;
  const cejaY = cara === 'sorpresa' ? -12 : cara === 'pensando' ? -6 : 0;
  const abre = Math.min(1, habla * 1.6);
  const bocaAlto = cara === 'sorpresa' ? 16 + abre * 10 : 3 + abre * 16;
  const bocaAncho = cara === 'sorpresa' ? 16 : cara === 'feliz' || cara === 'guino' ? 30 : 24;
  const caminando = !Number.isNaN(pose.paso);
  const pD = caminando ? Math.max(0, Math.sin(pose.paso)) * 26 : 0;
  const pI = caminando ? Math.max(0, -Math.sin(pose.paso)) * 26 : 0;
  const balanceo = caminando ? Math.sin(pose.paso) * 22 : 0;
  const s = pose.sentado;
  const llama = pose.jet * (0.8 + 0.2 * Math.sin(frame * 1.7));

  return (
    <svg width={360} height={480} viewBox="-180 -250 360 480" style={{overflow: 'visible', transform: `scaleX(${pose.mirando})`}}>
      <defs>
        <radialGradient id="visor" cx="40%" cy="35%" r="75%">
          <stop offset="0" stopColor="#3b3f7a" />
          <stop offset="1" stopColor="#11122b" />
        </radialGradient>
        <linearGradient id="traje" x1="0" x2="1">
          <stop offset="0" stopColor="#fafafa" />
          <stop offset="1" stopColor="#c9cbe0" />
        </linearGradient>
        <linearGradient id="fuego" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fff6b0" />
          <stop offset="0.4" stopColor="#ffb020" />
          <stop offset="1" stopColor="#ff4d00" stopOpacity={0} />
        </linearGradient>
      </defs>
      {/* llamas de la mochila */}
      {pose.jet > 0.02 ? (
        <>
          <path d={`M -70 135 Q -55 ${135 + 150 * llama} -40 135 Z`} fill="url(#fuego)" />
          <path d={`M 40 135 Q 55 ${135 + 150 * llama} 70 135 Z`} fill="url(#fuego)" />
        </>
      ) : null}
      {/* mochila */}
      <rect x={-95} y={-30} width={190} height={170} rx={40} fill="#9ea2bf" />
      <rect x={-78} y={120} width={44} height={22} rx={8} fill="#6d7194" />
      <rect x={34} y={120} width={44} height={22} rx={8} fill="#6d7194" />
      {/* piernas: de pie, caminando o sentado (en escorzo) */}
      <g transform={`translate(0 ${-pD}) scale(1 ${1 - 0.55 * s})`} style={{transformOrigin: '-36px 120px'}}>
        <rect x={-62} y={120} width={52} height={95} rx={24} fill="url(#traje)" />
      </g>
      <g transform={`translate(0 ${-pI}) scale(1 ${1 - 0.55 * s})`} style={{transformOrigin: '36px 120px'}}>
        <rect x={10} y={120} width={52} height={95} rx={24} fill="url(#traje)" />
      </g>
      <rect x={-66 - 10 * s} y={190 - pD - 52 * s} width={60 + 14 * s} height={30 + 10 * s} rx={14} fill="#FFD500" />
      <rect x={6 - 4 * s} y={190 - pI - 52 * s} width={60 + 14 * s} height={30 + 10 * s} rx={14} fill="#FFD500" />
      {/* brazo izquierdo */}
      <g transform={`rotate(${pose.brazoI + balanceo} -82 -5)`}>
        <rect x={-108} y={-15} width={44} height={120} rx={22} fill="url(#traje)" />
        <circle cx={-86} cy={110} r={22} fill="#FFD500" />
      </g>
      {/* cuerpo */}
      <rect x={-80} y={-40} width={160} height={180} rx={60} fill="url(#traje)" />
      <rect x={-40} y={10} width={80} height={50} rx={12} fill="#2b2e55" />
      <circle cx={-18} cy={35} r={8} fill="#FFD500" opacity={0.6 + 0.4 * Math.sin(frame / 5)} />
      <circle cx={8} cy={35} r={8} fill="#ff5a5a" />
      {/* cabeza */}
      <g transform={`rotate(${pose.cabeza} 0 -35)`}>
        <circle cx={0} cy={-110} r={105} fill="url(#traje)" />
        <ellipse cx={0} cy={-108} rx={80} ry={70} fill="url(#visor)" />
        <ellipse cx={-35} cy={-140} rx={22} ry={11} fill="white" opacity={0.35} transform="rotate(-25 -35 -140)" />
        <g transform={`translate(${pose.miradaX} ${pose.miradaY})`}>
          <line x1={-42} y1={-142 + cejaY} x2={-18} y2={-146 + cejaY + (cara === 'pensando' ? -6 : 0)} stroke="#e8e9ff" strokeWidth={6} strokeLinecap="round" />
          <line x1={18} y1={-146 + cejaY} x2={42} y2={-142 + cejaY} stroke="#e8e9ff" strokeWidth={6} strokeLinecap="round" />
          {cara === 'feliz' ? (
            <>
              <path d="M -42 -118 Q -30 -134 -18 -118" stroke="white" strokeWidth={7} fill="none" strokeLinecap="round" />
              <path d="M 18 -118 Q 30 -134 42 -118" stroke="white" strokeWidth={7} fill="none" strokeLinecap="round" />
            </>
          ) : cara === 'cerrados' ? (
            <>
              <path d="M -42 -120 Q -30 -112 -18 -120" stroke="white" strokeWidth={7} fill="none" strokeLinecap="round" />
              <path d="M 18 -120 Q 30 -112 42 -120" stroke="white" strokeWidth={7} fill="none" strokeLinecap="round" />
            </>
          ) : (
            <>
              <ellipse cx={-30} cy={-120} rx={11} ry={15 * ojoY * parpadeo} fill="white" />
              {cara === 'guino' ? (
                <path d="M 18 -118 Q 30 -126 42 -118" stroke="white" strokeWidth={7} fill="none" strokeLinecap="round" />
              ) : (
                <ellipse cx={30} cy={-120} rx={11} ry={15 * ojoY * parpadeo} fill="white" />
              )}
            </>
          )}
          <circle cx={-52} cy={-92} r={9} fill="#ff7a9a" opacity={0.45} />
          <circle cx={52} cy={-92} r={9} fill="#ff7a9a" opacity={0.45} />
          {cara === 'feliz' || cara === 'guino' ? (
            <path d={`M ${-bocaAncho / 2} -86 Q 0 ${-86 + 14 + bocaAlto} ${bocaAncho / 2} -86 Z`} fill="#ff6b6b" stroke="white" strokeWidth={3} />
          ) : (
            <ellipse cx={cara === 'pensando' ? 8 : 0} cy={-82} rx={bocaAncho / 2} ry={bocaAlto / 2} fill="#ff6b6b" stroke="white" strokeWidth={3} />
          )}
        </g>
        <line x1={0} y1={-215} x2={0} y2={-240} stroke="#c9cbe0" strokeWidth={6} />
        <circle cx={0} cy={-244} r={9} fill="#FFD500" />
      </g>
      {/* brazo derecho (el que gesticula) con su objeto */}
      <g transform={`rotate(${-pose.brazoD - balanceo} 82 -5)`}>
        <rect x={64} y={-15} width={44} height={120} rx={22} fill="url(#traje)" />
        <circle cx={86} cy={110} r={22} fill="#FFD500" />
        <Objeto prop={pose.prop} />
      </g>
    </svg>
  );
};
