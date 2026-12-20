import {folha} from '../tema_saimo/folha';
import React, {useEffect, useMemo, useState} from 'react';
import {ActivityIndicator, BackHandler, FlatList, Image, Pressable, StyleSheet, Text, View} from 'react-native';
import {useTVEventHandler} from '@amazon-devices/react-native-kepler';
import {Player} from '../componentes/Player';
import {Radio, radios} from '../core/radios';
import {aoComando} from '../core/connect';
import {cores, dp} from '../tema';

const Chip = ({texto, ativo, aoEscolher}: {texto: string; ativo: boolean; aoEscolher: () => void}) => {
  const [foco, setFoco] = useState(false);
  return (
    <Pressable
      role="button"
      aria-label={texto}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[estilos.chip, ativo && estilos.chipAtivo, foco && estilos.cartaoFoco]}>
      <Text style={[estilos.chipTexto, (ativo || foco) && {color: cores.textoNoAcento}]}>{texto}</Text>
    </Pressable>
  );
};

const CartaoRadio = ({r, primeiro, aoEscolher}: {r: Radio; primeiro: boolean; aoEscolher: () => void}) => {
  const [foco, setFoco] = useState(false);
  return (
    <Pressable
      role="button"
      aria-label={r.nome}
      hasTVPreferredFocus={primeiro}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[estilos.cartao, foco && estilos.cartaoFoco]}>
      <View style={estilos.logoCaixa}>
        {r.logo ? <Image source={{uri: r.logo}} style={estilos.logo} resizeMode="contain" /> : <Text style={estilos.inicial}>{r.nome[0]}</Text>}
      </View>
      <Text numberOfLines={2} style={[estilos.nome, foco && {color: cores.textoNoAcento}]}>
        {r.nome}
      </Text>
    </Pressable>
  );
};

/** Tocando (painel_radio.xml do TV Box): logo grande, nome e "AO VIVO"; ↑/↓ trocam de estação. */
const Tocando = ({lista, inicio, aoSair}: {lista: Radio[]; inicio: number; aoSair: () => void}) => {
  const [i, setI] = useState(inicio);
  const [tocando, setTocando] = useState(false);
  const [erro, setErro] = useState(false);
  const r = lista[i];
  const trocar = (passo: number) => {
    setI((x) => (x + passo + lista.length) % lista.length);
    setTocando(false);
    setErro(false);
  };
  useTVEventHandler((e) => {
    if (e.eventKeyAction !== 0) return;
    if (e.eventType === 'up' || e.eventType === 'channel_up') trocar(-1);
    else if (e.eventType === 'down' || e.eventType === 'channel_down') trocar(1);
  });
  useEffect(
    () =>
      aoComando((m) => {
        const c = String(m.code ?? '');
        if (m.t === 'key' && (c === 'UP' || c === 'CH_UP')) trocar(-1);
        else if (m.t === 'key' && (c === 'DOWN' || c === 'CH_DOWN')) trocar(1);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lista.length],
  );
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      aoSair();
      return true;
    });
    return () => sub.remove();
  }, [aoSair]);
  return (
    <View style={estilos.tocando}>
      <Player url={r.url} aoTocar={() => setTocando(true)} aoErro={() => setErro(true)} />
      <View style={estilos.fundoTocando} />
      <Pressable role="button" aria-label="Rádio" style={StyleSheet.absoluteFill} hasTVPreferredFocus />
      <View style={estilos.logoGrande}>
        {r.logo ? <Image source={{uri: r.logo}} style={estilos.logoGrandeImg} resizeMode="contain" /> : <Text style={estilos.inicialGrande}>{r.nome[0]}</Text>}
      </View>
      <View style={estilos.info}>
        <Text style={estilos.selo}>{erro ? 'FORA DO AR' : tocando ? 'AO VIVO' : 'CONECTANDO…'}</Text>
        <Text numberOfLines={2} style={estilos.nomeGrande}>
          {r.nome}
        </Text>
        <Text style={estilos.posicao}>
          {i + 1} de {lista.length}
        </Text>
      </View>
      <Text style={estilos.dica}>▲ ▼ trocam de rádio · VOLTAR volta à lista</Text>
    </View>
  );
};

/** Rádios do TV Box: as estações em cartões; OK toca em tela cheia. */
export const RadiosTela = ({aoTelaCheia}: {aoTelaCheia: (cheia: boolean) => void}) => {
  const [lista, setLista] = useState<Radio[] | null>(null);
  const [tocando, setTocando] = useState<number | null>(null);
  const [estilo, setEstilo] = useState<string | null>(null);
  const [uf, setUf] = useState<string | null>(null);
  const filtradas = useMemo(() => (lista ?? []).filter((r) => (!estilo || r.estilo === estilo) && (!uf || r.uf === uf)), [lista, estilo, uf]);
  const estilosDaLista = useMemo(() => {
    const n = new Map<string, number>();
    (lista ?? []).forEach((r) => r.estilo && n.set(r.estilo, (n.get(r.estilo) ?? 0) + 1));
    return [...n.entries()].sort((a, b) => (a[0] === 'Variadas' ? 1 : b[0] === 'Variadas' ? -1 : b[1] - a[1]));
  }, [lista]);
  const estados = useMemo(() => [...new Set((lista ?? []).flatMap((r) => (r.uf ? [r.uf] : [])))].sort(), [lista]);
  useEffect(() => {
    radios().then(setLista).catch(() => setLista([]));
  }, []);
  useEffect(() => aoTelaCheia(tocando !== null), [tocando, aoTelaCheia]);
  if (lista === null) {
    return (
      <View style={estilos.centro}>
        <ActivityIndicator color={cores.acento} size="large" />
      </View>
    );
  }
  if (tocando !== null) return <Tocando lista={filtradas.length ? filtradas : lista} inicio={tocando} aoSair={() => setTocando(null)} />;
  if (!lista.length) {
    return (
      <View style={estilos.tela}>
        <Text style={estilos.pagina}>RÁDIOS</Text>
        <Text style={estilos.vazio}>Nenhuma rádio ainda. Elas vêm do endereço de canais do Saimo e das suas listas.</Text>
      </View>
    );
  }
  return (
    <View style={estilos.tela}>
      <Text style={estilos.pagina}>RÁDIOS</Text>
      {estilosDaLista.length > 0 && (
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={[['Todos os estilos', 0] as [string, number], ...estilosDaLista]}
          keyExtractor={(e) => e[0]}
          style={estilos.chips}
          renderItem={({item}) => (
            <Chip texto={item[1] ? `${item[0]} (${item[1]})` : item[0]} ativo={item[1] ? estilo === item[0] : !estilo} aoEscolher={() => setEstilo(item[1] && estilo !== item[0] ? item[0] : null)} />
          )}
        />
      )}
      {estados.length > 0 && (
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={['Brasil todo', ...estados]}
          keyExtractor={(e) => e}
          style={estilos.chips}
          renderItem={({item, index}) => <Chip texto={item} ativo={index ? uf === item : !uf} aoEscolher={() => setUf(index && uf !== item ? item : null)} />}
        />
      )}
      <FlatList
        key={`${estilo}-${uf}`}
        data={filtradas}
        numColumns={6}
        keyExtractor={(r, i) => `${i}-${r.nome}`}
        contentContainerStyle={estilos.grade}
        renderItem={({item, index}) => <CartaoRadio r={item} primeiro={index === 0} aoEscolher={() => setTocando(index)} />}
      />
    </View>
  );
};

const estilos = folha({
  tela: {flex: 1},
  chips: {flexGrow: 0, marginLeft: dp(44), marginTop: dp(6)},
  chip: {marginRight: dp(8), paddingHorizontal: dp(16), paddingVertical: dp(6), borderRadius: dp(18), borderWidth: dp(3), borderColor: 'transparent', backgroundColor: 'rgba(255,255,255,0.1)'},
  chipAtivo: {backgroundColor: cores.acento},
  chipTexto: {color: cores.texto, fontSize: dp(15)},
  centro: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  pagina: {marginLeft: dp(56), marginTop: dp(12), color: cores.acento, fontSize: dp(18), fontWeight: '500', letterSpacing: dp(2)},
  grade: {paddingLeft: dp(44), paddingTop: dp(10), paddingBottom: dp(80)},
  cartao: {
    width: dp(136),
    margin: dp(8),
    padding: dp(8),
    borderRadius: dp(14),
    borderWidth: dp(3),
    borderColor: 'transparent',
    alignItems: 'center',
  },
  cartaoFoco: {backgroundColor: cores.texto, borderColor: cores.acento},
  logoCaixa: {
    width: dp(112),
    height: dp(112),
    borderRadius: dp(16),
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {width: dp(92), height: dp(92)},
  inicial: {color: cores.acento, fontSize: dp(40), fontWeight: '500'},
  nome: {marginTop: dp(8), color: cores.texto, fontSize: dp(15), textAlign: 'center', minHeight: dp(38)},
  vazio: {marginTop: dp(120), marginHorizontal: dp(140), color: cores.texto, fontSize: dp(22), lineHeight: dp(32), textAlign: 'center'},
  tocando: {flex: 1, backgroundColor: cores.fundo},
  fundoTocando: {...StyleSheet.absoluteFillObject, backgroundColor: cores.fundo},
  logoGrande: {
    position: 'absolute',
    left: dp(105),
    top: dp(100),
    width: dp(280),
    height: dp(280),
    borderRadius: dp(20),
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoGrandeImg: {width: dp(200), height: dp(200)},
  inicialGrande: {color: cores.acento, fontSize: dp(100), fontWeight: '500'},
  info: {position: 'absolute', left: dp(435), top: dp(120), right: dp(48)},
  selo: {
    alignSelf: 'flex-start',
    paddingHorizontal: dp(22),
    paddingVertical: dp(5),
    borderRadius: dp(15),
    backgroundColor: '#ff4d4f',
    color: cores.texto,
    fontSize: dp(14),
    fontWeight: '500',
  },
  nomeGrande: {marginTop: dp(20), color: cores.texto, fontSize: dp(54), lineHeight: dp(62), fontWeight: '500'},
  posicao: {marginTop: dp(16), color: cores.acento, fontSize: dp(21)},
  dica: {position: 'absolute', left: 0, right: 0, bottom: dp(30), textAlign: 'center', color: '#a8b4c0', fontSize: dp(15)},
});
