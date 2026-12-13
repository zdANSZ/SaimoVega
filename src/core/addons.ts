/**
 * Addons Stremio no Fire TV (Vega): os mesmos registros (AddonRecord) do site
 * e das TVs, guardados no armazém. Instalar pela URL do manifest, ligar,
 * desligar e remover. Os de canais vão para o Ao vivo (compartilhado/
 * addonCanais.ts); os de filmes e séries dão fileiras e fontes no On Demand.
 */
import {
  addonSupportsResource,
  buildAddonEndpointUrl,
  normalizeAddonUrl,
  parseStremioManifest,
  type AddonRecord,
  type StremioMetaPreview,
  type StremioStream,
} from '../compartilhado/addonProtocol';
import {armazem} from './armazem';

const CHAVE = 'saimo_addons_v1';
let cache: AddonRecord[] | null = null;
const ouvintes = new Set<() => void>();

async function buscarJson(url: string, ms = 12000): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, {signal: ctrl.signal});
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export const Addons = {
  async todos(): Promise<AddonRecord[]> {
    if (cache) return cache;
    try {
      const v = JSON.parse((await armazem.ler(CHAVE)) || '[]');
      cache = Array.isArray(v) ? v : [];
    } catch {
      cache = [];
    }
    return cache!;
  },

  async ativos(): Promise<AddonRecord[]> {
    return (await this.todos()).filter((a) => a.enabled).sort((a, b) => a.order - b.order);
  },

  async salvar(l: AddonRecord[]) {
    cache = l;
    await armazem.gravar(CHAVE, JSON.stringify(l));
    ouvintes.forEach((f) => f());
  },

  async instalar(url: string): Promise<AddonRecord> {
    const norm = normalizeAddonUrl(url);
    if (!norm.ok || !norm.baseUrl || !norm.manifestUrl) throw new Error(norm.error || 'Endereço de addon inválido');
    const dado = await buscarJson(norm.manifestUrl);
    if (!dado) throw new Error('Não consegui abrir o manifest.json desse addon');
    const p = parseStremioManifest(dado);
    if (!p.ok || !p.manifest) throw new Error(p.error || 'Esse endereço não é de um addon Stremio');
    if (p.manifest.behaviorHints?.configurationRequired) throw new Error('Esse addon precisa ser configurado no site dele antes');
    const atuais = (await this.todos()).slice();
    const i = atuais.findIndex((a) => a.manifestUrl === norm.manifestUrl);
    const rec: AddonRecord = {
      id: i >= 0 ? atuais[i].id : `${p.manifest.id}_${Date.now().toString(36)}_${Math.floor(Math.random() * 1000)}`,
      baseUrl: norm.baseUrl,
      manifestUrl: norm.manifestUrl,
      queryString: norm.queryString || '',
      manifest: p.manifest,
      enabled: i >= 0 ? atuais[i].enabled : true,
      addedAt: i >= 0 ? atuais[i].addedAt : Date.now(),
      order: i >= 0 ? atuais[i].order : atuais.length,
    };
    if (i >= 0) atuais[i] = rec;
    else atuais.push(rec);
    await this.salvar(atuais);
    return rec;
  },

  async alternar(id: string) {
    await this.salvar((await this.todos()).map((a) => (a.id === id ? {...a, enabled: !a.enabled} : a)));
  },

  async remover(id: string) {
    await this.salvar((await this.todos()).filter((a) => a.id !== id));
  },

  /** Pacote de sincronia (mesmo formato do site): addons de link. */
  async exportar(): Promise<{manifestUrl: string; enabled: boolean; addedAt: number}[]> {
    return (await this.todos()).map((a) => ({manifestUrl: a.manifestUrl, enabled: a.enabled, addedAt: a.addedAt}));
  },

  aoMudar(f: () => void): () => void {
    ouvintes.add(f);
    return () => ouvintes.delete(f);
  },
};

/** Fileiras dos catálogos de filmes e séries dos addons ligados (até 8 catálogos, 60 itens cada). */
export async function catalogosDeAddons(): Promise<{nome: string; addon: AddonRecord; tipo: string; metas: StremioMetaPreview[]}[]> {
  const pedidos: {nome: string; addon: AddonRecord; tipo: string; id: string}[] = [];
  for (const a of await Addons.ativos()) {
    if (!addonSupportsResource(a, 'catalog')) continue;
    for (const c of a.manifest.catalogs || []) {
      if (!['movie', 'series'].includes(String(c.type).toLowerCase())) continue;
      if ((c.extra || []).some((e) => e && e.isRequired)) continue;
      pedidos.push({nome: `${c.name || c.id} · ${a.manifest.name}`, addon: a, tipo: c.type, id: c.id});
      if (pedidos.length >= 8) break;
    }
    if (pedidos.length >= 8) break;
  }
  const res = await Promise.all(
    pedidos.map(async (p) => {
      const d = await buscarJson(buildAddonEndpointUrl(p.addon, `catalog/${encodeURIComponent(p.tipo)}/${encodeURIComponent(p.id)}.json`));
      const metas: StremioMetaPreview[] = d && Array.isArray(d.metas) ? d.metas.filter((m: any) => m && m.id && m.name).slice(0, 60) : [];
      return {nome: p.nome, addon: p.addon, tipo: p.tipo, metas};
    }),
  );
  return res.filter((r) => r.metas.length);
}

/** Meta de série de um addon (episódios em `videos`). */
export async function metaDoAddon(addon: AddonRecord, tipo: string, id: string): Promise<any> {
  const d = await buscarJson(buildAddonEndpointUrl(addon, `meta/${encodeURIComponent(tipo)}/${encodeURIComponent(id)}.json`));
  return d?.meta ?? null;
}

/**
 * Fontes de um filme/episódio pedidas a todos os addons ligados que têm
 * stream para o id (tt… do IMDb ou o id do próprio addon). Só link direto
 * toca no Vega (torrent e link externo ficam fora).
 */
export async function fontesDosAddons(tipo: 'movie' | 'series', id: string): Promise<{url: string; rotulo: string}[]> {
  const ativos = (await Addons.ativos()).filter((a) => addonSupportsResource(a, 'stream', tipo));
  const listas = await Promise.all(
    ativos.map(async (a) => {
      const d = await buscarJson(buildAddonEndpointUrl(a, `stream/${encodeURIComponent(tipo)}/${encodeURIComponent(id)}.json`), 15000);
      const ss: StremioStream[] = d && Array.isArray(d.streams) ? d.streams : [];
      return ss
        .filter((s) => typeof s.url === 'string' && /^https?:\/\//i.test(s.url))
        .map((s) => ({url: s.url as string, rotulo: `${a.manifest.name} · ${String(s.name || s.title || '').split('\n')[0]}`}));
    }),
  );
  return listas.flat();
}
