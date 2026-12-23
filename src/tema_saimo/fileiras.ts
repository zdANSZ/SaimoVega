/**
 * Ordem das fileiras pelo tema (seção 9.9 do guia). A regra que tira o grupo do
 * título é a mesma de saimo-tema/src/fileiras.ts.
 */
import {Temas} from './loja';

const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function grupoDaFileira(titulo: string): string {
  const t = normal(titulo);
  const comeca = (...p: string[]) => p.some((x) => t.startsWith(x));
  if (comeca('continu')) return 'continuar';
  if (t.includes('favorit') || comeca('minha lista')) return 'favoritos';
  if (comeca('ao vivo', 'canais')) return 'aoVivo';
  if (comeca('categoria')) return 'categorias';
  if (comeca('filtr')) return 'filtros';
  if (comeca('explorar')) return 'explorar';
  if (comeca('colec')) return 'colecoes';
  if (t.includes('em alta') || t.includes('popular') || comeca('top ')) return 'emAlta';
  if (t.includes('lancamento') || t.includes('novos') || t.includes('novas')) return 'lancamentos';
  if (comeca('anime')) return 'animes';
  if (comeca('dorama')) return 'doramas';
  if (comeca('novela', 'novelinha')) return 'novelas';
  if (comeca('kids', 'infantil')) return 'kids';
  if (t === 'filmes') return 'filmes';
  if (t === 'series') return 'series';
  return 'generos';
}

/** "terror" vale para "Terror" e para "Filmes de terror". */
const eh = (t: string, nome: string) => t === nome || t.endsWith(` de ${nome}`);

/** As fileiras na ordem do tema em uso; as que ele não cita ficam depois. */
export function fileirasDoTema<T extends {nome: string}>(lista: T[]): T[] {
  const layout = Temas.atual?.tema.layout as {fileiras?: {ordem: string[]; ocultar: string[]} | null} | undefined;
  const regra = layout?.fileiras;
  if (!regra) return lista;
  const lugar = (nome: string) => {
    const exato = regra.ordem.findIndex((n) => eh(normal(nome), n));
    if (exato >= 0) return exato;
    const g = grupoDaFileira(nome);
    const i = regra.ordem.indexOf(g);
    return i >= 0 ? i : g === 'filtros' ? -1 : regra.ordem.length;
  };
  return lista
    .filter((f) => !regra.ocultar.some((n) => eh(normal(f.nome), n)) && !regra.ocultar.includes(grupoDaFileira(f.nome)))
    .map((f, i) => ({f, i, l: lugar(f.nome)}))
    .sort((a, b) => a.l - b.l || a.i - b.i)
    .map((x) => x.f);
}
