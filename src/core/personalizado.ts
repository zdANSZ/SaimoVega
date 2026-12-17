/**
 * Vega: o que vem da conta (SaimoPlayer/docs/personalizado-na-conta.md): listas editadas no site e o
 * ajuste dos canais regionais. Guias de programação próprios não se aplicam (o Vega não tem guia),
 * mas o servidor guarda os da conta para os outros aparelhos.
 */
import {armazem} from './armazem';
import {Regionais} from './canaisRegionais';
import type {Canal} from './minhasListas';

type Obj = Record<string, any>;
const CHAVE = 'saimo_editadas';
const CHAVE_REM = 'saimo_editadas_rem';

async function ler(chave: string): Promise<Obj[]> {
  try {
    const v = JSON.parse((await armazem.ler(chave)) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export async function pacotePersonalizado(): Promise<Obj> {
  await Regionais.carregar();
  const s: Obj = {};
  if (Regionais.em() > 0) s.regionais = {modo: Regionais.modo(), escolhidos: Regionais.escolhidos(), em: Regionais.em()};
  const ed = await ler(CHAVE);
  if (ed.length) s.editadas = ed;
  const rem = await ler(CHAVE_REM);
  if (rem.length) s.editadasRemovidas = rem;
  return s;
}

/** Junta o que veio da conta; true se mudou algo que afeta os canais. */
export async function aplicarPersonalizado(p: Obj): Promise<boolean> {
  let mudou = false;
  await Regionais.carregar();
  if (p.regionais && (await Regionais.aplicarDaConta(p.regionais))) mudou = true;
  const rem = new Map<string, number>();
  for (const r of [...(await ler(CHAVE_REM)), ...(Array.isArray(p.editadasRemovidas) ? p.editadasRemovidas : [])]) {
    if (r && typeof r.id === 'string') rem.set(r.id, Math.max(rem.get(r.id) ?? 0, Number(r.em) || 0));
  }
  await armazem.gravar(CHAVE_REM, JSON.stringify([...rem].map(([id, em]) => ({id, em}))));
  const antes = await ler(CHAVE);
  const mapa = new Map<string, Obj>(antes.map((x) => [x.id, x]));
  for (const x of Array.isArray(p.editadas) ? p.editadas : []) {
    if (x && typeof x.id === 'string' && typeof x.texto === 'string' && (Number(x.em) || 0) > (mapa.get(x.id)?.em ?? -1)) mapa.set(x.id, x);
  }
  const depois = [...mapa.values()].filter((x) => (rem.get(x.id) ?? -1) < (Number(x.em) || 0));
  if (JSON.stringify(depois) !== JSON.stringify(antes)) {
    await armazem.gravar(CHAVE, JSON.stringify(depois));
    mudou = true;
  }
  return mudou;
}

/** Canais das listas editadas (a seção é o group-title). */
export async function canaisEditados(): Promise<Canal[]> {
  const saida = new Map<string, Canal>();
  const attr = (l: string, k: string) => l.match(new RegExp(`${k}="([^"]*)"`))?.[1] ?? '';
  for (const lista of await ler(CHAVE)) {
    let nome = '';
    let grupo = '';
    let logo = '';
    for (const bruta of String(lista.texto).split('\n')) {
      const l = bruta.trim();
      if (!l) continue;
      if (l.startsWith('#EXTINF')) {
        nome = l.slice(l.lastIndexOf(',') + 1).trim();
        grupo = attr(l, 'group-title');
        logo = attr(l, 'tvg-logo');
        continue;
      }
      if (l.startsWith('#') || !/^(https?:\/\/|stremio-canal:)/i.test(l)) continue;
      const n = nome || l;
      const antes = saida.get(n.toLowerCase());
      if (antes) antes.fontes.push({url: l});
      else saida.set(n.toLowerCase(), {id: `ed-${lista.id}-${saida.size}`, nome: n, logo, grupo: grupo || 'Minhas listas', fontes: [{url: l}]});
      nome = grupo = logo = '';
    }
  }
  return [...saida.values()];
}
