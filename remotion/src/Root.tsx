import {Composition} from 'remotion';
import {Prueba} from './Prueba';
import {Reel, ReelProps} from './Reel';

const vacio: ReelProps = {
  carpeta: 'demo',
  planos: [],
  escenas: [{start: 0, end: 5}],
  palabras: [],
  envolvente: [],
  handle: '@orbita.curiosa0',
  duracion: 5,
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="Prueba" component={Prueba} durationInFrames={150} fps={30} width={1080} height={1920} />
      <Composition
        id="Reel"
        component={Reel}
        durationInFrames={150}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={vacio}
        calculateMetadata={({props}) => ({durationInFrames: Math.ceil(props.duracion * 30)})}
      />
    </>
  );
};
