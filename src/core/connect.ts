/**
 * Saimo Connect no Fire TV (Vega): controlar a TV pelo app do celular.
 *
 * Como nas TVs Samsung/LG (tv-native ConnectTv.ts), o app da TV não abre
 * porta: o celular deixa a 8999 aberta e a TV se liga a ele
 * (ws://<celular>:8999/tv). A TV acha o celular sozinha: pega o próprio IP
 * (keplerscript-netmgr-lib) e procura na mesma rede quem responde
 * `{"app":"saimo-celular"}` na 8999; o último celular fica guardado e é o
 * primeiro tentado. Depois é a conversa de sempre do Connect: tvhello,
 * hello/welcome, ping/pong, state e os comandos (key, abrir, tune, seek,
 * play/pause, volume, text). Nada passa pela nuvem.
 */
import {fetch as estadoDaRede} from '@amazon-devices/keplerscript-netmgr-lib';
import {armazem} from './armazem';
import {aplicarDados, pacoteDaTv} from './conta';

const PORTA = 8999;
const CHAVE_ULTIMO = 'saimo-connect-celular';
const CHAVE_ID = 'saimo-tv-id';
const REPROCURA_MS = 60_000;

type Msg = Record<string, any> & {t?: string};

export interface EstadoTela {
  /** 'live' | 'vod' | 'idle' */
  mode: string;
  playing: boolean;
  screen: string;
  title?: string;
}

export interface EstadoConnect {
  conectado: boolean;
  celular: string | null;
  nome: string | null;
  procurando: boolean;
  meuIp: string | null;
}

let estado: EstadoConnect = {conectado: false, celular: null, nome: null, procurando: false, meuIp: null};
const ouvintesEstado = new Set<(e: EstadoConnect) => void>();
const ouvintesComando = new Set<(m: Msg) => void>();
/** Quem sabe dizer o que a TV está fazendo agora (o App). */
let lerTela: () => EstadoTela = () => ({mode: 'idle', playing: false, screen: 'home'});

function mudar(p: Partial<EstadoConnect>) {
  estado = {...estado, ...p};
  ouvintesEstado.forEach((f) => f(estado));
}

export const estadoConnect = () => estado;
export function aoMudarConnect(f: (e: EstadoConnect) => void): () => void {
  ouvintesEstado.add(f);
  return () => ouvintesEstado.delete(f);
}
/** As telas ouvem os comandos do celular (teclas, abrir tela, sintonizar...). */
export function aoComando(f: (m: Msg) => void): () => void {
  ouvintesComando.add(f);
  return () => ouvintesComando.delete(f);
}
export function informarTela(f: () => EstadoTela) {
  lerTela = f;
}

let ws: WebSocket | null = null;
let autenticado = false;
let alvo: string | null = null;
let tentativas = 0;
let espera: ReturnType<typeof setTimeout> | null = null;
let idDaTv = '';

const enviar = (m: Msg) => {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
};

/** Manda à TV do celular o que está na tela (o app chama ao mudar algo). */
export function avisarEstado() {
  if (!autenticado) return;
  enviar({t: 'state', ...lerTela()});
}

function aoReceber(texto: string) {
  let m: Msg;
  try {
    m = JSON.parse(texto);
  } catch {
    return;
  }
  if (m.t === 'hello') {
    autenticado = true;
    mudar({conectado: true, nome: typeof m.name === 'string' ? m.name : null});
    enviar({t: 'welcome', tv: {id: idDaTv, name: 'Fire TV', plataforma: 'vega', reverso: true}});
    avisarEstado();
    // Onde parou, favoritos, listas e addons vão ao celular assim que ele entra (como no TV Box).
    pacoteDaTv()
      .then((p) => enviar(p))
      .catch(() => undefined);
    return;
  }
  if (m.t === 'dados') {
    // O que o celular tem entra aqui (a pessoa escolhe no celular o que sincronizar).
    if (autenticado) {
      void aplicarDados(m).catch((e) => console.log('[saimo-connect] dados falhou', String(e)));
    }
    return;
  }
  if (m.t === 'ping') {
    enviar({t: 'pong', c0: m.c0, tv: Date.now()});
    return;
  }
  if (!autenticado) return;
  ouvintesComando.forEach((f) => {
    try {
      f(m);
    } catch {
      // uma tela com erro não derruba a conversa
    }
  });
  setTimeout(avisarEstado, 300);
}

function ligar(endereco: string) {
  alvo = endereco;
  if (espera) clearTimeout(espera);
  try {
    ws?.close();
  } catch {
    // já fechado
  }
  autenticado = false;
  const s = new WebSocket(`ws://${endereco}/tv`);
  ws = s;
  s.onopen = () => {
    console.log('[saimo-connect] ligado em', endereco);
    tentativas = 0;
    void armazem.gravar(CHAVE_ULTIMO, endereco);
    mudar({celular: endereco.split(':')[0]});
    enviar({t: 'tvhello', tv: {id: idDaTv, name: 'Fire TV', plataforma: 'vega'}});
  };
  s.onmessage = (e) => aoReceber(String(e.data));
  s.onerror = (e: any) => console.log('[saimo-connect] erro', String(e?.message ?? e));
  s.onclose = () => {
    if (ws !== s) return;
    ws = null;
    autenticado = false;
    mudar({conectado: false});
    // Caiu: tenta o mesmo celular algumas vezes; depois volta a procurar.
    if (++tentativas <= 4 && alvo) espera = setTimeout(() => alvo && ligar(alvo), 3000 * tentativas);
    else espera = setTimeout(() => void procurar(), REPROCURA_MS);
  };
}

/** Responde como celular do Saimo na 8999? (GET simples, prazo curto) */
async function ehCelular(ip: string, ms = 1500): Promise<boolean> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(`http://${ip}:${PORTA}/`, {signal: ctrl.signal});
    const j = await r.json().catch(() => null);
    return !!j && j.app === 'saimo-celular';
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

async function meuIp(): Promise<string | null> {
  try {
    const s: any = await estadoDaRede();
    const ip = s?.details?.ipAddress;
    return typeof ip === 'string' && /^\d+\.\d+\.\d+\.\d+$/.test(ip) ? ip : null;
  } catch {
    return null;
  }
}

/** Procura o celular: o último usado e, se não, a rede inteira (/24) da TV. */
export async function procurar(): Promise<boolean> {
  if (estado.procurando || estado.conectado) return estado.conectado;
  if (espera) clearTimeout(espera);
  mudar({procurando: true});
  try {
    const ultimo = await armazem.ler(CHAVE_ULTIMO);
    if (ultimo && (await ehCelular(ultimo.split(':')[0]))) {
      ligar(ultimo);
      return true;
    }
    const ip = await meuIp();
    mudar({meuIp: ip});
    if (!ip) return false;
    const rede = ip.slice(0, ip.lastIndexOf('.'));
    const candidatos = Array.from({length: 254}, (_, i) => `${rede}.${i + 1}`).filter((x) => x !== ip);
    let achado: string | null = null;
    // 32 de cada vez: a rede inteira em ~12 s.
    for (let i = 0; i < candidatos.length && !achado; i += 32) {
      const lote = candidatos.slice(i, i + 32);
      const r = await Promise.all(lote.map(async (c) => ((await ehCelular(c)) ? c : null)));
      achado = r.find(Boolean) ?? null;
    }
    if (achado) {
      ligar(`${achado}:${PORTA}`);
      return true;
    }
    return false;
  } finally {
    mudar({procurando: false});
    if (!ws) espera = setTimeout(() => void procurar(), REPROCURA_MS);
  }
}

/** Liga num celular pelo IP digitado (rede diferente da TV). */
export async function ligarNoIp(ip: string): Promise<boolean> {
  const limpo = ip.trim();
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(limpo)) return false;
  if (!(await ehCelular(limpo, 3000))) return false;
  ligar(`${limpo}:${PORTA}`);
  return true;
}

export function desligar() {
  alvo = null;
  if (espera) clearTimeout(espera);
  try {
    ws?.close();
  } catch {
    // já fechado
  }
  ws = null;
  autenticado = false;
  void armazem.apagar(CHAVE_ULTIMO);
  mudar({conectado: false, celular: null, nome: null});
}

let iniciado = false;
/** Na abertura do app: procura o celular (e de novo a cada minuto, enquanto não achar). */
export async function iniciarConnect() {
  if (iniciado) return;
  iniciado = true;
  idDaTv = (await armazem.ler(CHAVE_ID)) || `firetv-${Math.random().toString(36).slice(2, 10)}`;
  await armazem.gravar(CHAVE_ID, idDaTv);
  void procurar();
}
