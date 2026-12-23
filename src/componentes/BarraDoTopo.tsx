import {folha} from '../tema_saimo/folha';
import {iconeDoTema, Temas, textoDoTema} from '../tema_saimo/loja';
import {estourarEm, Acumulo} from '../tema_saimo/Efeitos';
import React, {createContext, useContext, useEffect, useRef, useState} from 'react';
import {Animated, Easing, Image, Pressable, Text, View} from 'react-native';
import {TVFocusGuideView} from '@amazon-devices/react-native-kepler';
import {Icone, NomeIcone} from './Icone';
import ICONES from '../icones.json';
import {cores, dp} from '../tema';
import {LOJA} from '../versao';
import {FundoDoTema, LugarDoMenu, lugarDoMenu} from '../tema_saimo/disposicao';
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


/** O nome da aba no formato dos temas. */
const SECAO: Partial<Record<Aba, string>> = {buscar: 'busca', aovivo: 'aoVivo', ondemand: 'filmes'};
const secaoDe = (id: Aba) => SECAO[id] ?? id;

/** "material:nome" do tema, quando o app tem o desenho com esse nome. */
function materialDoTema(chave: string): NomeIcone | undefined {
  const v = Temas.atual?.tema.icones?.mapa?.[chave];
  const nome = (typeof v === 'string' ? v : v?.material)?.replace('material:', '');
  return nome && nome in ICONES ? (nome as NomeIcone) : undefined;
}

/** As abas como o tema quer: sem as escondidas, na ordem dele. */
function abasDoTema(): ItemAba[] {
  const menu = Temas.atual?.tema.layout?.menu;
  const lugar = (a: ItemAba, i: number) => {
    const n = menu?.ordem?.indexOf(secaoDe(a.id)) ?? -1;
    return n < 0 ? 100 + i : n;
  };
  return ABAS.map((a, i) => ({a, n: lugar(a, i)}))
    .filter((x) => x.a.id === 'ajustes' || !menu?.ocultar?.includes(secaoDe(x.a.id)))
    .sort((x, y) => x.n - y.n)
    .map((x) => x.a);
}

/** No Ao vivo em painéis o menu mora num painel: o lugar dele vem de lá, não de `layout.menu`. */
const Lugar = createContext<LugarDoMenu | null>(null);
const useLugar = () => useContext(Lugar) ?? lugarDoMenu();

/** Ajustes de uma aba quando o tema muda o menu de lugar. */
function formaDaAba(l: LugarDoMenu | null) {
  if (!l) return null;
  const em = l.eixo === 'vertical';
  return {
    paddingVertical: dp(em ? 5 * l.escala : 6 * l.escala),
    paddingHorizontal: dp(em ? 10 : 8),
    marginRight: em ? 0 : dp(l.espacamento),
    marginBottom: em ? dp(l.espacamento) : 0,
    ...(em ? {alignSelf: 'stretch' as const, justifyContent: l.estilo === 'icones' ? ('center' as const) : ('flex-start' as const)} : null),
  };
}

const AbaDoMenu = ({
  chave,
  rotulo,
  icone,
  soIcone,
  atual,
  focoInicial,
  aoEscolher,
}: {
  chave: string;
  rotulo: string;
  icone: NomeIcone;
  soIcone?: boolean;
  atual: boolean;
  focoInicial: boolean;
  aoEscolher: () => void;
}) => {
  const [foco, setFoco] = useState(false);
  const cor = foco ? cores.fundo : cores.texto;
  const meu = useRef<View>(null);
  const figura = iconeDoTema(chave);
  const l = useLugar();
  const k = l?.escala ?? 1;
  const lado = (soIcone ? dp(21) : dp(17)) * k;
  const semIcone = l?.estilo === 'texto' && !soIcone;
  const semTexto = soIcone || l?.estilo === 'icones';
  return (
    <Pressable
      ref={meu}
      role="button"
      aria-label={rotulo}
      hasTVPreferredFocus={focoInicial}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={() => {
        estourarEm(meu.current);
        aoEscolher();
      }}
      style={[estilos.aba, formaDaAba(l), atual && estilos.abaAtual, foco && estilos.abaFoco]}>
      <Acumulo em="menu" />
      {semIcone ? null : figura ? (
        // O Vega não pinta imagem da rede (tintColor some com ela): vai como veio,
        // num disco escuro quando o foco deixa o fundo claro.
        <View style={[{width: lado, height: lado, borderRadius: lado}, foco && {backgroundColor: cores.fundo}]}>
          <Image source={{uri: figura}} style={{width: lado, height: lado}} />
        </View>
      ) : (
        <Icone nome={materialDoTema(chave) ?? icone} tamanho={lado} cor={cor} />
      )}
      {semTexto ? null : (
        <Text numberOfLines={1} style={[estilos.abaTexto, {color: cor, fontSize: dp(15 * k)}, semIcone && {marginLeft: 0}]}>
          {textoDoTema(chave, rotulo)}
        </Text>
      )}
    </Pressable>
  );
};

/**
 * Apoie: a cor corre pelo arco-íris (4 s por volta) e a aba pulsa de leve,
 * como no TV Box. Com foco fica branca, igual às outras.
 */
const AbaApoie = ({aoEscolher}: {aoEscolher: () => void}) => {
  const l = useLugar();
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
  const cor = foco ? cores.fundo : cores.texto;
  return (
    <Pressable
      role="button"
      aria-label="Apoie"
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}>
      <Animated.View
        style={[estilos.aba, formaDaAba(l), {backgroundColor: foco ? cores.texto : fundo, transform: [{scale: foco ? 1 : pulso}]}]}>
        <Icone nome="favorite" tamanho={dp(17)} cor={cor} />
        {l?.estilo === 'icones' ? null : <Text style={[estilos.abaTexto, {color: cor}]}>Apoie</Text>}
      </Animated.View>
    </Pressable>
  );
};

interface Props {
  aba: Aba;
  aoEscolher: (aba: Aba) => void;
  relogio: string;
  /** O menu dentro de um painel do Ao vivo: em pé, com Ajustes no pé e sem relógio. */
  painel?: LugarDoMenu;
}

/** O menu do topo do TV Box: avatar do perfil, as abas e o relógio. */
export const BarraDoTopo = ({aba, aoEscolher, relogio, painel}: Props) => {
  const [focoPerfil, setFocoPerfil] = useState(false);
  const l = painel ?? lugarDoMenu();
  const em = l?.eixo === 'vertical';
  const alinhar = l ? ({inicio: 'flex-start', centro: 'center', fim: 'flex-end'} as const)[l.alinhamento] : 'flex-start';
  // Caixa solta: do tamanho das abas, alinhada na beirada; presa: a beirada toda.
  const caixa = l && {
    flexDirection: em ? ('column' as const) : ('row' as const),
    margin: dp(l.margem),
    paddingLeft: dp(em ? 8 : l.flutuante ? 14 : 40),
    paddingRight: dp(em ? 8 : l.flutuante ? 14 : 40),
    paddingTop: dp(em ? 12 : l.flutuante ? 6 : l.beirada === 'topo' ? 16 : 6),
    paddingBottom: dp(em ? 12 : l.flutuante ? 6 : l.beirada === 'topo' ? 6 : 14),
    borderRadius: dp(l.cantos),
    borderWidth: dp(l.borda.largura),
    borderColor: l.borda.cor,
    ...(l.flutuante ? {alignSelf: alinhar} : null),
  };
  const grupo = l && {
    flexDirection: em ? ('column' as const) : ('row' as const),
    ...(l.flutuante ? {flex: 0, flexGrow: 0, flexShrink: 1} : {flex: 1}),
    justifyContent: alinhar,
    ...(em ? {alignItems: 'center' as const} : null),
  };
  return (
    <Lugar.Provider value={painel ?? null}>
    <View style={[estilos.barra, caixa, painel && {flex: 1}]}>
      {l ? <FundoDoTema cor={l.fundo} raio={dp(Math.max(0, l.cantos - l.borda.largura))} /> : null}
      <TVFocusGuideView autoFocus style={[estilos.abas, grupo]}>
      <Pressable
        role="button"
        aria-label="Trocar de perfil"
        onFocus={() => setFocoPerfil(true)}
        onBlur={() => setFocoPerfil(false)}
        onPress={() => aoEscolher('perfil')}
        style={[estilos.perfil, em && {marginRight: 0, marginBottom: dp(6)}, focoPerfil && estilos.perfilFoco]}>
        <AvatarDoPerfil tamanho={dp(24)} />
      </Pressable>
        {abasDoTema().map((a) =>
          a.id === 'apoie' ? (
            <AbaApoie key={a.id} aoEscolher={() => aoEscolher('apoie')} />
          ) : (
            <React.Fragment key={a.id}>
            {painel && a.id === 'ajustes' ? <View style={{flex: 1}} /> : null}
            <AbaDoMenu
              chave={`menu.${secaoDe(a.id)}`}
              rotulo={a.rotulo}
              icone={a.icone}
              soIcone={a.soIcone}
              atual={a.id === aba}
              focoInicial={!painel && a.id === aba}
              aoEscolher={() => aoEscolher(a.id)}
            />
            </React.Fragment>
          ),
        )}
      </TVFocusGuideView>
      {painel ? null : <Text style={[estilos.relogio, em && {marginLeft: 0, marginTop: dp(8), alignSelf: 'center'}]}>{relogio}</Text>}
    </View>
    </Lugar.Provider>
  );
};

const estilos = folha({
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
