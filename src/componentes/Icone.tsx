import React from 'react';
import Svg, {Path} from '@amazon-devices/react-native-svg';
import icones from '../icones.json';

/** Ícone Material do TV Box (os mesmos vetores de res/drawable/ic_*.xml). */
export type NomeIcone = keyof typeof icones;

export const Icone = ({nome, tamanho, cor}: {nome: NomeIcone; tamanho: number; cor: string}) => {
  const i = (icones as Record<string, {v: number[]; p: string[]}>)[nome];
  if (!i) return null;
  return (
    <Svg width={tamanho} height={tamanho} viewBox={`0 0 ${i.v[0]} ${i.v[1]}`}>
      {i.p.map((d, k) => (
        <Path key={k} d={d} fill={cor} />
      ))}
    </Svg>
  );
};
