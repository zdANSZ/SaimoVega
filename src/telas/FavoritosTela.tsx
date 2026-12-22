import {folha} from '../tema_saimo/folha';
import React, {useEffect, useState} from 'react';
import {FlatList, Pressable, ScrollView, Text, View} from 'react-native';
import {Capa, larguraDaCapa} from '../componentes/Capa';
import {Favoritos, TituloFavorito} from '../core/favoritos';
import {ListaVod, Titulo} from '../core/listaVod';
import {titulosDoSaimo} from '../core/acervoSaimo';
import {cores, dp} from '../tema';

const CartaoCanal = ({nome, aoEscolher, primeiro}: {nome: string; aoEscolher: () => void; primeiro: boolean}) => {
  const [foco, setFoco] = useState(false);
  return (
    <Pressable
      role="button"
      aria-label={nome}
      hasTVPreferredFocus={primeiro}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[estilos.canal, foco && estilos.canalFoco]}>
      <Text numberOfLines={2} style={[estilos.canalNome, foco && {color: cores.textoNoAcento}]}>
        {nome}
      </Text>
    </Pressable>
  );
};

/**
 * Favoritos do TV Box: canais (OK abre no Ao vivo) e filmes/séries (OK abre a
 * ficha). No Ao vivo, o ≡ do controle favorita o canal no ar; na ficha, o botão Favoritar.
 */
export const FavoritosTela = ({aoAbrirCanal, aoEscolher}: {aoAbrirCanal: (nome: string) => void; aoEscolher: (t: Titulo) => void}) => {
  const [canais, setCanais] = useState<string[]>([]);
  const [titulos, setTitulos] = useState<TituloFavorito[]>([]);
  useEffect(() => {
    const ler = () => {
      Favoritos.canais().then(setCanais);
      Favoritos.titulos().then(setTitulos);
    };
    ler();
    return Favoritos.aoMudar(ler);
  }, []);

  // Favorito que veio de outro aparelho (sem os dados): procura no acervo daqui.
  const abrir = async (f: TituloFavorito) => {
    // As fontes guardadas ao favoritar ficam velhas quando a fonte muda: do Saimo/addon, pede de novo ao abrir.
    if (f.dados) return aoEscolher(f.dados.saimo || f.dados.addon ? {...f.dados, fontes: [], temporadas: undefined} : f.dados);
    const k = (t: Titulo) => t.serie === f.serie && t.titulo.toLowerCase() === f.titulo.toLowerCase();
    const achado = ListaVod.itens().find(k) || (await titulosDoSaimo().catch(() => [] as Titulo[])).find(k);
    if (achado) aoEscolher(achado);
  };

  if (!canais.length && !titulos.length) {
    return (
      <View style={estilos.tela}>
        <Text style={estilos.pagina}>FAVORITOS</Text>
        <Text style={estilos.vazio}>
          Nada aqui ainda. No Ao vivo, aperte ≡ no controle para favoritar o canal; na ficha de um filme ou série, escolha Favoritar.
        </Text>
      </View>
    );
  }
  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo}>
      <Text style={estilos.pagina}>FAVORITOS</Text>
      {canais.length ? (
        <>
          <Text style={estilos.secao}>Canais</Text>
          <FlatList
            horizontal
            data={canais}
            keyExtractor={(n) => n}
            showsHorizontalScrollIndicator={false}
            renderItem={({item, index}) => <CartaoCanal nome={item} primeiro={index === 0} aoEscolher={() => aoAbrirCanal(item)} />}
          />
        </>
      ) : null}
      {titulos.length ? (
        <>
          <Text style={estilos.secao}>Filmes e séries</Text>
          <FlatList
            horizontal
            data={titulos}
            keyExtractor={(t) => `${t.serie}-${t.titulo}`}
            getItemLayout={(_, i) => ({length: larguraDaCapa(), offset: larguraDaCapa() * i, index: i})}
            showsHorizontalScrollIndicator={false}
            renderItem={({item, index}) => (
              <Capa titulo={item.titulo} capa={item.capa} focoInicial={!canais.length && index === 0} aoEscolher={() => abrir(item)} />
            )}
          />
        </>
      ) : null}
    </ScrollView>
  );
};

const estilos = folha({
  tela: {flex: 1},
  conteudo: {paddingLeft: dp(30), paddingBottom: dp(80)},
  pagina: {marginLeft: dp(26), marginTop: dp(12), color: cores.acento, fontSize: dp(18), fontWeight: '500', letterSpacing: dp(2)},
  secao: {marginLeft: dp(14), marginTop: dp(20), color: cores.texto, fontSize: dp(20), fontWeight: '500'},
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
  vazio: {marginTop: dp(120), marginHorizontal: dp(140), color: cores.texto, fontSize: dp(22), lineHeight: dp(32), textAlign: 'center'},
});
