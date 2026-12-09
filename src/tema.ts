import {Dimensions} from 'react-native';

/**
 * Escala das medidas. Os valores em `dp(n)` são os mesmos dp dos layouts do
 * TV Box, que desenha numa tela lógica de 960x540; `s(n)` aceita medidas em
 * 1920x1080 (as primeiras telas do Vega).
 */
const largura = Dimensions.get('window').width;
export const dp = (n: number) => Math.round((n * largura) / 960);
const escala = largura / 1920;
export const s = (n: number) => Math.round(n * escala);

/**
 * Cores e medidas do Saimo, as mesmas do TV Box e das TVs Samsung/LG.
 * A tela do Vega é 1920x1080; as medidas estão nessa escala.
 */
export const cores = {
  fundo: '#0b0e14',
  fundoCartao: '#161b26',
  fundoCartaoFoco: '#222a3a',
  texto: '#ffffff',
  textoSecundario: '#9aa4b8',
  acento: '#4fe3d0',
  textoNoAcento: '#0b0e14',
  borda: 'rgba(255,255,255,0.12)',
  erro: '#ff6b6b',
  filmes: '#4fe3d0',
  series: '#7aa2ff',
  animes: '#ffb454',
  doramas: '#ff7eb6',
};

export const medidas = {
  margem: s(96),
  raio: s(20),
  raioPilula: s(60),
};

export const fontes = {
  titulo: s(64),
  subtitulo: s(36),
  normal: s(30),
  pequena: s(24),
};
