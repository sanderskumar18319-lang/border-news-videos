import React from 'react';
import {Composition} from 'remotion';
import '@fontsource/mukta/600.css';
import '@fontsource/mukta/700.css';
import '@fontsource/mukta/800.css';
import {Duniya} from './Duniya';
import data from './data.json';

export const FPS = 30;

export const Root: React.FC = () => (
  <>
    <Composition
      id="Duniya"
      component={Duniya}
      durationInFrames={Math.ceil((data as any).total * FPS)}
      fps={FPS}
      width={1920}
      height={1080}
    />
  </>
);
