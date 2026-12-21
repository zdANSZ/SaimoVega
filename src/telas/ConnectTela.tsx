import {folha} from '../tema_saimo/folha';
import React, {useEffect, useState} from 'react';
import {ActivityIndicator, BackHandler, StyleSheet, Text, View} from 'react-native';
import {TVFocusGuideView} from '@amazon-devices/react-native-kepler';
import {BotaoFicha, Campo} from '../componentes/Controles';
import {aoMudarConnect, desligar, estadoConnect, ligarNoIp, procurar} from '../core/connect';
import {cores, dp} from '../tema';

const NAO_ACHEI = 'Não achei o celular. Abra o Saimo no celular, toque no ícone de TV e escolha "Fire TV".';

/**
 * "Controlar pelo celular" (Saimo Connect): a TV procura sozinha o celular com o
 * app do Saimo aberto na mesma rede. Se a rede for outra, dá para digitar o IP
 * que o celular mostra.
 */
export const ConnectTela = ({aoFechar}: {aoFechar: () => void}) => {
  const [e, setE] = useState(estadoConnect());
  const [ip, setIp] = useState('');
  const [aviso, setAviso] = useState('');
  useEffect(() => aoMudarConnect(setE), []);
  // Abrir a tela já procura na rede inteira (fora daqui, a TV só tenta o último celular).
  useEffect(() => {
    let aberta = true;
    if (!estadoConnect().conectado) {
      procurar(true).then((ok) => {
        if (aberta && !ok && !estadoConnect().conectado) setAviso(NAO_ACHEI);
      });
    }
    return () => {
      aberta = false;
    };
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      aoFechar();
      return true;
    });
    return () => sub.remove();
  }, [aoFechar]);

  const procurarAgora = async () => {
    setAviso('');
    const ok = await procurar(true);
    if (!ok && !estadoConnect().conectado) setAviso(NAO_ACHEI);
  };

  return (
    <View style={estilos.fundo}>
      <TVFocusGuideView style={estilos.caixa} trapFocusUp trapFocusDown trapFocusLeft trapFocusRight>
        <Text style={estilos.titulo}>Controlar pelo celular</Text>
        {e.conectado ? (
          <>
            <Text style={estilos.texto}>Conectado a {e.nome || e.celular}</Text>
            <Text style={estilos.dica}>Use o celular como controle: canais, filmes, pausar, avançar e voltar.</Text>
            <View style={estilos.botoes}>
              <BotaoFicha rotulo="Desconectar" icone="close" aoEscolher={desligar} />
              <BotaoFicha rotulo="Fechar" icone="check" aoEscolher={aoFechar} />
            </View>
          </>
        ) : (
          <>
            <Text style={estilos.dica}>1. No celular, abra o app Saimo TV (mesmo Wi-Fi da TV).</Text>
            <Text style={estilos.dica}>2. Toque no ícone de TV e escolha "Fire TV". A TV acha o celular sozinha.</Text>
            {e.meuIp ? <Text style={estilos.dica}>Esta TV: {e.meuIp}</Text> : null}
            <View style={estilos.linha}>
              {e.procurando ? <ActivityIndicator color={cores.acento} /> : null}
              <Text style={estilos.estado}>{e.procurando ? 'Procurando o celular na rede…' : aviso}</Text>
            </View>
            <Campo rotulo="Ou digite o IP que o celular mostra" placeholder="192.168.0.10" value={ip} onChangeText={setIp} />
            <View style={estilos.botoes}>
              <BotaoFicha rotulo="Procurar" icone="search" aoEscolher={procurarAgora} />
              <BotaoFicha
                rotulo="Ligar no IP"
                icone="link"
                aoEscolher={async () => {
                  setAviso('Ligando…');
                  setAviso((await ligarNoIp(ip)) ? '' : 'Esse IP não respondeu. Confira no celular.');
                }}
              />
              <BotaoFicha rotulo="Fechar" icone="close" aoEscolher={aoFechar} />
            </View>
          </>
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
  titulo: {color: cores.texto, fontSize: dp(28), fontWeight: '500', marginBottom: dp(10)},
  texto: {color: cores.texto, fontSize: dp(22), fontWeight: '500'},
  dica: {color: '#a8b4c0', fontSize: dp(17), marginTop: dp(8), lineHeight: dp(24)},
  linha: {flexDirection: 'row', alignItems: 'center', minHeight: dp(36), marginTop: dp(10)},
  estado: {color: cores.acento, fontSize: dp(17), marginLeft: dp(10), flex: 1},
  botoes: {flexDirection: 'row', marginTop: dp(20)},
});
