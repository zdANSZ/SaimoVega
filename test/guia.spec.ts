jest.mock('../src/core/enderecos', () => ({Enderecos: {}}));
jest.mock('../src/core/rede', () => ({}));
import {lerGuia} from '../src/core/guia';

test('guia: guiadetv vale mais que meuguia e o nome casa sem acento', () => {
  const g = lerGuia(
    'meuguia\tBand\tBAN\nguiadetv\tBand\tband\nmeuguia\tCanção Nova\tCN\n',
    JSON.stringify({g: {band: [[10, 20, 'Jornal', '']]}, m: {BAN: [[1, 2, 'Outro', '']], CN: [[5, 9, 'Terço', '']]}}),
  );
  expect(g.get('band')).toEqual([{inicio: 10000, fim: 20000, titulo: 'Jornal'}]);
  expect(g.get('cancaonova')?.[0].titulo).toBe('Terço');
});
