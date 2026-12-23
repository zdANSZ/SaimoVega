/**
 * O Ao vivo em painéis do tema (`layout.aoVivo`, seção 9.11 do guia): menu, categorias, canais,
 * vídeo e programação em caixas separadas. O servidor entrega os retângulos prontos numa tela
 * de 1920×1080; aqui só se desenha. Sem isso no tema, a lista é a de sempre (AoVivo.tsx).
 */
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import Svg, {Polygon} from '@amazon-devices/react-native-svg';
import {TVFocusGuideView, useTVEventHandler} from '@amazon-devices/react-native-kepler';
import {Aba, BarraDoTopo} from '../componentes/BarraDoTopo';
import {Guia} from '../core/guia';
import type {Canal} from '../core/minhasListas';
import {cores, s} from '../tema';
import {Cor, FundoDoTema, LugarDoMenu} from '../tema_saimo/disposicao';
import {arquivo, Temas, textoDoTema} from '../tema_saimo/loja';

interface Borda {largura: number; cor: string}
interface Caixa {x: number; y: number; w: number; h: number; fundo: Cor; brilho: number; borda: Borda; cantos: number}
interface Estado {fundo: Cor; texto: string; borda: Borda}
type Coluna = 'menu' | 'categorias' | 'canais' | 'video';
export interface AoVivoEmPaineis {
  ordem: Coluna[];
  paineis: Record<Coluna | 'programa', Caixa | null>;
  janela: {x: number; y: number; w: number; h: number};
  categoria: Estado & {altura: number; espaco: number; tamanho: number; cantos: number; alinhar: 'inicio' | 'centro' | 'fim'; atual: Estado; foco: Estado};
  canal: Estado & {altura: number; espaco: number; tamanho: number; cantos: number; logo: {fundo: Cor; cantos: number}; ocultar: string[]; atual: Estado; foco: Estado};
  textos: {titulo: string; secundario: string; destaque: string};
  titulos: boolean;
  contador: boolean;
  dicas: boolean;
}

export const paineisAoVivo = (): AoVivoEmPaineis | null => {
  const a = (Temas.atual?.tema.layout as {aoVivo?: AoVivoEmPaineis} | undefined)?.aoVivo;
  return a?.paineis ? a : null;
};

const lugar = (p: {x: number; y: number; w: number; h: number}) => ({position: 'absolute' as const, left: s(p.x), top: s(p.y), width: s(p.w), height: s(p.h)});
const borda = (b: Borda) => ({borderWidth: s(b.largura), borderColor: b.cor});

/** Luz diagonal do canto de cima: some a 43% do caminho, como nos outros apps. */
const Brilho = ({p}: {p: Caixa}) => {
  if (p.brilho <= 0) return null;
  const a = p.brilho / 200;
  // 60° de canto a canto. O Vega não desenha degradê com transparência, então a luz é uma pilha
  // de faixas lisas bem fracas: a de baixo vai até 43% e as outras vão acabando antes.
  const [w, h] = [s(p.w), s(p.h)];
  const [dx, dy] = [Math.cos(Math.PI / 3), Math.sin(Math.PI / 3)];
  const total = w * dx + h * dy;
  const longe = w + h;
  const faixa = (ate: number) => {
    const [x, y] = [dx * ate * total, dy * ate * total];
    return `${x - dy * longe},${y + dx * longe} ${x + dy * longe},${y - dx * longe} ${-longe},${-longe}`;
  };
  const CAMADAS = 10;
  return (
    <View style={[StyleSheet.absoluteFill, {borderRadius: s(p.cantos), overflow: 'hidden'}]}>
      <Svg width="100%" height="100%">
        <Polygon points={faixa(0.43)} fill="#ffffff" fillOpacity={a / 4} />
        {Array.from({length: CAMADAS}, (_, i) => (
          <Polygon key={i} points={faixa((0.43 * (i + 0.5)) / CAMADAS)} fill="#ffffff" fillOpacity={(a * 0.75) / CAMADAS} />
        ))}
      </Svg>
    </View>
  );
};

const Painel = ({p, children}: {p: Caixa; children?: React.ReactNode}) => (
  <View style={[lugar(p), {borderRadius: s(p.cantos), overflow: 'hidden'}]}>
    <FundoDoTema cor={p.fundo} raio={s(p.cantos)} />
    <Brilho p={p} />
    <View style={[StyleSheet.absoluteFill, borda(p.borda), {borderRadius: s(p.cantos)}]} />
    {children}
  </View>
);

/** O que fica atrás da imagem: o fundo do tema e a moldura do vídeo. */
export const FundoDosPaineis = ({t}: {t: AoVivoEmPaineis}) => {
  const f = Temas.atual?.tema.fundo;
  const imagem = arquivo(f?.imagem);
  return (
    <View key="fundo" style={[StyleSheet.absoluteFill, {backgroundColor: f?.cor ?? cores.fundo}]}>
      {imagem ? <Image source={{uri: imagem}} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      {f?.escurecer ? <View style={[StyleSheet.absoluteFill, {backgroundColor: `rgba(0,0,0,${f.escurecer})`}]} /> : null}
      {t.paineis.video ? <Painel p={t.paineis.video} /> : null}
    </View>
  );
};

const Categoria = ({t, nome, atual, aoFocar, aoEscolher}: {t: AoVivoEmPaineis; nome: string; atual: boolean; aoFocar: () => void; aoEscolher: () => void}) => {
  const [foco, setFoco] = useState(false);
  const c = t.categoria;
  const e = foco ? c.foco : atual ? c.atual : c;
  return (
    <Pressable
      role="button"
      aria-label={nome}
      onFocus={() => {
        setFoco(true);
        aoFocar();
      }}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[
        {height: s(c.altura), marginBottom: s(c.espaco), paddingHorizontal: s(24), borderRadius: s(c.cantos), justifyContent: 'center', overflow: 'hidden'},
        {alignItems: ({inicio: 'flex-start', centro: 'center', fim: 'flex-end'} as const)[c.alinhar]},
      ]}>
      <FundoDoTema cor={e.fundo} raio={s(c.cantos)} />
      <View style={[StyleSheet.absoluteFill, borda(e.borda), {borderRadius: s(c.cantos)}]} />
      <Text numberOfLines={1} style={{color: e.texto, fontSize: s(c.tamanho), fontWeight: '500'}}>
        {nome}
      </Text>
    </Pressable>
  );
};

const andamento = (p: {inicio: number; fim: number}, agora: number) => Math.max(0, Math.min(1, (agora - p.inicio) / Math.max(1, p.fim - p.inicio)));
const Trilho = ({fracao, altura, cor}: {fracao: number; altura: number; cor: string}) => (
  <View style={{height: s(altura), borderRadius: s(altura / 2), backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden'}}>
    <View style={{height: '100%', width: `${fracao * 100}%`, backgroundColor: cor}} />
  </View>
);

const Linha = React.memo(
  ({t, canal, numero, atual, focoInicial, agora, aoFocar, aoEscolher}: {t: AoVivoEmPaineis; canal: Canal; numero: number; atual: boolean; focoInicial: boolean; agora: number; aoFocar: () => void; aoEscolher: () => void}) => {
    const [foco, setFoco] = useState(false);
    const c = t.canal;
    const e = foco ? c.foco : atual ? c.atual : c;
    const tem = (parte: string) => !c.ocultar.includes(parte);
    const lado = c.altura - 28;
    const raioLogo = s(Math.min(c.logo.cantos, lado / 2));
    const programa = Guia.agora(canal.nome, agora).atual;
    return (
      <Pressable
        role="button"
        aria-label={canal.nome}
        hasTVPreferredFocus={focoInicial}
        onFocus={() => {
          setFoco(true);
          aoFocar();
        }}
        onBlur={() => setFoco(false)}
        onPress={aoEscolher}
        style={{height: s(c.altura), marginBottom: s(c.espaco), paddingLeft: s(14), paddingRight: s(20), flexDirection: 'row', alignItems: 'center', borderRadius: s(c.cantos), overflow: 'hidden'}}>
        <FundoDoTema cor={e.fundo} raio={s(c.cantos)} />
        <View style={[StyleSheet.absoluteFill, borda(e.borda), {borderRadius: s(c.cantos)}]} />
        {tem('numero') ? <Text style={{width: s(c.tamanho * 2), marginRight: s(14), textAlign: 'right', color: t.textos.secundario, fontSize: s(c.tamanho * 0.75)}}>{numero}</Text> : null}
        {tem('logo') ? (
          <View style={{width: s(lado * 1.25), height: s(lado), marginRight: s(20), borderRadius: raioLogo, alignItems: 'center', justifyContent: 'center', overflow: 'hidden'}}>
            <FundoDoTema cor={c.logo.fundo} raio={raioLogo} />
            {canal.logo ? <Image source={{uri: canal.logo}} style={estilos.logo} resizeMode="contain" /> : null}
          </View>
        ) : null}
        <View style={estilos.cresce}>
          {foco && tem('grupo') ? (
            <Text numberOfLines={1} style={{color: t.textos.destaque, fontSize: s(c.tamanho * 0.5), fontWeight: '500'}}>
              {canal.grupo.toUpperCase()}
            </Text>
          ) : null}
          <Text numberOfLines={1} style={{color: e.texto, fontSize: s(c.tamanho), fontWeight: '500'}}>
            {canal.nome}
          </Text>
          {programa && tem('programa') ? (
            <Text numberOfLines={1} style={{color: t.textos.secundario, fontSize: s(c.tamanho * 0.7), marginTop: s(2)}}>
              {programa.titulo}
            </Text>
          ) : null}
          {programa && tem('progresso') ? (
            <View style={{marginTop: s(6)}}>
              <Trilho fracao={andamento(programa, agora)} altura={6} cor={t.textos.destaque} />
            </View>
          ) : null}
        </View>
      </Pressable>
    );
  },
  // As funções mudam a cada desenho do pai, mas fazem sempre a mesma coisa.
  (a, b) => a.t === b.t && a.canal === b.canal && a.numero === b.numero && a.atual === b.atual && a.agora === b.agora,
);

const hora = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const Programacao = ({t, p, canal, numero, agora}: {t: AoVivoEmPaineis; p: Caixa; canal: Canal; numero: number; agora: number}) => {
  const {atual, seguinte} = Guia.agora(canal.nome, agora);
  const fraco = {color: t.textos.secundario, fontSize: s(26), lineHeight: s(38)};
  return (
    <Painel p={p}>
      <View style={[estilos.cresce, {paddingHorizontal: s(36), paddingTop: s(28), paddingBottom: s(20)}]}>
        <Text numberOfLines={1} style={{color: t.textos.destaque, fontSize: s(28), fontWeight: '500'}}>{`${numero} ${canal.nome}`}</Text>
        <Text numberOfLines={p.h > 330 ? 2 : 1} style={{color: t.textos.titulo, fontSize: s(38), fontWeight: '500', marginTop: s(6), marginBottom: s(14)}}>
          {atual?.titulo ?? 'Sem programação disponível'}
        </Text>
        {atual ? (
          <>
            <Trilho fracao={andamento(atual, agora)} altura={8} cor={t.textos.destaque} />
            <Text numberOfLines={1} style={[fraco, {marginTop: s(16)}]}>
              {`${hora(atual.inicio)} – ${hora(atual.fim)} · faltam ${Math.max(1, Math.round((atual.fim - agora) / 60000))} min`}
            </Text>
          </>
        ) : null}
        {seguinte ? <Text numberOfLines={1} style={fraco}>{`A seguir: ${seguinte.titulo}`}</Text> : null}
        <View style={estilos.cresce} />
        {t.dicas && p.h > 330 ? <Text style={{color: t.textos.titulo, fontSize: s(22), fontWeight: '500', marginBottom: s(6)}}>{textoDoTema('aovivo.guiaDaTela', 'GUIA DE PROGRAMAÇÃO · EPG')}</Text> : null}
        {t.dicas ? <Text numberOfLines={1} style={{color: t.textos.secundario, fontSize: s(20)}}>{textoDoTema('aovivo.dicaPrograma', 'OK reproduzir · VOLTAR tela cheia')}</Text> : null}
      </View>
    </Painel>
  );
};

interface Props {
  t: AoVivoEmPaineis;
  canais: Canal[];
  indice: number;
  pilula: string | null;
  aoTrocarLista: () => void;
  aoEscolher: (indice: number) => void;
  aoFechar: () => void;
  aoIrPara: (aba: Aba) => void;
}

export const PaineisDoAoVivo = ({t, canais, indice, pilula, aoTrocarLista, aoEscolher, aoFechar, aoIrPara}: Props) => {
  const [grupo, setGrupo] = useState('');
  const [olhando, setOlhando] = useState(indice);
  const [agora, setAgora] = useState(Date.now());
  const onde = useRef<{coluna: Coluna; em: number}>({coluna: 'canais', em: 0});
  const focou = (coluna: Coluna) => {
    if (onde.current.coluna !== coluna) onde.current = {coluna, em: Date.now()};
  };
  const {menu, categorias, canais: painel, programa} = t.paineis;

  useEffect(() => {
    // O guia pode chegar com os painéis já abertos.
    void Guia.carregar().then(() => setAgora(Date.now()));
    const r = setInterval(() => setAgora(Date.now()), 30000);
    return () => clearInterval(r);
  }, []);
  useEffect(() => setGrupo(''), [pilula]);

  const grupos = useMemo(() => [...new Set(canais.map((c) => c.grupo))], [canais]);
  const linhas = useMemo(() => canais.map((canal, i) => ({canal, i})).filter((x) => !grupo || x.canal.grupo === grupo), [canais, grupo]);

  // Além da última coluna, do lado do vídeo: volta à tela cheia.
  const doVideo = t.ordem[0] === 'video' ? 'left' : 'right';
  const andar = t.ordem.filter((c) => c !== 'video');
  const ponta = doVideo === 'left' ? andar[0] : andar[andar.length - 1];
  useTVEventHandler((e) => {
    // A mesma seta que trouxe o foco para a ponta não conta.
    if (e.eventKeyAction === 0 && e.eventType === doVideo && onde.current.coluna === ponta && Date.now() - onde.current.em > 200) aoFechar();
  });

  const passo = s(t.canal.altura) + s(t.canal.espaco);
  const inicio = Math.max(0, linhas.findIndex((l) => l.i === indice));
  const lugarNoPainel: LugarDoMenu | null = menu && {
    lugar: 'esquerda', beirada: 'esquerda', eixo: 'vertical', flutuante: false, alinhamento: 'inicio', margem: 0, espacamento: 2, cantos: 0, escala: 1,
    estilo: menu.w < 220 ? 'icones' : 'icones-e-texto', fundo: null, borda: {largura: 0, cor: '#00000000'},
  } as LugarDoMenu;
  const dica = {color: t.textos.secundario, fontSize: s(20), marginTop: s(10)};

  return (
    <TVFocusGuideView style={StyleSheet.absoluteFill} trapFocusUp trapFocusDown trapFocusLeft trapFocusRight>
      {menu && lugarNoPainel ? (
        <Painel p={menu}>
          <View style={estilos.cresce} onFocus={() => focou('menu')}>
            <BarraDoTopo aba="aovivo" aoEscolher={aoIrPara} relogio="" painel={lugarNoPainel} />
          </View>
        </Painel>
      ) : null}
      {categorias ? (
        <Painel p={categorias}>
          <TVFocusGuideView autoFocus style={[estilos.cresce, {paddingHorizontal: s(26), paddingTop: s(30), paddingBottom: s(20)}]}>
            {t.titulos ? (
              <>
                <Text numberOfLines={1} style={{color: t.textos.titulo, fontSize: s(34), fontWeight: '500'}}>{textoDoTema('aovivo.painel', 'TV AO VIVO')}</Text>
                <Text numberOfLines={1} style={{color: t.textos.destaque, fontSize: s(26), marginTop: s(6), marginBottom: s(20)}}>{textoDoTema('aovivo.categorias', 'Categorias')}</Text>
              </>
            ) : null}
            <ScrollView style={estilos.cresce} showsVerticalScrollIndicator={false}>
              {['', ...grupos].map((g) => (
                <Categoria key={g || 'todos'} t={t} nome={g || 'Todos'} atual={g === grupo} aoFocar={() => focou('categorias')} aoEscolher={() => setGrupo(g)} />
              ))}
              {pilula ? <Categoria t={t} nome={pilula} atual={false} aoFocar={() => focou('categorias')} aoEscolher={aoTrocarLista} /> : null}
            </ScrollView>
            {t.dicas ? <Text numberOfLines={2} style={dica}>{textoDoTema('aovivo.dicaCategorias', 'OK selecionar · VOLTAR fechar')}</Text> : null}
          </TVFocusGuideView>
        </Painel>
      ) : null}
      {painel ? (
        <Painel p={painel}>
          <TVFocusGuideView autoFocus style={[estilos.cresce, {paddingHorizontal: s(18), paddingTop: s(24), paddingBottom: s(18)}]}>
            <View style={{flexDirection: 'row', alignItems: 'center', paddingHorizontal: s(20), paddingVertical: s(10), marginBottom: s(8)}}>
              <Text numberOfLines={1} style={[estilos.cresce, {color: t.textos.titulo, fontSize: s(36), fontWeight: '500'}]}>{t.titulos ? textoDoTema('aovivo.todosOsCanais', 'Todos os canais') : ''}</Text>
              {t.contador ? <Text style={{color: t.textos.destaque, fontSize: s(30), fontWeight: '500', marginRight: s(24)}}>{linhas.length}</Text> : null}
              {t.contador ? <Text style={{color: t.textos.secundario, fontSize: s(28)}}>{canais.length}</Text> : null}
            </View>
            <FlatList
              key={`${pilula}-${grupo}`}
              style={estilos.cresce}
              data={linhas}
              extraData={agora}
              keyExtractor={(l) => `${l.canal.id}-${l.i}`}
              initialScrollIndex={Math.max(0, inicio - 2)}
              getItemLayout={(_, i) => ({length: passo, offset: passo * i, index: i})}
              renderItem={({item}) => (
                <Linha
                  t={t}
                  canal={item.canal}
                  numero={item.i + 1}
                  atual={item.i === indice}
                  focoInicial={!grupo && item.i === indice}
                  agora={agora}
                  aoFocar={() => {
                    focou('canais');
                    setOlhando(item.i);
                  }}
                  aoEscolher={() => aoEscolher(item.i)}
                />
              )}
            />
            {t.dicas ? <Text numberOfLines={2} style={[dica, {paddingHorizontal: s(12)}]}>{textoDoTema('aovivo.dicaCanais', 'OK assistir · DIREITA tela cheia')}</Text> : null}
          </TVFocusGuideView>
        </Painel>
      ) : null}
      {programa && canais[olhando] ? <Programacao t={t} p={programa} canal={canais[olhando]} numero={olhando + 1} agora={agora} /> : null}
    </TVFocusGuideView>
  );
};

const estilos = StyleSheet.create({
  cresce: {flex: 1},
  logo: {width: '84%', height: '80%'},
});
