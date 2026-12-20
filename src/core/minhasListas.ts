/**
 * Minhas listas: listas M3U ou com usuário e senha (Xtream) da própria pessoa,
 * guardadas só no aparelho. Mesma lógica do TV Box e das TVs Samsung/LG
 * (Saimo-TV/tv-native/src/core/MinhasListas.ts): o leitor é o mesmo do site.
 */
import {chaveDoNome, ehRestrito, lerM3u} from '../compartilhado/leitorM3u';
import type {CanalLido} from '../compartilhado/leitorM3u';
import {canaisXtream, deLink, ErroXtream} from '../compartilhado/xtream';
import {armazem} from './armazem';
import {Arquivos} from './arquivos';
import {buscarTexto} from './rede';
import {ListaVod, tipoVod} from './listaVod';
import {emLotes, folga, objetosEmLotes} from './lotes';

export interface MinhaLista {
  id: string;
  nome: string;
  link: string;
  atualizadaEm: number;
  ativa: boolean;
  total: number;
  filmes?: number;
  series?: number;
}

export interface Fonte {
  url: string;
  /** Nome da fonte (a praça de um canal regional agrupado). */
  nome?: string;
  qualidade?: string;
  referer?: string;
  userAgent?: string;
}

export interface Canal {
  id: string;
  nome: string;
  logo: string;
  grupo: string;
  fontes: Fonte[];
}

const CHAVE = 'saimo_minhas_listas';
const DOZE_HORAS = 12 * 3600 * 1000;
const arquivo = (id: string) => `lista-${id}.json`;

let cache: MinhaLista[] | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
let atualizando = false;

/** O mesmo leitor do site, por pedaços de 1.500 entradas: a lista inteira de uma vez trava o Vega. */
export async function lerM3uEmLotes(texto: string): Promise<CanalLido[]> {
  const partes = texto.split(/^(?=[ \t]*#EXTINF)/im);
  if (partes.length <= 1500) return lerM3u(texto);
  const indice = new Map<string, CanalLido>();
  for (let i = 0; i < partes.length; i += 1500) {
    for (const c of lerM3u(partes.slice(i, i + 1500).join(''))) {
      const k = chaveDoNome(c.nome);
      const ja = indice.get(k);
      if (!ja) indice.set(k, c);
      else for (const f of c.fontes) if (!ja.fontes.some((x) => x.url === f.url)) ja.fontes.push(f);
    }
    await folga();
  }
  return [...indice.values()].slice(0, 20000);
}

interface Baixada {
  canais: CanalLido[];
  filmes: number;
  series: number;
}

/**
 * Baixa a lista: os canais ao vivo voltam daqui; filmes e séries vão para o
 * On Demand (ListaVod), pela API da conta ou separados do .m3u.
 */
async function baixar(id: string, link: string): Promise<Baixada> {
  if (!/^https?:\/\//i.test(link)) throw new Error('O link precisa começar com http:// ou https://');
  const conta = deLink(link);
  if (conta) {
    let lidos: CanalLido[] = [];
    try {
      lidos = await canaisXtream(conta, (u) => buscarTexto(u), lerM3u);
    } catch (e) {
      // Conta só com filmes e séries ainda serve.
      const vod = await ListaVod.baixarConta(id, link);
      if (vod && (vod.filmes || vod.series)) return {canais: [], ...vod};
      throw e instanceof ErroXtream ? new Error(e.message) : e;
    }
    const separada = await ListaVod.separarDoM3u(id, lidos);
    const vod = await ListaVod.baixarConta(id, link);
    return {canais: separada.canais, filmes: vod?.filmes ?? separada.filmes, series: vod?.series ?? separada.series};
  }
  const texto = await buscarTexto(link);
  const limpo = texto.replace(/^\uFEFF+/, '').trimStart();
  if (!limpo.toUpperCase().startsWith('#EXTM3U') && !/#EXTINF/i.test(limpo)) throw new Error('Isso não parece uma lista .m3u');
  const r = await ListaVod.separarDoM3u(id, await lerM3uEmLotes(texto));
  if (!r.canais.length && !r.filmes && !r.series) throw new Error('Essa lista não tem canais, filmes nem séries');
  return r;
}

export const MinhasListas = {
  async listas(): Promise<MinhaLista[]> {
    if (cache) return cache;
    try {
      const l = JSON.parse((await armazem.ler(CHAVE)) || '[]');
      cache = Array.isArray(l) ? l : [];
    } catch {
      cache = [];
    }
    return cache!;
  },

  async salvar(l: MinhaLista[]) {
    cache = l;
    await armazem.gravar(CHAVE, JSON.stringify(l));
    avisar();
  },

  async adicionar(link: string, nome: string) {
    const atuais = await this.listas();
    if (atuais.length >= 10) throw new Error('Já são 10 listas: remova uma antes');
    if (atuais.some((x) => x.link === link.trim())) throw new Error('Essa lista já está adicionada');
    const id = Date.now().toString(36);
    let b: Baixada;
    try {
      b = await baixar(id, link.trim());
    } catch (e) {
      await ListaVod.esquecer(id);
      throw e;
    }
    await Arquivos.gravar(arquivo(id), JSON.stringify(b.canais));
    await this.salvar([
      ...atuais,
      {
        id,
        nome: nome.trim() || `Lista ${atuais.length + 1}`,
        link: link.trim(),
        atualizadaEm: Date.now(),
        ativa: true,
        total: b.canais.length,
        filmes: b.filmes,
        series: b.series,
      },
    ]);
  },

  async atualizar(id: string) {
    const l = (await this.listas()).find((x) => x.id === id);
    if (!l) return;
    const b = await baixar(id, l.link);
    await Arquivos.gravar(arquivo(id), JSON.stringify(b.canais));
    await this.salvar(
      (await this.listas()).map((x) =>
        x.id === id ? {...x, atualizadaEm: Date.now(), total: b.canais.length, filmes: b.filmes, series: b.series} : x,
      ),
    );
  },

  /** Troca o nome e/ou o link. Link novo: baixa antes e só troca se abriu. */
  async editar(id: string, nome: string, link: string) {
    const todas = await this.listas();
    const l = todas.find((x) => x.id === id);
    if (!l) return;
    const novoNome = nome.trim() || l.nome;
    const novoLink = link.trim();
    if (!novoLink || novoLink === l.link) {
      await this.salvar(todas.map((x) => (x.id === id ? {...x, nome: novoNome} : x)));
      return;
    }
    if (todas.some((x) => x.id !== id && x.link === novoLink)) throw new Error('Essa lista já está adicionada');
    const b = await baixar(id, novoLink);
    await Arquivos.gravar(arquivo(id), JSON.stringify(b.canais));
    await this.salvar(
      (await this.listas()).map((x) =>
        x.id === id
          ? {...x, nome: novoNome, link: novoLink, atualizadaEm: Date.now(), total: b.canais.length, filmes: b.filmes, series: b.series}
          : x,
      ),
    );
  },

  async alternar(id: string) {
    await this.salvar((await this.listas()).map((x) => (x.id === id ? {...x, ativa: !x.ativa} : x)));
  },

  async remover(id: string) {
    await Arquivos.apagar(arquivo(id));
    await ListaVod.esquecer(id);
    await this.salvar((await this.listas()).filter((x) => x.id !== id));
  },

  /**
   * Os canais ativos guardados (sem os adultos), na hora. Lista com mais de 12 h
   * atualiza depois: antes, a tela do Ao vivo ficava vazia esperando.
   */
  async canais(): Promise<Canal[]> {
    const saida: Canal[] = [];
    const velhas: string[] = [];
    for (const l of await this.listas()) {
      if (!l.ativa) continue;
      if (Date.now() - l.atualizadaEm > DOZE_HORAS) velhas.push(l.id);
      const lidos: CanalLido[] = [];
      try {
        await objetosEmLotes((await Arquivos.ler(arquivo(l.id))) || '[]', (c) => lidos.push(c));
      } catch {
        // nada guardado
      }
      await emLotes(lidos, (c) => {
        if (ehRestrito(c) || tipoVod(c)) return;
        saida.push({
          id: `minha-${l.id}-${chaveDoNome(c.nome)}`,
          nome: String(c.nome ?? ''),
          logo: c.logo || '',
          grupo: c.grupo || l.nome,
          fontes: c.fontes.map((f) => ({
            url: f.url,
            qualidade: f.qualidade || undefined,
            referer: f.referer || undefined,
            userAgent: f.ua || undefined,
          })),
        });
      });
    }
    if (velhas.length && !atualizando) {
      atualizando = true;
      setTimeout(async () => {
        for (const id of velhas) await this.atualizar(id).catch(() => {});
        atualizando = false;
      }, 8000);
    }
    return saida;
  },

  aoMudar(f: () => void): () => void {
    ouvintes.add(f);
    return () => ouvintes.delete(f);
  },
};

/** "1.234 canais · atualizada há 3 h" (MinhasListasTela.detalheDe do TV Box). */
export function detalheDaLista(l: MinhaLista): string {
  const partes = [l.total === 1 ? '1 canal' : `${l.total.toLocaleString('pt-BR')} canais`];
  if (l.filmes) partes.push(l.filmes === 1 ? '1 filme' : `${l.filmes.toLocaleString('pt-BR')} filmes`);
  if (l.series) partes.push(l.series === 1 ? '1 série' : `${l.series.toLocaleString('pt-BR')} séries`);
  const n = partes.join(' · ');
  const min = Math.floor((Date.now() - l.atualizadaEm) / 60000);
  const quando =
    min < 1 ? 'atualizada agora' : min < 60 ? `atualizada há ${min} min` : min < 1440 ? `atualizada há ${Math.floor(min / 60)} h` : `atualizada há ${Math.floor(min / 1440)} d`;
  return `${n} · ${quando}` + (l.ativa ? '' : ' · desativada');
}

// O On Demand pergunta as listas por aqui (sem import circular no sentido contrário).
ListaVod.listas = () => MinhasListas.listas();
