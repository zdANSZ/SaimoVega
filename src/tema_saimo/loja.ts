/**
 * Temas `.saimo` no Vega: o servidor da conta entrega o tema já resolvido para
 * este aparelho e os arquivos por endereço; aqui fica o escolhido.
 */
import {armazem} from '../core/armazem';
import {CONTA_API} from '../core/conta';
import {Foco, pintar} from './folha';

const CHAVE = 'saimo_tema';

export interface Efeito {
  efeito?: string;
  quantidade?: number;
  velocidade?: number;
  tamanho?: number | number[];
  cor?: string;
  cores?: string[];
  imagem?: string;
  /** Os campos do passante. */
  extra?: {texto?: string; intervalo?: number[]; altura?: number[]; direcao?: string};
  gatilho?: string;
  duracao?: number;
}

export interface TemaAparelho {
  id: string;
  sha: string;
  /** Arquivo + motor do servidor: mudou na galeria, há versão nova. */
  marca?: string;
  tema: {
    cores?: Record<string, string>;
    foco?: Foco;
    fundo?: {cor?: string; imagem?: string; escurecer?: number};
    layout?: {menu?: {ocultar?: string[]; ordem?: string[]}};
    icones?: {estilo?: string; mapa?: Record<string, string | {arquivo?: string; material?: string}>};
    textos?: Record<string, string>;
    efeitosFundo?: Efeito[];
    efeitosBotao?: Efeito[];
    acumulo?: {cor?: string; alturaMax?: number; em?: string[]};
  };
}

let atual: TemaAparelho | null = null;
let geracao = 0;
const ouvintes = new Set<() => void>();

function usar(novo: TemaAparelho | null) {
  atual = novo;
  geracao += 1;
  pintar(novo?.tema.cores, novo?.tema.foco);
  ouvintes.forEach((f) => f());
}

export const Temas = {
  get atual() {
    return atual;
  },
  get geracao() {
    return geracao;
  },
  aoMudar(f: () => void): () => void {
    ouvintes.add(f);
    return () => {
      ouvintes.delete(f);
    };
  },
  /** Na partida: o guardado vale sem rede (só as imagens dependem do cache). */
  async carregar() {
    try {
      const g = JSON.parse((await armazem.ler(CHAVE)) || 'null');
      if (g?.id) usar(g);
    } catch {
      // guardado estragado: fica o padrão
    }
  },
  async galeria(): Promise<{id: string; nome: string; autor: string; sha256?: string; marca?: string}[]> {
    const r = await fetch(`${CONTA_API}/v1/temas`);
    if (!r.ok) throw new Error('galeria');
    return (await r.json()).temas ?? [];
  },
  /**
   * O tema em uso se atualiza sozinho: confere ao abrir e a cada 15 minutos.
   * Sem rede ou fora da galeria: fica o que está.
   */
  vigiar(): () => void {
    const conferir = () => void Temas.conferir().catch(() => undefined);
    conferir();
    const t = setInterval(conferir, 15 * 60 * 1000);
    return () => clearInterval(t);
  },
  async conferir() {
    const meu = atual;
    if (!meu) return;
    const t = (await Temas.galeria()).find((x) => x.id === meu.id);
    const novo = t?.marca ?? t?.sha256;
    // Trocou de tema enquanto perguntava: a escolha da pessoa vale.
    if (novo && novo !== (meu.marca ?? meu.sha) && atual === meu) await Temas.aplicar(meu.id, () => atual === meu);
  },
  async aplicar(id: string, aindaVale: () => boolean = () => true) {
    const r = await fetch(`${CONTA_API}/v1/temas/${encodeURIComponent(id)}/aparelho?app=vega`);
    if (!r.ok) throw new Error('tema');
    const j = await r.json();
    if (!aindaVale()) return;
    const novo: TemaAparelho = {id: j.id, sha: j.sha, marca: j.marca, tema: j.tema};
    await armazem.gravar(CHAVE, JSON.stringify(novo));
    usar(novo);
  },
  async remover() {
    await armazem.gravar(CHAVE, 'null');
    usar(null);
  },
};

/** Endereço de um arquivo do tema em uso. */
export function arquivo(caminho?: string): string | undefined {
  if (!atual || !caminho) return undefined;
  return `${CONTA_API}/v1/temas/${atual.id}/f?v=${String(atual.sha).slice(0, 10)}&p=${encodeURIComponent(caminho)}`;
}

/** O ícone próprio do tema para uma aba do menu. */
export function iconeDoTema(chave: string): string | undefined {
  const v = atual?.tema.icones?.mapa?.[chave];
  const caminho = typeof v === 'string' ? (v.startsWith('icones/') ? v : undefined) : v?.arquivo;
  return arquivo(caminho);
}

export const textoDoTema = (chave: string, padrao: string): string => atual?.tema.textos?.[chave] ?? padrao;
