import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {noAr} from '../core/uso';
import {BackHandler, FlatList, Image, Pressable, StyleSheet, Text, View} from 'react-native';
import {TVFocusGuideView, useTVEventHandler} from '@amazon-devices/react-native-kepler';
import {Player} from '../componentes/Player';
import {Degrade} from '../componentes/Degrade';
import {Canal, MinhasListas} from '../core/minhasListas';
import {canaisDoSaimo} from '../core/canaisSaimo';
import {aplicarRegionais, Regionais} from '../core/canaisRegionais';
import {canaisEditados} from '../core/personalizado';
import {Addons} from '../core/addons';
import {Favoritos} from '../core/favoritos';
import {aoComando} from '../core/connect';
import {canaisDosAddons, ehCanalDeAddon, resolverCanalDeAddon} from '../compartilhado/addonCanais';
import {separarPorLista, OpcaoDeLista} from '../compartilhado/filtroDeLista';
import {FonteDoCanal} from '../core/fonteDoCanal';
import {armazem} from '../core/armazem';
import {cores, dp, s} from '../tema';
import type {Aba} from '../componentes/BarraDoTopo';
import {FundoDosPaineis, PaineisDoAoVivo, paineisAoVivo} from './PaineisAoVivo';
import {Guia} from '../core/guia';
import {barraAoVivo, PainelDaBarra, SeloAoVivo} from '../tema_saimo/disposicao';

/**
 * O Ao vivo do TV Box (MainActivity + activity_main.xml): o canal em tela
 * cheia, a faixa do canal embaixo ao trocar, e a lista de canais à esquerda
 * no OK. Para cima/baixo troca de canal; a fonte que falha passa para a próxima.
 */
const BANNER_MS = 5000;
const CHAVE_LISTA = 'saimo_filtro_lista';

const LinhaCanal = ({
  canal,
  numero,
  secao,
  atual,
  focoInicial,
  aoEscolher,
}: {
  canal: Canal;
  numero: number;
  secao: string | null;
  atual: boolean;
  focoInicial: boolean;
  aoEscolher: () => void;
}) => {
  const [foco, setFoco] = useState(false);
  return (
    <Pressable
      role="button"
      aria-label={canal.nome}
      hasTVPreferredFocus={focoInicial}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[estilos.linha, atual && estilos.linhaAtual, foco && estilos.linhaFoco]}>
      <Text style={estilos.numero}>{numero}</Text>
      <View style={estilos.logoCaixa}>
        {canal.logo ? <Image source={{uri: canal.logo}} style={estilos.logo} resizeMode="contain" /> : null}
      </View>
      <View style={estilos.textos}>
        {secao ? (
          <Text numberOfLines={1} style={estilos.secao}>
            {secao.toUpperCase()}
          </Text>
        ) : null}
        <Text numberOfLines={1} style={estilos.nome}>
          {canal.nome}
        </Text>
        <Text numberOfLines={1} style={estilos.programa}>
          {canal.grupo}
        </Text>
      </View>
    </Pressable>
  );
};

export const AoVivo = ({aoSair, aoIrPara, canalInicial}: {aoSair: () => void; aoIrPara: (aba: Aba) => void; canalInicial?: string}) => {
  /** Canal pedido pelos Favoritos: só na abertura. */
  const inicial = useRef(canalInicial);
  const [todos, setTodos] = useState<Canal[] | null>(null);
  // Filtro do Ao vivo: todas as listas ou só uma que a pessoa colocou.
  const [fontesDeCanal, setFontesDeCanal] = useState<{listas: OpcaoDeLista[]; addons: OpcaoDeLista[]}>({listas: [], addons: []});
  const [escolhida, setEscolhida] = useState('');
  const [focoLista, setFocoLista] = useState(false);
  const filtro = useMemo(
    () => (todos ? separarPorLista(todos, fontesDeCanal.listas, fontesDeCanal.addons, escolhida) : null),
    [todos, fontesDeCanal, escolhida],
  );
  const canais = filtro ? filtro.visiveis : null;
  const [indice, setIndice] = useState(0);
  const [fonte, setFonte] = useState(0);
  const [lista, setLista] = useState(false);
  const [banner, setBanner] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);
  // Canal que já tocou e caiu (rede, emissora) é reaberto no mesmo servidor
  // antes de pular para o próximo — até 3 vezes seguidas.
  const [recarga, setRecarga] = useState(0);
  const tocou = useRef(false);
  /** Fonte em que a tentativa começou: a troca automática dá a volta até ela. */
  const fonteInicial = useRef(0);
  const reaberturas = useRef(0);
  const tempo = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** O canal abre na última fonte assistida nele. */
  const abrirNaLembrada = useCallback((c: Canal | undefined) => {
    const f = FonteDoCanal.indice(c);
    fonteInicial.current = f;
    setFonte(f);
  }, []);

  useEffect(() => {
    // Os do endereço do Saimo primeiro, depois as listas da pessoa; nome repetido ganha o da lista.
    // Saimo, depois as listas da pessoa, depois os canais dos addons de TV; nome repetido ganha o da seção.
    Promise.all([
      canaisDoSaimo().catch(() => [] as Canal[]),
      MinhasListas.canais(),
      Addons.ativos()
        .then((a) => canaisDosAddons(a))
        .then((l) => l.map((c): Canal => ({id: c.id, nome: c.nome, logo: c.logo, grupo: c.grupo, fontes: [{url: c.url}]})))
        .catch(() => [] as Canal[]),
      MinhasListas.listas().catch(() => []),
      Addons.ativos().catch(() => []),
      armazem.ler(CHAVE_LISTA),
      FonteDoCanal.carregar(),
      Regionais.carregar(),
      canaisEditados().catch(() => [] as Canal[]),
    ]).then(([saimoBruto, minhasListas, doAddon, listas, addons, guardada, , , editados]) => {
      const minhas = [...minhasListas, ...editados];
      const saimo = aplicarRegionais(saimoBruto);
      const usados = new Set(saimo.map((c) => c.nome));
      const extras = [...minhas, ...doAddon].map((c) => {
        const nome = usados.has(c.nome) ? `${c.nome} (${c.grupo})` : c.nome;
        usados.add(nome);
        return nome === c.nome ? c : {...c, nome};
      });
      const tudo = [...saimo, ...extras];
      const fontes = {
        listas: listas.map((l) => ({id: l.id, nome: l.nome})),
        addons: addons.map((a) => ({id: a.id, nome: a.manifest.name})),
      };
      let lista = guardada || '';
      if (inicial.current) {
        const alvo = inicial.current;
        let visiveis = separarPorLista(tudo, fontes.listas, fontes.addons, lista).visiveis;
        // Favorito de outra lista: mostra todas para achar o canal.
        if (!visiveis.some((c) => c.nome === alvo)) {
          lista = '';
          visiveis = tudo;
        }
        const i = visiveis.findIndex((c) => c.nome === alvo);
        if (i >= 0) setIndice(i);
      }
      const abertos = separarPorLista(tudo, fontes.listas, fontes.addons, lista).visiveis;
      abrirNaLembrada(abertos.find((c) => c.nome === inicial.current) ?? abertos[0]);
      setFontesDeCanal(fontes);
      setEscolhida(lista);
      setTodos(tudo);
    });
  }, [abrirNaLembrada]);

  const mostrarBanner = useCallback(() => {
    setBanner(true);
    if (tempo.current) clearTimeout(tempo.current);
    tempo.current = setTimeout(() => setBanner(false), BANNER_MS);
  }, []);

  const sintonizar = useCallback(
    (i: number) => {
      if (!canais?.length) return;
      const n = canais.length;
      const alvo = ((i % n) + n) % n;
      setIndice(alvo);
      abrirNaLembrada(canais[alvo]);
      setAviso(null);
      tocou.current = false;
      reaberturas.current = 0;
      mostrarBanner();
    },
    [canais, mostrarBanner, abrirNaLembrada],
  );

  useEffect(() => {
    if (canais?.length) mostrarBanner();
  }, [canais, mostrarBanner]);

  /** OK na pílula "Lista": passa para a próxima; o canal no ar segue se for dela. */
  const proximaLista = () => {
    if (!todos || !filtro) return;
    const ids = ['', ...filtro.opcoes.map((o) => o.id)];
    const nova = ids[(ids.indexOf(filtro.escolha) + 1) % ids.length];
    const visiveis = separarPorLista(todos, fontesDeCanal.listas, fontesDeCanal.addons, nova).visiveis;
    const i = visiveis.findIndex((c) => c.id === canais?.[indice]?.id);
    setEscolhida(nova);
    armazem.gravar(CHAVE_LISTA, nova);
    setIndice(Math.max(0, i));
    if (i < 0) abrirNaLembrada(visiveis[0]);
  };

  const paineis = paineisAoVivo();
  const comPaineis = !!paineis;
  useEffect(() => {
    if (comPaineis) void Guia.carregar();
  }, [comPaineis]);

  useTVEventHandler((e) => {
    if (e.eventKeyAction !== 0 || lista) return;
    switch (e.eventType) {
      case 'up':
      case 'channel_up':
        sintonizar(indice - 1);
        break;
      case 'down':
      case 'channel_down':
        sintonizar(indice + 1);
        break;
      case 'left':
        // Tema com o Ao vivo em painéis: a seta para a esquerda abre todos eles.
        if (paineis) setLista(true);
        break;
      case 'info':
        mostrarBanner();
        break;
      case 'menu':
        // ≡ do controle: favorita (ou tira) o canal no ar, como o vermelho no TV Box.
        if (canais?.[indice]) {
          const nome = canais[indice].nome;
          Favoritos.alternarCanal(nome).then((fav) => {
            const texto = fav ? `${nome} nos favoritos` : `${nome} saiu dos favoritos`;
            setAviso(texto);
            setTimeout(() => setAviso((a) => (a === texto ? null : a)), 3000);
          });
        }
        break;
    }
  });

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (lista) setLista(false);
      else aoSair();
      return true;
    });
    return () => sub.remove();
  }, [lista, aoSair]);

  const canal = canais?.[indice];
  useEffect(() => {
    noAr(/adult|\+18|xxx/i.test(canal?.grupo || '') ? '' : canal?.nome || '', 'v');
    return () => noAr('');
  }, [canal]);
  const bruto = canal?.fontes[fonte]?.url ?? null;
  // Canal de addon: o vídeo é pedido ao addon agora (o link vence rápido).
  const [doAddon, setDoAddon] = useState<{para: string; url: string | null} | null>(null);
  useEffect(() => {
    if (!bruto || !ehCanalDeAddon(bruto)) return;
    let vivo = true;
    Addons.ativos()
      .then((a) => resolverCanalDeAddon(bruto, a))
      .then((f) => vivo && setDoAddon({para: bruto, url: f[0]?.url ?? null}))
      .catch(() => vivo && setDoAddon({para: bruto, url: null}));
    return () => {
      vivo = false;
    };
  }, [bruto]);
  const url = bruto && ehCanalDeAddon(bruto) ? (doAddon?.para === bruto ? doAddon.url : null) : bruto;
  useEffect(() => {
    if (bruto && ehCanalDeAddon(bruto) && doAddon?.para === bruto && !doAddon.url) {
      setAviso('O addon não tem vídeo para este canal agora.');
    }
  }, [bruto, doAddon]);

  const falhou = useCallback(() => {
    if (!canal) return;
    if (tocou.current && reaberturas.current < 3) {
      tocou.current = false;
      reaberturas.current += 1;
      setRecarga((r) => r + 1);
      return;
    }
    tocou.current = false;
    const seguinte = (fonte + 1) % canal.fontes.length;
    if (seguinte !== fonteInicial.current) {
      setFonte(seguinte);
      mostrarBanner();
    } else {
      setAviso('Este canal não abriu em nenhum servidor agora. Tente outro canal.');
    }
  }, [canal, fonte, mostrarBanner]);

  // Saimo Connect: ↑/↓ e CH trocam de canal, OK abre/fecha a lista, "tune" sintoniza pelo nome.
  useEffect(
    () =>
      aoComando((m) => {
        if (m.t === 'key') {
          const c = String(m.code ?? '');
          if (c === 'UP' || c === 'CH_UP') sintonizar(indice - 1);
          else if (c === 'DOWN' || c === 'CH_DOWN') sintonizar(indice + 1);
          else if (c === 'OK') setLista((l) => !l);
        } else if (m.t === 'tune' && typeof m.channel === 'string' && canais) {
          const nome = m.channel.trim().toLowerCase();
          const i = canais.findIndex((c) => c.nome.toLowerCase() === nome);
          const j = i >= 0 ? i : canais.findIndex((c) => c.nome.toLowerCase().includes(nome));
          if (j >= 0) sintonizar(j);
        }
      }),
    [canais, indice, sintonizar],
  );

  // Vigia (como no TV Box): fonte que não começa a tocar em 20 s nem dá erro passa para a próxima.
  useEffect(() => {
    if (!url) return;
    const t = setTimeout(() => {
      if (!tocou.current) falhou();
    }, 20000);
    return () => clearTimeout(t);
  }, [url, recarga, falhou]);

  const doTema = barraAoVivo();

  if (canais === null) return <View style={estilos.tela} />;
  if (!canais.length) {
    return (
      <View style={[estilos.tela, estilos.centro]}>
        <Text style={estilos.vazio}>Nenhum canal ainda. Adicione a sua lista em Ajustes.</Text>
      </View>
    );
  }

  return (
    <View style={estilos.tela}>
      {paineis && lista ? <FundoDosPaineis t={paineis} /> : null}
      {/* A mesma caixa muda de tamanho: o vídeo não recomeça ao abrir ou fechar os painéis. */}
      <View key="video" style={paineis && lista ? {position: 'absolute', left: s(paineis.janela.x), top: s(paineis.janela.y), width: s(paineis.janela.w), height: s(paineis.janela.h)} : StyleSheet.absoluteFill}>
      <Player
        url={url}
        recarga={recarga}
        aoErro={falhou}
        aoTocar={() => {
          tocou.current = true;
          setAviso(null);
          if (canal) FonteDoCanal.guardar(canal, fonte);
        }}
      />
      </View>

      {/* Sem nada focável na tela o OK não chega como "select": este alvo de
          tela cheia, invisível, recebe o foco e abre a lista no OK. */}
      {!lista ? (
        <Pressable
          role="button"
          aria-label="Abrir a lista de canais"
          hasTVPreferredFocus
          onPress={() => setLista(true)}
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      {banner && canal && !lista ? (
        <View style={estilos.banner}>
          <Degrade cores={['#000000f2', '#000000b3', '#00000000']} angulo={90} />
          {doTema && (doTema.painel.cor || doTema.painel.imagem) ? (
            <View style={estilos.bannerPainel}>
              <PainelDaBarra b={doTema} />
            </View>
          ) : null}
          <View style={estilos.bannerLogo}>
            {canal.logo ? <Image source={{uri: canal.logo}} style={estilos.logo} resizeMode="contain" /> : null}
          </View>
          <View style={estilos.textos}>
            <View style={estilos.bannerTopo}>
              <Text style={estilos.bannerNumero}>{indice + 1}</Text>
              <Text numberOfLines={1} style={estilos.bannerNome}>
                {canal.nome}
              </Text>
              {doTema ? <SeloAoVivo b={doTema} /> : null}
            </View>
            <Text numberOfLines={1} style={estilos.bannerPrograma}>
              {canal.grupo}
            </Text>
            {canal.fontes.length > 1 ? (
              <Text numberOfLines={1} style={estilos.bannerFonte}>
                {`Servidor ${fonte + 1} de ${canal.fontes.length}`}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {aviso ? (
        <View style={estilos.avisoCaixa}>
          <Text style={estilos.aviso}>{aviso}</Text>
        </View>
      ) : null}

      {lista && paineis ? (
        <PaineisDoAoVivo
          t={paineis}
          canais={canais}
          indice={indice}
          pilula={filtro && filtro.opcoes.length > 0 ? `Lista: ${filtro.opcoes.find((o) => o.id === filtro.escolha)?.nome ?? 'Todas'}` : null}
          aoTrocarLista={proximaLista}
          aoEscolher={(i) => {
            sintonizar(i);
            setLista(false);
          }}
          aoFechar={() => setLista(false)}
          aoIrPara={(a) => (a === 'aovivo' ? setLista(false) : aoIrPara(a))}
        />
      ) : lista ? (
        <TVFocusGuideView style={estilos.lista} trapFocusUp trapFocusDown trapFocusLeft trapFocusRight>
          <Degrade cores={['#060810fa', '#060810f5', '#06081000']} angulo={0} />
          <View style={estilos.listaCabeca}>
            <Text style={estilos.listaTitulo}>Canais</Text>
            <Text style={estilos.listaTeclado}>123</Text>
            <Text style={estilos.listaConta}>{canais.length}</Text>
          </View>
          {filtro && filtro.opcoes.length > 0 ? (
            <Pressable
              role="button"
              aria-label="Trocar a lista de canais"
              onFocus={() => setFocoLista(true)}
              onBlur={() => setFocoLista(false)}
              onPress={proximaLista}
              style={[estilos.pilulaLista, focoLista && estilos.pilulaListaFoco]}>
              <Text numberOfLines={1} style={estilos.pilulaListaTexto}>
                {`Lista: ${filtro.opcoes.find((o) => o.id === filtro.escolha)?.nome ?? 'Todas'}`}
              </Text>
            </Pressable>
          ) : null}
          <FlatList
            key={filtro?.escolha}
            style={estilos.listaCanais}
            contentContainerStyle={estilos.listaConteudo}
            data={canais}
            keyExtractor={(c, i) => `${c.id}-${i}`}
            initialScrollIndex={Math.max(0, indice - 2)}
            getItemLayout={(_, i) => ({length: dp(88), offset: dp(88) * i, index: i})}
            renderItem={({item, index}) => (
              <LinhaCanal
                canal={item}
                numero={index + 1}
                secao={index === 0 || canais[index - 1].grupo !== item.grupo ? item.grupo : null}
                atual={index === indice}
                focoInicial={index === indice}
                aoEscolher={() => {
                  sintonizar(index);
                  setLista(false);
                }}
              />
            )}
          />
          <Text style={estilos.legenda}>OK assiste · VOLTAR fecha</Text>
        </TVFocusGuideView>
      ) : null}
    </View>
  );
};

const estilos = StyleSheet.create({
  tela: {flex: 1, backgroundColor: '#000'},
  centro: {alignItems: 'center', justifyContent: 'center'},
  vazio: {color: '#ffffff', fontSize: dp(24)},
  banner: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: dp(56),
    paddingRight: dp(56),
    paddingTop: dp(70),
    paddingBottom: dp(44),
  },
  bannerPainel: {position: 'absolute', left: dp(24), right: dp(24), top: dp(20), bottom: dp(12)},
  bannerLogo: {
    width: dp(76),
    height: dp(76),
    marginRight: dp(22),
    borderRadius: dp(12),
    backgroundColor: 'rgba(255,255,255,0.08)',
    padding: dp(10),
  },
  bannerTopo: {flexDirection: 'row', alignItems: 'center'},
  bannerNumero: {color: cores.acento, fontSize: dp(26), fontWeight: '500', marginRight: dp(14)},
  bannerNome: {color: '#ffffff', fontSize: dp(28), fontWeight: '500', flex: 1},
  bannerPrograma: {color: '#ffffff', fontSize: dp(21), marginTop: dp(8)},
  bannerFonte: {color: 'rgba(255,255,255,0.4)', fontSize: dp(15), marginTop: dp(6)},
  avisoCaixa: {position: 'absolute', top: dp(40), alignSelf: 'center', backgroundColor: 'rgba(11,14,20,0.92)', borderRadius: dp(14), paddingHorizontal: dp(24), paddingVertical: dp(14)},
  aviso: {color: '#ffffff', fontSize: dp(20)},
  lista: {position: 'absolute', left: 0, top: 0, bottom: 0, width: dp(430)},
  listaCabeca: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: dp(16),
    marginTop: dp(20),
    marginRight: dp(20),
    paddingHorizontal: dp(16),
    paddingVertical: dp(12),
  },
  listaTitulo: {color: '#ffffff', fontSize: dp(26), fontWeight: '500', flex: 1},
  listaTeclado: {color: cores.acento, fontSize: dp(18), fontWeight: '500', marginRight: dp(12)},
  listaConta: {color: '#a8b4c0', fontSize: dp(17)},
  listaCanais: {flex: 1},
  pilulaLista: {
    alignSelf: 'flex-start',
    marginLeft: dp(32),
    marginBottom: dp(6),
    paddingHorizontal: dp(18),
    paddingVertical: dp(8),
    borderRadius: dp(20),
    borderWidth: dp(2),
    borderColor: 'transparent',
    backgroundColor: '#ffffff1a',
  },
  pilulaListaFoco: {borderColor: cores.acento},
  pilulaListaTexto: {color: '#ffffff', fontSize: dp(17), fontWeight: '500'},
  listaConteudo: {paddingLeft: dp(16), paddingTop: dp(6), paddingRight: dp(20), paddingBottom: dp(16)},
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: dp(84),
    marginBottom: dp(4),
    paddingLeft: dp(16),
    paddingTop: dp(10),
    paddingRight: dp(18),
    paddingBottom: dp(10),
    borderRadius: dp(14),
    borderWidth: dp(3),
    borderColor: 'transparent',
  },
  linhaAtual: {backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: dp(2), borderColor: 'rgba(79,227,208,0.2)'},
  linhaFoco: {backgroundColor: 'rgba(255,255,255,0.15)', borderWidth: dp(3), borderColor: cores.acento},
  numero: {width: dp(42), textAlign: 'right', marginRight: dp(14), color: 'rgba(255,255,255,0.4)', fontSize: dp(18)},
  logoCaixa: {width: dp(56), height: dp(56), marginRight: dp(16), borderRadius: dp(12), backgroundColor: 'rgba(255,255,255,0.08)', padding: dp(7)},
  logo: {width: '100%', height: '100%'},
  textos: {flex: 1},
  secao: {color: cores.acento, fontSize: dp(13), fontWeight: '500', letterSpacing: dp(1), marginBottom: dp(4)},
  nome: {color: '#ffffff', fontSize: dp(21), fontWeight: '500'},
  programa: {color: '#a8b4c0', fontSize: dp(16), marginTop: dp(3)},
  legenda: {color: 'rgba(255,255,255,0.4)', fontSize: dp(15), paddingLeft: dp(30), paddingTop: dp(10), paddingRight: dp(30), paddingBottom: dp(26)},
});
