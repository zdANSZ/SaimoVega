/** Tempo assistido por plataforma (SaimoPlayer/docs/tempo-assistido.md). */
import {armazem} from './armazem';

const CHAVE = 'saimo.uso';
const NOMES: Record<string, string> = {
  tvbox: 'TV Box', celular: 'Celular', iphone: 'iPhone', mac: 'Mac', windows: 'Windows', linux: 'Linux',
  roku: 'Roku', samsung: 'Samsung', lg: 'LG', vega: 'Fire TV', site: 'Site',
};

type Tipo = 'f' | 's' | 'v';
interface Entrada {
  ms: number;
  p?: string;
  f?: number;
  s?: number;
  v?: number;
  t?: [string, Tipo, number][];
}
interface Guardado {
  id: string;
  ms: number;
  f: number;
  s: number;
  v: number;
  titulos: Record<string, number>;
  outros: Record<string, Entrada>;
}
const TIPOS: [Tipo, string][] = [['f', 'Filmes'], ['s', 'Séries'], ['v', 'TV ao vivo']];

let noArAgora = {titulo: '', tipo: '' as Tipo | ''};

/** O que está tocando. Sem título (conteúdo adulto) só o total conta. */
export function noAr(titulo: string, tipo: Tipo | '' = '') {
  noArAgora = {titulo: titulo.trim().slice(0, 80), tipo};
}

async function ler(): Promise<Guardado> {
  const vazio = {id: `v${Math.random().toString(16).slice(2, 16)}`, ms: 0, f: 0, s: 0, v: 0, titulos: {}, outros: {}};
  try {
    const d = JSON.parse((await armazem.ler(CHAVE)) || 'null');
    if (d?.id) return {...vazio, ...d};
  } catch {
    // começa de novo
  }
  return vazio;
}

const gravar = (u: Guardado) => armazem.gravar(CHAVE, JSON.stringify(u));

export async function somarUso(ms: number) {
  const u = await ler();
  u.ms += ms;
  const {titulo, tipo} = noArAgora;
  if (titulo && tipo) {
    u[tipo] += ms;
    const chave = `${tipo}|${titulo}`;
    u.titulos[chave] = (u.titulos[chave] || 0) + ms;
    const chaves = Object.keys(u.titulos);
    if (chaves.length > 100) {
      delete u.titulos[chaves.filter((k) => k !== chave).sort((a, b) => u.titulos[a] - u.titulos[b])[0]];
    }
  }
  await gravar(u);
}

const minutos = (ms: number) => Math.floor(ms / 60000) * 60000;

/** Só este aparelho, em minutos inteiros. */
export async function pacoteDeUso(): Promise<Record<string, Entrada> | undefined> {
  const u = await ler();
  const ms = minutos(u.ms);
  if (ms <= 0) return undefined;
  const meu: Entrada = {ms, p: 'vega'};
  for (const [tipo] of TIPOS) if (minutos(u[tipo])) meu[tipo] = minutos(u[tipo]);
  const t = Object.entries(u.titulos)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .filter(([, v]) => minutos(v) > 0)
    .map(([k, v]): [string, Tipo, number] => [k.slice(2), k.slice(0, 1) as Tipo, minutos(v)]);
  if (t.length) meu.t = t;
  return {[u.id]: meu};
}

export async function aplicarUso(chegou: unknown) {
  if (!chegou || typeof chegou !== 'object') return;
  const u = await ler();
  for (const [id, v] of Object.entries(chegou as Record<string, Entrada>)) {
    const ms = Number(v?.ms) || 0;
    if (id === u.id) u.ms = Math.max(u.ms, ms);
    else if (ms >= (u.outros[id]?.ms || 0)) u.outros[id] = v;
  }
  await gravar(u);
}

const horas = (ms: number) => `${Math.floor(ms / 3600000)} h ${Math.floor(ms / 60000) % 60} min`;

/** Total e plataformas; filmes, séries e ao vivo; e os 15 títulos com mais tempo. */
export async function resumoDeUso(): Promise<{plataformas: string; tipos: string; titulos: string[]}> {
  const u = await ler();
  const soma: Record<string, number> = {'Fire TV': u.ms};
  const porTitulo: Record<string, number> = {...u.titulos};
  const outros = Object.values(u.outros);
  for (const o of outros) {
    const nome = NOMES[o.p || ''] || 'Outros aparelhos';
    soma[nome] = (soma[nome] || 0) + o.ms;
    for (const [n, tipo, ms] of o.t || []) porTitulo[`${tipo}|${n}`] = (porTitulo[`${tipo}|${n}`] || 0) + ms;
  }
  const linhas = Object.entries(soma).filter(([, ms]) => ms >= 60000).sort((a, b) => b[1] - a[1]);
  const total = linhas.reduce((t, [, ms]) => t + ms, 0);
  const rotulo: Record<string, string> = {f: 'Filme', s: 'Série', v: 'Ao vivo'};
  return {
    plataformas: linhas.length ? `Total ${horas(total)} · ${linhas.map(([n, ms]) => `${n}: ${horas(ms)}`).join(' · ')}` : 'Ainda nada',
    tipos: TIPOS.map(([tipo, nome]) => `${nome}: ${horas(u[tipo] + outros.reduce((t, o) => t + (o[tipo] || 0), 0))}`).join(' · '),
    titulos: Object.entries(porTitulo)
      .filter(([, ms]) => ms >= 60000)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([k, ms]) => `${k.slice(2)} — ${horas(ms)} (${rotulo[k.slice(0, 1)] || ''})`),
  };
}
