/**
 * TEMPORÁRIO: mede o que ocupa a thread do JS até o watchdog fechar o app.
 * Para remover: apague este arquivo e desfaça os usos
 * de `medir`, `medirTrecho`, `marcar`, `semMedida`, `rotuloDaLista` e `iniciarMedicao`.
 *
 * O INICIO sai antes de a etapa rodar: se o app morrer no meio, a última linha
 * sem FIM é a culpada. Nunca registre endereço, chave, título, texto digitado
 * nem a mensagem de um erro.
 */
import {armazem} from './armazem';

/** false desliga tudo. */
export const MEDIR = true;

export type Dados = Record<string, number | string | boolean>;
export type Fim = (dados?: Dados) => void;

const PREFIXO = '[saimo-medida]';
const PREFIXO_ANTERIOR = '[saimo-medida-anterior]';
const POSICOES = 200;
const BATIMENTO_MS = 500;
const ATRASO_MS = 700;
/** O Vega descarta o que passa de 300 linhas por segundo: as anteriores saem aos poucos, depois da abertura. */
const ESPERA_ANTERIORES_MS = 5000;
const LINHAS_POR_VEZ = 20;

const abertura = Date.now();
const sessao = abertura.toString(36);
let n = 0;

let iniciada = false;
/** Linhas à espera da leitura das anteriores; null quando já pode gravar. */
let fila: string[] | null = [];
let posicao = 0;

const chaveDa = (i: number) => `saimo_medida_${i}`;

/** Sem await: a gravação sai para o lado nativo agora, antes da etapa começar. */
function gravar(linha: string) {
  const chave = chaveDa(posicao);
  posicao = (posicao + 1) % POSICOES;
  armazem.gravar(chave, linha).catch(() => {});
}

/** Escreve uma linha e devolve o número dela. Nunca lança erro. */
function registrar(tipo: 'INICIO' | 'FIM' | 'PONTO', etapa: string, dados?: Dados): number {
  const meu = ++n;
  try {
    let linha = `${PREFIXO} s=${sessao} n=${meu} t=${Date.now() - abertura} ${tipo} ${etapa}`;
    if (dados) for (const k of Object.keys(dados)) linha += ` ${k}=${dados[k]}`;
    console.warn(linha);
    if (!fila) gravar(linha);
    else {
      fila.push(linha);
      if (fila.length > POSICOES) fila.shift();
    }
  } catch {
    // a medição nunca atrapalha o app
  }
  return meu;
}

/** Um evento pontual. */
export function marcar(etapa: string, dados?: Dados): void {
  if (MEDIR) registrar('PONTO', etapa, dados);
}

/** Um fim que não registra nada. */
export const semMedida: Fim = () => {};

/** Registra o INICIO agora e devolve a função que registra o FIM (só a primeira chamada conta). */
export function medir(etapa: string, dados?: Dados): Fim {
  if (!MEDIR) return semMedida;
  const de = registrar('INICIO', etapa, dados);
  const inicio = Date.now();
  let aberta = true;
  return (doFim) => {
    if (!aberta) return;
    aberta = false;
    registrar('FIM', etapa, {de, ms: Date.now() - inicio, ...doFim});
  };
}

/** Mede um trecho síncrono; se ele lançar erro, registra ok=false e deixa o erro seguir. */
export function medirTrecho<T>(etapa: string, dados: Dados, trecho: () => T, resumo?: (r: T) => Dados): T {
  const fim = medir(etapa, dados);
  let r: T;
  try {
    r = trecho();
  } catch (e) {
    fim({ok: false});
    throw e;
  }
  fim({ok: true, ...resumo?.(r)});
  return r;
}

const FIXOS: Record<string, string> = {
  'catalogo.txt': 'catalogo',
  'busca.txt': 'busca',
  'fichas.txt': 'fichas',
  'marcas.txt': 'marcas',
  'indice.txt': 'indice',
  'radios.txt': 'radios',
};

/** Só um rótulo fixo: o caminho nunca vai para o registro. */
export function rotuloDaLista(caminho: string): string {
  const nome = String(caminho ?? '').split('?')[0];
  if (Object.prototype.hasOwnProperty.call(FIXOS, nome)) return FIXOS[nome];
  if (/^filmes-[^/]+\.txt$/.test(nome)) return 'filmes-letra';
  if (/^series-[^/]+\.txt$/.test(nome)) return 'series-letra';
  return 'outro';
}

function escreverAosPoucos(linhas: string[]) {
  try {
    for (const l of linhas.splice(0, LINHAS_POR_VEZ)) console.warn(l);
  } catch {
    // a medição nunca atrapalha o app
  }
  if (linhas.length) setTimeout(() => escreverAosPoucos(linhas), BATIMENTO_MS);
}

/** Lê o que as aberturas anteriores deixaram, agenda a reimpressão e então libera a gravação. */
async function reimprimir(): Promise<void> {
  try {
    const lidas = await Promise.all(Array.from({length: POSICOES}, (_, i) => armazem.ler(chaveDa(i))));
    const anteriores: {linha: string; s: number; n: number; i: number}[] = [];
    lidas.forEach((linha, i) => {
      const p = typeof linha === 'string' ? /^\[saimo-medida\] s=([0-9a-z]+) n=(\d+) /.exec(linha) : null;
      if (p) anteriores.push({linha: linha as string, s: parseInt(p[1], 36), n: Number(p[2]), i});
    });
    anteriores.sort((a, b) => a.s - b.s || a.n - b.n);
    // Continua o anel depois da última: as mais antigas são as primeiras a sumir.
    if (anteriores.length) posicao = (anteriores[anteriores.length - 1].i + 1) % POSICOES;
    const linhas = anteriores.map((a) => PREFIXO_ANTERIOR + a.linha.slice(PREFIXO.length));
    if (linhas.length) setTimeout(() => escreverAosPoucos(linhas), ESPERA_ANTERIORES_MS);
  } catch {
    // sem as anteriores: as novas ainda são guardadas
  }
  const espera = fila ?? [];
  fila = null;
  try {
    espera.forEach(gravar);
  } catch {
    // o console já tem as linhas
  }
}

/** Avisa quando a thread ficou presa: o relógio de 500 ms atrasou. */
function baterRelogio() {
  let ultimo = Date.now();
  let maior = 0;
  setInterval(() => {
    const agora = Date.now();
    const atraso = agora - ultimo - BATIMENTO_MS;
    ultimo = agora;
    if (atraso <= ATRASO_MS) return;
    maior = Math.max(maior, atraso);
    marcar('thread-parada', {ms: atraso, maior});
  }, BATIMENTO_MS);
}

/** Uma vez, na abertura do app. */
export function iniciarMedicao(versao: string): void {
  if (!MEDIR || iniciada) return;
  iniciada = true;
  try {
    marcar('abertura', {versao});
    baterRelogio();
    reimprimir().catch(() => {});
  } catch {
    // a medição nunca atrapalha o app
  }
}
