import React, {useCallback, useEffect, useRef, useState} from 'react';
import {noAr} from '../core/uso';
import {ActivityIndicator, BackHandler, Pressable, StyleSheet, Text, View} from 'react-native';
import {useTVEventHandler} from '@amazon-devices/react-native-kepler';
import {ControleDoPlayer, Player} from '../componentes/Player';
import {Degrade} from '../componentes/Degrade';
import {Icone} from '../componentes/Icone';
import {Episodio, Temporada} from '../core/listaVod';
import {Progresso, tempo} from '../core/progresso';
import {BarraDoTema, barraDeFilmes, EstadoDoPlayer, textosDoTempo} from '../tema_saimo/disposicao';
import {fontesDoEpisodioDeAddon} from '../core/vodAddons';
import {aoComando} from '../core/connect';
import {cores, dp} from '../tema';
import type {PedidoDeVideo} from './Ficha';

/**
 * Player de filmes e séries (PlayerActivity do TV Box): vídeo em tela cheia,
 * barra com título, tempo e progresso. OK pausa/continua; ◀/▶ andam 10 s no
 * toque e, segurando, 30 s, 60 s e 2 min por passo — as teclas só movem o
 * ponto na barra e o vídeo pula uma vez, ao soltar (cada pulo faz o vídeo
 * carregar de novo). No fim do episódio, o próximo começa sozinho.
 */
const BARRA_MS = 5000;
const ESPERA_PULO_MS = 600;

function proximo(temporadas: Temporada[] | undefined, t?: number, e?: number): {t: Temporada; ep: Episodio} | null {
  if (!temporadas || t === undefined) return null;
  const ti = temporadas.findIndex((x) => x.numero === t);
  if (ti < 0) return null;
  const ei = temporadas[ti].episodios.findIndex((x) => x.numero === e);
  if (ei >= 0 && ei + 1 < temporadas[ti].episodios.length) return {t: temporadas[ti], ep: temporadas[ti].episodios[ei + 1]};
  if (ti + 1 < temporadas.length && temporadas[ti + 1].episodios.length) return {t: temporadas[ti + 1], ep: temporadas[ti + 1].episodios[0]};
  return null;
}

export const PlayerVod = ({pedido: inicial, aoSair}: {pedido: PedidoDeVideo; aoSair: () => void}) => {
  const [pedido, setPedido] = useState(inicial);
  const [fonte, setFonte] = useState(0);
  const [erro, setErro] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [barra, setBarra] = useState(true);
  const [pausado, setPausado] = useState(false);
  const [pos, setPos] = useState(pedido.inicio || 0);
  const [dur, setDur] = useState(0);
  const [alvo, setAlvo] = useState<number | null>(null);
  const player = useRef<ControleDoPlayer>(null);
  const tempoBarra = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tempoPulo = useRef<ReturnType<typeof setTimeout> | null>(null);
  const segurar = useRef<{timer: ReturnType<typeof setInterval> | null; passos: number; sentido: number; ativo: boolean}>({
    timer: null,
    passos: 0,
    sentido: 1,
    ativo: false,
  });
  const alvoRef = useRef<number | null>(null);
  const ultimo = useRef({pos: pedido.inicio || 0, dur: 0});
  const esperandoPulo = useRef<number | null>(null);

  const t = pedido.titulo;
  useEffect(() => {
    noAr(t.titulo, t.serie ? 's' : 'f');
    return () => noAr('');
  }, [t.titulo, t.serie]);
  const subtitulo = pedido.temporada ? `T${pedido.temporada}:E${pedido.episodio}${pedido.nomeEpisodio ? `  ·  ${pedido.nomeEpisodio}` : ''}` : '';

  const mostrarBarra = useCallback((fixa = false) => {
    setBarra(true);
    if (tempoBarra.current) clearTimeout(tempoBarra.current);
    if (!fixa) tempoBarra.current = setTimeout(() => setBarra(false), BARRA_MS);
  }, []);

  const salvar = useCallback(
    (final = false) => {
      const {pos: p, dur: d} = ultimo.current;
      if (!(d > 0)) return;
      Progresso.gravar({
        pos: final ? d : p,
        dur: d,
        titulo: t.titulo,
        capa: t.capa,
        serie: t.serie,
        temporada: pedido.temporada,
        episodio: pedido.episodio,
      });
    },
    [t, pedido.temporada, pedido.episodio],
  );

  useEffect(() => {
    const i = setInterval(() => salvar(), 5000);
    return () => clearInterval(i);
  }, [salvar]);

  useEffect(() => {
    mostrarBarra();
    const seg = segurar.current;
    return () => {
      if (tempoBarra.current) clearTimeout(tempoBarra.current);
      if (tempoPulo.current) clearTimeout(tempoPulo.current);
      if (seg.timer) clearInterval(seg.timer);
    };
  }, [mostrarBarra]);

  const sair = useCallback(() => {
    salvar();
    aoSair();
  }, [salvar, aoSair]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (erro) {
        aoSair();
        return true;
      }
      sair();
      return true;
    });
    return () => sub.remove();
  }, [sair, erro, aoSair]);

  const aplicarPulo = useCallback(() => {
    tempoPulo.current = null;
    if (segurar.current.ativo) {
      tempoPulo.current = setTimeout(aplicarPulo, ESPERA_PULO_MS);
      return;
    }
    const a = alvoRef.current;
    if (a === null) return;
    alvoRef.current = null;
    esperandoPulo.current = a;
    player.current?.irPara(a);
    if (player.current?.pausado()) player.current?.continuar();
    ultimo.current.pos = a;
    setPos(a);
    setAlvo(null);
    mostrarBarra();
  }, [mostrarBarra]);

  const andar = useCallback(
    (delta: number) => {
      const d = ultimo.current.dur || player.current?.duracao() || 0;
      const base = alvoRef.current ?? esperandoPulo.current ?? ultimo.current.pos;
      let novo = base + delta;
      if (novo < 0) novo = 0;
      if (d > 0 && novo > d - 2) novo = d - 2;
      alvoRef.current = novo;
      setAlvo(novo);
      mostrarBarra(true);
      if (tempoPulo.current) clearTimeout(tempoPulo.current);
      tempoPulo.current = setTimeout(aplicarPulo, ESPERA_PULO_MS);
    },
    [aplicarPulo, mostrarBarra],
  );

  const pararDeSegurar = () => {
    const s = segurar.current;
    if (s.timer) clearInterval(s.timer);
    s.timer = null;
    s.ativo = false;
  };

  const alternarPausa = useCallback(() => {
    const p = player.current;
    if (!p) return;
    if (p.pausado()) p.continuar();
    else p.pausar();
    mostrarBarra(!p.pausado());
  }, [mostrarBarra]);

  useTVEventHandler((e) => {
    if (erro) return;
    const tipo = e.eventType;
    const lado = tipo === 'left' || tipo === 'rewind' ? -1 : tipo === 'right' || tipo === 'fast_forward' ? 1 : 0;
    if (lado) {
      if (e.eventKeyAction === 1) {
        pararDeSegurar();
        return;
      }
      if (e.eventKeyAction !== 0 || segurar.current.ativo) return;
      // Toque: 10 s. Segurando: 30 s, 60 s e 2 min a cada meio segundo.
      andar(10 * lado);
      const s = segurar.current;
      s.ativo = true;
      s.passos = 0;
      s.sentido = lado;
      s.timer = setInterval(() => {
        s.passos += 1;
        if (s.passos > 60) {
          pararDeSegurar();
          return;
        }
        andar((s.passos > 10 ? 120 : s.passos > 4 ? 60 : 30) * s.sentido);
      }, 500);
      return;
    }
    if (e.eventKeyAction !== 0) return;
    switch (tipo) {
      // OK ("select") chega pelo alvo invisível de tela cheia (onPress): aqui só as teclas de mídia.
      case 'play_pause':
      case 'playpause':
        alternarPausa();
        break;
      case 'play':
        player.current?.continuar();
        mostrarBarra();
        break;
      case 'pause':
        player.current?.pausar();
        mostrarBarra(true);
        break;
      case 'up':
      case 'down':
      case 'info':
        mostrarBarra();
        break;
    }
  });

  // Saimo Connect: ◀/▶ andam 10 s, OK pausa, "seek"/"play"/"pause" do celular.
  useEffect(
    () =>
      aoComando((m) => {
        const t = String(m.t ?? '');
        if (t === 'key') {
          const c = String(m.code ?? '');
          if (c === 'LEFT') andar(-10);
          else if (c === 'RIGHT') andar(10);
          else if (c === 'OK' || c === 'PLAY') alternarPausa();
          else if (c === 'UP' || c === 'DOWN') mostrarBarra();
        } else if (t === 'seek') {
          if (typeof m.delta === 'number') andar(m.delta);
          else if (typeof m.to === 'number') andar(m.to - ultimo.current.pos);
        } else if (t === 'playPause') alternarPausa();
        else if (t === 'play') player.current?.continuar();
        else if (t === 'pause') player.current?.pausar();
      }),
    [andar, alternarPausa, mostrarBarra],
  );

  const url = pedido.fontes[fonte] ?? null;

  const falhou = useCallback(() => {
    if (fonte + 1 < pedido.fontes.length) {
      setFonte((f) => f + 1);
      return;
    }
    setCarregando(false);
    setErro(true);
  }, [fonte, pedido.fontes.length]);

  const fim = useCallback(async () => {
    salvar(true);
    const p = proximo(t.temporadas, pedido.temporada, pedido.episodio);
    if (!p) {
      aoSair();
      return;
    }
    if (!p.ep.fontes.length && p.ep.idAddon) p.ep.fontes = await fontesDoEpisodioDeAddon(p.ep.idAddon);
    ultimo.current = {pos: 0, dur: 0};
    esperandoPulo.current = null;
    setFonte(0);
    setPos(0);
    setDur(0);
    setCarregando(true);
    setPedido({
      titulo: t,
      fontes: p.ep.fontes,
      inicio: 0,
      temporada: p.t.numero,
      episodio: p.ep.numero,
      nomeEpisodio: p.ep.titulo,
    });
    mostrarBarra();
  }, [salvar, t, pedido.temporada, pedido.episodio, aoSair, mostrarBarra]);

  const mostrado = alvo ?? pos;
  const fracao = dur > 0 ? Math.min(1, Math.max(0, mostrado / dur)) : 0;
  // Barra do tema (seção 13.3 do guia); sem ela, a de sempre.
  const doTema = barraDeFilmes();
  const tempos = doTema ? textosDoTempo(doTema, mostrado, dur, tempo) : ['', ''];

  return (
    <View style={estilos.tela}>
      <Player
        ref={player}
        url={url}
        inicio={fonte === 0 ? pedido.inicio : ultimo.current.pos}
        aoTocar={() => {
          setCarregando(false);
          setErro(false);
        }}
        aoErro={falhou}
        aoFim={fim}
        aoPausa={(p) => {
          setPausado(p);
          if (p) mostrarBarra(true);
        }}
        aoTempo={(p, d) => {
          // Logo depois do pulo o vídeo ainda informa a posição velha: espera chegar perto.
          if (esperandoPulo.current !== null) {
            if (Math.abs(p - esperandoPulo.current) > 20) return;
            esperandoPulo.current = null;
          }
          ultimo.current = {pos: p, dur: d};
          if (alvoRef.current === null) setPos(p);
          if (d && d !== dur) setDur(d);
        }}
      />
      {/* Alvo invisível de tela cheia: sem nada focável o OK não chega como "select". */}
      <Pressable role="button" aria-label="Pausar ou continuar" style={StyleSheet.absoluteFill} hasTVPreferredFocus onPress={alternarPausa} />
      {carregando && !erro ? (
        <View style={estilos.centro} pointerEvents="none">
          <ActivityIndicator color={cores.acento} size="large" />
        </View>
      ) : null}
      {erro ? (
        <View style={estilos.centro}>
          <View style={estilos.erro}>
            <Text style={estilos.erroTitulo}>Não deu para abrir</Text>
            <Text style={estilos.erroTexto}>Nenhuma fonte respondeu agora. Pode ser só um momento ruim do servidor.</Text>
            <Text style={estilos.erroDica}>VOLTAR para sair</Text>
          </View>
        </View>
      ) : null}
      {barra && !erro ? (
        <View style={estilos.barraGrupo} pointerEvents="none">
          <Degrade angulo={90} cores={['#000000ee', '#00000099', '#00000000']} />
          <View style={estilos.barraConteudo}>
            <Text numberOfLines={1} style={estilos.titulo}>
              {t.titulo}
            </Text>
            {subtitulo ? (
              <Text numberOfLines={1} style={estilos.subtitulo}>
                {subtitulo}
              </Text>
            ) : null}
            {doTema ? (
              <View style={estilos.linhaDoTema}>
                <EstadoDoPlayer b={doTema} pausado={pausado} />
                <View style={estilos.cheia}>
                  <BarraDoTema b={doTema} fracao={fracao} esquerda={tempos[0]} direita={tempos[1]} />
                </View>
              </View>
            ) : null}
            <View style={[estilos.linhaTempo, doTema && estilos.escondida]}>
              <Icone nome={pausado ? 'play' : 'pause'} tamanho={dp(26)} cor={'#ffffff'} />
              <Text style={estilos.tempo}>{tempo(mostrado)}</Text>
              <View style={estilos.trilho}>
                <View style={[estilos.progresso, {width: `${fracao * 100}%`}]} />
                <View style={[estilos.cabeca, {left: `${fracao * 100}%`}, alvo !== null && estilos.cabecaAlvo]} />
              </View>
              <Text style={estilos.tempo}>{dur > 0 ? `-${tempo(dur - mostrado)}` : ''}</Text>
            </View>
            <Text style={estilos.dica}>OK pausa  ·  ◀ ▶ volta e avança (segure para ir mais rápido)  ·  VOLTAR sai</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
};

const estilos = StyleSheet.create({
  tela: {flex: 1, backgroundColor: '#000'},
  centro: {...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center'},
  erro: {width: dp(440), padding: dp(26), borderRadius: dp(16), backgroundColor: '#0b0e14f4', borderTopWidth: dp(3), borderTopColor: '#e11d48'},
  erroTitulo: {color: '#ffffff', fontSize: dp(22), fontWeight: '500', textAlign: 'center'},
  erroTexto: {marginTop: dp(10), color: '#ffffff', fontSize: dp(16), lineHeight: dp(22), textAlign: 'center'},
  erroDica: {marginTop: dp(14), color: '#94a3b8', fontSize: dp(14), textAlign: 'center'},
  barraGrupo: {position: 'absolute', left: 0, right: 0, bottom: 0, height: dp(190)},
  barraConteudo: {position: 'absolute', left: dp(48), right: dp(48), bottom: dp(26)},
  titulo: {color: '#ffffff', fontSize: dp(26), fontWeight: '500'},
  subtitulo: {marginTop: dp(2), color: cores.acento, fontSize: dp(16)},
  linhaTempo: {flexDirection: 'row', alignItems: 'center', marginTop: dp(14)},
  escondida: {display: 'none'},
  linhaDoTema: {flexDirection: 'row', alignItems: 'center'},
  cheia: {flex: 1},
  tempo: {width: dp(86), color: '#ffffff', fontSize: dp(15), textAlign: 'center'},
  trilho: {flex: 1, height: dp(5), borderRadius: dp(3), backgroundColor: 'rgba(255,255,255,0.3)'},
  progresso: {height: dp(5), borderRadius: dp(3), backgroundColor: cores.acento},
  cabeca: {position: 'absolute', top: -dp(5), width: dp(14), height: dp(14), marginLeft: -dp(7), borderRadius: dp(7), backgroundColor: '#ffffff'},
  cabecaAlvo: {backgroundColor: cores.acento, transform: [{scale: 1.3}]},
  dica: {marginTop: dp(10), color: 'rgba(255,255,255,0.6)', fontSize: dp(13)},
});
