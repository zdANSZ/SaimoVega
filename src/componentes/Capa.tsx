import {folha} from '../tema_saimo/folha';
import {Acumulo, estourarEm} from '../tema_saimo/Efeitos';
import React, {memo, useRef, useState} from 'react';
import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import {useImagemDoCartao} from '../core/fundos';
import {cores, dp} from '../tema';
import {FundoDoTema, medida, tamanhoDaCapa} from '../tema_saimo/disposicao';

/**
 * Uma capa na fileira (item_capa.xml do TV Box): 136dp de largura, pôster 2:3
 * de 190dp, contorno ciano no foco (row_focus.xml). Sem capa, a inicial do
 * título segura o lugar; `progresso` (0–1) é a barra de onde parou.
 */
export const larguraDaCapa = () => tamanhoDaCapa().passo;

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
  // Tema com cartões próprios: forma, tamanho, caixa e lugar do nome.
  const m = medida();
  const t = m ? tamanhoDaCapa() : null;
  const imagem = useImagemDoCartao(capa, m?.razao);
  const raio = m ? (m.circulo ? dp(999) : dp(m.cantos ?? 10)) : dp(10);
  const raioCaixa = m ? dp((m.cantos ?? 10) + m.cartao.preenchimento + 4) : 0;
  const caixa = m && t ? {
    width: t.imagem + t.folga * 2 + dp(6), marginHorizontal: t.margemH, marginVertical: t.margemV, padding: t.folga, borderRadius: raioCaixa,
    ...(m.cartao.borda.largura > 0 && !foco ? {borderColor: m.cartao.borda.cor, borderWidth: dp(3)} : null),
  } : null;
  const alinhar = m ? ({inicio: 'left', centro: 'center', fim: 'right'} as const)[m.alinharTitulo] : 'left';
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
      style={[estilos.caixa, caixa, foco && estilos.foco]}>
      {m && !foco ? <FundoDoTema cor={m.cartao.fundo} raio={Math.max(0, raioCaixa - dp(3))} /> : null}
      <View style={[estilos.poster, t && {height: t.altura, borderRadius: raio}]}>
        <Text style={estilos.inicial}>{inicial}</Text>
        {imagem && !falhou ? (
          <Image source={{uri: imagem}} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFalhou(true)} />
        ) : null}
        {m?.titulo === 'sobre' ? (
          <View style={estilos.sobre}>
            <Text numberOfLines={2} style={[estilos.nomeSobre, {textAlign: alinhar}]}>
              {titulo}
            </Text>
          </View>
        ) : null}
        {progresso && progresso > 0 ? (
          <View style={estilos.trilho}>
            <View style={[estilos.barra, {width: `${Math.min(100, Math.round(progresso * 100))}%`}]} />
          </View>
        ) : null}
      </View>
      {m && (m.titulo === 'nunca' || m.titulo === 'sobre') ? null : (
        <Text numberOfLines={2} style={[estilos.nome, m && {textAlign: alinhar, opacity: m.titulo === 'ao-focar' && !foco ? 0 : 1}]}>
          {titulo}
        </Text>
      )}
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
  sobre: {position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: dp(8), paddingTop: dp(8), paddingBottom: dp(7), backgroundColor: 'rgba(0,0,0,0.6)'},
  nomeSobre: {color: '#ffffff', fontSize: dp(14), lineHeight: dp(18)},
  nome: {marginTop: dp(7), color: cores.texto, fontSize: dp(15), lineHeight: dp(19), minHeight: dp(38)},
});
