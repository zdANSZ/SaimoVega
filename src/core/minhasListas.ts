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

export interface MinhaLista {
  id: string;
  nome: string;
  link: string;
  atualizadaEm: number;
  ativa: boolean;
  total: number;
}

export interface Fonte {
  url: string;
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

/** Filme ou episódio de série (vai para o On Demand, não para o Ao vivo). */
export const ehVod = (url: string) => /\/(movie|series)\//i.test(url) || /\.(mp4|mkv|avi)(\?|$)/i.test(url);

let cache: MinhaLista[] | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

async function baixar(link: string): Promise<CanalLido[]> {
  if (!/^https?:\/\//i.test(link)) throw new Error('O link precisa começar com http:// ou https://');
  const conta = deLink(link);
  if (conta) {
    try {
      return (await canaisXtream(conta, (u) => buscarTexto(u), lerM3u)).filter((c) => !ehVod(c.fontes[0]?.url || ''));
    } catch (e) {
      throw e instanceof ErroXtream ? new Error(e.message) : e;
    }
  }
  const texto = await buscarTexto(link);
  const limpo = texto.replace(/^\uFEFF+/, '').trimStart();
  if (!limpo.toUpperCase().startsWith('#EXTM3U') && !/#EXTINF/i.test(limpo)) throw new Error('Isso não parece uma lista .m3u');
  const canais = lerM3u(texto).filter((c) => !ehVod(c.fontes[0]?.url || ''));
  if (!canais.length) throw new Error('Essa lista não tem canais');
  return canais;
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
    const canais = await baixar(link.trim());
    await Arquivos.gravar(arquivo(id), JSON.stringify(canais));
    await this.salvar([
      ...atuais,
      {id, nome: nome.trim() || `Lista ${atuais.length + 1}`, link: link.trim(), atualizadaEm: Date.now(), ativa: true, total: canais.length},
    ]);
  },

  async atualizar(id: string) {
    const l = (await this.listas()).find((x) => x.id === id);
    if (!l) return;
    const canais = await baixar(l.link);
    await Arquivos.gravar(arquivo(id), JSON.stringify(canais));
    await this.salvar((await this.listas()).map((x) => (x.id === id ? {...x, atualizadaEm: Date.now(), total: canais.length} : x)));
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
    const canais = await baixar(novoLink);
    await Arquivos.gravar(arquivo(id), JSON.stringify(canais));
    await this.salvar(
      (await this.listas()).map((x) =>
        x.id === id ? {...x, nome: novoNome, link: novoLink, atualizadaEm: Date.now(), total: canais.length} : x,
      ),
    );
  },

  async alternar(id: string) {
    await this.salvar((await this.listas()).map((x) => (x.id === id ? {...x, ativa: !x.ativa} : x)));
  },

  async remover(id: string) {
    await Arquivos.apagar(arquivo(id));
    await this.salvar((await this.listas()).filter((x) => x.id !== id));
  },

  /** Atualiza em silêncio as listas com mais de 12 h e devolve os canais ativos (sem os adultos). */
  async canais(): Promise<Canal[]> {
    const saida: Canal[] = [];
    for (const l of await this.listas()) {
      if (!l.ativa) continue;
      if (Date.now() - l.atualizadaEm > DOZE_HORAS) {
        try {
          await this.atualizar(l.id);
        } catch {
          // fica a guardada
        }
      }
      let lidos: CanalLido[] = [];
      try {
        lidos = JSON.parse((await Arquivos.ler(arquivo(l.id))) || '[]');
      } catch {
        lidos = [];
      }
      for (const c of lidos) {
        if (ehRestrito(c)) continue;
        saida.push({
          id: `minha-${l.id}-${chaveDoNome(c.nome)}`,
          nome: c.nome,
          logo: c.logo || '',
          grupo: c.grupo || l.nome,
          fontes: c.fontes.map((f) => ({
            url: f.url,
            qualidade: f.qualidade || undefined,
            referer: f.referer || undefined,
            userAgent: f.ua || undefined,
          })),
        });
      }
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
  const n = l.total === 1 ? '1 canal' : `${l.total.toLocaleString('pt-BR')} canais`;
  const min = Math.floor((Date.now() - l.atualizadaEm) / 60000);
  const quando =
    min < 1 ? 'atualizada agora' : min < 60 ? `atualizada há ${min} min` : min < 1440 ? `atualizada há ${Math.floor(min / 60)} h` : `atualizada há ${Math.floor(min / 1440)} d`;
  return `${n} · ${quando}` + (l.ativa ? '' : ' · desativada');
}
