/**
 * No lugar do StyleSheet.create: guarda as folhas de estilo para o tema poder
 * trocar as cores de sempre pelas dele. Quem desenha é montado de novo depois.
 */
import type {StyleSheet} from 'react-native';
import {cores} from '../tema';

type Folha = Record<string, any>;
const folhas: {viva: Folha; original: Folha}[] = [];
const CORES_DE_SEMPRE = {...cores};

export function folha<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(estilos: T & StyleSheet.NamedStyles<any>): T {
  folhas.push({viva: estilos as Folha, original: {...(estilos as Folha)}});
  return estilos;
}

/** "#rrggbb" de sempre (com ou sem alfa) e a cor do tema que entra no lugar. */
function trocas(tema?: Record<string, string>): Map<string, string> {
  const m = new Map<string, string>();
  const par = (de: string, para?: string) => {
    if (para && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(para)) m.set(de, para.slice(0, 7).toLowerCase());
  };
  par('#0b0e14', tema?.fundo);
  par('#161b26', tema?.superficie);
  par('#4fe3d0', tema?.primaria);
  par('#9aa4b8', tema?.textoSecundario);
  par('#a8b4c0', tema?.textoSecundario);
  par('#ffffff', tema?.texto);
  par('#ff6b6b', tema?.erro);
  return m;
}

export function recolorir(valor: unknown, mapa: Map<string, string>): unknown {
  if (typeof valor !== 'string') return valor;
  // O véu branco translúcido (botões, cartões) vira véu da cor do texto.
  const veu = /^rgba\(255,255,255,([0-9.]+)\)$/.exec(valor);
  const texto = mapa.get('#ffffff');
  if (veu && texto) {
    const n = (i: number) => parseInt(texto.slice(i, i + 2), 16);
    return `rgba(${n(1)},${n(3)},${n(5)},${veu[1]})`;
  }
  if (valor[0] !== '#') return valor;
  const nova = mapa.get(valor.slice(0, 7).toLowerCase());
  return nova ? nova + valor.slice(7) : valor;
}

export interface Foco {
  escala?: number;
  borda?: {largura?: number; cor?: string};
  fundo?: string | {gradiente: string[]} | null;
}

/** O foco do tema (seção 13.1 do guia) nos estilos de foco das telas. */
function comFoco(estilo: Folha, chave: string, foco?: Foco) {
  if (!foco || !/foco$|focado$/i.test(chave) || /^texto/i.test(chave)) return;
  if (estilo.borderColor && foco.borda?.cor) estilo.borderColor = foco.borda.cor;
  // Fundo claro de foco vem com texto escuro: só os véus translúcidos trocam.
  if (typeof foco.fundo === 'string' && String(estilo.backgroundColor).startsWith('rgba(')) estilo.backgroundColor = foco.fundo;
  // Linha inteira não aumenta: sairia da lista.
  if (foco.escala && foco.escala !== 1 && !/linha|ep/i.test(chave)) estilo.transform = [{scale: foco.escala}];
}

export function pintar(tema?: Record<string, string>, foco?: Foco) {
  const mapa = trocas(tema);
  for (const nome of Object.keys(CORES_DE_SEMPRE) as (keyof typeof cores)[]) {
    cores[nome] = recolorir(CORES_DE_SEMPRE[nome], mapa) as string;
  }
  for (const {viva, original} of folhas) {
    for (const [chave, estilo] of Object.entries(original)) {
      const novo = {...(estilo as Folha)};
      for (const p of Object.keys(novo)) novo[p] = recolorir(novo[p], mapa);
      comFoco(novo, chave, foco);
      (viva as Folha)[chave] = novo;
    }
  }
}
