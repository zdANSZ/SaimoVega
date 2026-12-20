/** Verificar conexão (SaimoPlayer/docs/verificar-conexao.md) no Fire TV. */
import {lerCifrado} from './cofre';
import {Enderecos} from './enderecos';

export interface LinhaConexao {
  ok: boolean | null;
  texto: string;
}

async function comLimite<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((ok, falha) => {
    const t = setTimeout(() => falha(new Error('tempo')), ms);
    p.then(
      (v) => { clearTimeout(t); ok(v); },
      (e) => { clearTimeout(t); falha(e); },
    );
  });
}

interface Causa { porque: string; resolver: string }
const OUTRA_INTERNET = 'Reinicie o roteador e teste com a internet do celular. Se funcionar, desligue o filtro de sites do roteador e peça à operadora para liberar a Cloudflare.';

/** O que travou, pelo código da resposta. */
function causaDoCodigo(status: number): Causa {
  if (status === 403 || status === 451) return { porque: `O acesso foi recusado (código ${status}): bloqueio da rede ou do servidor.`, resolver: 'Teste com outra internet.' };
  if (status === 404) return { porque: 'Nada foi encontrado neste endereço (código 404).', resolver: 'Confira o endereço nos Ajustes das listas.' };
  if (status === 429) return { porque: 'Saíram pedidos demais desta internet (código 429).', resolver: 'Espere alguns minutos e teste de novo.' };
  if (status >= 500) return { porque: `O servidor está com defeito agora (código ${status}); não é a sua internet.`, resolver: 'Tente mais tarde.' };
  return { porque: `O servidor respondeu com código ${status}.`, resolver: 'Tente mais tarde ou teste outra internet.' };
}

/** Sem resposta: aqui não vem o tipo do erro, só o tempo que levou e o que o 1.1.1.1 diz. */
async function causaSemResposta(url: string, demorou: boolean): Promise<Causa> {
  const host = url.split('/')[2] || '';
  const existe = await nomeExiste(host);
  if (existe === false) return { porque: 'O endereço não foi encontrado em nenhum DNS: está escrito errado ou saiu do ar.', resolver: 'Confira o endereço nos Ajustes das listas.' };
  if (demorou) return { porque: 'O pedido sai e não volta: o roteador ou a operadora descarta a conexão, ou a internet está muito lenta.', resolver: OUTRA_INTERNET };
  return {
    porque: 'A conexão é derrubada antes da resposta: bloqueio de DNS, do roteador, da operadora ou de antivírus, ou data errada.',
    resolver: 'Acerte a data e a hora, troque o DNS para 1.1.1.1 ou 8.8.8.8 e reinicie o roteador. ' + OUTRA_INTERNET,
  };
}

/** true/false: o nome existe no 1.1.1.1; null: nem o 1.1.1.1 respondeu. */
async function nomeExiste(host: string): Promise<boolean | null> {
  try {
    const r = await comLimite(fetch(`https://1.1.1.1/dns-query?name=${host}&type=A`, { headers: { accept: 'application/dns-json' } }), 8000);
    const j = await r.json();
    return Array.isArray(j.Answer) && j.Answer.length > 0;
  } catch { return null; }
}

async function alcanca(url: string, ms: number): Promise<{ ok: boolean; demorou: boolean }> {
  const inicio = Date.now();
  try {
    await comLimite(fetch(url, { mode: 'no-cors' }), ms);
    return { ok: true, demorou: false };
  } catch { return { ok: false, demorou: Date.now() - inicio >= ms - 500 }; }
}

export async function verificarConexao(andamento: (texto: string) => void) {
  await Enderecos.carregar();
  const canais = Enderecos.canais;
  const filmes = Enderecos.filmes;
  const falhas: LinhaConexao[] = [];
  const certos: LinhaConexao[] = [];
  const ok = (texto: string) => certos.push({ ok: true, texto });
  const aviso = (texto: string) => certos.push({ ok: null, texto });
  const falha = (item: string, c: Causa) => falhas.push({ ok: false, texto: `${item}\nPor quê: ${c.porque}\nComo resolver: ${c.resolver}` });

  andamento('Testando a internet…');
  let hora = 0;
  try {
    const r = await comLimite(fetch(`https://cloudflare.com/cdn-cgi/trace?${Date.now()}`), 10000);
    hora = Number((/^ts=(\d+)/m.exec(await r.text()) || [])[1] || 0) * 1000;
  } catch { /* sem a hora: segue pelo teste simples */ }
  const google = await alcanca('https://www.gstatic.com/generate_204', 10000);
  const cloudflare = hora > 0 ? { ok: true, demorou: false } : await alcanca('https://cp.cloudflare.com/generate_204', 10000);
  const temInternet = google.ok || cloudflare.ok;
  if (!temInternet) falha('Internet', { porque: 'Nenhum site de teste respondeu: o aparelho está sem internet ou com a data muito errada.', resolver: 'Confira o Wi-Fi ou o cabo, a data e a hora, e reinicie o roteador e o aparelho.' });
  else ok('Internet: funcionando');
  if (temInternet && !cloudflare.ok) falha('Cloudflare (onde fica o Saimo)', await causaSemResposta('https://cp.cloudflare.com/generate_204', cloudflare.demorou));
  let relogioErrado = false;
  if (hora) {
    relogioErrado = Math.abs(hora - Date.now()) > 5 * 60000;
    if (relogioErrado) falha('Data e hora', { porque: 'O relógio do aparelho está errado, e isso derruba a conexão segura.', resolver: 'Ligue data e hora automáticas nos ajustes do aparelho.' });
    else ok('Data e hora');
  }

  andamento('Testando o servidor do Saimo…');
  const urlConta = 'https://conta.saimo-tv.com.br/';
  const conta = await alcanca(urlConta, 12000);
  if (conta.ok) ok('Servidor do Saimo (login e sincronia)');
  else falha('Servidor do Saimo (login e sincronia)', await causaSemResposta(urlConta, conta.demorou));

  let listaBloqueada = false;
  for (const [nome, base, arquivo] of [['Lista de canais', canais, 'catalogo.txt'], ['Lista de filmes e séries', filmes, 'indice.txt']]) {
    if (!base) { aviso(`${nome}: não configurada`); continue; }
    andamento(`Testando: ${nome.toLowerCase()}…`);
    const raiz = base.endsWith('/') ? base : `${base}/`;
    const inicio = Date.now();
    try {
      const pedirLista = async (url: string) => (await lerCifrado(url, [raiz])) ?? fetch(url);
      let r = await comLimite(pedirLista(raiz + arquivo), 15000);
      if (!r.ok) r = await comLimite(fetch(`${raiz}c/k`), 15000);
      if (r.ok) ok(nome);
      else {
        if (r.status === 403 || r.status === 451) listaBloqueada = true;
        falha(nome, causaDoCodigo(r.status));
      }
    } catch {
      listaBloqueada = true;
      falha(nome, await causaSemResposta(raiz + arquivo, Date.now() - inicio >= 14500));
    }
  }

  andamento('Medindo a velocidade…');
  const urlVelocidade = 'https://speed.cloudflare.com/__down?bytes=2000000';
  const antes = Date.now();
  try {
    const r = await comLimite(fetch(urlVelocidade), 30000);
    if (!r.ok) throw new Error('sem velocidade');
    const bytes = (await comLimite(r.text(), 30000)).length;
    const mbps = Math.round((bytes * 8) / Math.max(1, Date.now() - antes) / 100) / 10;
    const melhorar = 'Chegue o aparelho mais perto do roteador ou use cabo, e pare downloads na rede.';
    if (mbps >= 8) ok(`Velocidade: ${mbps} Mbps`);
    else if (mbps >= 3) falha(`Velocidade: ${mbps} Mbps`, { porque: 'A internet está lenta: vídeos em HD podem travar.', resolver: melhorar });
    else falha(`Velocidade: ${mbps} Mbps`, { porque: 'A internet está muito lenta: os vídeos vão travar.', resolver: melhorar });
  } catch {
    falha('Velocidade', await causaSemResposta(urlVelocidade, Date.now() - antes >= 29500));
  }

  const linhas: LinhaConexao[] = [];
  if (falhas.length) {
    const bloqueiaCloudflare = google.ok && (!cloudflare.ok || !conta.ok || listaBloqueada);
    const d = !temInternet ? 'o aparelho está sem internet.'
      : relogioErrado ? 'o relógio do aparelho está errado. Acerte a data e a hora primeiro.'
      : bloqueiaCloudflare ? `a sua internet funciona, mas a rede está bloqueando a Cloudflare, onde ficam o Saimo e as listas. Por isso o YouTube abre e o Saimo não. ${OUTRA_INTERNET}`
      : 'veja abaixo o que falhou e como resolver.';
    linhas.push({ ok: null, texto: `DIAGNÓSTICO: ${d}` });
  }
  linhas.push(...falhas, ...certos);
  const veredito = falhas.length === 0 ? 'Tudo certo: o app pode ser usado 100%'
    : falhas.length === 1 ? '1 problema encontrado' : `${falhas.length} problemas encontrados`;
  return { veredito, linhas };
}
