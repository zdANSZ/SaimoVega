import React from 'react';
import {StyleSheet} from 'react-native';
import Svg, {Defs, LinearGradient, Rect, Stop} from '@amazon-devices/react-native-svg';

/**
 * Fundo em degradê (os bg_*.xml de gradiente do TV Box). `angulo` 90 = de
 * baixo para cima, 0 = da esquerda para a direita, como no Android.
 */
export const Degrade = ({cores, angulo}: {cores: [string, string, string]; angulo: 0 | 90}) => {
  const id = `g${angulo}${cores.join('').replace(/[^a-z0-9]/gi, '')}`;
  const [x2, y1] = angulo === 90 ? ['0', '1'] : ['1', '0'];
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1={y1} x2={x2} y2="0">
          <Stop offset="0" stopColor={cores[0].slice(0, 7)} stopOpacity={parseInt(cores[0].slice(7, 9) || 'ff', 16) / 255} />
          <Stop offset="0.5" stopColor={cores[1].slice(0, 7)} stopOpacity={parseInt(cores[1].slice(7, 9) || 'ff', 16) / 255} />
          <Stop offset="1" stopColor={cores[2].slice(0, 7)} stopOpacity={parseInt(cores[2].slice(7, 9) || 'ff', 16) / 255} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
};
