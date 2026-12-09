jest.mock('@amazon-devices/react-native-async-storage__async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));
import {normalizar} from '../src/core/enderecos';

describe('normalizar', () => {
  it('completa https e a barra do fim', () => {
    expect(normalizar('exemplo.com/canais')).toBe('https://exemplo.com/canais/');
  });
  it('mantém http e não duplica a barra', () => {
    expect(normalizar(' http://x.com/a/ ')).toBe('http://x.com/a/');
  });
  it('vazio continua vazio', () => {
    expect(normalizar('   ')).toBe('');
  });
});
