/**
 * Canais do endereço do Saimo (catalogo.txt no formato Saimo), como no TV Box
 * e nas TVs Samsung/LG (tv-native Api.parseChannels). Sem endereço, nada é
 * pedido. Guardado em /data por 30 min; sem rede, vale o guardado.
 */
import {Arquivos} from './arquivos';
import {Enderecos} from './enderecos';
import {medir, medirTrecho, semMedida} from './medicao';
import {buscarTexto} from './rede';
import type {Canal, Fonte} from './minhasListas';

const ARQUIVO = 'catalogo-saimo.json';
const VALIDADE = 30 * 60 * 1000;
const ORDEM = ['TV Aberta', 'Filmes e Séries', 'Esportes', 'Notícias', 'Infantil', 'Documentários', 'Pluto TV', '24 Horas', 'Variedades'];

export function lerCatalogo(texto: string): Canal[] {
  const canais: Canal[] = [];
  let atual: Canal | null = null;
  let fonte: Fonte | null = null;
  let n = 0;
  const fechar = () => {
    if (atual && atual.nome && atual.fontes.length) canais.push(atual);
  };
  for (const bruta of texto.split('\n')) {
    const linha = bruta.trim();
    if (!linha || linha.startsWith('#')) continue;
    const i = linha.indexOf(':');
    if (i < 0) continue;
    const chave = linha.slice(0, i).trim().toLowerCase();
    const valor = linha.slice(i + 1).trim();
    if (chave === 'canal') {
      fechar();
      n += 1;
      atual = {id: `saimo-${n}`, nome: valor, logo: '', grupo: 'Variedades', fontes: []};
      fonte = null;
    } else if (atual) {
      if (chave === 'categoria') atual.grupo = valor;
      else if (chave === 'logo') atual.logo = valor;
      else if (chave === 'fonte') {
        fonte = {url: valor};
        atual.fontes.push(fonte);
      } else if (fonte) {
        if (chave === 'qualidade') fonte.qualidade = valor;
        else if (chave === 'referer') fonte.referer = valor;
        else if (chave === 'agente') fonte.userAgent = valor;
      }
    }
  }
  fechar();
  const peso = (c: Canal) => {
    const p = ORDEM.indexOf(c.grupo);
    return p < 0 ? ORDEM.length : p;
  };
  // Adulto fica fora (a versão de loja não tem o parental das outras).
  return canais.filter((c) => c.grupo !== 'Adulto').sort((a, b) => peso(a) - peso(b));
}

let memoria: {em: number; base: string; canais: Canal[]} | null = null;

export async function canaisDoSaimo(): Promise<Canal[]> {
  await Enderecos.carregar();
  const base = Enderecos.canais;
  if (!base) return [];
  if (memoria && memoria.base === base && Date.now() - memoria.em < VALIDADE) return memoria.canais;
  let fimGravar = semMedida;
  try {
    const texto = await buscarTexto(`${base}catalogo.txt?t=${Date.now()}`);
    const canais = medirTrecho('canais-ler', {chars: texto.length}, () => lerCatalogo(texto), (c) => ({itens: c.length}));
    if (canais.length) {
      memoria = {em: Date.now(), base, canais};
      const json = medirTrecho('canais-stringify', {itens: canais.length}, () => JSON.stringify(memoria), (j) => ({chars: j.length}));
      fimGravar = medir('canais-gravar', {chars: json.length});
      const gravou = await Arquivos.gravar(ARQUIVO, json);
      fimGravar({ok: gravou});
      return canais;
    }
  } catch {
    fimGravar({ok: false});
    // sem rede: o guardado
  }
  const fimDisco = medir('canais-ler-disco');
  try {
    const guardado = await Arquivos.ler(ARQUIVO);
    fimDisco({ok: guardado !== null, chars: guardado?.length ?? 0});
    const g = medirTrecho('canais-parse-disco', {chars: guardado?.length ?? 0}, () => JSON.parse(guardado || 'null'));
    if (g && g.base === base && Array.isArray(g.canais)) {
      memoria = g;
      return g.canais;
    }
  } catch {
    fimDisco({ok: false});
    // nada guardado
  }
  return [];
}
