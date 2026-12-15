/**
 * Última fonte assistida em cada canal, por perfil: voltar ao canal abre nela.
 * Guarda o endereço, não o número — as fontes mudam de ordem e saem da lista.
 */
import {armazem} from './armazem';
import {Perfis} from './perfis';

const CHAVE = 'saimo_fonte_canal';
let mapa: Record<string, string> = {};
let chaveDoMapa = '';

interface ComFontes {
  nome: string;
  fontes: {url: string}[];
}

export const FonteDoCanal = {
  /** Lê o mapa do perfil ativo; chamar antes de `indice`. */
  async carregar(): Promise<void> {
    const chave = CHAVE + Perfis.sufixo();
    try {
      mapa = JSON.parse((await armazem.ler(chave)) || '{}') || {};
    } catch {
      mapa = {};
    }
    chaveDoMapa = chave;
  },
  indice(canal: ComFontes | undefined): number {
    const url = canal ? mapa[canal.nome] : undefined;
    return url ? Math.max(0, canal!.fontes.findIndex((f) => f.url === url)) : 0;
  },
  /** Chamado quando a fonte toca de fato. */
  guardar(canal: ComFontes, indice: number): void {
    const url = canal.fontes[indice]?.url;
    if (!url || !chaveDoMapa || mapa[canal.nome] === url) return;
    mapa[canal.nome] = url;
    armazem.gravar(chaveDoMapa, JSON.stringify(mapa));
  },
};
