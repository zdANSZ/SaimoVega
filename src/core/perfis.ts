/**
 * Perfis (docs/perfis.md do SaimoPlayer): até 10 por aparelho; o principal
 * usa as chaves de sempre e os outros a mesma chave com o sufixo `@<id>`.
 * Favoritos e onde parou são de cada perfil; listas, endereços e addons são do
 * aparelho. A lista (`perfis`) e o ativo (`perfil-ativo`) ficam fora dos dados.
 */
import {armazem} from './armazem';

export interface Perfil {
  id: string;
  nome: string;
  avatar: string;
  em: number;
}

export const PRINCIPAL = 'principal';
export const MAX_PERFIS = 10;
const CHAVE = 'perfis';
const CHAVE_ATIVO = 'perfil-ativo';
const CHAVE_REMOVIDOS = 'perfis-removidos';

export const AVATARES = [
  'gato', 'cachorro', 'raposa', 'urso', 'panda', 'coelho', 'coruja', 'pinguim', 'sapo', 'leao',
  'coala', 'robo', 'alien', 'monstro', 'dino', 'polvo', 'pintinho', 'tigre', 'astronauta', 'abelha', 'fantasma',
];

/* eslint-disable @typescript-eslint/no-var-requires */
const IMAGENS: Record<string, number> = {
  gato: require('../assets/avatares/gato.png'),
  cachorro: require('../assets/avatares/cachorro.png'),
  raposa: require('../assets/avatares/raposa.png'),
  urso: require('../assets/avatares/urso.png'),
  panda: require('../assets/avatares/panda.png'),
  coelho: require('../assets/avatares/coelho.png'),
  coruja: require('../assets/avatares/coruja.png'),
  pinguim: require('../assets/avatares/pinguim.png'),
  sapo: require('../assets/avatares/sapo.png'),
  leao: require('../assets/avatares/leao.png'),
  coala: require('../assets/avatares/coala.png'),
  robo: require('../assets/avatares/robo.png'),
  alien: require('../assets/avatares/alien.png'),
  monstro: require('../assets/avatares/monstro.png'),
  dino: require('../assets/avatares/dino.png'),
  polvo: require('../assets/avatares/polvo.png'),
  pintinho: require('../assets/avatares/pintinho.png'),
  tigre: require('../assets/avatares/tigre.png'),
  astronauta: require('../assets/avatares/astronauta.png'),
  abelha: require('../assets/avatares/abelha.png'),
  fantasma: require('../assets/avatares/fantasma.png'),
};
/* eslint-enable @typescript-eslint/no-var-requires */

export const imagemDoAvatar = (a: string): number | null => IMAGENS[a] ?? null;

let lista: Perfil[] | null = null;
let ativo = PRINCIPAL;
let carregado = false;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

/** Sufixo das chaves de dados do perfil (vazio no principal). */
export const sufixoDe = (id: string) => (id === PRINCIPAL ? '' : `@${id}`);

async function gravar() {
  await armazem.gravar(CHAVE, JSON.stringify(lista));
}

export const Perfis = {
  async carregar(): Promise<void> {
    if (carregado) return;
    carregado = true;
    try {
      const v = JSON.parse((await armazem.ler(CHAVE)) || '[]');
      lista = Array.isArray(v) ? v.filter((p) => p && typeof p.id === 'string') : [];
    } catch {
      lista = [];
    }
    if (!lista!.some((p) => p.id === PRINCIPAL)) lista!.unshift({id: PRINCIPAL, nome: 'Principal', avatar: 'gato', em: 0});
    const a = await armazem.ler(CHAVE_ATIVO);
    ativo = a && lista!.some((p) => p.id === a) ? a : PRINCIPAL;
  },
  lista(): Perfil[] {
    return lista ?? [{id: PRINCIPAL, nome: 'Principal', avatar: 'gato', em: 0}];
  },
  ativo(): Perfil {
    return this.lista().find((p) => p.id === ativo) ?? this.lista()[0];
  },
  sufixo(): string {
    return sufixoDe(ativo);
  },
  async escolher(id: string) {
    if (!this.lista().some((p) => p.id === id)) return;
    ativo = id;
    await armazem.gravar(CHAVE_ATIVO, id);
    avisar();
  },
  async criar(nome: string, avatar: string): Promise<Perfil | null> {
    if (this.lista().length >= MAX_PERFIS) return null;
    const id = 'p' + Math.random().toString(36).slice(2, 11).padEnd(9, '0');
    const p: Perfil = {id, nome: nome.trim().slice(0, 20) || `Perfil ${this.lista().length + 1}`, avatar, em: Date.now()};
    lista = [...this.lista(), p];
    await gravar();
    avisar();
    return p;
  },
  async editar(id: string, nome: string, avatar: string) {
    lista = this.lista().map((p) => (p.id === id ? {...p, nome: nome.trim().slice(0, 20) || p.nome, avatar, em: Date.now()} : p));
    await gravar();
    avisar();
  },
  async apagar(id: string) {
    if (id === PRINCIPAL) return;
    lista = this.lista().filter((p) => p.id !== id);
    await gravar();
    const rem = await this.removidos();
    await armazem.gravar(CHAVE_REMOVIDOS, JSON.stringify([{id, em: Date.now()}, ...rem.filter((r) => r.id !== id)].slice(0, 50)));
    for (const base of ['saimo_progresso', 'saimo_favoritos_v1']) await armazem.apagar(base + sufixoDe(id));
    if (ativo === id) await this.escolher(PRINCIPAL);
    else avisar();
  },
  async removidos(): Promise<{id: string; em: number}[]> {
    try {
      const v = JSON.parse((await armazem.ler(CHAVE_REMOVIDOS)) || '[]');
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  },
  /** Perfis que vieram de outro aparelho (Connect ou conta): cria os que faltam, nome/avatar do `em` maior. */
  async juntar(remotos: {id: string; nome?: string; avatar?: string; em?: number}[], removidos: {id: string; em: number}[]): Promise<Set<string>> {
    let l = this.lista().slice();
    for (const r of removidos || []) {
      const x = l.find((p) => p.id === r.id);
      if (x && x.id !== PRINCIPAL && (x.em || 0) < r.em) l = l.filter((p) => p.id !== r.id);
    }
    for (const r of remotos || []) {
      if (!r || typeof r.id !== 'string') continue;
      const x = l.find((p) => p.id === r.id);
      if (!x) {
        if (l.length < MAX_PERFIS) l.push({id: r.id, nome: String(r.nome || 'Perfil').slice(0, 20), avatar: String(r.avatar || 'gato'), em: Number(r.em) || 0});
      } else if ((Number(r.em) || 0) > x.em) {
        l = l.map((p) => (p.id === r.id ? {...p, nome: String(r.nome || p.nome).slice(0, 20), avatar: String(r.avatar || p.avatar), em: Number(r.em)} : p));
      }
    }
    lista = l;
    await gravar();
    if (!l.some((p) => p.id === ativo)) await this.escolher(PRINCIPAL);
    avisar();
    return new Set(l.map((p) => p.id));
  },
  aoMudar(f: () => void): () => void {
    ouvintes.add(f);
    return () => ouvintes.delete(f);
  },
};
