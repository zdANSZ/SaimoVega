/** O tema em uso se atualiza sozinho quando a marca muda na galeria. */
const guardado: Record<string, string> = {};
jest.mock('../src/core/armazem', () => ({
  armazem: {
    ler: async (k: string) => guardado[k] ?? null,
    gravar: async (k: string, v: string) => {
      guardado[k] = v;
    },
    apagar: async (k: string) => {
      delete guardado[k];
    },
  },
}));
jest.mock('../src/core/conta', () => ({CONTA_API: 'https://conta.teste'}));
jest.mock('../src/tema_saimo/folha', () => ({pintar: jest.fn()}));

import {Temas} from '../src/tema_saimo/loja';

let marca = 'a-1';
const pedidos: string[] = [];
beforeAll(() => {
  (globalThis as unknown as {fetch: unknown}).fetch = async (url: string) => {
    pedidos.push(url);
    const corpo = url.includes('/aparelho')
      ? {id: 'natal', sha: 's', marca, tema: {cores: {texto: marca}}, arquivos: []}
      : {temas: [{id: 'natal', nome: 'N', autor: 'A', sha256: 's', marca}]};
    return {ok: true, status: 200, json: async () => corpo};
  };
});

test('sem tema em uso não pergunta nada', async () => {
  await Temas.conferir();
  expect(pedidos).toHaveLength(0);
});

test('igual não baixa de novo; marca nova entra na hora', async () => {
  await Temas.aplicar('natal');
  const antes = Temas.geracao;
  await Temas.conferir();
  expect(Temas.geracao).toBe(antes);
  marca = 'b-2';
  await Temas.conferir();
  expect(Temas.geracao).toBe(antes + 1);
  expect(Temas.atual?.marca).toBe('b-2');
});

test('trocou de tema enquanto baixava: a escolha vale', async () => {
  const antes = Temas.geracao;
  await Temas.aplicar('natal', () => false);
  expect(Temas.geracao).toBe(antes);
});
