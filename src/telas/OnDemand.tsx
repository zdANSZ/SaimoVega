import {fileirasDoTema} from '../tema_saimo/fileiras';
import {folha} from '../tema_saimo/folha';
import React, {memo, useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, FlatList, Text, View} from 'react-native';
import {tamanhoDaCapa} from '../tema_saimo/disposicao';
import {Capa, larguraDaCapa} from '../componentes/Capa';
import {useFundoDaTela} from '../componentes/FundoDaTela';
import {ListaVod, Titulo} from '../core/listaVod';
import {MinhasListas} from '../core/minhasListas';
import {titulosDoSaimo} from '../core/acervoSaimo';
import {fileirasDeAddons} from '../core/vodAddons';
import {Addons} from '../core/addons';
import {Enderecos} from '../core/enderecos';
import {emLotes, folga} from '../core/lotes';
import {medir, medirTrecho, semMedida} from '../core/medicao';
import {Marca, Progresso} from '../core/progresso';
import {cores, dp} from '../tema';

/**
 * A aba On Demand do TV Box (PaginaActivity, activity_pagina.xml): nome da
 * página no topo, o título focado em destaque com a imagem dele ao fundo, e
 * as fileiras embaixo — "Continuar assistindo" e as categorias da lista.
 */

const POR_FILEIRA = 150;
const alturaDaFileira = () => tamanhoDaCapa().fileira;

export interface Escolha {
  titulo: Titulo;
  /** Veio do "Continuar assistindo": vai direto ao ponto. */
  marca?: Marca;
}

interface Fileira {
  nome: string;
  itens: {titulo: Titulo; marca?: Marca}[];
}

/** Onde o foco estava: volta nele ao sair da ficha ou do player. */
const lembrado = {linha: 0, coluna: 0};

/** O destaque escuta o foco sem fazer as fileiras desenharem de novo. */
const focoAtual = {titulo: null as Titulo | null, ouvinte: null as null | ((t: Titulo) => void)};
function focar(t: Titulo) {
  focoAtual.titulo = t;
  focoAtual.ouvinte?.(t);
}

const Destaque = () => {
  const [t, setT] = useState<Titulo | null>(focoAtual.titulo);
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | null = null;
    focoAtual.ouvinte = (novo) => {
      if (espera) clearTimeout(espera);
      // Andando rápido pelas capas, só o último ganha o destaque.
      espera = setTimeout(() => setT(novo), 120);
    };
    // O primeiro foco pode chegar antes de esta escuta existir.
    if (focoAtual.titulo) setT(focoAtual.titulo);
    return () => {
      focoAtual.ouvinte = null;
      if (espera) clearTimeout(espera);
    };
  }, []);
  useFundoDaTela(t?.capa ? t.fundo || t.capa : undefined, !t?.fundo);
  const meta = t ? [t.serie ? 'Série' : 'Filme', t.ano, t.grupo, t.nota ? `★ ${t.nota.toFixed(1)}` : ''].filter(Boolean).join('  ·  ') : '';
  return (
    <>
      <View style={estilos.destaque}>
        <Text numberOfLines={1} style={estilos.titulo}>
          {t?.titulo || ''}
        </Text>
        <Text numberOfLines={1} style={estilos.meta}>
          {meta}
        </Text>
        <Text numberOfLines={2} style={estilos.sinopse}>
          {t?.sinopse || ''}
        </Text>
      </View>
    </>
  );
};

const LinhaDeCapas = memo(({fileira, linha, aoEscolher}: {fileira: Fileira; linha: number; aoEscolher: (e: Escolha) => void}) => {
  const inicial = linha === lembrado.linha ? Math.min(lembrado.coluna, fileira.itens.length - 1) : -1;
  return (
    <View style={{height: alturaDaFileira()}}>
      <Text numberOfLines={1} style={estilos.fileiraNome}>
        {fileira.nome}
      </Text>
      <FlatList
        horizontal
        data={fileira.itens}
        keyExtractor={(x, i) => `${x.titulo.id}-${i}`}
        initialNumToRender={9}
        maxToRenderPerBatch={8}
        windowSize={5}
        initialScrollIndex={inicial > 3 ? inicial - 1 : undefined}
        getItemLayout={(_, i) => ({length: larguraDaCapa(), offset: larguraDaCapa() * i, index: i})}
        showsHorizontalScrollIndicator={false}
        renderItem={({item, index}) => (
          <Capa
            titulo={item.titulo.titulo}
            capa={item.titulo.capa}
            progresso={item.marca && item.marca.dur > 0 ? item.marca.pos / item.marca.dur : undefined}
            focoInicial={index === inicial}
            aoFocar={() => {
              lembrado.linha = linha;
              lembrado.coluna = index;
              focar(item.titulo);
            }}
            aoEscolher={() => aoEscolher({titulo: item.titulo, marca: item.marca})}
          />
        )}
      />
    </View>
  );
});

/** Fileiras do acervo do Saimo: filmes e séries por gênero, os gêneros com mais títulos primeiro. */
async function fileirasDoSaimo(titulos: Titulo[]): Promise<Fileira[]> {
  const porGenero = new Map<string, Titulo[]>();
  await emLotes(titulos, (t) => {
    const chave = `${t.serie ? 'Séries' : 'Filmes'} · ${t.grupo}`;
    if (!porGenero.has(chave)) porGenero.set(chave, []);
    porGenero.get(chave)!.push(t);
  });
  return [...porGenero.entries()]
    .filter(([, l]) => l.length >= 4)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 30)
    .map(([nome, l]) => ({nome, itens: l.slice(0, POR_FILEIRA).map((titulo) => ({titulo}))}));
}

/** `passo.fim` é a etapa medida em curso: quem chama a encerra se der erro. */
async function montar(passo: {fim: typeof semMedida}): Promise<Fileira[]> {
  const cats = medirTrecho('od-categorias', {}, () => ListaVod.categorias(), (c) => ({itens: c.length}));
  const saida: Fileira[] = [];
  const doSaimo = await titulosDoSaimo().catch(() => [] as Titulo[]);
  passo.fim = medir('od-continuar', {titulos: doSaimo.length});
  const marcas = await Progresso.continuar();
  if (marcas.length) {
    const chave = (nome: string, serie: boolean) => `${String(nome ?? '').toLowerCase()}|${serie}`;
    const procurados = new Set(marcas.map((m) => chave(m.titulo, m.serie)));
    const porNome = new Map<string, Titulo>();
    await emLotes(doSaimo.concat(ListaVod.itens()), (t) => {
      const k = chave(t.titulo, t.serie);
      if (procurados.has(k) && !porNome.has(k)) porNome.set(k, t);
    });
    const itens = marcas
      .map((m) => ({titulo: porNome.get(chave(m.titulo, m.serie))!, marca: m}))
      .filter((x) => x.titulo)
      .slice(0, 30);
    if (itens.length) saida.push({nome: 'Continuar assistindo', itens});
  }
  passo.fim({ok: true, marcas: marcas.length});
  passo.fim = medir('od-fileiras', {titulos: doSaimo.length});
  saida.push(...(await fileirasDoSaimo(doSaimo)));
  passo.fim({ok: true, fileiras: saida.length});
  await folga();
  passo.fim = medir('od-addons');
  for (const f of await fileirasDeAddons()) saida.push({nome: f.nome, itens: f.itens.slice(0, POR_FILEIRA).map((titulo) => ({titulo}))});
  passo.fim({ok: true, fileiras: saida.length});
  for (const c of cats) saida.push({nome: c.titulo, itens: c.itens.slice(0, POR_FILEIRA).map((titulo) => ({titulo}))});
  return saida;
}

export const OnDemand = ({aoEscolher}: {aoEscolher: (e: Escolha) => void}) => {
  const [fileiras, setFileiras] = useState<Fileira[] | null>(null);
  const [temLista, setTemLista] = useState(true);
  const lista = useRef<FlatList<Fileira>>(null);
  // Medição do desenho: começa antes do setFileiras e acaba quando a tela as mostrou (ou foi fechada).
  const fimDesenho = useRef(semMedida);
  const montada = useRef(false);
  useEffect(() => {
    montada.current = true;
    return () => {
      montada.current = false;
      fimDesenho.current({ok: false});
    };
  }, []);
  useEffect(() => {
    fimDesenho.current({ok: true});
  }, [fileiras]);

  const recarregar = useCallback(async () => {
    const l = await MinhasListas.listas();
    await Enderecos.carregar();
    setTemLista(l.some((x) => x.ativa) || !!Enderecos.filmes || (await Addons.ativos()).length > 0);
    const passo = {fim: semMedida};
    const fimMontar = medir('od-montar');
    let novas: Fileira[];
    try {
      novas = await montar(passo);
    } catch (e) {
      passo.fim({ok: false});
      fimMontar({ok: false});
      throw e;
    }
    fimMontar({ok: true, fileiras: novas.length});
    if (montada.current) fimDesenho.current = medir('od-desenho', {fileiras: novas.length});
    setFileiras(fileirasDoTema(novas));
  }, []);

  useEffect(() => {
    let vivo = true;
    // Vários avisos juntos viram uma recarga só, e nunca duas ao mesmo tempo.
    let espera: ReturnType<typeof setTimeout> | null = null;
    let rodando = false;
    const agendar = () => {
      if (espera) clearTimeout(espera);
      espera = setTimeout(() => {
        if (!vivo) return;
        if (rodando) return agendar();
        rodando = true;
        recarregar()
          .catch((e) => console.warn('On Demand', String(e)))
          .finally(() => {
            rodando = false;
          });
      }, 400);
    };
    // O que já está guardado aparece logo; as contas velhas se atualizam depois.
    const carga = ListaVod.carregar();
    agendar();
    carga.then(agendar).catch(() => {});
    const a = ListaVod.aoMudar(agendar);
    const c = Enderecos.aoMudar(agendar);
    const d = Addons.aoMudar(agendar);
    const b = Progresso.aoMudar(agendar);
    return () => {
      vivo = false;
      if (espera) clearTimeout(espera);
      a();
      b();
      c();
      d();
    };
  }, [recarregar]);

  const escolher = useCallback((e: Escolha) => aoEscolher(e), [aoEscolher]);

  if (!fileiras) {
    return (
      <View style={estilos.centro}>
        <ActivityIndicator color={cores.acento} size="large" />
      </View>
    );
  }
  if (!fileiras.length) {
    return (
      <View style={estilos.tela}>
        <Text style={estilos.pagina}>ON DEMAND</Text>
        <Text style={estilos.vazio}>
          {temLista
            ? 'As suas listas não têm filmes nem séries. Listas com usuário e senha (Xtream) e listas .m3u com filmes e episódios aparecem aqui.'
            : 'Adicione a sua lista em Ajustes › Minhas listas: os filmes e as séries dela aparecem aqui.'}
        </Text>
      </View>
    );
  }
  const linhaInicial = Math.min(lembrado.linha, fileiras.length - 1);
  if (lembrado.linha !== linhaInicial) {
    lembrado.linha = linhaInicial;
    lembrado.coluna = 0;
  }
  return (
    <View style={estilos.tela}>
      <Destaque />
      <Text style={estilos.pagina}>ON DEMAND</Text>
      <View style={estilos.espacoDestaque} />
      <FlatList
        ref={lista}
        data={fileiras}
        keyExtractor={(f) => f.nome}
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        windowSize={5}
        initialScrollIndex={linhaInicial > 0 ? linhaInicial : undefined}
        getItemLayout={(_, i) => ({length: alturaDaFileira(), offset: alturaDaFileira() * i, index: i})}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={estilos.filas}
        renderItem={({item, index}) => <LinhaDeCapas fileira={item} linha={index} aoEscolher={escolher} />}
      />
    </View>
  );
};

const estilos = folha({
  tela: {flex: 1},
  centro: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  pagina: {marginLeft: dp(56), marginTop: dp(12), color: cores.acento, fontSize: dp(18), fontWeight: '500', letterSpacing: dp(2)},
  destaque: {position: 'absolute', left: dp(56), top: dp(46), width: dp(620), height: dp(130)},
  espacoDestaque: {height: dp(120)},
  titulo: {color: cores.texto, fontSize: dp(32), fontWeight: '500'},
  meta: {marginTop: dp(4), color: cores.acento, fontSize: dp(17)},
  sinopse: {marginTop: dp(8), color: 'rgba(255,255,255,0.85)', fontSize: dp(16), lineHeight: dp(22)},
  filas: {paddingLeft: dp(30), paddingBottom: dp(120)},
  fileiraNome: {marginLeft: dp(14), marginTop: dp(6), color: cores.texto, fontSize: dp(20), fontWeight: '500'},
  vazio: {marginTop: dp(120), marginHorizontal: dp(140), color: cores.texto, fontSize: dp(24), lineHeight: dp(34), textAlign: 'center'},
});
