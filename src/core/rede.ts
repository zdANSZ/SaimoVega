import {lerCifrado} from './cofre';
import {Enderecos} from './enderecos';
import {medir, rotuloDaLista, semMedida} from './medicao';

/** Rótulo fixo para a medição; fora dos endereços do Saimo, só 'externa'. */
function rotuloDaUrl(url: string): string {
  const base = [Enderecos.canais, Enderecos.filmes].find((b) => !!b && url.startsWith(b));
  return base ? rotuloDaLista(url.slice(base.length)) : 'externa';
}

/**
 * Baixa um texto (M3U ou resposta da API). Erro genérico, sem o endereço.
 * `candidata` é o endereço ainda não salvo em conferência, como no Android e no Windows.
 */
export async function buscarTexto(url: string, prazoMs = 30000, candidata = ''): Promise<string> {
  const lista = rotuloDaUrl(url);
  const fimLista = medir('lista', {lista});
  let fimTexto = semMedida;
  let via = 'cifrado';
  const ctrl = new AbortController();
  const prazo = setTimeout(() => ctrl.abort(), prazoMs);
  let texto = '';
  try {
    // Os endereços do Saimo podem ser cifrados; o resto segue pelo fetch comum.
    const cifrado = await lerCifrado(url, [candidata, Enderecos.canais, Enderecos.filmes]);
    if (!cifrado) via = 'comum';
    const r = cifrado ?? (await fetch(url, {signal: ctrl.signal}));
    if (!r.ok) throw new Error();
    if (!cifrado) fimTexto = medir('texto', {lista});
    texto = await r.text();
    fimTexto({ok: true, chars: texto.length});
  } catch {
    fimTexto({ok: false});
    fimLista({ok: false, via});
    throw new Error('Não consegui baixar essa lista');
  } finally {
    clearTimeout(prazo);
  }
  const cabe = texto.length <= 30 * 1024 * 1024;
  fimLista({ok: cabe, via, chars: texto.length});
  if (!cabe) throw new Error('A lista passa de 30 MB');
  return texto;
}
