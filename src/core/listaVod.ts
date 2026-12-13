/**
 * Filmes e séries das listas da pessoa ("Minhas listas") no On Demand.
 * Mesma lógica das TVs Samsung/LG (Saimo-TV/tv-native/src/core/ListaVod.ts):
 *
 * - Conta com usuário e senha (Xtream): filmes e séries vêm da API do servidor
 *   (get_vod_streams e get_series, com as categorias); os episódios de uma
 *   série só são pedidos quando a pessoa abre a série (get_series_info).
 * - Lista .m3u comum: os itens de filme e de episódio saem dos canais ao vivo
 *   e vêm para cá.
 *
 * Fica guardado em /data (vod-<id>.json), atualizado a cada 12 h. Conteúdo
 * adulto fica fora (a versão de loja não tem o parental das outras).
 */
import {ehRestrito} from '../compartilhado/leitorM3u';
import type {CanalLido} from '../compartilhado/leitorM3u';
import {classificarItem, tituloDoFilme} from '../compartilhado/classificarM3u';
import {deLink, urlApi, urlEpisodio, urlFilme, verificarEntrada, type ContaXtream} from '../compartilhado/xtream';
import {Arquivos} from './arquivos';
import {buscarTexto} from './rede';
import {episodiosDoSaimo} from './acervoSaimo';
import {episodiosDoAddon} from './vodAddons';

interface FilmeGuardado {t: string; c: string; g: string; u: string[]; a: string; n: number; d: number; x: boolean; s2?: string}
interface EpGuardado {s: number; e: number; t: string; u: string}
interface SerieGuardada {t: string; c: string; g: string; id: string; a: string; n: number; d: number; x: boolean; s2?: string; eps?: EpGuardado[]}
interface Guardado {em: number; filmes: FilmeGuardado[]; series: SerieGuardada[]; cats: string[]}

export interface Episodio {
  numero: number;
  titulo: string;
  fontes: string[];
  imagem?: string;
  sinopse?: string;
  duracao?: string;
  /** Episódio de addon: id do vídeo (tt…:1:2), as fontes são pedidas ao tocar. */
  idAddon?: string;
}

export interface Temporada {
  numero: number;
  episodios: Episodio[];
}

export interface Titulo {
  id: string;
  titulo: string;
  serie: boolean;
  capa: string;
  grupo: string;
  ano?: string;
  nota?: number;
  sinopse?: string;
  fundo?: string;
  /** Filme: as fontes. Série: vazio até abrir (temporadas). */
  fontes: string[];
  temporadas?: Temporada[];
  /** Título de "Minhas listas" (ausente nos do Saimo). */
  lista?: {id: string; serie?: string; indice: number; novo: number};
  /** Título do acervo do Saimo (core/acervoSaimo.ts): fontes e episódios pedidos ao abrir. */
  saimo?: boolean;
  generos?: string[];
  /** Título de catálogo de addon: episódios pelo /meta e fontes pelo /stream de todos os addons. */
  addon?: {id: string; tipo: string; metaId: string};
}

const DOZE_HORAS = 12 * 3600 * 1000;
const RE_EP = /\bS(\d{1,3})\s*[ .:_-]?\s*E(\d{1,4})\b/i;
const arquivo = (id: string) => `vod-${id}.json`;

async function gravar(id: string, dado: Guardado | null) {
  if (dado) await Arquivos.gravar(arquivo(id), JSON.stringify(dado));
  else await Arquivos.apagar(arquivo(id));
}

async function lerGuardado(id: string): Promise<Guardado | null> {
  try {
    const g = JSON.parse((await Arquivos.ler(arquivo(id))) || 'null');
    return g && Array.isArray(g.filmes) ? g : null;
  } catch {
    return null;
  }
}

/** "Nome (2008)" ou "Nome - 2008" vira "Nome" (o ano vai para o selo). */
const semAno = (t: string, ano: string) =>
  ano ? t.replace(new RegExp(`[\\s\\-–:|]*[([]?${ano}[)\\]]?\\s*$`), '').trim() || t : t;
const anoDoNome = (nome: string) => (/\((\d{4})\)/.exec(nome) || [])[1] || '';
const http = (s: unknown) => {
  const t = String(s ?? '').trim();
  return /^https?:\/\//i.test(t) ? t : '';
};
/**
 * Capa da lista. Muitos painéis guardam a capa do TMDB com o mesmo nome num
 * servidor próprio que recusa quem não é o app deles: a mesma imagem vem do TMDB.
 */
export function capaDaLista(s: unknown): string {
  const t = http(s);
  const m = /\/images\/([A-Za-z0-9]{24,32})(?:_[a-z]+)?\.(jpe?g|png|webp)$/i.exec(t);
  return m && !/image\.tmdb\.org/i.test(t) ? `https://image.tmdb.org/t/p/w342/${m[1]}.${m[2].toLowerCase()}` : t;
}
const numero = (s: unknown) => {
  const n = parseFloat(String(s ?? ''));
  return Number.isFinite(n) ? n : 0;
};

function mapaCategorias(json: string): {mapa: Map<string, string>; ordem: string[]} {
  const mapa = new Map<string, string>();
  const ordem: string[] = [];
  try {
    for (const o of JSON.parse(json)) {
      const nome = String(o?.category_name ?? '').trim();
      if (!nome) continue;
      mapa.set(String(o?.category_id ?? ''), nome);
      ordem.push(nome);
    }
  } catch {
    // sem categorias
  }
  return {mapa, ordem};
}

function lerArray(json: string): any[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Filmes e séries de uma conta pela API. Lança erro se a conta não entra. */
async function daApi(conta: ContaXtream): Promise<Guardado> {
  const motivo = verificarEntrada(await buscarTexto(urlApi(conta)));
  if (motivo) throw new Error('sem acesso');
  const [vc, vs, sc, ss] = await Promise.all([
    buscarTexto(urlApi(conta, 'get_vod_categories')).catch(() => '[]'),
    buscarTexto(urlApi(conta, 'get_vod_streams')).catch(() => '[]'),
    buscarTexto(urlApi(conta, 'get_series_categories')).catch(() => '[]'),
    buscarTexto(urlApi(conta, 'get_series')).catch(() => '[]'),
  ]);
  const catF = mapaCategorias(vc);
  const catS = mapaCategorias(sc);
  const filmes: FilmeGuardado[] = [];
  for (const o of lerArray(vs)) {
    const id = String(o?.stream_id ?? '').trim();
    const t = String(o?.name ?? '').trim();
    if (!id || !t) continue;
    const g = catF.mapa.get(String(o?.category_id ?? '')) || 'Filmes';
    const x = String(o?.is_adult ?? '0') === '1' || ehRestrito({nome: t, grupo: g});
    if (x) continue;
    const ext = String(o?.container_extension || 'mp4').replace(/^\.+/, '') || 'mp4';
    const limpo = tituloDoFilme(t, g);
    filmes.push({
      t: semAno(limpo.titulo || t, limpo.ano),
      g,
      c: capaDaLista(o?.stream_icon),
      u: [urlFilme(conta, id, ext)],
      a: limpo.ano || anoDoNome(t) || String(o?.year ?? '').slice(0, 4),
      n: numero(o?.rating),
      d: parseInt(String(o?.added ?? '0'), 10) || 0,
      x,
    });
  }
  const series: SerieGuardada[] = [];
  for (const o of lerArray(ss)) {
    const id = String(o?.series_id ?? '').trim();
    const t = String(o?.name ?? '').trim();
    if (!id || !t) continue;
    const g = catS.mapa.get(String(o?.category_id ?? '')) || 'Séries';
    if (ehRestrito({nome: t, grupo: g})) continue;
    series.push({
      t,
      g,
      id,
      c: capaDaLista(o?.cover),
      a: anoDoNome(t) || String(o?.releaseDate ?? o?.year ?? '').slice(0, 4),
      n: numero(o?.rating),
      d: parseInt(String(o?.last_modified ?? '0'), 10) || 0,
      x: false,
      s2: String(o?.plot ?? '').slice(0, 600),
    });
  }
  if (!filmes.length && !series.length) throw new Error('vazio');
  return {em: Date.now(), filmes, series, cats: [...catF.ordem, ...catS.ordem]};
}

/** Endereço de filme ou de episódio no estilo Xtream. */
function vodPelaUrl(url: string): 'filme' | 'episodio' | null {
  if (/\/movie\/[^/]+\/[^/]+\/[^/]+$/i.test(url)) return 'filme';
  if (/\/series\/[^/]+\/[^/]+\/[^/]+$/i.test(url)) return 'episodio';
  return null;
}

/** Filme, episódio ou canal: pelo endereço e, se não der, pelo classificador do site. */
export function tipoVod(c: CanalLido): {tipo: 'filme' | 'episodio'; s?: number; e?: number} | null {
  const url = c.fontes[0]?.url || '';
  const pelaUrl = vodPelaUrl(url);
  if (pelaUrl) return {tipo: pelaUrl};
  const cl = classificarItem(url, c.nome, c.grupo ?? '', '');
  if (cl.tipo === 'canal') return null;
  if (cl.tipo === 'episodio' && cl.marca) return {tipo: 'episodio', s: cl.marca.temporada, e: cl.marca.episodio};
  return {tipo: cl.tipo};
}

/** Itens de filme/episódio de uma lista .m3u comum. */
function doM3u(itens: CanalLido[]): Guardado {
  const filmes: FilmeGuardado[] = [];
  const porFilme = new Map<string, FilmeGuardado>();
  const porSerie = new Map<string, SerieGuardada>();
  const cats: string[] = [];
  const cat = (g: string) => {
    if (!cats.includes(g)) cats.push(g);
    return g;
  };
  for (const c of itens) {
    const url = c.fontes[0]?.url || '';
    const v = tipoVod(c);
    if (!v || !url || ehRestrito(c)) continue;
    const nome = c.nome.trim();
    if (v.tipo === 'filme') {
      const g = cat((c.grupo || 'Filmes').trim());
      // "Nome (2008) [L]" vira título "Nome" e ano 2008, como no TV Box.
      const limpo = tituloDoFilme(nome, c.grupo || '');
      const tituloF = semAno(limpo.titulo || nome, limpo.ano);
      const k = `${tituloF.toLowerCase()}|${g}`;
      const ja = porFilme.get(k);
      if (ja) {
        for (const f of c.fontes) if (f.url && !ja.u.includes(f.url)) ja.u.push(f.url);
        continue;
      }
      const f: FilmeGuardado = {
        t: tituloF,
        g,
        c: capaDaLista(c.logo),
        u: c.fontes.map((x) => x.url).filter(Boolean),
        a: limpo.ano || anoDoNome(nome),
        n: 0,
        d: 0,
        x: false,
      };
      porFilme.set(k, f);
      filmes.push(f);
      continue;
    }
    const m = RE_EP.exec(nome);
    const serie = (m ? nome.slice(0, m.index) : nome).replace(/[\s\-–:|]+$/, '').trim() || nome;
    const g = cat((c.grupo || 'Séries').trim());
    let s = porSerie.get(serie.toLowerCase());
    if (!s) {
      s = {t: serie, g, id: '', c: capaDaLista(c.logo), a: anoDoNome(serie), n: 0, d: 0, x: false, eps: []};
      porSerie.set(serie.toLowerCase(), s);
    }
    const resto = m ? nome.slice(m.index + m[0].length).replace(/^[\s\-–:|]+/, '').trim() : '';
    s.eps!.push({s: m ? parseInt(m[1], 10) : v.s ?? 1, e: m ? parseInt(m[2], 10) : v.e ?? s.eps!.length + 1, t: resto, u: url});
  }
  return {em: Date.now(), filmes, series: [...porSerie.values()], cats};
}

interface ListaInfo {
  id: string;
  link: string;
  ativa: boolean;
  nome: string;
}

const ouvintes = new Set<() => void>();

export class ListaVod {
  private static porLista = new Map<string, Guardado>();
  private static itensCache: Titulo[] | null = null;
  private static pedido: Promise<void> | null = null;
  /** Listas guardadas (MinhasListas), injetadas para não criar ciclo de import. */
  static listas: () => Promise<ListaInfo[]> = async () => [];

  private static mudou() {
    this.itensCache = null;
    ouvintes.forEach((f) => f());
  }

  static aoMudar(f: () => void): () => void {
    ouvintes.add(f);
    return () => ouvintes.delete(f);
  }

  /** Separa filmes/séries de uma lista .m3u comum e devolve só os canais ao vivo. */
  static async separarDoM3u(id: string, lidos: CanalLido[]): Promise<{canais: CanalLido[]; filmes: number; series: number}> {
    const canais = lidos.filter((c) => !tipoVod(c));
    if (canais.length === lidos.length) {
      this.porLista.delete(id);
      await gravar(id, null);
      this.mudou();
      return {canais, filmes: 0, series: 0};
    }
    const g = doM3u(lidos);
    this.porLista.set(id, g);
    await gravar(id, g);
    this.mudou();
    return {canais, filmes: g.filmes.length, series: g.series.length};
  }

  /** Conta Xtream: baixa filmes e séries. null quando a conta não respondeu (fica o guardado). */
  static async baixarConta(id: string, link: string): Promise<{filmes: number; series: number} | null> {
    const conta = deLink(link);
    if (!conta) return null;
    try {
      const g = await daApi(conta);
      this.porLista.set(id, g);
      await gravar(id, g);
      this.mudou();
      return {filmes: g.filmes.length, series: g.series.length};
    } catch {
      return null;
    }
  }

  static contagem(id: string): {filmes: number; series: number} {
    const g = this.porLista.get(id);
    return {filmes: g?.filmes.length || 0, series: g?.series.length || 0};
  }

  static async esquecer(id: string) {
    this.porLista.delete(id);
    await gravar(id, null);
    this.mudou();
  }

  /** Lê do aparelho (e atualiza as contas com mais de 12 h). Chamado ao abrir o On Demand. */
  static carregar(): Promise<void> {
    if (this.pedido) return this.pedido;
    this.pedido = (async () => {
      const ativas = (await this.listas()).filter((l) => l.ativa);
      const ids = new Set(ativas.map((l) => l.id));
      let mexeu = false;
      for (const id of [...this.porLista.keys()]) {
        if (!ids.has(id)) {
          this.porLista.delete(id);
          mexeu = true;
        }
      }
      for (const l of ativas) {
        if (!this.porLista.has(l.id)) {
          const g = await lerGuardado(l.id);
          if (g) {
            this.porLista.set(l.id, g);
            mexeu = true;
          }
        }
      }
      if (mexeu) this.mudou();
      // Contas velhas atualizam depois, sem segurar a tela.
      for (const l of ativas) {
        const atual = this.porLista.get(l.id);
        if (deLink(l.link) && (!atual || Date.now() - atual.em > DOZE_HORAS)) await this.baixarConta(l.id, l.link);
      }
    })().finally(() => {
      this.pedido = null;
    });
    return this.pedido;
  }

  static itens(): Titulo[] {
    if (!this.itensCache) {
      const saida: Titulo[] = [];
      this.porLista.forEach((g, id) => {
        g.filmes.forEach((f, i) =>
          saida.push({
            id: `lf_${id}_${i}`,
            titulo: f.t,
            serie: false,
            capa: f.c,
            grupo: f.g,
            ano: f.a || undefined,
            nota: f.n || undefined,
            sinopse: f.s2 || undefined,
            fontes: Array.isArray(f.u) ? f.u : [String(f.u)],
            lista: {id, indice: i, novo: f.d},
          }),
        );
        g.series.forEach((s, i) =>
          saida.push({
            id: `ls_${id}_${i}`,
            titulo: s.t,
            serie: true,
            capa: s.c,
            grupo: s.g,
            ano: s.a || undefined,
            nota: s.n || undefined,
            sinopse: s.s2 || undefined,
            fontes: [],
            lista: {id, serie: s.id || undefined, indice: i, novo: s.d},
          }),
        );
      });
      this.itensCache = saida;
    }
    return this.itensCache;
  }

  static porId(id: string): Titulo | undefined {
    return this.itens().find((t) => t.id === id);
  }

  /** Categorias na ordem do servidor, só as que têm título. */
  static categorias(): {titulo: string; itens: Titulo[]}[] {
    const porCat = new Map<string, Titulo[]>();
    for (const v of this.itens()) {
      if (!porCat.has(v.grupo)) porCat.set(v.grupo, []);
      porCat.get(v.grupo)!.push(v);
    }
    const ordem: string[] = [];
    this.porLista.forEach((g) => {
      for (const c of g.cats) if (porCat.has(c) && !ordem.includes(c)) ordem.push(c);
    });
    porCat.forEach((_, c) => {
      if (!ordem.includes(c)) ordem.push(c);
    });
    return ordem.map((titulo) => ({titulo, itens: porCat.get(titulo)!}));
  }

  /** Temporadas e episódios de uma série (pedidos ao abrir a série). */
  static async episodios(item: Titulo): Promise<Temporada[]> {
    if (item.temporadas) return item.temporadas;
    if (item.saimo) {
      item.temporadas = await episodiosDoSaimo(item);
      return item.temporadas;
    }
    if (item.addon) {
      item.temporadas = await episodiosDoAddon(item);
      return item.temporadas;
    }
    const ref = item.lista;
    if (!ref) return [];
    const g = this.porLista.get(ref.id);
    let eps: EpGuardado[] = [];
    const extras = new Map<string, {imagem?: string; sinopse?: string; duracao?: string}>();
    if (g && g.series[ref.indice]?.eps) {
      eps = g.series[ref.indice].eps!;
    } else if (ref.serie) {
      const l = (await this.listas()).find((x) => x.id === ref.id);
      const conta = l && deLink(l.link);
      if (!conta) return [];
      let raiz: any;
      try {
        raiz = JSON.parse(await buscarTexto(`${urlApi(conta, 'get_series_info')}&series_id=${encodeURIComponent(ref.serie)}`));
      } catch {
        return [];
      }
      const bruto = raiz?.episodes;
      const grupos: any[][] = Array.isArray(bruto)
        ? Array.isArray(bruto[0])
          ? bruto
          : [bruto]
        : bruto && typeof bruto === 'object'
          ? (Object.values(bruto) as any[][])
          : [];
      for (const lista of grupos) {
        if (!Array.isArray(lista)) continue;
        for (const ep of lista) {
          const id = String(ep?.id ?? '').trim();
          if (!id) continue;
          const ext = String(ep?.container_extension || 'mp4').replace(/^\.+/, '') || 'mp4';
          const titulo = String(ep?.title ?? '').trim();
          const m = RE_EP.exec(titulo);
          const resto = m ? titulo.slice(m.index + m[0].length).replace(/^[\s\-–:|]+/, '').trim() : '';
          const s = parseInt(String(ep?.season ?? (m ? m[1] : '1')), 10) || 1;
          const e = parseInt(String(ep?.episode_num ?? (m ? m[2] : '0')), 10) || 0;
          const u = urlEpisodio(conta, id, ext);
          eps.push({s, e, t: resto, u});
          const info = ep?.info || {};
          const seg = parseInt(String(info.duration_secs ?? '0'), 10) || 0;
          extras.set(u, {
            imagem: capaDaLista(info.movie_image) || undefined,
            sinopse: String(info.plot ?? '').trim() || undefined,
            duracao: seg ? `${Math.round(seg / 60)} min` : undefined,
          });
        }
      }
      if (!item.sinopse && raiz?.info?.plot) item.sinopse = String(raiz.info.plot);
      const fundo = Array.isArray(raiz?.info?.backdrop_path) ? http(raiz.info.backdrop_path[0]) : '';
      if (fundo && !item.fundo) item.fundo = fundo;
    }
    const porTemp = new Map<number, Map<number, Episodio>>();
    eps.forEach((ep, i) => {
      const num = ep.e || i + 1;
      if (!porTemp.has(ep.s)) porTemp.set(ep.s, new Map());
      const t = porTemp.get(ep.s)!;
      const atual = t.get(num);
      if (atual) {
        atual.fontes.push(ep.u);
        return;
      }
      t.set(num, {numero: num, titulo: ep.t || `Episódio ${num}`, fontes: [ep.u], ...extras.get(ep.u)});
    });
    item.temporadas = [...porTemp.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([numeroT, m]) => ({numero: numeroT, episodios: [...m.values()].sort((a, b) => a.numero - b.numero)}));
    return item.temporadas;
  }
}
