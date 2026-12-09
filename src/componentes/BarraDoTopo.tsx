import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {TVFocusGuideView} from '@amazon-devices/react-native-kepler';
import {Botao} from './Botao';
import {cores, medidas, s} from '../tema';

export type Aba = 'buscar' | 'inicio' | 'aovivo' | 'ondemand' | 'favoritos' | 'ajustes';

export const ABAS: {id: Aba; rotulo: string}[] = [
  {id: 'buscar', rotulo: 'Buscar'},
  {id: 'inicio', rotulo: 'Início'},
  {id: 'aovivo', rotulo: 'Ao vivo'},
  {id: 'ondemand', rotulo: 'On Demand'},
  {id: 'favoritos', rotulo: 'Favoritos'},
  {id: 'ajustes', rotulo: 'Ajustes'},
];

interface Props {
  aba: Aba;
  aoEscolher: (aba: Aba) => void;
  relogio: string;
}

/** O menu do topo, igual ao do TV Box: as partes do app e o relógio. */
export const BarraDoTopo = ({aba, aoEscolher, relogio}: Props) => (
  <View style={estilos.barra}>
    <Text style={estilos.marca}>Saimo</Text>
    <TVFocusGuideView autoFocus style={estilos.abas}>
      {ABAS.map((a) => (
        <Botao
          key={a.id}
          testID={`aba-${a.id}`}
          rotulo={a.rotulo}
          ativo={a.id === aba}
          focoInicial={a.id === aba}
          aoEscolher={() => aoEscolher(a.id)}
        />
      ))}
    </TVFocusGuideView>
    <Text style={estilos.relogio}>{relogio}</Text>
  </View>
);

const estilos = StyleSheet.create({
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: medidas.margem,
    paddingTop: s(48),
    paddingBottom: s(24),
  },
  marca: {
    color: cores.acento,
    fontSize: s(51),
    fontWeight: '700',
    marginRight: s(60),
  },
  abas: {
    flexDirection: 'row',
    flex: 1,
  },
  relogio: {
    color: cores.texto,
    fontSize: s(45),
    fontWeight: '500',
  },
});
