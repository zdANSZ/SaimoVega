import {lerCifrado} from './cofre';
import {Enderecos} from './enderecos';

/** Baixa um texto (M3U ou resposta da API). Erro genérico, sem o endereço. */
export async function buscarTexto(url: string, prazoMs = 30000): Promise<string> {
  const ctrl = new AbortController();
  const prazo = setTimeout(() => ctrl.abort(), prazoMs);
  let texto = '';
  try {
    // Os endereços do Saimo podem ser cifrados; o resto segue pelo fetch comum.
    const r = (await lerCifrado(url, [Enderecos.canais, Enderecos.filmes])) ?? (await fetch(url, {signal: ctrl.signal}));
    if (!r.ok) throw new Error();
    texto = await r.text();
  } catch {
    throw new Error('Não consegui baixar essa lista');
  } finally {
    clearTimeout(prazo);
  }
  if (texto.length > 30 * 1024 * 1024) throw new Error('A lista passa de 30 MB');
  return texto;
}
