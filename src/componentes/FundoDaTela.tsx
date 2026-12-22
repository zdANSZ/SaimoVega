import React, {useEffect, useState} from 'react';
import {Image, StyleSheet, View} from 'react-native';
import {Degrade} from './Degrade';

/**
 * A imagem do título em foco, na tela inteira. Fica na raiz do app, por trás do
 * menu: com ele numa beirada (tema), a imagem desenhada dentro da página parava
 * na faixa dele.
 */
type Imagem = {uri: string; borrar: boolean} | null;
let atual: Imagem = null;
let ouvinte: null | ((i: Imagem) => void) = null;

const mostrar = (i: Imagem) => {
  atual = i;
  ouvinte?.(i);
};

/** Chamado pela página dona da imagem; ao sair dela, a imagem some. */
export const useFundoDaTela = (uri: string | undefined, borrar: boolean) => {
  useEffect(() => mostrar(uri ? {uri, borrar} : null), [uri, borrar]);
  useEffect(() => () => mostrar(null), []);
};

export const FundoDaTela = () => {
  const [i, setI] = useState<Imagem>(atual);
  useEffect(() => {
    ouvinte = setI;
    setI(atual);
    return () => {
      ouvinte = null;
    };
  }, []);
  if (!i) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image source={{uri: i.uri}} style={estilos.imagem} resizeMode="cover" blurRadius={i.borrar ? 6 : 0} />
      <Degrade angulo={0} cores={['#0b0e14ff', '#0b0e14cc', '#0b0e1433']} />
      <Degrade angulo={90} cores={['#0b0e14ff', '#0b0e14aa', '#0b0e1400']} />
    </View>
  );
};

const estilos = StyleSheet.create({imagem: {...StyleSheet.absoluteFillObject, opacity: 0.55}});
