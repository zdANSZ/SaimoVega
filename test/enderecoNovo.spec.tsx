/**
 * Cadastro de endereço novo com o código real da tela, da rede e do cofre.
 * O servidor é simulado em memória: nenhum teste aqui usa a internet.
 *
 * test/cofre/ tem os arquivos oficiais de teste (os mesmos do SaimoWin), cifrados
 * com chaves só de teste: `k` (envelope), `catalogo.txt` e `filmes-#.txt`.
 */
/* eslint-disable no-bitwise -- a chave partida e os bytes adulterados pedem XOR */
import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {armazem} from '../src/core/armazem';
import {Enderecos} from '../src/core/enderecos';
import {buscarTexto} from '../src/core/rede';
import {EnderecosSaimo} from '../src/telas/EnderecosSaimo';

// O tsc do projeto não tem os tipos do Node.
declare const __dirname: string;
declare const global: any;
const {readFileSync} = require('fs');
const {createCipheriv, createDecipheriv, createHmac} = require('crypto');
const {gzipSync} = require('zlib');
const {Buffer: Bytes} = require('buffer');

const mockGuardado: Record<string, string> = {};
jest.mock('../src/core/armazem', () => ({
  armazem: {
    ler: jest.fn(async (k: string) => mockGuardado[k] ?? null),
    gravar: jest.fn(async (k: string, v: string) => {
      mockGuardado[k] = v;
    }),
    apagar: jest.fn(async (k: string) => {
      delete mockGuardado[k];
    }),
  },
}));

// Os ícones são .svg, que o Jest não carrega. O resto da tela é real.
jest.mock('../src/componentes/Icone', () => ({Icone: () => null}));

// Chave só de teste (32 bytes 0x33), partida em três como em scripts/chaves.mjs.
jest.mock(
  '../src/core/chavesListas',
  () => {
    const {createHash} = require('crypto');
    const k: number[] = new Array(32).fill(0x33);
    const parte = (n: string): number[] => [...createHash('sha256').update(new Uint8Array(k)).update(n).digest()];
    const a = parte('a');
    const b = parte('b');
    const girado = (i: number) => {
      const v = b[(i * 7 + 3) % 32];
      return ((v << 3) | (v >> 5)) & 255;
    };
    return {CHAVES_LISTAS: {vega: {id: 'a001', a, b, c: k.map((v, i) => v ^ a[31 - i] ^ girado(i))}}};
  },
  {virtual: true},
);

// --- arquivos cifrados ---------------------------------------------------

const oficial = (nome: string) => readFileSync(`${__dirname}/cofre/${nome}`);
const ENVELOPE = oficial('k');
const TEXTO_OFICIAL = 'primeira linha\nsegunda linha com acentos: ção\n';

function abrir(chave: any, bytes: any, aad: string) {
  const d = createDecipheriv('aes-256-gcm', chave, bytes.subarray(0, 12));
  d.setAAD(Bytes.from(aad));
  d.setAuthTag(bytes.subarray(bytes.length - 16));
  return Bytes.concat([d.update(bytes.subarray(12, bytes.length - 16)), d.final()]);
}
function fechar(chave: any, claro: any, aad: string) {
  const nonce = Bytes.alloc(12, 7);
  const c = createCipheriv('aes-256-gcm', chave, nonce);
  c.setAAD(Bytes.from(aad));
  return Bytes.concat([nonce, c.update(claro), c.final(), c.getAuthTag()]);
}

const posicao = ENVELOPE.indexOf('a001');
const carga = abrir(Bytes.alloc(32, 0x33), ENVELOPE.subarray(posicao + 4, posicao + 96), 'SXK1a001');
const chaveDados = carga.subarray(0, 32);
const opaco = (caminho: string): string =>
  createHmac('sha256', carga.subarray(32, 64)).update(caminho).digest('hex').slice(0, 32);

// Não há `indice.txt` entre os oficiais: é cifrado aqui, com as chaves do envelope oficial.
const INDICE = Bytes.concat([Bytes.from('SX1\0'), fechar(chaveDados, gzipSync('indice de teste\n'), 'indice.txt')]);
// Envelope do mesmo formato, para o mesmo app, mas fechado com outra chave.
const ENVELOPE_OUTRA_CHAVE = Bytes.concat([
  Bytes.from('SXK1\x01a001'),
  fechar(Bytes.alloc(32, 0x44), carga, 'SXK1a001'),
]);

function adulterar(bytes: any) {
  const b = Bytes.from(bytes);
  b[b.length - 1] ^= 1;
  return b;
}

// --- servidor em memória -------------------------------------------------

let arquivos: Record<string, any> = {};
let semRede = false;
let comDefeito = false;
/** Cada pedido, com o que estava salvo naquele instante. */
let pedidos: {url: string; salvos: string[]}[] = [];

function atender(url: string) {
  pedidos.push({url, salvos: [Enderecos.canais, Enderecos.filmes]});
  return arquivos[url.split('?')[0]];
}

class XhrDeTeste {
  status = 0;
  response: ArrayBuffer | null = null;
  onload: () => void = () => {};
  onerror: () => void = () => {};
  private url = '';
  open(_metodo: string, url: string) {
    this.url = url;
  }
  send() {
    const achado = atender(this.url);
    setTimeout(() => {
      if (semRede) return this.onerror();
      this.status = comDefeito ? 500 : achado ? 200 : 404;
      this.response = Uint8Array.from(achado ?? []).buffer as ArrayBuffer;
      this.onload();
    }, 0);
  }
}

/** URLs pedidas; a marca de tempo da tela vira `?t=#`. */
const urls = () => pedidos.map((p) => p.url.replace(/\?t=\d{13}$/, '?t=#'));

function publicarCanais(base: string) {
  arquivos[`${base}c/k`] = ENVELOPE;
  arquivos[`${base}c/${opaco('catalogo.txt')}`] = oficial(opaco('catalogo.txt'));
}
function publicarFilmes(base: string) {
  arquivos[`${base}c/k`] = ENVELOPE;
  arquivos[`${base}c/${opaco('indice.txt')}`] = INDICE;
}

// --- tela ----------------------------------------------------------------

const ANTES_CANAIS = 'https://antes.teste/canais/';
const ANTES_FILMES = 'https://antes.teste/filmes/';
const CONTINUAM = /^Não salvei: .*Nada foi alterado\./;

function escrever(rotulo: string, texto: string) {
  fireEvent.press(screen.getByLabelText(rotulo));
  const campo = screen.getByPlaceholderText(rotulo);
  fireEvent.changeText(campo, texto);
  fireEvent(campo, 'submitEditing');
}

async function abrirTela(canais: string, filmes: string) {
  const aoFechar = jest.fn();
  render(<EnderecosSaimo aoFechar={aoFechar} />);
  // A tela recarrega os salvos ao abrir; só depois se digita.
  await waitFor(() => expect(screen.getByText(ANTES_CANAIS)).toBeTruthy());
  escrever('Canais ao vivo', canais);
  escrever('Filmes e séries', filmes);
  return aoFechar;
}
const salvar = () => fireEvent.press(screen.getByLabelText('Salvar'));

function esperaIntactos(aoFechar: jest.Mock) {
  expect([Enderecos.canais, Enderecos.filmes]).toEqual([ANTES_CANAIS, ANTES_FILMES]);
  expect(mockGuardado).toEqual({linkCanais: ANTES_CANAIS, linkFilmes: ANTES_FILMES});
  expect(armazem.gravar).not.toHaveBeenCalled();
  expect(aoFechar).not.toHaveBeenCalled();
}

// O cofre lembra as chaves por endereço: cada teste usa um servidor só seu.
let numero = 0;
let CANAIS = '';
let FILMES = '';
let registro: jest.SpyInstance;

beforeEach(async () => {
  registro = jest.spyOn(console, 'warn').mockImplementation(() => {});
  numero++;
  CANAIS = `https://novo${numero}.teste/canais/`;
  FILMES = `https://novo${numero}.teste/filmes/`;
  arquivos = {};
  semRede = false;
  comDefeito = false;
  global.XMLHttpRequest = XhrDeTeste;
  global.fetch = jest.fn(async (url: string) => {
    const achado = atender(url);
    if (semRede) throw new Error('Network request failed');
    if (comDefeito) return {ok: false, status: 500, text: async () => ''};
    return {ok: !!achado, status: achado ? 200 : 404, text: async () => String(achado ?? '')};
  });
  await Enderecos.carregar();
  await Enderecos.definir(ANTES_CANAIS, ANTES_FILMES);
  (armazem.gravar as jest.Mock).mockClear();
  pedidos = [];
});
afterEach(() => registro.mockRestore());

describe('cadastro de endereço novo', () => {
  test('cifrado: confere pelo cofre e só então salva', async () => {
    publicarCanais(CANAIS);
    publicarFilmes(FILMES);
    const aoFechar = await abrirTela(CANAIS, FILMES);
    salvar();
    await waitFor(() => expect(aoFechar).toHaveBeenCalledTimes(1));
    expect(urls()).toEqual([
      `${CANAIS}c/k`,
      `${CANAIS}c/${opaco('catalogo.txt')}?t=#`,
      `${FILMES}c/k`,
      `${FILMES}c/${opaco('indice.txt')}?t=#`,
    ]);
    for (const p of pedidos) expect(p.salvos).toEqual([ANTES_CANAIS, ANTES_FILMES]);
    expect([Enderecos.canais, Enderecos.filmes]).toEqual([CANAIS, FILMES]);
    expect(mockGuardado).toEqual({linkCanais: CANAIS, linkFilmes: FILMES});
    // A medição registra etapas, nunca o endereço.
    expect(registro).toHaveBeenCalled();
    expect(JSON.stringify(registro.mock.calls)).not.toContain('.teste');
  });

  test('lista aberta, sem c/k, continua aceita', async () => {
    arquivos[`${CANAIS}catalogo.txt`] = 'aberta';
    arquivos[`${FILMES}indice.txt`] = 'aberta';
    const aoFechar = await abrirTela(CANAIS, FILMES);
    salvar();
    await waitFor(() => expect(aoFechar).toHaveBeenCalledTimes(1));
    expect(urls()).toEqual([`${CANAIS}c/k`, `${CANAIS}catalogo.txt?t=#`, `${FILMES}c/k`, `${FILMES}indice.txt?t=#`]);
    expect([Enderecos.canais, Enderecos.filmes]).toEqual([CANAIS, FILMES]);
  });

  test('404 em tudo: recusa e mantém os anteriores', async () => {
    const aoFechar = await abrirTela(CANAIS, FILMES);
    salvar();
    const mensagem = await screen.findByText(CONTINUAM);
    expect(mensagem.props.children).toContain('o de canais não respondeu e o de filmes e séries não respondeu');
    esperaIntactos(aoFechar);
  });

  test('sem rede: recusa, e funciona quando a rede volta', async () => {
    publicarCanais(CANAIS);
    publicarFilmes(FILMES);
    semRede = true;
    const aoFechar = await abrirTela(CANAIS, FILMES);
    salvar();
    await screen.findByText(CONTINUAM);
    esperaIntactos(aoFechar);
    semRede = false;
    salvar();
    await waitFor(() => expect(aoFechar).toHaveBeenCalledTimes(1));
    expect([Enderecos.canais, Enderecos.filmes]).toEqual([CANAIS, FILMES]);
  });

  test('servidor com erro 500: recusa, e funciona quando ele volta', async () => {
    publicarCanais(CANAIS);
    publicarFilmes(FILMES);
    comDefeito = true;
    const aoFechar = await abrirTela(CANAIS, FILMES);
    salvar();
    await screen.findByText(CONTINUAM);
    esperaIntactos(aoFechar);
    comDefeito = false;
    salvar();
    await waitFor(() => expect(aoFechar).toHaveBeenCalledTimes(1));
    expect([Enderecos.canais, Enderecos.filmes]).toEqual([CANAIS, FILMES]);
  });

  test.each([
    ['de outra chave', ENVELOPE_OUTRA_CHAVE],
    ['adulterado', adulterar(ENVELOPE.subarray(0, posicao + 96))],
    ['que é uma página', Bytes.from('<html></html>')],
  ])('envelope %s: recusa e mantém os anteriores', async (_nome, envelope) => {
    publicarCanais(CANAIS);
    publicarFilmes(FILMES);
    arquivos[`${CANAIS}c/k`] = envelope;
    arquivos[`${FILMES}c/k`] = envelope;
    const aoFechar = await abrirTela(CANAIS, FILMES);
    salvar();
    await screen.findByText(CONTINUAM);
    expect(urls()).toEqual([`${CANAIS}c/k`, `${CANAIS}catalogo.txt?t=#`, `${FILMES}c/k`, `${FILMES}indice.txt?t=#`]);
    esperaIntactos(aoFechar);
  });

  test('arquivo opaco adulterado: recusa e mantém os anteriores', async () => {
    publicarCanais(CANAIS);
    publicarFilmes(FILMES);
    const canais = `${CANAIS}c/${opaco('catalogo.txt')}`;
    const filmes = `${FILMES}c/${opaco('indice.txt')}`;
    arquivos[canais] = adulterar(arquivos[canais]);
    arquivos[filmes] = adulterar(arquivos[filmes]);
    const aoFechar = await abrirTela(CANAIS, FILMES);
    salvar();
    const mensagem = await screen.findByText(CONTINUAM);
    expect(mensagem.props.children).toContain('o de canais não respondeu e o de filmes e séries não respondeu');
    expect(urls()).toEqual([`${CANAIS}c/k`, `${canais}?t=#`, `${FILMES}c/k`, `${filmes}?t=#`]);
    esperaIntactos(aoFechar);
  });

  test('um válido e outro inválido: não salva nenhum', async () => {
    publicarCanais(CANAIS);
    const aoFechar = await abrirTela(CANAIS, FILMES);
    salvar();
    const mensagem = await screen.findByText(CONTINUAM);
    expect(mensagem.props.children).toContain('Não salvei: o de filmes e séries não respondeu.');
    expect(urls()).toContain(`${CANAIS}c/${opaco('catalogo.txt')}?t=#`);
    esperaIntactos(aoFechar);
  });
});

describe('leitura sem candidata, como em canais e filmes', () => {
  test('endereço salvo segue cifrado, com as mesmas URLs', async () => {
    publicarCanais(CANAIS);
    publicarFilmes(FILMES);
    arquivos[`${FILMES}c/${opaco('filmes-#.txt')}`] = oficial(opaco('filmes-#.txt'));
    await Enderecos.definir(CANAIS, FILMES);
    expect(await buscarTexto(`${CANAIS}catalogo.txt?t=1`)).toBe(TEXTO_OFICIAL);
    expect(await buscarTexto(`${CANAIS}catalogo.txt?t=2`)).toBe(TEXTO_OFICIAL);
    expect(await buscarTexto(`${FILMES}filmes-%23.txt?t=3`)).toBe(TEXTO_OFICIAL);
    expect(urls()).toEqual([
      `${CANAIS}c/k`,
      `${CANAIS}c/${opaco('catalogo.txt')}?t=1`,
      `${CANAIS}c/${opaco('catalogo.txt')}?t=2`,
      `${FILMES}c/k`,
      `${FILMES}c/${opaco('filmes-#.txt')}?t=3`,
    ]);
  });

  test('endereço fora dos salvos vai direto, sem pedir c/k', async () => {
    arquivos['https://iptv.teste/lista.m3u'] = '#EXTM3U';
    expect(await buscarTexto('https://iptv.teste/lista.m3u?t=1')).toBe('#EXTM3U');
    expect(urls()).toEqual(['https://iptv.teste/lista.m3u?t=1']);
  });
});
