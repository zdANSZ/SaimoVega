/**
 * Filmes e séries dos catálogos dos addons Stremio no On Demand: os títulos
 * vêm do /catalog, os episódios do /meta e as fontes do /stream de todos os
 * addons ligados (só link direto toca no Vega).
 */
import {Addons, catalogosDeAddons, fontesDosAddons, metaDoAddon} from './addons';
import type {Temporada, Titulo} from './listaVod';

const https = (s: unknown) => (typeof s === 'string' && /^https?:\/\//i.test(s) ? s : '');

/** Fileiras dos catálogos (nome e títulos). */
export async function fileirasDeAddons(): Promise<{nome: string; itens: Titulo[]}[]> {
  const cats = await catalogosDeAddons().catch(() => []);
  return cats.map((c) => ({
    nome: c.nome,
    itens: c.metas.map((m) => ({
      id: `addon_${c.addon.id}_${m.id}`,
      titulo: String(m.name).split('\n')[0].trim(),
      serie: String(c.tipo).toLowerCase() === 'series',
      capa: https(m.poster),
      fundo: https(m.background) || undefined,
      grupo: c.nome,
      ano: m.releaseInfo ? String(m.releaseInfo).slice(0, 4) : m.year ? String(m.year) : undefined,
      nota: m.imdbRating ? parseFloat(String(m.imdbRating)) || undefined : undefined,
      sinopse: m.description || undefined,
      generos: Array.isArray(m.genres) ? m.genres : undefined,
      fontes: [],
      addon: {id: c.addon.id, tipo: c.tipo, metaId: m.id},
    })),
  }));
}

/** Fontes de um filme de addon (pedidas a todos os addons ligados). */
export async function fontesDoFilmeDeAddon(t: Titulo): Promise<string[]> {
  if (t.fontes.length || !t.addon) return t.fontes;
  t.fontes = (await fontesDosAddons('movie', t.addon.metaId)).map((f) => f.url);
  return t.fontes;
}

/** Fontes de um episódio de addon. */
export async function fontesDoEpisodioDeAddon(idVideo: string): Promise<string[]> {
  return (await fontesDosAddons('series', idVideo)).map((f) => f.url);
}

/** Temporadas e episódios pelo /meta do addon do catálogo. */
export async function episodiosDoAddon(t: Titulo): Promise<Temporada[]> {
  if (!t.addon) return [];
  const a = (await Addons.ativos()).find((x) => x.id === t.addon!.id);
  if (!a) return [];
  const meta = await metaDoAddon(a, t.addon.tipo, t.addon.metaId).catch(() => null);
  if (!meta) return [];
  if (!t.sinopse && meta.description) t.sinopse = String(meta.description);
  if (!t.fundo && https(meta.background)) t.fundo = meta.background;
  const porTemp = new Map<number, Temporada>();
  for (const v of Array.isArray(meta.videos) ? meta.videos : []) {
    const s = Number(v?.season);
    const e = Number(v?.episode ?? v?.number);
    if (!v?.id || !(s > 0) || !(e > 0)) continue;
    if (!porTemp.has(s)) porTemp.set(s, {numero: s, episodios: []});
    porTemp.get(s)!.episodios.push({
      numero: e,
      titulo: String(v.title || v.name || `Episódio ${e}`),
      fontes: [],
      imagem: https(v.thumbnail) || undefined,
      sinopse: v.overview || v.description || undefined,
      idAddon: String(v.id),
    });
  }
  return [...porTemp.values()].sort((a2, b) => a2.numero - b.numero).map((x) => ({...x, episodios: x.episodios.sort((a2, b) => a2.numero - b.numero)}));
}
