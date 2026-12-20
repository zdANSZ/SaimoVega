/**
 * De onde parou e "Continuar assistindo" (Progresso.kt do TV Box). A chave é o
 * nome do título (e temporada/episódio), não o id: a lista pode mudar a ordem
 * ao atualizar e o id da posição mudaria junto.
 */
import {armazem} from './armazem';
import {Perfis, sufixoDe} from './perfis';

export interface Marca {
  pos: number;
  dur: number;
  em: number;
  titulo: string;
  capa: string;
  serie: boolean;
  temporada?: number;
  episodio?: number;
}

const CHAVE = 'saimo_progresso';
const LIMITE = 200;
let cache: Record<string, Marca> | null = null;
let cacheDe = '';
const chaveAtual = () => CHAVE + Perfis.sufixo();
// Trocou de perfil: o que está na memória é do outro.
Perfis.aoMudar(() => {
  cache = null;
});
const ouvintes = new Set<() => void>();

const base = (titulo: string) => String(titulo ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
export const chaveDe = (titulo: string, temporada?: number, episodio?: number) =>
  temporada ? `${base(titulo)}|${temporada}|${episodio}` : base(titulo);

async function tudo(): Promise<Record<string, Marca>> {
  if (cache && cacheDe === chaveAtual()) return cache;
  cacheDe = chaveAtual();
  try {
    const v = JSON.parse((await armazem.ler(cacheDe)) || '{}');
    cache = v && typeof v === 'object' ? v : {};
  } catch {
    cache = {};
  }
  return cache!;
}

/** Terminou (ou quase): conta como visto. */
export const visto = (m: Marca) => m.dur > 0 && m.pos >= m.dur * 0.93;

export const Progresso = {
  async ler(titulo: string, temporada?: number, episodio?: number): Promise<Marca | null> {
    return (await tudo())[chaveDe(titulo, temporada, episodio)] || null;
  },

  async gravar(m: Omit<Marca, 'em'>) {
    if (!(m.dur > 0) || m.pos < 5) return;
    const t = await tudo();
    t[chaveDe(m.titulo, m.temporada, m.episodio)] = {...m, em: Date.now()};
    const chaves = Object.keys(t);
    if (chaves.length > LIMITE) {
      chaves.sort((a, b) => t[a].em - t[b].em);
      for (const k of chaves.slice(0, chaves.length - LIMITE)) delete t[k];
    }
    await armazem.gravar(chaveAtual(), JSON.stringify(t));
    ouvintes.forEach((f) => f());
  },

  /** Todas as marcas de uma série (para os episódios vistos e o "continuar"). */
  async daSerie(titulo: string): Promise<Marca[]> {
    const b = base(titulo) + '|';
    const t = await tudo();
    return Object.keys(t)
      .filter((k) => k.startsWith(b))
      .map((k) => t[k]);
  },

  /** Último de cada título, mais recente primeiro, sem os que já terminaram. */
  async continuar(): Promise<Marca[]> {
    const t = await tudo();
    const porTitulo = new Map<string, Marca>();
    for (const m of Object.values(t)) {
      const k = base(m.titulo) + (m.serie ? '|s' : '');
      const atual = porTitulo.get(k);
      if (!atual || m.em > atual.em) porTitulo.set(k, m);
    }
    return [...porTitulo.values()].filter((m) => m.pos > 60 && !visto(m)).sort((a, b) => b.em - a.em);
  },

  async remover(titulo: string, serie: boolean) {
    const t = await tudo();
    const b = base(titulo);
    for (const k of Object.keys(t)) if (t[k].serie === serie && (k === b || k.startsWith(b + '|'))) delete t[k];
    await armazem.gravar(chaveAtual(), JSON.stringify(t));
    ouvintes.forEach((f) => f());
  },

  /** Todas as marcas (para a Conta Saimo); `perfil` lê as de outro perfil. */
  async todas(perfil?: string): Promise<Marca[]> {
    if (perfil === undefined) return Object.values(await tudo());
    try {
      return Object.values(JSON.parse((await armazem.ler(CHAVE + sufixoDe(perfil))) || '{}'));
    } catch {
      return [];
    }
  },

  /** Junta marcas vindas de fora no perfil `perfil` (o ativo ou outro). */
  async juntarNoPerfil(perfil: string, marcas: Marca[]) {
    const k = CHAVE + sufixoDe(perfil);
    const ativo = k === chaveAtual();
    let t: Record<string, Marca>;
    if (ativo) t = await tudo();
    else {
      try {
        t = JSON.parse((await armazem.ler(k)) || '{}');
      } catch {
        t = {};
      }
    }
    let mudou = false;
    for (const m of marcas) {
      const c = chaveDe(m.titulo, m.temporada, m.episodio);
      if (t[c] && t[c].em >= m.em) continue;
      t[c] = {...m, capa: m.capa || t[c]?.capa || ''};
      mudou = true;
    }
    if (mudou) await armazem.gravar(k, JSON.stringify(t));
    if (mudou && ativo) ouvintes.forEach((f) => f());
  },

  /** Marca que veio de outro aparelho: fica a mais recente. */
  async juntar(m: Marca) {
    const t = await tudo();
    const k = chaveDe(m.titulo, m.temporada, m.episodio);
    const atual = t[k];
    if (atual && atual.em >= m.em) return;
    t[k] = {...m, capa: m.capa || atual?.capa || ''};
    await armazem.gravar(chaveAtual(), JSON.stringify(t));
  },

  aoMudar(f: () => void): () => void {
    ouvintes.add(f);
    return () => ouvintes.delete(f);
  },
};

/** 1:05:09 / 4:12 */
export function tempo(seg: number): string {
  const s = Math.max(0, Math.floor(seg));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
