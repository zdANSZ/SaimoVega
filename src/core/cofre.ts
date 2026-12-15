/** Listas cifradas no Fire TV: `buscarTexto` passa por aqui. */
import {CHAVES_LISTAS} from './chavesListas';
import {chaveDoApp, criarCofre} from './cofreCifra';

export const lerCifrado = criarCofre(() => ({id: CHAVES_LISTAS.vega.id, chave: chaveDoApp(CHAVES_LISTAS.vega)}));
