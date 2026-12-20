import {folha} from '../tema_saimo/folha';
import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, BackHandler, StyleSheet, Text, View} from 'react-native';
import {TVFocusGuideView} from '@amazon-devices/react-native-kepler';
import Svg, {Rect} from '@amazon-devices/react-native-svg';
import {BotaoFicha} from '../componentes/Controles';
import {buildQrMatrix} from '../compartilhado/qrCode';
import {
  aoMudarConta,
  conferirAprovacao,
  estadoConta,
  pedirCodigoDaTv,
  PedidoTv,
  sairDaConta,
  sincronizar,
} from '../core/conta';
import {cores, dp} from '../tema';

/** QR em módulos (o mesmo gerador do site, sem mandar o link a serviço nenhum). */
const Qr = ({texto, tamanho}: {texto: string; tamanho: number}) => {
  const m = buildQrMatrix(texto);
  if (!m) return null;
  const n = m.length + 8;
  return (
    <Svg width={tamanho} height={tamanho} viewBox={`0 0 ${n} ${n}`}>
      <Rect x={0} y={0} width={n} height={n} fill="#ffffff" />
      {m.flatMap((linha, y) => linha.map((v, x) => (v ? <Rect key={`${x}-${y}`} x={x + 4} y={y + 4} width={1.02} height={1.02} fill="#000000" /> : null)))}
    </Svg>
  );
};

const quando = (ms: number) => {
  if (!ms) return 'ainda não sincronizou';
  const min = Math.floor((Date.now() - ms) / 60000);
  return min < 1 ? 'sincronizada agora' : min < 60 ? `sincronizada há ${min} min` : `sincronizada há ${Math.floor(min / 60)} h`;
};

/**
 * Conta Saimo (ContaTela do TV Box): com a conta, a TV mostra o e-mail e
 * sincroniza; sem ela, um QR para entrar pelo celular (nada de digitar senha
 * no controle).
 */
export const ContaTela = ({aoFechar}: {aoFechar: () => void}) => {
  const [conta, setConta] = useState(estadoConta());
  const [pedido, setPedido] = useState<PedidoTv | null>(null);
  const [erro, setErro] = useState('');
  const vivo = useRef(true);

  useEffect(() => aoMudarConta(setConta), []);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      aoFechar();
      return true;
    });
    return () => sub.remove();
  }, [aoFechar]);

  // Sem conta: pede o código e confere de tempos em tempos se o celular aprovou.
  useEffect(() => {
    if (conta.token) return;
    let tempo: ReturnType<typeof setTimeout> | null = null;
    let atual: PedidoTv | null = null;
    const novo = async () => {
      try {
        atual = await pedirCodigoDaTv();
        if (!vivo.current) return;
        setPedido(atual);
        setErro('');
        tempo = setTimeout(conferir, atual.intervaloMs);
      } catch (e) {
        if (vivo.current) setErro(e instanceof Error ? e.message : 'Não consegui falar com a conta Saimo');
        tempo = setTimeout(novo, 15000);
      }
    };
    const conferir = async () => {
      if (!atual || !vivo.current) return;
      try {
        const r = await conferirAprovacao(atual);
        if (r === true) return;
        if (r === null || Date.now() > atual.expiraEm) {
          void novo();
          return;
        }
      } catch {
        // tenta de novo no próximo intervalo
      }
      tempo = setTimeout(conferir, atual.intervaloMs);
    };
    void novo();
    return () => {
      if (tempo) clearTimeout(tempo);
    };
  }, [conta.token]);

  return (
    <View style={estilos.fundo}>
      <TVFocusGuideView style={estilos.caixa} trapFocusUp trapFocusDown trapFocusLeft trapFocusRight>
        <Text style={estilos.titulo}>Conta Saimo</Text>
        {conta.token ? (
          <>
            <Text style={estilos.texto}>{conta.email || 'Conta conectada'}</Text>
            <Text style={estilos.dica}>
              {conta.sincronizando ? 'Sincronizando…' : quando(conta.sincronizadaEm)}
              {conta.erro ? ` · ${conta.erro}` : ''}
            </Text>
            <Text style={estilos.dica}>Onde parou, os endereços das listas do Saimo e as suas listas vão e vêm com os outros aparelhos.</Text>
            <View style={estilos.botoes}>
              <BotaoFicha rotulo="Sincronizar agora" icone="swap" aoEscolher={() => void sincronizar(true)} />
              <BotaoFicha rotulo="Sair da conta" icone="close" aoEscolher={() => void sairDaConta()} />
            </View>
          </>
        ) : (
          <View style={estilos.linha}>
            <View style={estilos.qr}>{pedido ? <Qr texto={pedido.url} tamanho={dp(220)} /> : <ActivityIndicator color={cores.acento} />}</View>
            <View style={estilos.passos}>
              <Text style={estilos.texto}>Entre com o celular</Text>
              <Text style={estilos.dica}>1. Aponte a câmera do celular para o código.</Text>
              <Text style={estilos.dica}>2. Entre na sua conta Saimo e aprove esta TV.</Text>
              {pedido ? (
                <Text style={estilos.dica}>
                  Ou abra <Text style={estilos.destaque}>{pedido.url.replace(/^https?:\/\//, '').replace(/\?.*$/, '')}</Text> e digite{' '}
                  <Text style={estilos.destaque}>{pedido.codigo}</Text>
                </Text>
              ) : null}
              {erro ? <Text style={estilos.erro}>{erro}</Text> : null}
              <View style={estilos.botoes}>
                <BotaoFicha rotulo="Fechar" icone="close" aoEscolher={aoFechar} />
              </View>
            </View>
          </View>
        )}
      </TVFocusGuideView>
    </View>
  );
};

const estilos = folha({
  fundo: {...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center'},
  caixa: {
    width: dp(760),
    padding: dp(40),
    backgroundColor: '#0b0e14',
    borderWidth: dp(1),
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: dp(24),
  },
  titulo: {color: cores.texto, fontSize: dp(28), fontWeight: '500', marginBottom: dp(14)},
  texto: {color: cores.texto, fontSize: dp(22), fontWeight: '500'},
  dica: {color: '#a8b4c0', fontSize: dp(17), marginTop: dp(8), lineHeight: dp(24)},
  destaque: {color: cores.acento, fontWeight: '500'},
  erro: {color: '#ff4d4f', fontSize: dp(16), marginTop: dp(10)},
  linha: {flexDirection: 'row'},
  qr: {width: dp(220), height: dp(220), alignItems: 'center', justifyContent: 'center', marginRight: dp(32)},
  passos: {flex: 1},
  botoes: {flexDirection: 'row', marginTop: dp(24)},
});
