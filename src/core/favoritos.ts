/**
 * Favoritos (Favorites.kt / VodFavoritos.kt do TV Box): canais pelo nome e
 * filmes/séries com o que a ficha precisa para abrir de novo. Vão e vêm na
 * Conta Saimo (favCanais e favTitulos do pacote).
 */
import {armazem} from './armazem';
import {Perfis, sufixoDe} from './perfis';
import type {Titulo} from './listaVod';

const CHAVE = 'saimo_favoritos_v1';

export interface TituloFavorito {
  titulo: string;
  serie: boolean;
  capa: string;
  ano?: string;
  em: number;
  /** O título como estava ao favoritar (para abrir a ficha sem procurar). */
  dados?: Titulo;
}

interface Guardado {
  canais: {nome: string; em: number}[];
  titulos: TituloFavorito[];
}

let cache: Guardado | null = null;
let cacheDe = '';
const chaveAtual = () => CHAVE + Perfis.sufixo();
Perfis.aoMudar(() => {
  cache = null;
  ouvintes.forEach((f) => f());
});
const ouvintes = new Set<() => void>();

async function lerGuardado(k: string): Promise<Guardado> {
  try {
    const v = JSON.parse((await armazem.ler(k)) || 'null');
    return v && Array.isArray(v.canais) && Array.isArray(v.titulos) ? v : {canais: [], titulos: []};
  } catch {
    return {canais: [], titulos: []};
  }
}

async function tudo(): Promise<Guardado> {
  if (cache && cacheDe === chaveAtual()) return cache;
  cacheDe = chaveAtual();
  try {
    const v = JSON.parse((await armazem.ler(cacheDe)) || 'null');
    cache = v && Array.isArray(v.canais) && Array.isArray(v.titulos) ? v : {canais: [], titulos: []};
  } catch {
    cache = {canais: [], titulos: []};
  }
  return cache!;
}

async function gravar() {
  await armazem.gravar(chaveAtual(), JSON.stringify(cache));
  ouvintes.forEach((f) => f());
}

const mesmo = (a: {titulo: string; serie: boolean}, b: {titulo: string; serie: boolean}) =>
  a.serie === b.serie && a.titulo.toLowerCase() === b.titulo.toLowerCase();

export const Favoritos = {
  async canais(): Promise<string[]> {
    return (await tudo()).canais.map((c) => c.nome);
  },
  async titulos(): Promise<TituloFavorito[]> {
    return [...(await tudo()).titulos].sort((a, b) => b.em - a.em);
  },
  async ehCanal(nome: string): Promise<boolean> {
    return (await tudo()).canais.some((c) => c.nome === nome);
  },
  async ehTitulo(t: {titulo: string; serie: boolean}): Promise<boolean> {
    return (await tudo()).titulos.some((x) => mesmo(x, t));
  },
  /** Liga/desliga; devolve se ficou favorito. */
  async alternarCanal(nome: string): Promise<boolean> {
    const g = await tudo();
    const tinha = g.canais.some((c) => c.nome === nome);
    g.canais = tinha ? g.canais.filter((c) => c.nome !== nome) : [...g.canais, {nome, em: Date.now()}];
    await gravar();
    return !tinha;
  },
  async alternarTitulo(t: Titulo): Promise<boolean> {
    const g = await tudo();
    const tinha = g.titulos.some((x) => mesmo(x, t));
    g.titulos = tinha
      ? g.titulos.filter((x) => !mesmo(x, t))
      : [...g.titulos, {titulo: t.titulo, serie: t.serie, capa: t.capa, ano: t.ano, em: Date.now(), dados: {...t, temporadas: undefined, fontes: t.saimo || t.addon ? [] : t.fontes}}];
    await gravar();
    return !tinha;
  },
  /** O que veio de outro aparelho: soma (remoção não volta pela sincronia nesta versão). */
  async juntar(canais: string[], titulos: {titulo: string; serie: boolean; ano?: string; em?: number}[]) {
    const g = await tudo();
    let mudou = false;
    for (const nome of canais) {
      if (nome && !g.canais.some((c) => c.nome === nome)) {
        g.canais.push({nome, em: Date.now()});
        mudou = true;
      }
    }
    for (const t of titulos) {
      if (t.titulo && !g.titulos.some((x) => mesmo(x, t))) {
        g.titulos.push({titulo: t.titulo, serie: t.serie, capa: '', ano: t.ano, em: t.em || Date.now()});
        mudou = true;
      }
    }
    if (mudou) await gravar();
  },
  /** Os favoritos de um perfil (para o pacote de sincronia). */
  async doPerfil(perfil: string): Promise<Guardado> {
    return sufixoDe(perfil) === Perfis.sufixo() ? tudo() : lerGuardado(CHAVE + sufixoDe(perfil));
  },
  /** Soma favoritos vindos de fora no perfil `perfil`. */
  async juntarNoPerfil(perfil: string, canais: string[], titulos: {titulo: string; serie: boolean; ano?: string; em?: number}[]) {
    if (sufixoDe(perfil) === Perfis.sufixo()) return this.juntar(canais, titulos);
    const k = CHAVE + sufixoDe(perfil);
    const g = await lerGuardado(k);
    for (const nome of canais) if (nome && !g.canais.some((c) => c.nome === nome)) g.canais.push({nome, em: Date.now()});
    for (const t of titulos) if (t.titulo && !g.titulos.some((x) => mesmo(x, t))) g.titulos.push({titulo: t.titulo, serie: t.serie, capa: '', ano: t.ano, em: t.em || Date.now()});
    await armazem.gravar(k, JSON.stringify(g));
  },
  aoMudar(f: () => void): () => void {
    ouvintes.add(f);
    return () => ouvintes.delete(f);
  },
};
