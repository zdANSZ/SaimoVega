/**
 * Conta Saimo no Fire TV (Vega): entrar pelo QR do celular e sincronizar com
 * os outros aparelhos. Mesmo pacote `{t:"dados"}` e mesma API do site, das
 * TVs e do TV Box (Saimo-TV/src/conta/conta.ts): onde parou, endereços das
 * listas do Saimo e Minhas listas (só as de link). Sem perfis nem favoritos
 * ainda: vai e vem pelo perfil principal.
 */
import {aplicarPersonalizado, pacotePersonalizado} from './personalizado';
import {aplicarUso, pacoteDeUso} from './uso';
import {armazem} from './armazem';
import {Enderecos, normalizar} from './enderecos';
import {MinhasListas} from './minhasListas';
import {Progresso} from './progresso';
import {Addons} from './addons';
import {Favoritos} from './favoritos';
import {Perfis, PRINCIPAL} from './perfis';
import {medir} from './medicao';
import {applyDadosSyncMerge, buildDadosSyncExport} from '../compartilhado/addonProtocol';

export const CONTA_API = 'https://conta.saimo-tv.com.br';
const CHAVE = 'saimo-conta-v1';
const CHAVE_LINKS_EM = 'saimo_links_em';
const PERIODICO = 15 * 60 * 1000;
const INTERVALO_MINIMO = 5 * 60 * 1000;

type Obj = Record<string, any>;

export interface EstadoConta {
  token: string | null;
  email: string | null;
  sincronizadaEm: number;
  erro: string | null;
  sincronizando: boolean;
}

let estado: EstadoConta = {token: null, email: null, sincronizadaEm: 0, erro: null, sincronizando: false};
const ouvintes = new Set<(e: EstadoConta) => void>();
let carregada = false;

export const estadoConta = () => estado;
export function aoMudarConta(f: (e: EstadoConta) => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

function mudar(p: Partial<EstadoConta>) {
  estado = {...estado, ...p};
  ouvintes.forEach((f) => f(estado));
}

async function gravarSessao() {
  if (!estado.token) await armazem.apagar(CHAVE);
  else await armazem.gravar(CHAVE, JSON.stringify({token: estado.token, email: estado.email, sincronizadaEm: estado.sincronizadaEm}));
}

export async function carregarConta(): Promise<void> {
  if (carregada) return;
  carregada = true;
  try {
    const v = JSON.parse((await armazem.ler(CHAVE)) || 'null');
    if (v && v.token) mudar({token: String(v.token), email: v.email ?? null, sincronizadaEm: Number(v.sincronizadaEm) || 0});
  } catch {
    // sem sessão
  }
}

export class ErroConta extends Error {}

async function api(metodo: string, rota: string, corpo?: unknown, token: string | null = estado.token): Promise<any> {
  let r: Awaited<ReturnType<typeof fetch>>;
  try {
    r = await fetch(CONTA_API + rota, {
      method: metodo,
      headers: token ? {'content-type': 'application/json', authorization: `Bearer ${token}`} : {'content-type': 'text/plain;charset=UTF-8'},
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new ErroConta('Sem conexão com a conta Saimo agora');
  }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && token) {
    mudar({token: null, email: null, sincronizadaEm: 0});
    await gravarSessao();
  }
  if (!r.ok) throw new ErroConta(j?.mensagem || 'Não deu certo: tente de novo');
  return j;
}

/* ───────────── entrar pelo celular ───────────── */

export interface PedidoTv {
  aparelhoCodigo: string;
  codigo: string;
  url: string;
  expiraEm: number;
  intervaloMs: number;
}

export async function pedirCodigoDaTv(): Promise<PedidoTv> {
  const j = await api('POST', '/v1/tv/pedir', {aparelho: 'Saimo no Fire TV'}, null);
  return {
    aparelhoCodigo: String(j.aparelhoCodigo),
    codigo: String(j.codigo),
    url: String(j.url),
    expiraEm: Number(j.expiraEm) || Date.now() + 600_000,
    intervaloMs: (Number(j.intervalo) || 5) * 1000,
  };
}

/** `true` quando o celular aprovou (já entra); `false` se ainda espera; `null` se o código venceu. */
export async function conferirAprovacao(p: PedidoTv): Promise<boolean | null> {
  const j = await api('POST', '/v1/tv/estado', {aparelhoCodigo: p.aparelhoCodigo}, null);
  if (j.estado === 'aprovado' && j.token) {
    mudar({token: String(j.token), email: j.conta?.email ?? null, sincronizadaEm: 0, erro: null});
    await gravarSessao();
    setTimeout(() => void sincronizar(true), 500);
    return true;
  }
  return j.estado === 'vencido' ? null : false;
}

export async function sairDaConta(): Promise<void> {
  try {
    await api('POST', '/v1/sair', {});
  } catch {
    // sai daqui mesmo assim
  }
  mudar({token: null, email: null, sincronizadaEm: 0, erro: null});
  await gravarSessao();
}

/* ───────────── o pacote ───────────── */

const semAcento = (s: string) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const letraDe = (t: string) => {
  const l = semAcento(t).charAt(0).toUpperCase();
  return /[A-Z]/.test(l) ? l : '#';
};

async function linksEm(): Promise<number> {
  return Number(await armazem.ler(CHAVE_LINKS_EM)) || 0;
}

/** O pacote `{t:"dados"}` desta TV (também vai ao celular pelo Saimo Connect). */
export async function pacoteDaTv(): Promise<Obj> {
  return montarPacote();
}

/** Junta um pacote `{t:"dados"}` (da conta ou do celular pelo Connect) ao que esta TV tem. */
export async function aplicarDados(p: Obj): Promise<void> {
  const fim = medir('connect-aplicar');
  return aplicarPacote(p).finally(() => fim());
}

/** Onde parou e favoritos de um perfil, no formato do pacote. */
async function dadosDoPerfil(id: string): Promise<{progresso: Obj[]; favTitulos: Obj[]; favCanais: string[]}> {
  const progresso = (await Progresso.todas(id))
    .filter((m) => m.dur > 0 && m.pos > 0)
    .map((m) => ({
      tipo: m.serie ? 's' : 'f',
      titulo: m.titulo,
      ano: '',
      letra: letraDe(m.titulo),
      temporada: m.serie ? m.temporada ?? 0 : 0,
      episodio: m.serie ? m.episodio ?? 0 : 0,
      pos: Math.round(m.pos * 1000),
      dur: Math.round(m.dur * 1000),
      em: m.em,
    }))
    .filter((x) => !(x.tipo === 's' && !(x.temporada > 0 && x.episodio > 0)));
  const fav = await Favoritos.doPerfil(id);
  return {
    progresso,
    favTitulos: fav.titulos.map((f) => ({tipo: f.serie ? 's' : 'f', titulo: f.titulo, ano: f.ano || '', em: f.em})),
    favCanais: fav.canais.map((c) => c.nome),
  };
}

async function montarPacote(): Promise<Obj> {
  await Perfis.carregar();
  // Os campos de sempre levam o perfil principal (apps antigos); `perfis` leva todos.
  const perfis = [];
  for (const pf of Perfis.lista()) perfis.push({id: pf.id, nome: pf.nome, avatar: pf.avatar, em: pf.em, ...(await dadosDoPerfil(pf.id))});
  const principal = perfis.find((x) => x.id === PRINCIPAL)!;
  await Enderecos.carregar();
  const listas = {
    canais: Enderecos.canais,
    filmes: Enderecos.filmes,
    em: await linksEm(),
    minhas: (await MinhasListas.listas()).filter((l) => !!l.link).map((l) => ({nome: l.nome, link: l.link})),
  };
  const extras = buildDadosSyncExport(await Addons.todos(), []);
  return {
    t: 'dados',
    progresso: principal.progresso,
    favTitulos: principal.favTitulos,
    favCanais: principal.favCanais,
    perfis,
    perfisRemovidos: await Perfis.removidos(),
    listas,
    ...(Array.isArray(extras.addons) ? {addons: extras.addons} : {}),
    ...(Array.isArray(extras.addonsRemovidos) ? {addonsRemovidos: extras.addonsRemovidos} : {}),
    ...(await pacotePersonalizado()),
    uso: await pacoteDeUso(),
  };
}

/** Junta onde parou e favoritos vindos de fora num perfil. */
async function juntarNoPerfil(id: string, d: Obj) {
  await Favoritos.juntarNoPerfil(
    id,
    Array.isArray(d.favCanais) ? d.favCanais.filter((n: unknown) => typeof n === 'string') : [],
    (Array.isArray(d.favTitulos) ? d.favTitulos : [])
      .filter((f: Obj) => f && typeof f.titulo === 'string')
      .map((f: Obj) => ({titulo: f.titulo, serie: f.tipo === 's', ano: typeof f.ano === 'string' ? f.ano : undefined, em: Number(f.em) || 0})),
  );
  const marcas = (Array.isArray(d.progresso) ? d.progresso : [])
    .filter((x: Obj) => typeof x?.titulo === 'string' && Number(x?.dur) > 0)
    .map((x: Obj) => {
      const serie = x.tipo === 's';
      return {
        titulo: x.titulo,
        capa: '',
        serie,
        temporada: serie ? Number(x.temporada) || undefined : undefined,
        episodio: serie ? Number(x.episodio) || undefined : undefined,
        pos: Number(x.pos) / 1000,
        dur: Number(x.dur) / 1000,
        em: Number(x.em) || 0,
      };
    });
  await Progresso.juntarNoPerfil(id, marcas);
}

async function aplicarPacote(p: Obj): Promise<void> {
  if (!p || typeof p !== 'object') return;
  await Perfis.carregar();
  if (Array.isArray(p.perfis)) {
    // Cada perfil que chegou: cria os que faltam e junta os dados no perfil de mesmo id.
    const existem = await Perfis.juntar(p.perfis, Array.isArray(p.perfisRemovidos) ? p.perfisRemovidos : []);
    for (const x of p.perfis as Obj[]) if (x && existem.has(x.id)) await juntarNoPerfil(x.id, x);
  } else {
    await juntarNoPerfil(PRINCIPAL, p);
  }
  await aplicarPersonalizado(p);
  await aplicarUso(p.uso);
  // Addons que vieram de outro aparelho (mesma junção do site); sem manifesto, é buscado no endereço.
  if (Array.isArray(p.addons) || Array.isArray(p.addonsRemovidos)) {
    try {
      const r = applyDadosSyncMerge(await Addons.todos(), [], p);
      if (r.addonsUpdated) await Addons.salvar(r.addons);
      for (const x of r.pendentes) {
        try {
          await Addons.instalar(x.url);
        } catch {
          // fora do ar: fica para a próxima
        }
      }
    } catch {
      // mantém os daqui
    }
  }
  const l = p.listas;
  if (l && typeof l === 'object') {
    const em = Number(l.em) || 0;
    const local = await linksEm();
    const canais = typeof l.canais === 'string' ? normalizar(l.canais) : null;
    const filmes = typeof l.filmes === 'string' ? normalizar(l.filmes) : null;
    if (canais !== null && filmes !== null) {
      await Enderecos.carregar();
      let c = Enderecos.canais;
      let f = Enderecos.filmes;
      if (em > local) {
        c = canais;
        f = filmes;
      } else if (local === 0) {
        if (canais && !c) c = canais;
        if (filmes && !f) f = filmes;
      }
      if (c !== Enderecos.canais || f !== Enderecos.filmes) {
        await Enderecos.definir(c, f);
        await armazem.gravar(CHAVE_LINKS_EM, String(em > local ? em : Date.now()));
      }
    }
    const minhas: Obj[] = Array.isArray(l.minhas) ? l.minhas : [];
    for (const m of minhas) {
      const link = typeof m?.link === 'string' ? m.link.trim() : '';
      if (!/^https?:\/\//i.test(link) || (await MinhasListas.listas()).some((x) => x.link === link)) continue;
      try {
        await MinhasListas.adicionar(link, typeof m.nome === 'string' ? m.nome : '');
      } catch {
        // fora do ar ou no limite: segue
      }
    }
  }
}

/* ───────────── sincronizar ───────────── */

let ultimoEnviado = '';
let emCurso: Promise<void> | null = null;

/** Com mudança aqui: manda (PUT) e aplica o que voltou juntado. Sem mudança: só baixa (GET). */
export function sincronizar(forcar = false): Promise<void> {
  if (!estado.token) return Promise.resolve();
  if (emCurso) return emCurso;
  emCurso = (async () => {
    mudar({sincronizando: true});
    const fimTudo = medir('conta-sincronizar', {forcar});
    let fimEtapa = medir('conta-montar');
    try {
      const pacote = await montarPacote();
      const texto = JSON.stringify(pacote);
      fimEtapa({ok: true, chars: texto.length});
      fimEtapa = medir('conta-rede');
      const remoto = forcar || texto !== ultimoEnviado ? await api('PUT', '/v1/dados', {dados: pacote}) : await api('GET', '/v1/dados');
      fimEtapa({ok: true});
      fimEtapa = medir('conta-aplicar', {dados: !!remoto?.dados});
      if (remoto?.dados) await aplicarPacote(remoto.dados);
      fimEtapa({ok: true});
      fimEtapa = medir('conta-remontar');
      ultimoEnviado = JSON.stringify(await montarPacote());
      fimEtapa({ok: true});
      mudar({sincronizadaEm: Date.now(), erro: null});
      await gravarSessao();
    } catch (e) {
      fimEtapa({ok: false});
      mudar({erro: e instanceof Error ? e.message : 'Não consegui sincronizar'});
    } finally {
      fimTudo();
      mudar({sincronizando: false});
      emCurso = null;
    }
  })();
  return emCurso;
}

let agendado: ReturnType<typeof setTimeout> | null = null;
function agendar() {
  if (!estado.token) return;
  if (agendado) clearTimeout(agendado);
  const espera = Math.max(15000, INTERVALO_MINIMO - (Date.now() - estado.sincronizadaEm));
  agendado = setTimeout(() => {
    agendado = null;
    void sincronizar();
  }, espera);
}

let iniciada = false;
/** Na abertura: carrega a sessão, sincroniza e liga os avisos de mudança. */
export async function iniciarConta(): Promise<void> {
  await carregarConta();
  if (iniciada) return;
  iniciada = true;
  Progresso.aoMudar(agendar);
  MinhasListas.aoMudar(agendar);
  Enderecos.aoMudar(agendar);
  Addons.aoMudar(agendar);
  Favoritos.aoMudar(agendar);
  Perfis.aoMudar(agendar);
  setInterval(() => void sincronizar(), PERIODICO);
  if (estado.token) setTimeout(() => void sincronizar(), 3000);
}
