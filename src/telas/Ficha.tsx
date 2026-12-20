import {folha} from '../tema_saimo/folha';
import React, {memo, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, BackHandler, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {Degrade} from '../componentes/Degrade';
import {Icone, NomeIcone} from '../componentes/Icone';
import {Episodio, ListaVod, Temporada, Titulo} from '../core/listaVod';
import {fontesDoFilme} from '../core/acervoSaimo';
import {Favoritos} from '../core/favoritos';
import {fontesDoEpisodioDeAddon, fontesDoFilmeDeAddon} from '../core/vodAddons';
import {Marca, Progresso, tempo, visto} from '../core/progresso';
import {cores, dp} from '../tema';

/**
 * A ficha do TV Box (FichaActivity, activity_ficha.xml): capa à esquerda,
 * tipo, título, selos e gêneros; Assistir/Continuar; sinopse; e, na série,
 * as temporadas em pílulas e os episódios em cartões.
 */

export interface PedidoDeVideo {
  titulo: Titulo;
  fontes: string[];
  inicio: number;
  temporada?: number;
  episodio?: number;
  nomeEpisodio?: string;
}

const BotaoFicha = ({rotulo, icone, focoInicial, aoEscolher, principal}: {rotulo: string; icone: NomeIcone; focoInicial?: boolean; aoEscolher: () => void; principal?: boolean}) => {
  const [foco, setFoco] = useState(false);
  const cor = foco ? cores.textoNoAcento : cores.texto;
  return (
    <Pressable
      role="button"
      aria-label={rotulo}
      hasTVPreferredFocus={focoInicial}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[estilos.botao, principal && estilos.botaoPrincipal, foco && estilos.botaoFoco]}>
      <Icone nome={icone} tamanho={dp(24)} cor={cor} />
      <Text style={[estilos.botaoTexto, {color: cor}]}>{rotulo}</Text>
    </Pressable>
  );
};

const Pilula = ({rotulo, atual, aoEscolher}: {rotulo: string; atual: boolean; aoEscolher: () => void}) => {
  const [foco, setFoco] = useState(false);
  return (
    <Pressable
      role="button"
      aria-label={rotulo}
      onFocus={() => {
        setFoco(true);
        // Como no TV Box: focar a temporada já mostra os episódios dela.
        aoEscolher();
      }}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[estilos.pilula, atual && estilos.pilulaAtual, foco && estilos.pilulaFoco]}>
      <Text style={[estilos.pilulaTexto, atual && {color: cores.acento}, foco && {color: cores.textoNoAcento}]}>{rotulo}</Text>
    </Pressable>
  );
};

const CartaoEpisodio = memo(
  ({ep, marca, focoInicial, aoEscolher}: {ep: Episodio; marca?: Marca; focoInicial?: boolean; aoEscolher: () => void}) => {
    const [foco, setFoco] = useState(false);
    const [falhou, setFalhou] = useState(false);
    const detalhe = [ep.duracao, marca && visto(marca) ? 'Visto' : marca ? `Parou em ${tempo(marca.pos)}` : ''].filter(Boolean).join('  ·  ');
    return (
      <Pressable
        role="button"
        aria-label={`Episódio ${ep.numero}: ${ep.titulo}`}
        hasTVPreferredFocus={focoInicial}
        onFocus={() => setFoco(true)}
        onBlur={() => setFoco(false)}
        onPress={aoEscolher}
        style={[estilos.ep, foco && estilos.epFoco]}>
        <View style={estilos.epImagem}>
          <Text style={estilos.epNumero}>{ep.numero}</Text>
          {ep.imagem && !falhou ? (
            <Image source={{uri: ep.imagem}} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFalhou(true)} />
          ) : null}
          {marca && marca.dur > 0 ? (
            <View style={estilos.trilho}>
              <View style={[estilos.barra, {width: `${Math.min(100, Math.round((marca.pos / marca.dur) * 100))}%`}]} />
            </View>
          ) : null}
        </View>
        <Text numberOfLines={1} style={estilos.epTitulo}>
          {ep.numero}. {ep.titulo}
        </Text>
        <Text numberOfLines={1} style={estilos.epDetalhe}>
          {detalhe || ' '}
        </Text>
      </Pressable>
    );
  },
);

const LARGURA_EP = dp(300) + dp(16);

export const Ficha = ({titulo, aoVoltar, aoTocar}: {titulo: Titulo; aoVoltar: () => void; aoTocar: (p: PedidoDeVideo) => void}) => {
  const [temporadas, setTemporadas] = useState<Temporada[] | null>(titulo.serie ? null : []);
  const [tIndice, setTIndice] = useState(0);
  const [marcaFilme, setMarcaFilme] = useState<Marca | null>(null);
  const [marcasSerie, setMarcasSerie] = useState<Marca[]>([]);
  const [versao, setVersao] = useState(0);
  const [favorito, setFavorito] = useState(false);
  useEffect(() => {
    Favoritos.ehTitulo(titulo).then(setFavorito);
  }, [titulo]);
  const rolagem = useRef<ScrollView>(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      aoVoltar();
      return true;
    });
    return () => sub.remove();
  }, [aoVoltar]);

  useEffect(() => {
    let vivo = true;
    const ler = async () => {
      if (titulo.serie) {
        const m = await Progresso.daSerie(titulo.titulo);
        if (vivo) setMarcasSerie(m);
      } else {
        const m = await Progresso.ler(titulo.titulo);
        if (vivo) setMarcaFilme(m);
      }
    };
    ler();
    // Filme do Saimo: as fontes vêm agora (filmes-<letra>.txt).
    if (!titulo.serie && titulo.saimo && !titulo.fontes.length) {
      fontesDoFilme(titulo).then(() => vivo && setVersao((v) => v + 1));
    }
    if (!titulo.serie && titulo.addon && !titulo.fontes.length) {
      fontesDoFilmeDeAddon(titulo).then(() => vivo && setVersao((v) => v + 1));
    }
    if (titulo.serie) {
      ListaVod.episodios(titulo).then((t) => {
        if (!vivo) return;
        setTemporadas(t);
        setVersao((v) => v + 1);
        // Abre na temporada do último episódio visto.
        Progresso.daSerie(titulo.titulo).then((ms) => {
          if (!vivo || !ms.length) return;
          const ultimo = ms.reduce((a, b) => (b.em > a.em ? b : a));
          const i = t.findIndex((x) => x.numero === ultimo.temporada);
          if (i >= 0) setTIndice(i);
        });
      });
    }
    const tira = Progresso.aoMudar(ler);
    return () => {
      vivo = false;
      tira();
    };
  }, [titulo]);

  const marcaDe = (t: number, e: number) => marcasSerie.find((m) => m.temporada === t && m.episodio === e);

  /** Série: o episódio para "Assistir/Continuar" — o último visto (ou o seguinte, se terminou). */
  const proximoDaSerie = (): {t: Temporada; ep: Episodio; marca?: Marca} | null => {
    if (!temporadas?.length) return null;
    if (marcasSerie.length) {
      const ultimo = marcasSerie.reduce((a, b) => (b.em > a.em ? b : a));
      const ti = temporadas.findIndex((x) => x.numero === ultimo.temporada);
      if (ti >= 0) {
        const t = temporadas[ti];
        const ei = t.episodios.findIndex((x) => x.numero === ultimo.episodio);
        if (ei >= 0) {
          if (!visto(ultimo)) return {t, ep: t.episodios[ei], marca: ultimo};
          if (ei + 1 < t.episodios.length) return {t, ep: t.episodios[ei + 1]};
          if (ti + 1 < temporadas.length) return {t: temporadas[ti + 1], ep: temporadas[ti + 1].episodios[0]};
        }
      }
    }
    return {t: temporadas[0], ep: temporadas[0].episodios[0]};
  };

  const tocarEpisodio = async (t: Temporada, ep: Episodio, marca?: Marca) => {
    // Episódio de addon: as fontes são pedidas agora.
    if (!ep.fontes.length && ep.idAddon) ep.fontes = await fontesDoEpisodioDeAddon(ep.idAddon);
    aoTocar({
      titulo,
      fontes: ep.fontes,
      inicio: marca && !visto(marca) ? marca.pos : 0,
      temporada: t.numero,
      episodio: ep.numero,
      nomeEpisodio: ep.titulo,
    });
  };

  const assistir = () => {
    if (!titulo.serie) {
      aoTocar({titulo, fontes: titulo.fontes, inicio: marcaFilme && !visto(marcaFilme) ? marcaFilme.pos : 0});
      return;
    }
    const p = proximoDaSerie();
    if (p) tocarEpisodio(p.t, p.ep, p.marca);
  };

  const prox = titulo.serie ? proximoDaSerie() : null;
  let rotulo = 'Assistir';
  if (!titulo.serie && marcaFilme && !visto(marcaFilme) && marcaFilme.pos > 30) rotulo = `Continuar de ${tempo(marcaFilme.pos)}`;
  if (prox) rotulo = prox.marca ? `Continuar T${prox.t.numero}:E${prox.ep.numero}` : marcasSerie.length ? `Assistir T${prox.t.numero}:E${prox.ep.numero}` : 'Assistir T1:E1';
  const podeAssistir = titulo.serie ? !!prox : titulo.fontes.length > 0;

  const selos = [titulo.ano, titulo.nota ? `★ ${titulo.nota.toFixed(1)}` : '', titulo.serie && temporadas?.length ? `${temporadas.length} temporada${temporadas.length > 1 ? 's' : ''}` : ''].filter(Boolean);
  const temporada = temporadas?.[tIndice];
  const epInicial = temporada && prox && prox.t === temporada ? temporada.episodios.indexOf(prox.ep) : -1;

  return (
    <View style={estilos.tela}>
      {titulo.fundo || titulo.capa ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Image source={{uri: titulo.fundo || titulo.capa}} style={estilos.fundo} resizeMode="cover" blurRadius={titulo.fundo ? 0 : 8} />
          <Degrade angulo={0} cores={['#0b0e14ff', '#0b0e14dd', '#0b0e1455']} />
          <Degrade angulo={90} cores={['#0b0e14ff', '#0b0e14bb', '#0b0e1400']} />
        </View>
      ) : null}
      <ScrollView ref={rolagem} contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <View style={estilos.topo}>
          <View style={estilos.capa}>
            <Text style={estilos.inicial}>{(titulo.titulo.trim()[0] || '#').toUpperCase()}</Text>
            {titulo.capa ? <Image source={{uri: titulo.capa}} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
          </View>
          <View style={estilos.info}>
            <Text style={estilos.tipo}>{titulo.serie ? 'SÉRIE' : 'FILME'}</Text>
            <Text numberOfLines={2} style={estilos.titulo}>
              {titulo.titulo}
            </Text>
            {selos.length ? (
              <View style={estilos.selos}>
                {selos.map((x) => (
                  <Text key={x} style={estilos.selo}>
                    {x}
                  </Text>
                ))}
              </View>
            ) : null}
            <Text numberOfLines={1} style={estilos.generos}>
              {titulo.generos?.length ? titulo.generos.join(', ') : titulo.grupo}
            </Text>
            <View style={estilos.botoes}>
              {podeAssistir ? (
                <BotaoFicha rotulo={rotulo} icone="play" principal focoInicial aoEscolher={assistir} />
              ) : (titulo.serie && temporadas === null) || ((titulo.saimo || titulo.addon) && !titulo.serie && versao === 0) ? (
                <ActivityIndicator color={cores.acento} />
              ) : (
                <Text style={estilos.aviso}>{titulo.serie ? 'Essa série não tem episódios na lista' : 'Esse filme não tem fonte'}</Text>
              )}
              <BotaoFicha
                rotulo={favorito ? 'Tirar dos favoritos' : 'Favoritar'}
                icone={favorito ? 'star' : 'star_outline'}
                aoEscolher={() => Favoritos.alternarTitulo(titulo).then(setFavorito)}
              />
              {!titulo.serie && marcaFilme && !visto(marcaFilme) && marcaFilme.pos > 30 ? (
                <BotaoFicha rotulo="Do começo" icone="replay" aoEscolher={() => aoTocar({titulo, fontes: titulo.fontes, inicio: 0})} />
              ) : null}
            </View>
            {titulo.sinopse ? (
              <Text numberOfLines={5} style={estilos.sinopse}>
                {titulo.sinopse}
              </Text>
            ) : null}
          </View>
        </View>
        {titulo.serie && temporadas && temporadas.length ? (
          <View style={estilos.episodiosBloco}>
            <Text style={estilos.secao}>Episódios</Text>
            {temporadas.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.temporadas}>
                {temporadas.map((t, i) => (
                  <Pilula key={t.numero} rotulo={`Temporada ${t.numero}`} atual={i === tIndice} aoEscolher={() => setTIndice(i)} />
                ))}
              </ScrollView>
            ) : null}
            {temporada ? (
              <FlatList
                key={temporada.numero}
                horizontal
                data={temporada.episodios}
                keyExtractor={(e) => String(e.numero)}
                initialNumToRender={6}
                windowSize={5}
                initialScrollIndex={epInicial > 2 ? epInicial - 1 : undefined}
                getItemLayout={(_, i) => ({length: LARGURA_EP, offset: LARGURA_EP * i, index: i})}
                showsHorizontalScrollIndicator={false}
                renderItem={({item}) => (
                  <CartaoEpisodio
                    ep={item}
                    marca={marcaDe(temporada.numero, item.numero)}
                    aoEscolher={() => tocarEpisodio(temporada, item, marcaDe(temporada.numero, item.numero))}
                  />
                )}
              />
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

const estilos = folha({
  tela: {flex: 1, backgroundColor: cores.fundo},
  fundo: {...StyleSheet.absoluteFillObject, opacity: 0.6},
  conteudo: {paddingHorizontal: dp(56), paddingTop: dp(40), paddingBottom: dp(80)},
  topo: {flexDirection: 'row'},
  capa: {
    width: dp(152),
    height: dp(228),
    borderRadius: dp(12),
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inicial: {color: cores.acento, fontSize: dp(54), fontWeight: '500'},
  info: {flex: 1, marginLeft: dp(32), maxWidth: dp(640)},
  tipo: {color: cores.acento, fontSize: dp(13), fontWeight: '500', letterSpacing: dp(1.5)},
  titulo: {marginTop: dp(4), color: cores.texto, fontSize: dp(32), fontWeight: '500'},
  selos: {flexDirection: 'row', marginTop: dp(10)},
  selo: {
    marginRight: dp(8),
    paddingHorizontal: dp(10),
    paddingVertical: dp(3),
    borderRadius: dp(8),
    backgroundColor: 'rgba(255,255,255,0.12)',
    color: cores.texto,
    fontSize: dp(14),
  },
  generos: {marginTop: dp(8), color: '#A8B4C0', fontSize: dp(15)},
  botoes: {flexDirection: 'row', alignItems: 'center', marginTop: dp(18), minHeight: dp(52)},
  botao: {
    flexDirection: 'row',
    alignItems: 'center',
    height: dp(52),
    paddingHorizontal: dp(22),
    marginRight: dp(12),
    borderRadius: dp(14),
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  botaoPrincipal: {backgroundColor: 'rgba(79,227,208,0.22)'},
  botaoFoco: {backgroundColor: cores.texto},
  botaoTexto: {marginLeft: dp(10), fontSize: dp(18), fontWeight: '500'},
  aviso: {color: '#A8B4C0', fontSize: dp(17)},
  sinopse: {marginTop: dp(18), color: 'rgba(255,255,255,0.88)', fontSize: dp(17), lineHeight: dp(25)},
  episodiosBloco: {marginTop: dp(30)},
  secao: {color: cores.texto, fontSize: dp(22), fontWeight: '500', marginBottom: dp(10)},
  temporadas: {paddingVertical: dp(4)},
  pilula: {
    height: dp(40),
    paddingHorizontal: dp(18),
    marginRight: dp(10),
    borderRadius: dp(20),
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  pilulaAtual: {backgroundColor: 'rgba(79,227,208,0.18)'},
  pilulaFoco: {backgroundColor: cores.texto},
  pilulaTexto: {color: cores.texto, fontSize: dp(16), fontWeight: '500'},
  ep: {width: dp(300), margin: dp(8), padding: dp(6), borderRadius: dp(14), borderWidth: dp(3), borderColor: 'transparent'},
  epFoco: {borderColor: cores.acento, backgroundColor: 'rgba(255,255,255,0.15)'},
  epImagem: {
    height: dp(162) - dp(12),
    borderRadius: dp(10),
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  epNumero: {color: cores.acento, fontSize: dp(40), fontWeight: '500'},
  trilho: {position: 'absolute', left: 0, right: 0, bottom: 0, height: dp(5), backgroundColor: 'rgba(255,255,255,0.25)'},
  barra: {height: dp(5), backgroundColor: cores.acento},
  epTitulo: {marginTop: dp(8), color: cores.texto, fontSize: dp(17)},
  epDetalhe: {marginTop: dp(2), color: '#A8B4C0', fontSize: dp(14)},
});
