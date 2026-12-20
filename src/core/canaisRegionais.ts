/**
 * Canais regionais de Globo, SBT, Record e Band (contrato em docs/canais-regionais.md do
 * SaimoPlayer): `agrupar` (padrão), `todos` e `escolher`. Mesma lógica do site e das TVs.
 */
import {armazem} from './armazem';
import type {Canal} from './minhasListas';

export type Modo = 'todos' | 'escolher' | 'agrupar';
export const MODOS: Modo[] = ['agrupar', 'todos', 'escolher'];
export const TITULOS: Record<Modo, string> = {
  agrupar: 'Agrupar por rede (recomendado)',
  todos: 'Ver todos os canais regionais',
  escolher: 'Escolher quais ver',
};

const REDES = ['Globo', 'SBT', 'Record', 'Band'];
const NAO_REGIONAL = new Set(['news', 'sports', 'sport', 'play', 'filmes', 'kids', 'mais', 'series', 'novelas', 'cine', 'noticias', 'plus', 'msc']);
const ETIQUETAS = new Set(['hd', 'fhd', 'sd', '4k', 'uhd', 'h265', 'hevc']);
const CHAVE = 'saimo_canais_regionais';

let estado: {modo: Modo; escolhidos: string[]; perguntado: boolean; em: number} = {modo: 'agrupar', escolhidos: [], perguntado: false, em: 0};
let carregado = false;

export const Regionais = {
  async carregar() {
    if (carregado) return;
    carregado = true;
    try {
      const g = JSON.parse((await armazem.ler(CHAVE)) || 'null');
      if (g && MODOS.includes(g.modo)) estado = {modo: g.modo, escolhidos: Array.isArray(g.escolhidos) ? g.escolhidos : [], perguntado: !!g.perguntado, em: Number(g.em) || 0};
    } catch {
      // fica o padrão
    }
  },
  modo: () => estado.modo,
  escolhidos: () => estado.escolhidos,
  perguntado: () => estado.perguntado,
  em: () => estado.em,
  /** Ajuste que veio da conta: vale se for mais novo que o daqui. */
  async aplicarDaConta(r: {modo?: string; escolhidos?: unknown; em?: unknown}): Promise<boolean> {
    const em = Number(r.em) || 0;
    if (em <= estado.em || !MODOS.includes(r.modo as Modo)) return false;
    estado = {modo: r.modo as Modo, escolhidos: Array.isArray(r.escolhidos) ? (r.escolhidos as string[]) : [], perguntado: true, em};
    await armazem.gravar(CHAVE, JSON.stringify(estado));
    return true;
  },
  async definirModo(m: Modo) {
    estado = {...estado, modo: m, perguntado: true, em: Date.now()};
    await armazem.gravar(CHAVE, JSON.stringify(estado));
  },
  async definirEscolhidos(l: string[]) {
    estado = {...estado, escolhidos: l, em: Date.now()};
    await armazem.gravar(CHAVE, JSON.stringify(estado));
  },
};

const normalizar = (s: string) =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function regionalDe(nome: string): {rede: string; praca: string} | null {
  const palavras = normalizar(nome).split(' ').filter(Boolean);
  const rede = REDES.find((r) => normalizar(r) === palavras[0]);
  if (!rede) return null;
  const resto = palavras.slice(1);
  while (resto.length && ETIQUETAS.has(resto[resto.length - 1])) resto.pop();
  if (resto.length && NAO_REGIONAL.has(resto[0])) return null;
  const original = nome.trim().split(/\s+/).slice(1);
  while (original.length && ETIQUETAS.has(normalizar(original[original.length - 1]))) original.pop();
  return {rede, praca: original.join(' ')};
}

/** Nomes das praças, para a escolha. */
export function pracasDe(canais: Canal[]): string[] {
  return canais.filter((c) => (regionalDe(c.nome)?.praca ?? '') !== '').map((c) => c.nome).sort((a, b) => a.localeCompare(b));
}

export function aplicarRegionais(canais: Canal[]): Canal[] {
  const {modo, escolhidos} = estado;
  if (modo === 'todos') return canais;
  if (modo === 'escolher') {
    if (!escolhidos.length) return canais; // sem marcação (Vega não tem a lista): mostra tudo
    const marcados = new Set(escolhidos);
    return canais.filter((c) => {
      const r = regionalDe(c.nome);
      return !r || r.praca === '' || marcados.has(c.nome);
    });
  }
  const grupos = new Map<string, {canal: Canal; praca: string}[]>();
  const posicao = new Map<string, number>();
  const saida: Canal[] = [];
  for (const c of canais) {
    const r = regionalDe(c.nome);
    if (!r) {
      saida.push(c);
      continue;
    }
    if (!grupos.has(r.rede)) {
      posicao.set(r.rede, saida.length);
      saida.push(c);
      grupos.set(r.rede, []);
    }
    grupos.get(r.rede)!.push({canal: c, praca: r.praca});
  }
  const peso = (m: {praca: string}) => (m.praca === '' ? 0 : normalizar(m.praca) === 'sp' ? 1 : 2);
  grupos.forEach((membros, rede) => {
    membros.sort((a, b) => peso(a) - peso(b) || a.canal.nome.localeCompare(b.canal.nome));
    const fontes = membros.flatMap(({canal, praca}) =>
      canal.fontes.map((f, i, todas) => ({...f, nome: `${praca || 'Nacional'}${todas.length > 1 ? ` · ${i + 1}` : ''}`})));
    if (!fontes.length) return;
    saida[posicao.get(rede)!] = {
      ...membros[0].canal,
      nome: rede,
      logo: membros.find((m) => m.canal.logo)?.canal.logo ?? '',
      grupo: membros.find((m) => m.canal.grupo)?.canal.grupo ?? membros[0].canal.grupo,
      fontes,
    };
  });
  return saida;
}
