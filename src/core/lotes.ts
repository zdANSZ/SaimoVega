/**
 * O watchdog do Vega fecha o app se a thread do JS ficar uns 10 s ocupada.
 * Todo laço no catálogo roda em lotes e solta a thread no meio. Tem que ser
 * setTimeout: await de promessa já resolvida não solta nada.
 */
const FATIA_MS = 12;

export const folga = () => new Promise<void>((ok) => setTimeout(() => ok(), 0));

export async function emLotes<T>(lista: ArrayLike<T>, fn: (item: T, i: number) => void): Promise<void> {
  let inicio = Date.now();
  for (let i = 0; i < lista.length; i++) {
    fn(lista[i], i);
    if ((i & 127) === 127 && Date.now() - inicio > FATIA_MS) {
      await folga();
      inicio = Date.now();
    }
  }
}

/**
 * JSON.parse de um array grande, um objeto de cada vez (a resposta de uma conta
 * Xtream tem vários MB e o parse inteiro trava o aparelho por segundos).
 */
export async function objetosEmLotes(json: string, fn: (o: any) => void): Promise<void> {
  if (!json.trimStart().startsWith('[')) return;
  const marca = /["{}[\]]/g;
  let fundo = 0;
  let ini = -1;
  let inicio = Date.now();
  for (let m = marca.exec(json); m; m = marca.exec(json)) {
    const c = m[0];
    if (c === '"') {
      // Pula o texto entre aspas: chaves lá dentro não contam.
      let f = m.index;
      for (;;) {
        f = json.indexOf('"', f + 1);
        if (f < 0) return;
        let barras = 0;
        while (json[f - 1 - barras] === '\\') barras++;
        if (barras % 2 === 0) break;
      }
      marca.lastIndex = f + 1;
    } else if (c === '{' || c === '[') {
      if (fundo === 1 && c === '{') ini = m.index;
      fundo++;
    } else {
      fundo--;
      if (fundo === 1 && c === '}' && ini >= 0) {
        try {
          fn(JSON.parse(json.slice(ini, m.index + 1)));
        } catch {
          // item estragado fica fora
        }
        ini = -1;
        if (Date.now() - inicio > FATIA_MS) {
          await folga();
          inicio = Date.now();
        }
      }
    }
  }
}
