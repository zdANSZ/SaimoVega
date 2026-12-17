/**
 * Rádios do endereço de canais do Saimo (radios.txt: "nome|endereço|logo"),
 * como nas TVs Samsung/LG, mais os canais de rádio das listas da pessoa
 * (grupo com "rádio"/"radio"). Guardado por 30 min.
 */
import {Enderecos} from './enderecos';
import {MinhasListas} from './minhasListas';
import {buscarTexto} from './rede';

export interface Radio {
  nome: string;
  url: string;
  logo: string;
  /** Estilo e estado (sigla) da lista: nome|endereço|logo|estilo|uf. */
  estilo?: string;
  uf?: string;
}

let memoria: {em: number; base: string; radios: Radio[]} | null = null;

export async function radios(): Promise<Radio[]> {
  await Enderecos.carregar();
  const base = Enderecos.canais;
  let doSaimo: Radio[] = [];
  if (base) {
    if (memoria && memoria.base === base && Date.now() - memoria.em < 30 * 60 * 1000) doSaimo = memoria.radios;
    else {
      try {
        for (const linha of (await buscarTexto(`${base}radios.txt?t=${Date.now()}`)).split('\n')) {
          if (!linha.trim() || linha.startsWith('#')) continue;
          const p = linha.split('|');
          if (p.length >= 2 && /^https?:\/\//.test(p[1].trim())) doSaimo.push({nome: p[0].trim(), url: p[1].trim(), logo: (p[2] || '').trim(), estilo: (p[3] || '').trim() || undefined, uf: (p[4] || '').trim() || undefined});
        }
        memoria = {em: Date.now(), base, radios: doSaimo};
      } catch {
        doSaimo = memoria?.radios ?? [];
      }
    }
  }
  const dasListas = (await MinhasListas.canais())
    .filter((c) => /r[aá]dio/i.test(c.grupo) && c.fontes[0]?.url)
    .map((c) => ({nome: c.nome, url: c.fontes[0].url, logo: c.logo}));
  return [...doSaimo, ...dasListas];
}
