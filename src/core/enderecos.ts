import {armazem} from './armazem';

/**
 * Os dois endereços das listas no formato do Saimo: canais e filmes/séries.
 * Mesmas chaves dos outros apps (linkCanais/linkFilmes). Em branco, a lista
 * fica desligada e não há pedido de rede.
 */
const CHAVE_CANAIS = 'linkCanais';
const CHAVE_FILMES = 'linkFilmes';

/** "exemplo.com/canais" vira "https://exemplo.com/canais/"; vazio continua vazio. */
export function normalizar(url: string): string {
  const t = url.trim();
  if (!t) return '';
  let r = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  if (!r.endsWith('/')) r += '/';
  return r;
}

let canais = '';
let filmes = '';
let carregado = false;
const ouvintes = new Set<() => void>();

export const Enderecos = {
  async carregar(): Promise<void> {
    if (carregado) return;
    canais = (await armazem.ler(CHAVE_CANAIS)) ?? '';
    filmes = (await armazem.ler(CHAVE_FILMES)) ?? '';
    carregado = true;
  },
  get canais() {
    return canais;
  },
  get filmes() {
    return filmes;
  },
  async definir(novoCanais: string, novoFilmes: string): Promise<void> {
    canais = normalizar(novoCanais);
    filmes = normalizar(novoFilmes);
    await armazem.gravar(CHAVE_CANAIS, canais);
    await armazem.gravar(CHAVE_FILMES, filmes);
    ouvintes.forEach((f) => f());
  },
  aoMudar(f: () => void): () => void {
    ouvintes.add(f);
    return () => ouvintes.delete(f);
  },
};
