jest.mock('@amazon-devices/keplerscript-netmgr-lib', () => ({
  fetch: jest.fn(async () => ({details: {ipAddress: '192.168.0.50'}})),
}));
const guardado: Record<string, string> = {};
jest.mock('../src/core/armazem', () => ({
  armazem: {
    ler: jest.fn(async (k: string) => guardado[k] ?? null),
    gravar: jest.fn(async (k: string, v: string) => {
      guardado[k] = v;
    }),
    apagar: jest.fn(async (k: string) => {
      delete guardado[k];
    }),
  },
}));
jest.mock('../src/core/conta', () => ({aplicarDados: jest.fn(), pacoteDaTv: jest.fn(() => ({}))}));

let ativos = 0;
let maxAtivos = 0;
const pedidos: string[] = [];
beforeEach(() => {
  ativos = 0;
  maxAtivos = 0;
  pedidos.length = 0;
  (globalThis as any).fetch = jest.fn(async (url: string) => {
    pedidos.push(url);
    ativos++;
    maxAtivos = Math.max(maxAtivos, ativos);
    await new Promise<void>((r) => setTimeout(() => r(), 1));
    ativos--;
    throw new Error('recusou'); // ninguém é o celular
  });
});

// Cada teste pega o módulo do zero (o estado da varredura é por abertura do app).
let atual: typeof import('../src/core/connect') | null = null;
function novoConnect() {
  jest.isolateModules(() => {
    atual = require('../src/core/connect');
  });
  return atual!;
}
// desligar() cancela a reprocura de um minuto, senão o jest não termina.
afterEach(() => atual?.desligar());

test('a rede inteira vai em lotes pequenos', async () => {
  const c = novoConnect();
  expect(await c.procurar()).toBe(false);
  expect(pedidos.length).toBe(253);
  expect(maxAtivos).toBeLessThanOrEqual(8);
});

test('depois da primeira varredura, sozinha só tenta o último celular', async () => {
  const c = novoConnect();
  guardado['saimo-connect-celular'] = '192.168.0.9:8999';
  await c.procurar();
  pedidos.length = 0;
  await c.procurar();
  expect(pedidos).toEqual(['http://192.168.0.9:8999/']);
});

test('quem pede (tela do Connect) varre de novo', async () => {
  const c = novoConnect();
  delete guardado['saimo-connect-celular'];
  await c.procurar();
  pedidos.length = 0;
  await c.procurar(true);
  expect(pedidos.length).toBe(253);
});

test('pedir a rede inteira durante a procura leve espera e varre', async () => {
  const c = novoConnect();
  delete guardado['saimo-connect-celular'];
  await c.procurar();
  pedidos.length = 0;
  const leve = c.procurar();
  const inteira = c.procurar(true);
  expect(await leve).toBe(false);
  expect(await inteira).toBe(false);
  expect(pedidos.length).toBe(253);
});

test('com vídeo tocando não varre sozinha; passado o tempo, varre de novo', async () => {
  const c = novoConnect();
  delete guardado['saimo-connect-celular'];
  let tocando = true;
  c.informarTela(() => ({mode: 'live', playing: tocando, screen: 'player'}));
  await c.procurar();
  expect(pedidos.length).toBe(0);
  tocando = false;
  await c.procurar();
  expect(pedidos.length).toBe(253);
  pedidos.length = 0;
  const agora = Date.now();
  const relogio = jest.spyOn(Date, 'now').mockReturnValue(agora + 11 * 60_000);
  await c.procurar();
  relogio.mockRestore();
  expect(pedidos.length).toBe(253);
});
