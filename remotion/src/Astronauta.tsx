import React from 'react';
import {interpolate, useCurrentFrame} from 'remotion';

export type Cara = 'neutral' | 'feliz' | 'sorpresa' | 'pensando' | 'guino';
export type Gesto = 'ninguno' | 'senalar' | 'saludar';

// Astronauta ilustrado original de Órbita Curiosa (SVG). Boca sincronizada con la voz (habla 0..1).
export const Astronauta: React.FC<{
  cara: Cara;
  gesto: Gesto;
  habla: number;
  mirando: 1 | -1;
  frameEscena: number;
}> = ({cara, gesto, habla, mirando, frameEscena}) => {
  const frame = useCurrentFrame();
  // Parpadeo cada ~3,2 s
  const ciclo = frame % 96;
  const parpadeo = ciclo > 90 ? 0.1 : 1;
  const ojoY = cara === 'sorpresa' ? 1.35 : cara === 'feliz' ? 0.75 : 1;
  const cejaY = cara === 'sorpresa' ? -12 : cara === 'pensando' ? -6 : 0;
  const miradaX = cara === 'pensando' ? 6 : 0;
  const miradaY = cara === 'pensando' ? -6 : 0;
  // Boca: forma base segun la cara + apertura al hablar
  const abre = Math.min(1, habla * 1.6);
  const bocaAlto = cara === 'sorpresa' ? 16 + abre * 10 : 3 + abre * 16;
  const bocaAncho = cara === 'sorpresa' ? 16 : cara === 'feliz' || cara === 'guino' ? 30 : 24;
  // Brazo derecho (el que gesticula)
  let brazo = 20;
  if (gesto === 'senalar') {
    brazo = interpolate(frameEscena, [0, 10], [20, -125], {extrapolateRight: 'clamp'});
  } else if (gesto === 'saludar') {
    brazo = -140 + Math.sin(frame / 4) * 22;
  }
  const brazoIzq = -20 + Math.sin(frame / 18) * 6;

  return (
    <svg width={360} height={460} viewBox="-180 -230 360 460" style={{overflow: 'visible', transform: `scaleX(${mirando})`}}>
      <defs>
        <radialGradient id="visor" cx="40%" cy="35%" r="75%">
          <stop offset="0" stopColor="#3b3f7a" />
          <stop offset="1" stopColor="#11122b" />
        </radialGradient>
        <linearGradient id="traje" x1="0" x2="1">
          <stop offset="0" stopColor="#fafafa" />
          <stop offset="1" stopColor="#c9cbe0" />
        </linearGradient>
      </defs>
      {/* mochila */}
      <rect x={-95} y={-30} width={190} height={170} rx={40} fill="#9ea2bf" />
      {/* piernas */}
      <rect x={-62} y={120} width={52} height={95} rx={24} fill="url(#traje)" />
      <rect x={10} y={120} width={52} height={95} rx={24} fill="url(#traje)" />
      <rect x={-66} y={190} width={60} height={30} rx={14} fill="#FFD500" />
      <rect x={6} y={190} width={60} height={30} rx={14} fill="#FFD500" />
      {/* brazo izquierdo */}
      <g transform={`rotate(${brazoIzq} -82 -5)`}>
        <rect x={-108} y={-15} width={44} height={120} rx={22} fill="url(#traje)" />
        <circle cx={-86} cy={110} r={22} fill="#FFD500" />
      </g>
      {/* cuerpo */}
      <rect x={-80} y={-40} width={160} height={180} rx={60} fill="url(#traje)" />
      <rect x={-40} y={10} width={80} height={50} rx={12} fill="#2b2e55" />
      <circle cx={-18} cy={35} r={8} fill="#FFD500" />
      <circle cx={8} cy={35} r={8} fill="#ff5a5a" />
      {/* brazo derecho */}
      <g transform={`rotate(${brazo} 82 -5)`}>
        <rect x={64} y={-15} width={44} height={120} rx={22} fill="url(#traje)" />
        <circle cx={86} cy={110} r={22} fill="#FFD500" />
      </g>
      {/* casco */}
      <circle cx={0} cy={-110} r={105} fill="url(#traje)" />
      <ellipse cx={0} cy={-108} rx={80} ry={70} fill="url(#visor)" />
      <ellipse cx={-35} cy={-140} rx={22} ry={11} fill="white" opacity={0.35} transform="rotate(-25 -35 -140)" />
      {/* cara */}
      <g transform={`translate(${miradaX} ${miradaY})`}>
        <line x1={-42} y1={-142 + cejaY} x2={-18} y2={-146 + cejaY + (cara === 'pensando' ? -6 : 0)} stroke="#e8e9ff" strokeWidth={6} strokeLinecap="round" />
        <line x1={18} y1={-146 + cejaY} x2={42} y2={-142 + cejaY} stroke="#e8e9ff" strokeWidth={6} strokeLinecap="round" />
        {cara === 'feliz' ? (
          <>
            <path d="M -42 -118 Q -30 -134 -18 -118" stroke="white" strokeWidth={7} fill="none" strokeLinecap="round" />
            <path d="M 18 -118 Q 30 -134 42 -118" stroke="white" strokeWidth={7} fill="none" strokeLinecap="round" />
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
        {/* mejillas */}
        <circle cx={-52} cy={-92} r={9} fill="#ff7a9a" opacity={0.45} />
        <circle cx={52} cy={-92} r={9} fill="#ff7a9a" opacity={0.45} />
        {/* boca */}
        {cara === 'feliz' || cara === 'guino' ? (
          <path
            d={`M ${-bocaAncho / 2} -86 Q 0 ${-86 + 14 + bocaAlto} ${bocaAncho / 2} -86 Z`}
            fill="#ff6b6b"
            stroke="white"
            strokeWidth={3}
          />
        ) : (
          <ellipse cx={cara === 'pensando' ? 8 : 0} cy={-82} rx={bocaAncho / 2} ry={bocaAlto / 2} fill="#ff6b6b" stroke="white" strokeWidth={3} />
        )}
      </g>
      {/* antena */}
      <line x1={0} y1={-215} x2={0} y2={-240} stroke="#c9cbe0" strokeWidth={6} />
      <circle cx={0} cy={-244} r={9} fill="#FFD500" />
    </svg>
  );
};
