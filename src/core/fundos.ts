/**
 * A imagem deitada do título quando o tema pede cartão deitado: a capa do acervo
 * é em pé e saía cortada no meio.
 *
 * `fundos.txt` tem registros de 36 letras em ordem: 8 da capa, 27 do fundo e a
 * quebra. A busca é binária sobre o próprio texto, e ele só é baixado quando um
 * tema desses está em uso.
 */
import {useEffect, useState} from 'react';
import {Enderecos} from './enderecos';
import {buscarTexto} from './rede';

const REGISTRO = 36;
const DEITADO = 1.2;
const CAPA = /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\/([A-Za-z0-9]{8})[A-Za-z0-9]{19}\.jpg$/;

let tabela = '';
let pedido: Promise<void> | null = null;
let falhouEm = 0;

/** O fundo no lugar da capa; a própria capa quando não há. */
export function deitada(url: string, t = tabela): string {
  const chave = CAPA.exec(url)?.[1];
  if (!chave) return url;
  let baixo = 0;
  let alto = Math.floor(t.length / REGISTRO);
  while (baixo < alto) {
    const meio = Math.floor((baixo + alto) / 2);
    const i = meio * REGISTRO;
    const nome = t.slice(i, i + 8);
    if (nome === chave) return `https://image.tmdb.org/t/p/w780/${t.slice(i + 8, i + 35)}.jpg`;
    if (nome < chave) baixo = meio + 1;
    else alto = meio;
  }
  return url;
}

function baixar(): Promise<void> {
  // Sem rede não se tenta de novo a cada capa.
  if (tabela || Date.now() - falhouEm < 10 * 60 * 1000) return Promise.resolve();
  pedido ??= (async () => {
    try {
      await Enderecos.carregar();
      if (!Enderecos.filmes) return;
      const t = await buscarTexto(`${Enderecos.filmes}fundos.txt`);
      if (t.length % REGISTRO === 0) tabela = t;
    } catch {
      falhouEm = Date.now();
    } finally {
      pedido = null;
    }
  })();
  return pedido;
}

/** A imagem que serve à forma do cartão. */
export function useImagemDoCartao(capa: string, razao: number | undefined): string {
  const [, setPronta] = useState(false);
  const quer = !!razao && razao >= DEITADO;
  useEffect(() => {
    if (!quer || tabela) return;
    let vivo = true;
    baixar().then(() => vivo && tabela && setPronta(true));
    return () => {
      vivo = false;
    };
  }, [quer]);
  return quer ? deitada(capa) : capa;
}
