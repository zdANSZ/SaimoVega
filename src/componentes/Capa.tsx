import {folha} from '../tema_saimo/folha';
import {Acumulo, estourarEm} from '../tema_saimo/Efeitos';
import React, {memo, useRef, useState} from 'react';
import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import {cores, dp} from '../tema';

/**
 * Uma capa na fileira (item_capa.xml do TV Box): 136dp de largura, pôster 2:3
 * de 190dp, contorno ciano no foco (row_focus.xml). Sem capa, a inicial do
 * título segura o lugar; `progresso` (0–1) é a barra de onde parou.
 */
export const LARGURA_CAPA = dp(136) + dp(16);

interface Props {
  titulo: string;
  capa: string;
  progresso?: number;
  focoInicial?: boolean;
  aoFocar?: () => void;
  aoEscolher: () => void;
}

export const Capa = memo(({titulo, capa, progresso, focoInicial, aoFocar, aoEscolher}: Props) => {
  const [foco, setFoco] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const meu = useRef<View>(null);
  const inicial = (titulo.trim()[0] || '#').toUpperCase();
  return (
    <Pressable
      ref={meu}
      role="button"
      aria-label={titulo}
      hasTVPreferredFocus={focoInicial}
      onFocus={() => {
        setFoco(true);
        aoFocar?.();
      }}
      onBlur={() => setFoco(false)}
      onPress={() => {
        estourarEm(meu.current);
        aoEscolher();
      }}
      style={[estilos.caixa, foco && estilos.foco]}>
      <View style={estilos.poster}>
        <Text style={estilos.inicial}>{inicial}</Text>
        {capa && !falhou ? (
          <Image source={{uri: capa}} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFalhou(true)} />
        ) : null}
        {progresso && progresso > 0 ? (
          <View style={estilos.trilho}>
            <View style={[estilos.barra, {width: `${Math.min(100, Math.round(progresso * 100))}%`}]} />
          </View>
        ) : null}
      </View>
      <Text numberOfLines={2} style={estilos.nome}>
        {titulo}
      </Text>
      <Acumulo />
    </Pressable>
  );
});

const estilos = folha({
  caixa: {
    width: dp(136),
    margin: dp(8),
    padding: dp(6),
    borderRadius: dp(14),
    borderWidth: dp(3),
    borderColor: 'transparent',
  },
  foco: {borderColor: cores.acento, backgroundColor: 'rgba(255,255,255,0.15)'},
  poster: {
    height: dp(190) - dp(6),
    borderRadius: dp(10),
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inicial: {color: cores.acento, fontSize: dp(34), fontWeight: '500'},
  trilho: {position: 'absolute', left: 0, right: 0, bottom: 0, height: dp(4), backgroundColor: 'rgba(255,255,255,0.25)'},
  barra: {height: dp(4), backgroundColor: cores.acento},
  nome: {marginTop: dp(7), color: cores.texto, fontSize: dp(15), lineHeight: dp(19), minHeight: dp(38)},
});
