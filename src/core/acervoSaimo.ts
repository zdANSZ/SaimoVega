/**
 * Filmes e séries do endereço do Saimo (formato Saimo), como nas TVs
 * Samsung/LG (tv-native Api.fetchFichas / resolveMovieSources /
 * resolveSeriesEpisodes): `fichas.txt` dá os títulos; as fontes de um filme
 * vêm de `filmes-<letra>.txt` e os episódios de `series-<letra>[-n].txt`, só
 * quando a pessoa abre o título. `indice.txt` traz as bases dos endereços
 * curtos ("3:abc" = base 3 + "abc.mp4") e `marcas.txt` a qualidade de cada um.
 */
import {Enderecos} from './enderecos';
import {buscarTexto} from './rede';
import {emLotes} from './lotes';
import {marcar, medir, medirTrecho, semMedida} from './medicao';
import type {Temporada, Titulo} from './listaVod';

const VALIDADE = 30 * 60 * 1000;
let fichasCache: {em: number; base: string; itens: Titulo[]} | null = null;
let bases: {base: string; lista: string[]} | null = null;
let marcas: string | null = null;

const semAcento = (s: string) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const gavetaDe = (titulo: string) => {
  const l = semAcento(titulo).charAt(0).toUpperCase();
  // '#' (números e símbolos) vai codificado: cru, o endereço acabava em "filmes-" (404).
  return /[A-Z]/.test(l) ? l : '%23';
};

/** Nome sem acento, caixa, pontuação e ano: o mesmo título, mesmo com a grafia trocada nas fontes. */
const nomeNormal = (s: string) =>
  semAcento(s).toLowerCase().replace(/\s*\(\d{4}\)\s*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();

function montarUrl(valor: string, lista: string[]): string {
  const item = valor.trim();
  if (/^https?:\/\//.test(item)) return item;
  const corte = item.indexOf(':');
  if (corte <= 0 || corte === item.length - 1) return '';
  const base = lista[parseInt(item.slice(0, corte), 10)];
  if (!base) return '';
  const resto = item.slice(corte + 1);
  return resto.includes('.') ? base + resto : `${base}${resto}.mp4`;
}

const posicao = (q?: string) => (q === '4k' || q === 'uhd' ? 0 : q === 'fhd' || q === 'hdr' ? 1 : q === 'hd' ? 3 : q === 'sd' ? 4 : 2);

async function lerBases(endereco: string): Promise<string[]> {
  if (bases && bases.base === endereco) return bases.lista;
  const lista: string[] = [];
  try {
    for (const linha of (await buscarTexto(`${endereco}indice.txt?t=${Date.now()}`)).split('\n')) {
      if (!linha.startsWith('base:')) continue;
      const p = linha.slice(5).trim().split(' ');
      if (p.length >= 2) lista[parseInt(p[0], 10)] = p[1].trim();
    }
  } catch {
    // sem bases: só os endereços completos tocam
  }
  bases = {base: endereco, lista};
  marcas = null;
  return lista;
}

async function lerMarcas(endereco: string): Promise<string> {
  if (marcas !== null) return marcas;
  const fim = medir('marcas');
  try {
    marcas = `\n${await buscarTexto(`${endereco}marcas.txt`)}`;
    fim({ok: true, chars: marcas.length});
  } catch {
    fim({ok: false});
    marcas = ''; // sem marcas: a ordem do catálogo
  }
  return marcas;
}

/** A qualidade de uma fonte, pela chave como está no arquivo. Sem montar um mapa do arquivo inteiro:
 * são mais de cem mil linhas, e o Fire TV ficava parado ao abrir o primeiro filme. */
function marcaDe(texto: string, chave: string): string | undefined {
  const i = texto.indexOf(`\n${chave}\t`);
  if (i < 0) return undefined;
  const ini = i + chave.length + 2;
  const fim = texto.indexOf('\n', ini);
  return texto.slice(ini, fim < 0 ? undefined : fim).trim().toLowerCase();
}

/** Os títulos do acervo do Saimo (vazio sem endereço de filmes). */
export async function titulosDoSaimo(): Promise<Titulo[]> {
  await Enderecos.carregar();
  const endereco = Enderecos.filmes;
  if (!endereco) return [];
  if (fichasCache && fichasCache.base === endereco && Date.now() - fichasCache.em < VALIDADE) {
    marcar('fichas-cache', {itens: fichasCache.itens.length});
    return fichasCache.itens;
  }
  let fimProcessar = semMedida;
  try {
    const texto = await buscarTexto(`${endereco}fichas.txt?t=${Math.floor(Date.now() / 300000)}`);
    const itens: Titulo[] = [];
    const linhas = medirTrecho('fichas-split', {chars: texto.length}, () => texto.split('\n'), (l) => ({linhas: l.length}));
    fimProcessar = medir('fichas-processar', {linhas: linhas.length});
    await emLotes(linhas, (linha) => {
      if (!linha || linha[0] === '#' || linha.startsWith('capa:')) return;
      const p = linha.split('\t');
      if (p.length < 5) return;
      const serie = p[0] === 's';
      const titulo = p[1].trim();
      let capa = p[3].trim();
      if (capa && !capa.startsWith('http')) capa = `https://image.tmdb.org/t/p/w342${capa}`;
      const generos = p[4].split(',').map((g) => g.trim()).filter(Boolean);
      const ano = (/\((\d{4})\)\s*$/.exec(titulo) || [])[1];
      itens.push({
        id: `saimo_${serie ? 's' : 'f'}_${titulo}`,
        titulo,
        serie,
        capa,
        grupo: generos[0] || (serie ? 'Séries' : 'Filmes'),
        generos,
        ano,
        fontes: [],
        saimo: true,
      });
    });
    fimProcessar({ok: true, itens: itens.length});
    if (itens.length) fichasCache = {em: Date.now(), base: endereco, itens};
  } catch {
    fimProcessar({ok: false});
    // sem rede: o que já havia
  }
  return fichasCache?.itens ?? [];
}

/** As fontes de um filme do Saimo: dublado antes do legendado, maior qualidade primeiro. */
export async function fontesDoFilme(t: Titulo): Promise<string[]> {
  if (t.fontes.length) return t.fontes;
  const endereco = Enderecos.filmes;
  if (!endereco) return [];
  const lista = await lerBases(endereco);
  try {
    const texto = await buscarTexto(`${endereco}filmes-${gavetaDe(t.titulo)}.txt?t=${Date.now()}`);
    const q = await lerMarcas(endereco);
    const linhas = texto.split('\n');
    // O título exato primeiro; "Anônimo" não pode pegar a linha de "Anônimo (2011)".
    const linha =
      linhas.find((l) => l.split('\t')[0].trim() === t.titulo) ??
      linhas.find((l) => l.split('\t')[0].trim().startsWith(`${t.titulo} (`)) ??
      // O favorito/continuar guarda o nome de quando foi salvo; se a grafia mudou nas fontes, acha pelo nome normalizado.
      linhas.find((l) => nomeNormal(l.split('\t')[0]) === nomeNormal(t.titulo));
    if (!linha) return [];
    const versoes = linha
      .split('\t')
      .slice(1)
      .map((c) => c.trim())
      .filter((c) => c.indexOf('=') > 0)
      .sort((a, b) => (a.startsWith('leg=') ? 1 : 0) - (b.startsWith('leg=') ? 1 : 0));
    const fontes: string[] = [];
    for (const campo of versoes) {
      fontes.push(
        ...campo
          .slice(campo.indexOf('=') + 1)
          .split(',')
          .map((u) => ({url: montarUrl(u, lista), q: marcaDe(q, u.trim())}))
          .filter((x) => x.url)
          .map((x, i) => ({url: x.url, i, pos: posicao(x.q)}))
          .sort((a, b) => a.pos - b.pos || a.i - b.i)
          .map((x) => x.url),
      );
    }
    t.fontes = fontes;
    return fontes;
  } catch {
    return [];
  }
}

/** Temporadas e episódios de uma série do Saimo. */
export async function episodiosDoSaimo(t: Titulo): Promise<Temporada[]> {
  const endereco = Enderecos.filmes;
  if (!endereco) return [];
  const lista = await lerBases(endereco);
  const norm = (s: string) => semAcento(s).toLowerCase().replace(/\s*\(\d{4}\)\s*$/, '').trim();
  const alvo = norm(t.titulo);
  const gaveta = gavetaDe(t.titulo);
  try {
    let pedaco = 0;
    let noIndice = t.titulo;
    for (const linha of (await buscarTexto(`${endereco}series-${gaveta}.txt?t=${Date.now()}`)).split('\n')) {
      const p = linha.split('\t');
      if (p.length >= 3 && (p[0].trim() === t.titulo || norm(p[0]) === alvo)) {
        pedaco = parseInt(p[2].trim(), 10) || 0;
        noIndice = p[0].trim();
        break;
      }
    }
    const porTemp = new Map<number, Map<number, string[]>>();
    let dentro = false;
    for (const linha of (await buscarTexto(`${endereco}series-${gaveta}-${pedaco}.txt?t=${Date.now()}`)).split('\n')) {
      if (linha.startsWith('@')) {
        if (dentro) break;
        const id = linha.slice(1).split('\t')[0].trim();
        dentro = id === noIndice || id === t.titulo || norm(id) === alvo;
        continue;
      }
      if (!dentro) continue;
      const c = linha.split('\t');
      if (c.length < 4) continue;
      const s = parseInt(c[0].trim(), 10) || 1;
      const e = parseInt(c[1].trim(), 10) || 1;
      const urls = c[3].split(',').map((u) => montarUrl(u, lista)).filter(Boolean);
      if (!porTemp.has(s)) porTemp.set(s, new Map());
      const m = porTemp.get(s)!;
      m.set(e, [...(m.get(e) || []), ...urls]);
    }
    return [...porTemp.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([numero, m]) => ({
        numero,
        episodios: [...m.entries()].sort((a, b) => a[0] - b[0]).map(([n, fontes]) => ({numero: n, titulo: `Episódio ${n}`, fontes})),
      }));
  } catch {
    return [];
  }
}
