import {emLotes, objetosEmLotes} from '../src/core/lotes';

test('objetosEmLotes lê o mesmo que o JSON.parse', async () => {
  const dado = [{a: 'x}{[]"', b: {c: [1, {d: '\\'}]}}, {a: 'fim\\"}'}, {}];
  const lidos: unknown[] = [];
  await objetosEmLotes(JSON.stringify(dado), (o) => lidos.push(o));
  expect(lidos).toEqual(dado);
});

test('objetosEmLotes ignora o que não é array', async () => {
  const lidos: unknown[] = [];
  await objetosEmLotes('{"user_info":{}}', (o) => lidos.push(o));
  expect(lidos).toEqual([]);
});

test('emLotes passa por todos, na ordem', async () => {
  const v: number[] = [];
  await emLotes([...Array(1000).keys()], (n) => v.push(n));
  expect(v).toEqual([...Array(1000).keys()]);
});
