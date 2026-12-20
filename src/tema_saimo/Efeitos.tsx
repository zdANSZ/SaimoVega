/**
 * Os efeitos do tema no Vega: o fundo que se mexe (partículas e o passante) e o
 * estouro ao escolher um item. Só transform e opacidade, no driver nativo.
 * Nunca é montado por cima de vídeo.
 */
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Animated, Easing, Image, StyleSheet, Text, View} from 'react-native';
import {dp} from '../tema';
import {arquivo, Efeito, Temas} from './loja';

const L = dp(960);
const A = dp(540);
const sorte = (i: number, sal: number) => {
  const x = Math.sin((i + 1) * 12.9898 + sal * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const PADRAO: Record<string, string[]> = {
  chuva: ['#a5c7ff'],
  brasas: ['#ff8c1e', '#ff3c28', '#ffd23c'],
  fogo: ['#ff8c1e', '#ff3c28', '#ffd23c'],
  folhas: ['#e68228', '#965a32', '#6eaa46'],
  petalas: ['#ff82aa', '#ffcde6'],
  coracoes: ['#ff82aa'],
  confete: ['#ff4646', '#ffd73c', '#50dc6e', '#46c8ff', '#ff78c8'],
  fogosArtificio: ['#ff4646', '#ffd73c', '#50dc6e', '#46c8ff'],
  vagalumes: ['#ffe65a'],
  matrix: ['#50e664'],
  aurora: ['#3cd2dc', '#a05ae6', '#46dc82'],
  ondas: ['#3cd2dc', '#a05ae6', '#46dc82'],
  gradienteVivo: ['#3cd2dc', '#a05ae6', '#46dc82'],
};
const corDe = (e: Efeito, nome: string, i: number) => {
  const lista = e.cores?.length ? e.cores : PADRAO[nome] ?? ['#ffffff'];
  return (e.cor ?? lista[i % lista.length]).slice(0, 7);
};
const faixa = (v: Efeito['tamanho'], a: number, b: number): [number, number] =>
  Array.isArray(v) ? [v[0] ?? a, v[1] ?? b] : [v ?? a, v ?? b];

/** A forma de uma partícula, sem imagem. */
const Forma = ({nome, s, cor}: {nome: string; s: number; cor: string}) => {
  if (nome === 'chuva') return <View style={{width: dp(1), height: s * 3, backgroundColor: cor}} />;
  if (nome === 'meteoros') return <View style={{width: dp(40), height: dp(1.5), backgroundColor: cor, transform: [{rotate: '-33deg'}]}} />;
  if (nome === 'folhas' || nome === 'petalas') return <View style={{width: s * 2, height: s, borderRadius: s, backgroundColor: cor}} />;
  if (nome === 'confete') return <View style={{width: s, height: s / 2, backgroundColor: cor}} />;
  if (nome === 'coracoes') return <Text style={{color: cor, fontSize: s * 2.2}}>♥</Text>;
  if (nome === 'estrelas') return <Text style={{color: cor, fontSize: s * 1.6}}>★</Text>;
  if (nome === 'matrix') return <Text style={{color: cor, fontSize: s * 2}}>ﾊ</Text>;
  if (nome === 'bolhas') return <View style={{width: s * 2, height: s * 2, borderRadius: s, borderWidth: dp(1), borderColor: cor}} />;
  if (nome === 'nevoa') return <View style={{width: s * 8, height: s * 8, borderRadius: s * 4, backgroundColor: cor, opacity: 0.08}} />;
  return <View style={{width: s, height: s, borderRadius: s / 2, backgroundColor: cor}} />;
};

/** Um valor que vai de 0 a 1 em `dura` ms, para sempre. */
function useVolta(dura: number) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const laco = Animated.loop(Animated.timing(t, {toValue: 1, duration: dura, easing: Easing.linear, useNativeDriver: true}));
    laco.start();
    return () => laco.stop();
  }, [t, dura]);
  return t;
}

const Particula = ({e, i, nome}: {e: Efeito; i: number; nome: string}) => {
  const [de, ate] = faixa(e.tamanho, 3, 7);
  const s = dp(de + sorte(i, 1) * (ate - de)) / 1.5;
  const parado = ['estrelas', 'vagalumes', 'poeira', 'nevoa'].includes(nome);
  const rapido = nome === 'chuva' ? 6 : nome === 'meteoros' ? 4 : 1;
  const dura = parado ? 2000 + sorte(i, 2) * 3000 : 9000 / ((e.velocidade || 1) * rapido * (0.35 + sorte(i, 2) * 0.5));
  const t = useVolta(Math.max(700, dura));
  const x = sorte(i, 4) * L;
  const inicio = sorte(i, 3) * A;
  const sobe = ['bolhas', 'brasas', 'coracoes'].includes(nome);
  const figura = arquivo(e.imagem);
  const movimento = parado
    ? {opacity: t.interpolate({inputRange: [0, 0.5, 1], outputRange: [0.25, 1, 0.25]})}
    : {
        transform: [
          {translateY: t.interpolate({inputRange: [0, 1], outputRange: sobe ? [A, -dp(30)] : [-dp(30), A]})},
          {translateX: t.interpolate({inputRange: [0, 0.25, 0.75, 1], outputRange: nome === 'meteoros' ? [dp(200), dp(50), -dp(250), -dp(400)] : [0, dp(10), -dp(10), 0]})},
        ],
        opacity: 0.55 + sorte(i, 6) * 0.45,
      };
  // Cada uma começa num ponto do caminho: o deslocamento fixo vai na caixa de fora.
  return (
    <View style={{position: 'absolute', left: x, top: parado ? inicio : (inicio % dp(60)) - dp(30)}}>
      <Animated.View style={movimento}>
        {figura ? <Image source={{uri: figura}} style={{width: s * 2, height: s * 2}} /> : <Forma nome={nome} s={s} cor={corDe(e, nome, i)} />}
      </Animated.View>
    </View>
  );
};

/** Atravessa a tela de tempos em tempos (o trenó, por exemplo), com o texto atrás. */
const Passante = ({e}: {e: Efeito}) => {
  const pausa = Math.max(4, faixa(e.extra?.intervalo, 16, 26)[0]) * 1000;
  const dura = 9000 / Math.max(0.2, e.velocidade || 1);
  const t = useRef(new Animated.Value(0)).current;
  // Uma passada por vez: o Vega não repete um laço com pausa dentro.
  useEffect(() => {
    let vivo = true;
    let espera: ReturnType<typeof setTimeout> | null = null;
    const passar = () => {
      t.setValue(0);
      Animated.timing(t, {toValue: 1, duration: dura, easing: Easing.linear, useNativeDriver: true}).start(() => {
        if (vivo) espera = setTimeout(passar, pausa);
      });
    };
    passar();
    return () => {
      vivo = false;
      if (espera) clearTimeout(espera);
      t.stopAnimation();
    };
  }, [t, dura, pausa]);
  const largura = (L * Math.min(60, faixa(e.tamanho, 12, 12)[0])) / 100;
  const figura = arquivo(e.imagem);
  return (
    <Animated.View
      style={[
        estilos.passante,
        {top: A * faixa(e.extra?.altura, 0.06, 0.16)[1], transform: [{translateX: t.interpolate({inputRange: [0, 1], outputRange: [-largura * 2.2, L + largura]})}]},
      ]}>
      {e.extra?.texto ? <Text style={[estilos.frase, {width: largura * 1.2, color: corDe(e, 'passante', 0)}]}>{e.extra.texto}</Text> : <View style={{width: largura * 1.2}} />}
      {figura ? <Image source={{uri: figura}} style={{width: largura, height: largura / 2}} resizeMode="contain" /> : null}
    </Animated.View>
  );
};

const Fogos = ({e, i}: {e: Efeito; i: number}) => {
  const t = useVolta(2600 + i * 700);
  const x = L * (0.15 + 0.7 * sorte(i, 11));
  const y = A * (0.15 + 0.3 * sorte(i, 12));
  return (
    <>
      {Array.from({length: 14}, (_, k) => {
        const a = (k / 14) * Math.PI * 2;
        return (
          <Animated.View
            key={k}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: dp(4),
              height: dp(4),
              borderRadius: dp(2),
              backgroundColor: corDe(e, 'fogosArtificio', i),
              opacity: t.interpolate({inputRange: [0, 0.45, 0.6, 1], outputRange: [1, 0.6, 0, 0]}),
              transform: [
                {translateX: t.interpolate({inputRange: [0, 0.6, 1], outputRange: [0, Math.cos(a) * dp(70), Math.cos(a) * dp(70)]})},
                {translateY: t.interpolate({inputRange: [0, 0.6, 1], outputRange: [0, Math.sin(a) * dp(70), Math.sin(a) * dp(70)]})},
              ],
            }}
          />
        );
      })}
    </>
  );
};

let estourar: ((x: number, y: number) => void) | null = null;
/** Chamado por quem foi escolhido, com o centro dele na tela. */
export const estourarEm = (alvo: {measureInWindow?: (f: (x: number, y: number, w: number, h: number) => void) => void} | null) =>
  alvo?.measureInWindow?.((x, y, w, h) => estourar?.(x + w / 2, y + h / 2));

const Estouro = ({e, x, y}: {e: Efeito; x: number; y: number}) => {
  const t = useRef(new Animated.Value(0)).current;
  const dura = (e.duracao ?? 1) * 1000;
  useEffect(() => {
    Animated.timing(t, {toValue: 1, duration: dura, easing: Easing.out(Easing.quad), useNativeDriver: true}).start();
  }, [t, dura]);
  const nome = e.efeito ?? 'faiscas';
  const queda = nome === 'neve' || nome === 'confete' ? dp(90) : ['fogo', 'fumaca', 'bolhas', 'coracoes'].includes(nome) ? -dp(70) : 0;
  // Onda, brilho, pulso e raio são uma forma só; o resto são partículas.
  if (['onda', 'brilho', 'pulso', 'raio', 'tremer'].includes(nome)) {
    const cor = corDe(e, nome, 0);
    const lado = dp(nome === 'raio' ? 4 : 90);
    return (
      <Animated.View
        style={{
          position: 'absolute',
          left: x - lado / 2,
          top: nome === 'raio' ? y - dp(160) : y - lado / 2,
          width: lado,
          height: nome === 'raio' ? dp(160) : lado,
          borderRadius: lado / 2,
          borderWidth: nome === 'raio' ? 0 : dp(nome === 'onda' ? 3 : 10),
          borderColor: cor,
          backgroundColor: nome === 'raio' ? cor : 'transparent',
          opacity: t.interpolate({inputRange: [0, 1], outputRange: [nome === 'brilho' ? 0.6 : 1, 0]}),
          transform: nome === 'raio' ? [] : [{scale: t.interpolate({inputRange: [0, 1], outputRange: [0.3, nome === 'onda' ? 2.2 : 1.3]})}],
        }}
      />
    );
  }
  return (
    <>
      {Array.from({length: Math.min(30, e.quantidade ?? 20)}, (_, i) => {
        const a = sorte(i, 3) * Math.PI * 2;
        const d = dp(25 + 70 * sorte(i, 4));
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              opacity: t.interpolate({inputRange: [0, 1], outputRange: [1, 0]}),
              transform: [
                {translateX: t.interpolate({inputRange: [0, 1], outputRange: [0, Math.cos(a) * d]})},
                {translateY: t.interpolate({inputRange: [0, 1], outputRange: [0, Math.sin(a) * d + queda]})},
              ],
            }}>
            <Forma nome={nome === 'fogo' ? 'brasas' : nome} s={dp(5)} cor={corDe(e, nome, i)} />
          </Animated.View>
        );
      })}
    </>
  );
};

export const EfeitosDoTema = () => {
  const tema = Temas.atual?.tema;
  const [estouros, setEstouros] = useState<{id: number; x: number; y: number}[]>([]);
  const clique = tema?.efeitosBotao?.find((e) => (e.gatilho ?? 'clique') === 'clique');
  useEffect(() => {
    if (!clique) return;
    let n = 0;
    const tempos: ReturnType<typeof setTimeout>[] = [];
    estourar = (x, y) => {
      const id = ++n;
      setEstouros((l) => [...l, {id, x, y}]);
      tempos.push(setTimeout(() => setEstouros((l) => l.filter((v) => v.id !== id)), (clique.duracao ?? 1) * 1000));
    };
    return () => {
      estourar = null;
      tempos.forEach(clearTimeout);
    };
  }, [clique]);
  const fundo = useMemo(
    () =>
      (tema?.efeitosFundo ?? []).map((e, k) => {
        const nome = e.efeito ?? 'neve';
        if (nome === 'passante') return <Passante key={k} e={e} />;
        if (['aurora', 'ondas', 'gradienteVivo'].includes(nome)) {
          return [0, 1, 2].map((i) => (
            <View
              key={`${k}-${i}`}
              style={[estilos.faixa, {top: (nome === 'ondas' ? A * 0.78 : A * 0.1) + i * dp(30), backgroundColor: corDe(e, nome, i)}]}
            />
          ));
        }
        // Três explosões que se revezam.
        if (nome === 'fogosArtificio') return [0, 1, 2].map((i) => <Fogos key={`${k}-${i}`} e={e} i={i} />);
        // Teto de 45 partículas: o Fire TV Stick não aguenta centenas de animações.
        const quantas = Math.min(45, e.quantidade ?? 30);
        return Array.from({length: quantas}, (_, i) => <Particula key={`${k}-${i}`} e={e} i={i} nome={nome} />);
      }),
    [tema],
  );
  if (!tema) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {fundo}
      {clique ? estouros.map((v) => <Estouro key={v.id} e={clique} x={v.x} y={v.y} />) : null}
    </View>
  );
};

/** Neve (etc.) juntada em cima de um cartão. */
export const Acumulo = ({em = 'cartoes'}: {em?: 'cartoes' | 'botoes' | 'menu'}) => {
  const a = Temas.atual?.tema.acumulo;
  if (!a || (a.em && !a.em.includes(em))) return null;
  const alto = dp(Math.min(30, Math.max(3, a.alturaMax ?? 10))) / 2;
  const cor = (a.cor ?? '#f0f6ff').slice(0, 7);
  // Uma camada com montinhos de tamanhos diferentes: neve assentada, não bolinhas.
  return (
    <View style={[estilos.acumulo, em === 'menu' && {top: -dp(3)}]} pointerEvents="none">
      <View style={{height: alto * 0.7, borderRadius: alto, backgroundColor: cor}} />
      {Array.from({length: 6}, (_, i) => {
        const w = dp(14 + 18 * sorte(i, 5));
        const h = alto * (0.6 + sorte(i, 7) * 0.6);
        return <View key={i} style={{position: 'absolute', left: `${4 + i * 15}%`, top: -h * 0.4, width: w, height: h, borderRadius: h, backgroundColor: cor}} />;
      })}
    </View>
  );
};

const estilos = StyleSheet.create({
  passante: {position: 'absolute', left: 0, flexDirection: 'row', alignItems: 'center'},
  frase: {textAlign: 'right', fontSize: dp(24), fontWeight: '700', marginRight: dp(8)},
  faixa: {position: 'absolute', left: 0, right: 0, height: dp(70), opacity: 0.1},
  acumulo: {position: 'absolute', left: dp(6), right: dp(6), top: dp(4)},
});
