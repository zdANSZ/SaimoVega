import {ListaVod} from '../src/core/listaVod';
import {lerM3uEmLotes} from '../src/core/minhasListas';
import {lerM3u} from '../src/compartilhado/leitorM3u';

jest.mock('../src/core/armazem', () => ({armazem: {ler: async () => null, gravar: async () => true, apagar: async () => {}}}));
jest.mock('../src/core/cofre', () => ({lerCifrado: async () => null}));

const mockDisco = new Map<string, string>();
jest.mock('../src/core/arquivos', () => ({
  Arquivos: {
    ler: async (n: string) => mockDisco.get(n) ?? null,
    gravar: async (n: string, t: string) => (mockDisco.set(n, t), true),
    apagar: async (n: string) => {
      mockDisco.delete(n);
    },
  },
}));
const mockRede = jest.fn();
jest.mock('../src/core/rede', () => ({buscarTexto: (u: string) => mockRede(u)}));

const m3u = [
  '#EXTM3U',
  ...Array.from({length: 4000}, (_, i) => `#EXTINF:-1 group-title="Filmes",Filme ${i} (2008)\nhttp://x/movie/u/p/${i}.mp4`),
  '#EXTINF:-1 group-title="Abertos",Canal Um\nhttp://x/live/u/p/1.ts',
  '#EXTINF:-1 group-title="Abertos",Canal Um\nhttp://x/live/u/p/2.ts',
].join('\n');

test('m3u em pedaços lê o mesmo que de uma vez', async () => {
  expect(await lerM3uEmLotes(m3u)).toEqual(lerM3u(m3u));
});

test('separa filmes, grava por linha e lê de volta', async () => {
  const r = await ListaVod.separarDoM3u('a', await lerM3uEmLotes(m3u));
  expect([r.canais.length, r.filmes]).toEqual([1, 4000]);
  expect(mockDisco.get('vod-a.json')!.split('\n')).toHaveLength(4001);
  const antes = ListaVod.itens();
  // Outro arranque do app: só o que está no disco.
  (ListaVod as any).porLista.clear();
  (ListaVod as any).titulos.clear();
  (ListaVod as any).itensCache = null;
  ListaVod.listas = async () => [{id: 'a', link: 'http://x/lista.m3u', ativa: true, nome: 'A'}];
  await ListaVod.carregar();
  expect(ListaVod.itens()).toEqual(antes);
});

test('formato antigo do disco continua abrindo', async () => {
  mockDisco.set('vod-b.json', JSON.stringify({em: Date.now(), cats: ['F'], series: [], filmes: [{t: 'Velho', g: 'F', c: '', u: ['http://v'], a: '', n: 0, d: 0, x: false}]}));
  ListaVod.listas = async () => [{id: 'b', link: 'http://x/b.m3u', ativa: true, nome: 'B'}];
  await ListaVod.carregar();
  expect(ListaVod.itens().map((t) => t.titulo)).toEqual(['Velho']);
  expect(mockDisco.get('vod-b.json')!.startsWith('{"v":2')).toBe(true);
});

test('conta Xtream: filmes e séries pela API', async () => {
  mockRede.mockImplementation(async (u: string) =>
    u.includes('get_vod_streams')
      ? JSON.stringify([{stream_id: 1, name: 'Duna (2021)', category_id: '1'}, {stream_id: 2, name: null}])
      : u.includes('get_series&') || u.endsWith('get_series')
        ? JSON.stringify([{series_id: 9, name: 'Dark', category_id: '2'}])
        : u.includes('categories')
          ? '[]'
          : JSON.stringify({user_info: {auth: 1, status: 'Active'}}),
  );
  expect(await ListaVod.baixarConta('c', 'http://servidor/get.php?username=u&password=p&type=m3u_plus')).toEqual({filmes: 1, series: 1});
});
