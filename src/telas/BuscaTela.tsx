import React, {useEffect, useMemo, useRef, useState} from 'react';
import {FlatList, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {Campo} from '../componentes/Controles';
import {Capa, LARGURA_CAPA} from '../componentes/Capa';
import {Canal, MinhasListas} from '../core/minhasListas';
import {canaisDoSaimo} from '../core/canaisSaimo';
import {ListaVod, Titulo} from '../core/listaVod';
import {titulosDoSaimo} from '../core/acervoSaimo';
import {aoComando} from '../core/connect';
import {cores, dp} from '../tema';

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Os primeiros `limite` itens cujo nome tem o que foi digitado. */
function achar<T>(itens: T[], nomes: string[] | null, q: string, limite: number): T[] {
  const saida: T[] = [];
  if (!nomes) return saida;
  for (let i = 0; i < itens.length && saida.length < limite; i++) if (nomes[i]?.includes(q)) saida.push(itens[i]);
  return saida;
}

const CartaoCanal = ({c, aoEscolher}: {c: Canal; aoEscolher: () => void}) => {
  const [foco, setFoco] = useState(false);
  return (
    <Pressable
      role="button"
      aria-label={c.nome}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[estilos.canal, foco && estilos.canalFoco]}>
      <Text numberOfLines={2} style={[estilos.canalNome, foco && {color: cores.textoNoAcento}]}>
        {c.nome}
      </Text>
      <Text numberOfLines={1} style={[estilos.canalGrupo, foco && {color: cores.textoNoAcento}]}>
        {c.grupo}
      </Text>
    </Pressable>
  );
};

/**
 * Buscar do TV Box: o campo no alto (o teclado abre com OK; o "Escrever" do
 * celular pelo Saimo Connect também escreve aqui) e, embaixo, os canais e os
 * filmes/séries cujo nome tem o que foi digitado.
 */
export const BuscaTela = ({aoAbrirCanal, aoEscolher}: {aoAbrirCanal: (nome: string) => void; aoEscolher: (t: Titulo) => void}) => {
  const [texto, setTexto] = useState('');
  const [canais, setCanais] = useState<Canal[]>([]);
  const [titulos, setTitulos] = useState<Titulo[]>([]);
  const acervo = useRef<Titulo[]>([]);

  useEffect(() => {
    Promise.all([canaisDoSaimo().catch(() => [] as Canal[]), MinhasListas.canais()]).then(([a, b]) => setCanais([...a, ...b]));
    titulosDoSaimo()
      .catch(() => [] as Titulo[])
      .then((s) => {
        acervo.current = [...s, ...ListaVod.itens()];
        setTitulos(acervo.current);
      });
  }, []);
  useEffect(
    () =>
      aoComando((m) => {
        if (m.t === 'text' && typeof m.value === 'string') setTexto(m.value);
      }),
    [],
  );

  // A busca só roda quando a digitação para: a cada letra, o teclado travava.
  const [q, setQ] = useState('');
  useEffect(() => {
    const espera = setTimeout(() => setQ(semAcento(texto.trim())), 450);
    return () => clearTimeout(espera);
  }, [texto]);
  // Os nomes sem acento são feitos uma vez, na primeira busca: são dezenas de milhares.
  const nomesCanais = useMemo(() => (q.length < 2 ? null : canais.map((c) => semAcento(c.nome))), [q.length < 2, canais]);
  const nomesTitulos = useMemo(() => (q.length < 2 ? null : titulos.map((t) => semAcento(t.titulo))), [q.length < 2, titulos]);
  const achadosCanais = useMemo(() => achar(canais, nomesCanais, q, 40), [q, canais, nomesCanais]);
  const achadosTitulos = useMemo(() => achar(titulos, nomesTitulos, q, 80), [q, titulos, nomesTitulos]);

  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo}>
      <View style={estilos.campo}>
        <Campo rotulo="Buscar canais, filmes e séries" placeholder="Digite o nome" value={texto} onChangeText={setTexto} hasTVPreferredFocus />
      </View>
      {texto.trim().length < 2 ? (
        <Text style={estilos.dica}>Digite ao menos 2 letras. Pelo celular (Saimo Connect), use "Escrever".</Text>
      ) : !achadosCanais.length && !achadosTitulos.length ? (
        <Text style={estilos.dica}>Nada encontrado para "{texto.trim()}".</Text>
      ) : null}
      {achadosCanais.length ? (
        <>
          <Text style={estilos.secao}>Canais</Text>
          <FlatList
            horizontal
            data={achadosCanais}
            keyExtractor={(c) => c.id}
            showsHorizontalScrollIndicator={false}
            renderItem={({item}) => <CartaoCanal c={item} aoEscolher={() => aoAbrirCanal(item.nome)} />}
          />
        </>
      ) : null}
      {achadosTitulos.length ? (
        <>
          <Text style={estilos.secao}>Filmes e séries</Text>
          <FlatList
            horizontal
            data={achadosTitulos}
            keyExtractor={(t) => t.id}
            getItemLayout={(_, i) => ({length: LARGURA_CAPA, offset: LARGURA_CAPA * i, index: i})}
            showsHorizontalScrollIndicator={false}
            renderItem={({item}) => <Capa titulo={item.titulo} capa={item.capa} aoEscolher={() => aoEscolher(item)} />}
          />
        </>
      ) : null}
    </ScrollView>
  );
};

const estilos = StyleSheet.create({
  tela: {flex: 1},
  conteudo: {paddingLeft: dp(30), paddingBottom: dp(80)},
  campo: {marginLeft: dp(26), marginRight: dp(56), marginTop: dp(8)},
  dica: {marginLeft: dp(26), marginTop: dp(16), color: '#a8b4c0', fontSize: dp(17)},
  secao: {marginLeft: dp(14), marginTop: dp(18), color: cores.texto, fontSize: dp(20), fontWeight: '500'},
  canal: {
    width: dp(200),
    height: dp(90),
    margin: dp(8),
    padding: dp(12),
    borderRadius: dp(14),
    borderWidth: dp(3),
    borderColor: 'transparent',
    backgroundColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
  },
  canalFoco: {backgroundColor: cores.texto, borderColor: cores.acento},
  canalNome: {color: cores.texto, fontSize: dp(18), fontWeight: '500'},
  canalGrupo: {color: '#a8b4c0', fontSize: dp(13), marginTop: dp(2)},
});
