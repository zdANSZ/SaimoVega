/**
 * Lugar do menu, medidas das capas e barra de progresso do tema (seções 9.5 a
 * 9.9 e 13.3 do guia). O servidor já entrega tudo calculado; aqui só se desenha.
 */
import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, Easing, Image, StyleSheet, Text, View} from 'react-native';
import Svg, {Defs, LinearGradient, Rect, Stop} from '@amazon-devices/react-native-svg';
import {dp} from '../tema';
import {Icone} from '../componentes/Icone';
import {arquivo, iconeDoTema, Temas} from './loja';

export type Cor = string | {gradiente: string[]; angulo?: number};

export interface LugarDoMenu {
  beirada: 'topo' | 'baixo' | 'esquerda' | 'direita';
  eixo: 'horizontal' | 'vertical';
  flutuante: boolean;
  alinhamento: 'inicio' | 'centro' | 'fim';
  margem: number;
  espacamento: number;
  cantos: number;
  escala: number;
  estilo: 'icones' | 'texto' | 'icones-e-texto';
  fundo: Cor | null;
  borda: {largura: number; cor: string};
}

export interface Medida {
  personalizada: boolean;
  razao: number;
  fator: number;
  espacoH: number | null;
  espacoV: number | null;
  cantos: number | null;
  circulo: boolean;
  titulo: 'embaixo' | 'sobre' | 'ao-focar' | 'nunca';
  alinharTitulo: 'inicio' | 'centro' | 'fim';
  cartao: {fundo: Cor | null; borda: {largura: number; cor: string}; preenchimento: number; sombra: string | null};
}

type Layout = {menu?: {disposicao?: LugarDoMenu | null}; secoes?: Record<string, {medida?: Medida}>};
const layout = () => Temas.atual?.tema.layout as Layout | undefined;

export const lugarDoMenu = (): LugarDoMenu | null => layout()?.menu?.disposicao ?? null;

export function medida(secao = 'filmes'): Medida | null {
  const de = (n: string) => layout()?.secoes?.[n]?.medida;
  const m = de(secao)?.personalizada ? de(secao) : de('filmes');
  return m?.personalizada ? m : null;
}

/** Tamanhos de uma capa: imagem, caixa e o passo dela na fileira. */
export function tamanhoDaCapa() {
  const m = medida();
  if (!m) return {imagem: dp(136) - dp(18), altura: dp(190) - dp(6), passo: dp(136) + dp(16), margemH: dp(8), margemV: dp(8), folga: dp(6), fileira: dp(300)};
  const folga = dp(6 + m.cartao.preenchimento);
  const imagem = dp(118 * m.fator);
  const altura = Math.round(imagem / m.razao);
  const margemH = m.espacoH === null ? dp(8) : dp(m.espacoH / 2);
  const margemV = m.espacoV === null ? dp(8) : dp(m.espacoV / 2);
  const nome = m.titulo === 'embaixo' || m.titulo === 'ao-focar' ? dp(45) : 0;
  const caixa = imagem + folga * 2 + dp(6);
  return {imagem, altura, passo: caixa + margemH * 2, margemH, margemV, folga, fileira: altura + folga * 2 + dp(6) + nome + margemV * 2 + dp(40)};
}

/** Fundo liso ou em gradiente, do tamanho de quem o contém. */
export const FundoDoTema = ({cor, raio = 0}: {cor: Cor | null | undefined; raio?: number}) => {
  if (!cor) return null;
  if (typeof cor === 'string') return <View style={[StyleSheet.absoluteFill, {backgroundColor: cor, borderRadius: raio}]} />;
  const a = ((cor.angulo ?? 0) * Math.PI) / 180;
  const [dx, dy] = [Math.cos(a) / 2, Math.sin(a) / 2];
  const id = `t${cor.angulo ?? 0}${cor.gradiente.join('').replace(/[^a-z0-9]/gi, '')}`;
  return (
    <View style={[StyleSheet.absoluteFill, {borderRadius: raio, overflow: 'hidden'}]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1={String(0.5 - dx)} y1={String(0.5 - dy)} x2={String(0.5 + dx)} y2={String(0.5 + dy)}>
            {cor.gradiente.map((c, i) => (
              <Stop key={i} offset={String(i / Math.max(1, cor.gradiente.length - 1))} stopColor={c.slice(0, 7)} stopOpacity={parseInt(c.slice(7, 9) || 'ff', 16) / 255} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
};

// ------------------------------------------------------------------ barra do player

export interface Barra {
  personalizada: boolean;
  altura: number;
  cantos: number;
  trilho: Cor;
  trilhoImagem?: string;
  preenchimento: Cor;
  preenchimentoImagem?: string;
  borda: {largura: number; cor: string};
  brilho: {cor: string; raio: number; intensidade: number};
  animacao: 'nenhuma' | 'listras' | 'brilhoCorrendo' | 'pulso';
  marcador: {formato: string; imagem?: string; tamanho: number; cor: string; borda: {largura: number; cor: string}; girar: number};
  tempo: {posicao: 'abaixo' | 'acima' | 'lados' | 'escondido'; cor: string; tamanho: number; formato: 'relogio' | 'restante' | 'porcentagem'};
  espaco: {margemLateral: number; margemInferior: number; distanciaTempo: number};
  painel: {cor: Cor | null; imagem?: string; cantos: number; preenchimento: number};
  ponta: {efeito: string; cor: string; cores: string[]; quantidade: number; imagem?: string};
  acompanhantes: {imagem: string; tamanho: number; ancora: string; deslocamentoX: number; deslocamentoY: number; girar: number; balancar: boolean}[];
  selo?: {forma: 'pilula' | 'ponto' | 'nenhum'; cor: string; pulsar: boolean};
  botoes?: Botoes | null;
}

type Corpo = {cor: Cor | null; imagem?: string; icone: string | null; borda: {largura: number; cor: string}};
/** Botões do player (seção 13.4). No Vega só existe o de tocar/pausar, que mostra o estado. */
interface Botoes extends Corpo {
  cantos: number | null;
  tamanho: number;
  brilho: {cor: string; raio: number; intensidade: number};
  principal: Corpo & {tamanho: number};
}

/** A barra (e o cartão do canal) do ao vivo; null = o de sempre. */
export function barraAoVivo(): Barra | null {
  const b = (Temas.atual?.tema as {barras?: {aoVivo?: Barra}} | undefined)?.barras?.aoVivo;
  return b?.personalizada ? b : null;
}

/** Cor, gradiente ou imagem do `painel` atrás de um bloco. */
export const PainelDaBarra = ({b}: {b: Barra}) => {
  const uri = arquivo(b.painel.imagem);
  const raio = dp(b.painel.cantos);
  return uri ? <Image source={{uri}} style={[StyleSheet.absoluteFill, {borderRadius: raio}]} resizeMode="cover" /> : <FundoDoTema cor={b.painel.cor} raio={raio} />;
};

/** O selo "AO VIVO" do tema. */
export const SeloAoVivo = ({b}: {b: Barra}) => {
  const s = b.selo;
  const t = useLaco(1200, !!s?.pulsar);
  if (!s || s.forma === 'nenhum') return null;
  const opacity = s.pulsar ? t.interpolate({inputRange: [0, 0.5, 1], outputRange: [1, 0.55, 1]}) : 1;
  return s.forma === 'ponto' ? (
    <Animated.View style={{width: dp(12), height: dp(12), borderRadius: dp(6), backgroundColor: s.cor, opacity}} />
  ) : (
    <Animated.View style={{paddingHorizontal: dp(10), paddingVertical: dp(3), borderRadius: dp(20), backgroundColor: s.cor, opacity}}>
      <Text style={{color: '#ffffff', fontSize: dp(12), fontWeight: '700'}}>AO VIVO</Text>
    </Animated.View>
  );
};

/** O estado do filme (tocando ou pausado) no botão principal do tema; nada quando o tema não fala de botões. */
export const EstadoDoPlayer = ({b, pausado}: {b: Barra; pausado: boolean}) => {
  const t = b.botoes;
  if (!t) return null;
  const p = t.principal;
  const base = p.cor || p.imagem ? p : t;
  const lado = dp(40 * Math.max(1, t.tamanho) * p.tamanho);
  const raio = Math.min(dp(t.cantos ?? 99), lado / 2);
  const borda = p.borda.largura > 0 ? p.borda : t.borda;
  const cor = p.icone ?? t.icone ?? '#ffffffff';
  const chave = pausado ? 'player.play' : 'player.pausa';
  const uri = iconeDoTema(chave);
  const mapa = (Temas.atual?.tema as {icones?: {mapa?: Record<string, {colorido?: boolean} | string>}} | undefined)?.icones?.mapa?.[chave];
  const colorido = typeof mapa === 'object' && mapa.colorido;
  const fundo = arquivo(base.imagem);
  return (
    <View style={{width: lado, height: lado, marginRight: dp(14), alignItems: 'center', justifyContent: 'center'}}>
      {t.brilho.intensidade > 0 ? (
        <View style={{position: 'absolute', left: -dp(4), right: -dp(4), top: -dp(4), bottom: -dp(4), borderRadius: raio + dp(4), backgroundColor: t.brilho.cor, opacity: t.brilho.intensidade * 0.35}} />
      ) : null}
      {fundo ? <Image source={{uri: fundo}} style={[StyleSheet.absoluteFill, {borderRadius: raio}]} resizeMode="cover" /> : <FundoDoTema cor={base.cor ?? '#ffffff22'} raio={raio} />}
      {borda.largura > 0 ? <View style={[StyleSheet.absoluteFill, {borderRadius: raio, borderWidth: dp(borda.largura), borderColor: borda.cor}]} /> : null}
      {uri ? (
        <Image source={{uri}} style={{width: lado * 0.55, height: lado * 0.55, tintColor: colorido ? undefined : cor}} resizeMode="contain" />
      ) : (
        <Icone nome={pausado ? 'play' : 'pause'} tamanho={lado * 0.6} cor={cor.slice(0, 7)} />
      )}
    </View>
  );
};

export function barraDeFilmes(): Barra | null {
  const b = (Temas.atual?.tema as {barras?: {filmes?: Barra}} | undefined)?.barras?.filmes;
  return b?.personalizada ? b : null;
}

/** Um valor de 0 a 1 que anda sozinho em [ms] e recomeça. */
function useLaco(ms: number, ligado: boolean) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!ligado) return;
    const laco = Animated.loop(Animated.timing(v, {toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true}));
    laco.start();
    return () => laco.stop();
  }, [v, ms, ligado]);
  return v;
}

const Particula = ({b, i}: {b: Barra; i: number}) => {
  const {efeito, cores, cor, imagem} = b.ponta;
  const sorte = useMemo(() => [Math.random(), Math.random(), Math.random()], []);
  const t = useLaco(700 + sorte[2] * 500, true);
  const lado = dp(4 + sorte[2] * 4);
  const cai = efeito === 'neve';
  const pintura = cores.length ? cores[i % cores.length] : cor;
  const uri = efeito === 'imagem' ? arquivo(imagem) : undefined;
  return (
    <Animated.View
      style={{
        position: 'absolute',
        opacity: t.interpolate({inputRange: [0, 1], outputRange: [1, 0]}),
        transform: [
          {translateX: t.interpolate({inputRange: [0, 1], outputRange: [0, dp((sorte[0] - 0.5) * 36)]})},
          {translateY: t.interpolate({inputRange: [0, 1], outputRange: [0, dp(cai ? 26 * (0.6 + sorte[1]) : -(14 + sorte[1] * 26))]})},
        ],
      }}>
      {uri ? (
        <Image source={{uri}} style={{width: lado * 2, height: lado * 2}} />
      ) : efeito === 'estrelas' || efeito === 'coracoes' ? (
        <Icone nome={efeito === 'estrelas' ? 'star' : 'favorite'} tamanho={lado * 2} cor={pintura.slice(0, 7)} />
      ) : (
        <View style={{width: lado, height: lado, borderRadius: lado, backgroundColor: pintura}} />
      )}
    </Animated.View>
  );
};

const Marcador = ({b}: {b: Barra}) => {
  const m = b.marcador;
  const lado = dp(m.tamanho);
  const giro = useLaco(m.girar > 0 ? 360000 / m.girar : 1000, m.girar > 0);
  if (m.formato === 'nenhum' || lado <= 0) return null;
  const uri = m.formato === 'imagem' ? arquivo(m.imagem) : undefined;
  const caixa = {width: lado, height: lado, backgroundColor: m.cor, borderWidth: dp(m.borda.largura), borderColor: m.borda.cor};
  return (
    <Animated.View style={{transform: [{rotate: giro.interpolate({inputRange: [0, 1], outputRange: ['0deg', '360deg']})}]}}>
      {uri ? (
        <Image source={{uri}} style={{width: lado, height: lado}} resizeMode="contain" />
      ) : m.formato === 'estrela' || m.formato === 'coracao' ? (
        <Icone nome={m.formato === 'estrela' ? 'star' : 'favorite'} tamanho={lado} cor={m.cor.slice(0, 7)} />
      ) : m.formato === 'losango' ? (
        <View style={[caixa, {transform: [{rotate: '45deg'}, {scale: 0.72}]}]} />
      ) : (
        <View style={[caixa, {borderRadius: m.formato === 'quadrado' ? dp(3) : lado}]} />
      )}
    </Animated.View>
  );
};

const Acompanhante = ({a}: {a: Barra['acompanhantes'][number]}) => {
  const t = useLaco(2500, a.balancar);
  const lado = dp(a.tamanho);
  const uri = arquivo(a.imagem);
  if (!uri) return null;
  const onde = a.ancora === 'inicio' ? '0%' : a.ancora === 'fim' ? '100%' : a.ancora === 'centro' ? '50%' : undefined;
  const imagem = (
    <Animated.Image
      source={{uri}}
      resizeMode="contain"
      style={{
        width: lado,
        height: lado,
        transform: [{rotate: t.interpolate({inputRange: [0, 0.25, 0.75, 1], outputRange: [0, 6, -6, 0].map((g) => `${a.girar + g}deg`)})}],
      }}
    />
  );
  return (
    <View style={{position: 'absolute', left: onde, top: dp(a.deslocamentoY) - lado / 2, marginLeft: dp(a.deslocamentoX) - lado / 2}}>{imagem}</View>
  );
};

const Movimento = ({b}: {b: Barra}) => {
  const t = useLaco(b.animacao === 'brilhoCorrendo' ? 1800 : 1000, b.animacao !== 'nenhuma');
  const h = dp(b.altura);
  if (b.animacao === 'listras') {
    const passo = Math.max(dp(9), h);
    return (
      <Animated.View style={{position: 'absolute', left: -passo * 4, top: 0, flexDirection: 'row', transform: [{translateX: Animated.multiply(t, passo * 2)}]}}>
        {Array.from({length: Math.ceil(dp(960) / (passo * 2)) + 4}, (_, i) => (
          <View key={i} style={{width: passo, height: h, marginRight: passo, backgroundColor: 'rgba(255,255,255,0.2)', transform: [{skewX: '-35deg'}]}} />
        ))}
      </Animated.View>
    );
  }
  if (b.animacao === 'brilhoCorrendo') {
    return (
      <Animated.View
        style={{position: 'absolute', top: 0, width: dp(90), height: h, backgroundColor: 'rgba(255,255,255,0.35)', transform: [{translateX: t.interpolate({inputRange: [0, 1], outputRange: [-dp(90), dp(860)]})}]}}
      />
    );
  }
  if (b.animacao === 'pulso') {
    return <Animated.View style={[StyleSheet.absoluteFill, {backgroundColor: '#ffffff', opacity: t.interpolate({inputRange: [0, 0.5, 1], outputRange: [0, 0.2, 0]})}]} />;
  }
  return null;
};

/** A linha do tempo como o tema mandou. `esquerda`/`direita` já vêm no formato dele. */
export const BarraDoTema = ({b, fracao, esquerda, direita}: {b: Barra; fracao: number; esquerda: string; direita: string}) => {
  const h = dp(b.altura);
  const raio = Math.min(dp(b.cantos), h / 2);
  const pct = `${Math.round(fracao * 1000) / 10}%` as const;
  const lados = b.tempo.posicao === 'lados';
  const texto = {color: b.tempo.cor, fontSize: dp(b.tempo.tamanho * 1.2)};
  const linha =
    b.tempo.posicao === 'abaixo' || b.tempo.posicao === 'acima' ? (
      <View style={{flexDirection: 'row', justifyContent: 'space-between', marginVertical: dp(b.espaco.distanciaTempo)}}>
        <Text style={texto}>{esquerda}</Text>
        <Text style={texto}>{direita}</Text>
      </View>
    ) : null;
  const trilhoUri = arquivo(b.trilhoImagem);
  const cheiaUri = arquivo(b.preenchimentoImagem);
  const meia = Math.max(h, dp(b.marcador.tamanho)) / 2;
  return (
    <View style={{marginHorizontal: dp(b.espaco.margemLateral), marginBottom: dp(b.espaco.margemInferior), marginTop: dp(10), padding: dp(b.painel.preenchimento)}}>
      <PainelDaBarra b={b} />
      {b.tempo.posicao === 'acima' ? linha : null}
      <View style={{flexDirection: 'row', alignItems: 'center'}}>
        {lados ? <Text style={[texto, {minWidth: dp(70)}]}>{esquerda}</Text> : null}
        <View style={{flex: 1, height: meia * 2, justifyContent: 'center'}}>
          <View style={{height: h, borderRadius: raio, overflow: 'hidden'}}>
            {trilhoUri ? <Image source={{uri: trilhoUri}} style={StyleSheet.absoluteFill} resizeMode="stretch" /> : <FundoDoTema cor={b.trilho} raio={raio} />}
            <View style={{width: pct, height: h, borderRadius: raio, overflow: 'hidden'}}>
              {cheiaUri ? <Image source={{uri: cheiaUri}} style={StyleSheet.absoluteFill} resizeMode="stretch" /> : <FundoDoTema cor={b.preenchimento} raio={raio} />}
              <Movimento b={b} />
            </View>
            {b.borda.largura > 0 ? (
              <View style={[StyleSheet.absoluteFill, {borderRadius: raio, borderWidth: dp(b.borda.largura), borderColor: b.borda.cor}]} />
            ) : null}
          </View>
          {/* Um ponto de tamanho zero na ponta da parte vista: marcador, faíscas e figuras partem dele. */}
          <View style={{position: 'absolute', left: pct, top: meia, width: 0, height: 0, alignItems: 'center', justifyContent: 'center'}}>
            {b.ponta.efeito !== 'nenhum' && fracao > 0
              ? Array.from({length: Math.min(12, b.ponta.quantidade)}, (_, i) => <Particula key={i} b={b} i={i} />)
              : null}
            <View style={{position: 'absolute', width: dp(b.marcador.tamanho), height: dp(b.marcador.tamanho), left: -dp(b.marcador.tamanho) / 2, top: -dp(b.marcador.tamanho) / 2}}>
              <Marcador b={b} />
            </View>
            {b.acompanhantes.filter((a) => a.ancora === 'marcador').map((a, i) => <Acompanhante key={i} a={a} />)}
          </View>
          <View style={{position: 'absolute', left: 0, right: 0, top: meia, height: 0}}>
            {b.acompanhantes.filter((a) => a.ancora !== 'marcador').map((a, i) => <Acompanhante key={i} a={a} />)}
          </View>
        </View>
        {lados ? <Text style={[texto, {minWidth: dp(70), textAlign: 'right'}]}>{direita}</Text> : null}
      </View>
      {b.tempo.posicao === 'abaixo' ? linha : null}
    </View>
  );
};

/** Os dois textos de tempo no formato do tema. */
export function textosDoTempo(b: Barra, posicao: number, duracao: number, escrever: (s: number) => string): [string, string] {
  if (duracao <= 0) return [escrever(posicao), ''];
  if (b.tempo.formato === 'restante') return [`-${escrever(Math.max(0, duracao - posicao))}`, escrever(duracao)];
  if (b.tempo.formato === 'porcentagem') return [`${Math.floor((posicao / duracao) * 100)}%`, ''];
  return [escrever(posicao), escrever(duracao)];
}
