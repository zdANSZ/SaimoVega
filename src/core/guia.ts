/**
 * O que passa agora e a seguir em cada canal: `guia.txt` (nome do canal → código do guia) e
 * `epg-leve.json` (já montado no servidor) do endereço dos canais. Fica só na memória.
 */
import {Enderecos} from './enderecos';
import {buscarTexto} from './rede';

export interface Programa {
  titulo: string;
  inicio: number;
  fim: number;
}

const VALIDADE = 2 * 60 * 60 * 1000;
let grade = new Map<string, Programa[]>();
let lidoEm = 0;
let deQuem = '';
let andando: Promise<void> | null = null;

const normal = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');

/** Pura, para os testes: casa a tabela com o guia central. */
export function lerGuia(tabela: string, central: string): Map<string, Programa[]> {
  const saida = new Map<string, Programa[]>();
  const {g = {}, m = {}} = JSON.parse(central) as Record<'g' | 'm', Record<string, unknown[][]> | undefined>;
  const converter = (l?: unknown[][]) => (l ?? []).map((p): Programa => ({inicio: Number(p[0]) * 1000, fim: Number(p[1]) * 1000, titulo: String(p[2] ?? '')}));
  const linhas = tabela.split('\n').map((l) => l.trim().split('\t').map((p) => p.trim()));
  // guiadetv tem os horários exatos; meuguia entra só para quem ele não tem.
  for (const [tipo, de] of [['guiadetv', g], ['meuguia', m]] as const) {
    for (const l of linhas) {
      if (l[0] !== tipo || l.length < 3) continue;
      const nome = normal(l[1]);
      if (saida.has(nome)) continue;
      const lista = converter(de[l[2]]);
      if (lista.length) saida.set(nome, lista);
    }
  }
  return saida;
}

export const Guia = {
  carregar(): Promise<void> {
    if (andando) return andando;
    andando = (async () => {
      await Enderecos.carregar();
      const base = Enderecos.canais;
      if (!base || (deQuem === base && grade.size && Date.now() - lidoEm < VALIDADE)) return;
      const [tabela, central] = await Promise.all([buscarTexto(`${base}guia.txt`), buscarTexto(`${base}epg-leve.json`)]);
      grade = lerGuia(tabela, central);
      lidoEm = Date.now();
      deQuem = base;
    })()
      .catch(() => undefined) // sem guia a lista continua, só sem os programas
      .finally(() => {
        andando = null;
      });
    return andando;
  },
  agora(canal: string, em = Date.now()): {atual?: Programa; seguinte?: Programa} {
    const l = grade.get(normal(canal));
    if (!l) return {};
    const i = l.findIndex((p) => p.inicio <= em && p.fim > em);
    return i < 0 ? {seguinte: l.find((p) => p.inicio > em)} : {atual: l[i], seguinte: l[i + 1]};
  },
};
