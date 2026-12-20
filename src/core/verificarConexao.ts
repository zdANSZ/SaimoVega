/** Verificar conexão (SaimoPlayer/docs/verificar-conexao.md) no Fire TV. */
import {lerCifrado} from './cofre';
import {Enderecos} from './enderecos';

export interface LinhaConexao {
  ok: boolean | null;
  texto: string;
}

async function pedir(url: string, ms: number, bases?: string[]): Promise<{status: number; ok: boolean; data?: number}> {
  const ctrl = new AbortController();
  const prazo = setTimeout(() => ctrl.abort(), ms);
  try {
    const cifrado = bases ? await lerCifrado(url, bases) : null;
    if (cifrado) {
      return {status: cifrado.status, ok: cifrado.ok};
    }
    const r = await fetch(url, {signal: ctrl.signal});
    const data = Date.parse(r.headers?.get('date') || '') || undefined;
    return {status: r.status, ok: r.ok, data};
  } finally {
    clearTimeout(prazo);
  }
}

export async function verificarConexao(andamento: (texto: string) => void) {
  const linhas: LinhaConexao[] = [];
  let problemas = 0;
  const ok = (texto: string) => linhas.push({ok: true, texto});
  const falha = (texto: string) => {
    problemas++;
    linhas.push({ok: false, texto});
  };
  await Enderecos.carregar();

  andamento('Testando a internet…');
  let hora: number | undefined;
  let internet = false;
  try {
    const r = await pedir('http://cp.cloudflare.com/generate_204', 10000);
    hora = r.data;
    internet = r.status === 204;
    if (internet) ok('Internet: funcionando');
    else falha(`Internet: a rede intercepta os pedidos (portal, proxy ou bloqueio). Código ${r.status}`);
  } catch {
    falha('Internet: sem resposta. Confira o Wi-Fi e o roteador.');
  }
  if (hora) {
    if (Math.abs(hora - Date.now()) > 5 * 60000) falha('Data e hora: o relógio do aparelho está errado.');
    else ok('Data e hora');
  }

  andamento('Testando o servidor do Saimo…');
  let servidor = false;
  try {
    const r = await pedir('https://conta.saimo-tv.com.br/', 12000);
    servidor = r.status < 500;
    if (servidor) ok('Servidor do Saimo (login e sincronia)');
    else falha(`Servidor do Saimo: respondeu com erro ${r.status}.`);
  } catch {
    falha('Servidor do Saimo: sem resposta. Pode ser bloqueio do provedor ou do roteador.');
  }

  for (const [nome, base, arquivo] of [
    ['Lista de canais', Enderecos.canais, 'catalogo.txt'],
    ['Lista de filmes e séries', Enderecos.filmes, 'indice.txt'],
  ]) {
    if (!base) {
      linhas.push({ok: null, texto: `${nome}: não configurada`});
      continue;
    }
    andamento(`Testando: ${nome.toLowerCase()}…`);
    const raiz = base.endsWith('/') ? base : `${base}/`;
    try {
      let r = await pedir(raiz + arquivo, 15000, [raiz]);
      if (!r.ok) r = await pedir(`${raiz}c/k`, 15000);
      if (r.ok) ok(nome);
      else if (r.status === 404) falha(`${nome}: endereço errado.`);
      else falha(`${nome}: o servidor respondeu com código ${r.status}.`);
    } catch {
      falha(`${nome}: sem resposta (endereço errado ou bloqueio na rede).`);
    }
  }

  andamento('Testando o DNS…');
  if (servidor) {
    ok('DNS da rede');
  } else if (internet) {
    try {
      const r = await fetch('https://1.1.1.1/dns-query?name=conta.saimo-tv.com.br&type=A', {headers: {accept: 'application/dns-json'}});
      if ((await r.json()).Answer?.length) {
        falha('DNS ou rede: o provedor ou o roteador está bloqueando. Use o DNS 1.1.1.1 ou 8.8.8.8.');
      }
    } catch {
      // sem o DoH não dá para separar DNS de bloqueio; a falha do servidor já aparece acima
    }
  }

  andamento('Medindo a velocidade…');
  try {
    const inicio = Date.now();
    const r = await fetch('https://speed.cloudflare.com/__down?bytes=2000000');
    const tamanho = (await r.text()).length;
    const mbps = Math.round((tamanho * 8) / Math.max(1, Date.now() - inicio) / 100) / 10;
    if (mbps >= 8) ok(`Velocidade: ${mbps} Mbps`);
    else if (mbps >= 3) falha(`Velocidade: ${mbps} Mbps. Vídeos em HD podem travar.`);
    else falha(`Velocidade: ${mbps} Mbps. Os vídeos vão travar.`);
  } catch {
    falha('Velocidade: não consegui medir');
  }

  const veredito =
    problemas === 0 ? 'Tudo certo: o app pode ser usado 100%' : problemas === 1 ? '1 problema encontrado' : `${problemas} problemas encontrados`;
  return {veredito, linhas};
}
