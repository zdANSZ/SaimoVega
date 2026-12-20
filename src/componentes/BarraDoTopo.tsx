import React, {useEffect, useRef, useState} from 'react';
import {Animated, Easing, Pressable, StyleSheet, Text, View} from 'react-native';
import {TVFocusGuideView} from '@amazon-devices/react-native-kepler';
import {Icone, NomeIcone} from './Icone';
import {cores, dp} from '../tema';
import {LOJA} from '../versao';
import {AvatarDoPerfil} from '../telas/PerfisTela';

export type Aba =
  | 'perfil'
  | 'buscar'
  | 'inicio'
  | 'aovivo'
  | 'eventos'
  | 'ondemand'
  | 'favoritos'
  | 'radios'
  | 'apoie'
  | 'ajustes';

/** As abas do menu do topo, na ordem e com os ícones do TV Box (MenuGlobal.kt). */
type ItemAba = {id: Aba; rotulo: string; icone: NomeIcone; soIcone?: boolean};
export const ABAS: ItemAba[] = ([] as ItemAba[]).concat([
  {id: 'buscar', rotulo: 'Buscar', icone: 'search'},
  {id: 'inicio', rotulo: 'Início', icone: 'home'},
  {id: 'aovivo', rotulo: 'Ao vivo', icone: 'live_tv'},
  {id: 'eventos', rotulo: 'Eventos', icone: 'football'},
  {id: 'ondemand', rotulo: 'On Demand', icone: 'movie'},
  {id: 'favoritos', rotulo: 'Favoritos', icone: 'star'},
  {id: 'radios', rotulo: 'Rádios', icone: 'radio'},
  {id: 'apoie', rotulo: 'Apoie', icone: 'favorite'},
  {id: 'ajustes', rotulo: 'Ajustes', icone: 'settings', soIcone: true},
]).filter((a) => !LOJA || (a.id !== 'apoie' && a.id !== 'eventos'));

const ESCURO = '#0b0e14';

const AbaDoMenu = ({
  rotulo,
  icone,
  soIcone,
  atual,
  focoInicial,
  aoEscolher,
}: {
  rotulo: string;
  icone: NomeIcone;
  soIcone?: boolean;
  atual: boolean;
  focoInicial: boolean;
  aoEscolher: () => void;
}) => {
  const [foco, setFoco] = useState(false);
  const cor = foco ? ESCURO : cores.texto;
  return (
    <Pressable
      role="button"
      aria-label={rotulo}
      hasTVPreferredFocus={focoInicial}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[estilos.aba, atual && estilos.abaAtual, foco && estilos.abaFoco]}>
      <Icone nome={icone} tamanho={soIcone ? dp(21) : dp(17)} cor={cor} />
      {soIcone ? null : <Text style={[estilos.abaTexto, {color: cor}]}>{rotulo}</Text>}
    </Pressable>
  );
};

/**
 * Apoie: a cor corre pelo arco-íris (4 s por volta) e a aba pulsa de leve,
 * como no TV Box. Com foco fica branca, igual às outras.
 */
const AbaApoie = ({aoEscolher}: {aoEscolher: () => void}) => {
  const [foco, setFoco] = useState(false);
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // A cor de fundo não anima pelo driver nativo: fica no JS (é uma aba só).
    // eslint-disable-next-line @amazon-devices/kepler/animated
    const laco = Animated.loop(Animated.timing(t, {toValue: 1, duration: 4000, easing: Easing.linear, useNativeDriver: false}));
    laco.start();
    return () => laco.stop();
  }, [t]);
  const fundo = t.interpolate({
    inputRange: [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1],
    outputRange: ['#f2436f', '#f2a443', '#d6f243', '#43f2a4', '#43a4f2', '#a443f2', '#f2436f'],
  });
  const pulso = t.interpolate({
    inputRange: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1],
    outputRange: [1, 1.05, 1, 0.95, 1, 1.05, 1, 0.95, 1, 1.05, 1],
  });
  const cor = foco ? ESCURO : cores.texto;
  return (
    <Pressable
      role="button"
      aria-label="Apoie"
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}>
      <Animated.View
        style={[estilos.aba, {backgroundColor: foco ? cores.texto : fundo, transform: [{scale: foco ? 1 : pulso}]}]}>
        <Icone nome="favorite" tamanho={dp(17)} cor={cor} />
        <Text style={[estilos.abaTexto, {color: cor}]}>Apoie</Text>
      </Animated.View>
    </Pressable>
  );
};

interface Props {
  aba: Aba;
  aoEscolher: (aba: Aba) => void;
  relogio: string;
}

/** O menu do topo do TV Box: avatar do perfil, as abas e o relógio. */
export const BarraDoTopo = ({aba, aoEscolher, relogio}: Props) => {
  const [focoPerfil, setFocoPerfil] = useState(false);
  return (
    <View style={estilos.barra}>
      <TVFocusGuideView autoFocus style={estilos.abas}>
      <Pressable
        role="button"
        aria-label="Trocar de perfil"
        onFocus={() => setFocoPerfil(true)}
        onBlur={() => setFocoPerfil(false)}
        onPress={() => aoEscolher('perfil')}
        style={[estilos.perfil, focoPerfil && estilos.perfilFoco]}>
        <AvatarDoPerfil tamanho={dp(24)} />
      </Pressable>
        {ABAS.map((a) =>
          a.id === 'apoie' ? (
            <AbaApoie key={a.id} aoEscolher={() => aoEscolher('apoie')} />
          ) : (
            <AbaDoMenu
              key={a.id}
              rotulo={a.rotulo}
              icone={a.icone}
              soIcone={a.soIcone}
              atual={a.id === aba}
              focoInicial={a.id === aba}
              aoEscolher={() => aoEscolher(a.id)}
            />
          ),
        )}
      </TVFocusGuideView>
      <Text style={estilos.relogio}>{relogio}</Text>
    </View>
  );
};

const estilos = StyleSheet.create({
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: dp(40),
    paddingRight: dp(40),
    paddingTop: dp(18),
    paddingBottom: dp(4),
  },
  perfil: {width: dp(32), height: dp(32), padding: dp(2), marginRight: dp(6), borderRadius: dp(9), borderWidth: dp(2), borderColor: 'transparent'},
  perfilFoco: {borderColor: cores.texto, transform: [{scale: 1.12}]},
  perfilImagem: {width: '100%', height: '100%', borderRadius: dp(6)},
  abas: {flexDirection: 'row', flex: 1, alignItems: 'center'},
  aba: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: dp(8),
    paddingVertical: dp(6),
    marginRight: dp(1),
    borderRadius: dp(100),
  },
  abaAtual: {backgroundColor: 'rgba(255,255,255,0.12)'},
  abaFoco: {backgroundColor: cores.texto},
  abaTexto: {fontSize: dp(15), fontWeight: '500', marginLeft: dp(6)},
  relogio: {color: cores.texto, fontSize: dp(18), marginLeft: dp(12)},
});
