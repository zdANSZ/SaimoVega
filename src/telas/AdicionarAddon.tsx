import {folha} from '../tema_saimo/folha';
import React, {useEffect, useState} from 'react';
import {ActivityIndicator, BackHandler, StyleSheet, Text, View} from 'react-native';
import {TVFocusGuideView} from '@amazon-devices/react-native-kepler';
import {BotaoFicha, Campo} from '../componentes/Controles';
import {Addons} from '../core/addons';
import {cores, dp} from '../tema';

/** "Adicionar addon Stremio (URL)" do TV Box: o link do manifest.json (ou stremio://). */
export const AdicionarAddon = ({aoFechar}: {aoFechar: () => void}) => {
  const [url, setUrl] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{texto: string; erro: boolean} | null>(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!ocupado) aoFechar();
      return true;
    });
    return () => sub.remove();
  }, [ocupado, aoFechar]);

  const salvar = async () => {
    if (ocupado) return;
    setOcupado(true);
    setMensagem({texto: 'Abrindo o addon…', erro: false});
    try {
      const a = await Addons.instalar(url);
      setMensagem({texto: `Addon "${a.manifest.name}" instalado.`, erro: false});
      setTimeout(aoFechar, 900);
    } catch (e) {
      setMensagem({texto: e instanceof Error ? e.message : 'Não consegui instalar esse addon', erro: true});
      setOcupado(false);
    }
  };

  return (
    <View style={estilos.fundo}>
      <TVFocusGuideView style={estilos.caixa} trapFocusUp trapFocusDown trapFocusLeft trapFocusRight>
        <Text style={estilos.titulo}>Adicionar addon Stremio</Text>
        <Text style={estilos.dica}>Cole o link do manifest.json (ou stremio://). Addons de canais aparecem no Ao vivo; de filmes e séries, no On Demand.</Text>
        <Campo rotulo="Link do addon" value={url} onChangeText={setUrl} hasTVPreferredFocus />
        {mensagem ? (
          <View style={estilos.linhaMensagem}>
            {ocupado ? <ActivityIndicator color={cores.acento} style={estilos.progresso} /> : null}
            <Text style={[estilos.mensagem, mensagem.erro && estilos.mensagemErro]}>{mensagem.texto}</Text>
          </View>
        ) : null}
        <View style={estilos.botoes}>
          <BotaoFicha rotulo="Adicionar" icone="check" aoEscolher={salvar} />
          <BotaoFicha rotulo="Fechar" icone="close" aoEscolher={() => !ocupado && aoFechar()} />
        </View>
      </TVFocusGuideView>
    </View>
  );
};

const estilos = folha({
  fundo: {...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center'},
  caixa: {
    width: dp(760),
    padding: dp(40),
    backgroundColor: '#0b0e14',
    borderWidth: dp(1),
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: dp(24),
  },
  titulo: {color: cores.texto, fontSize: dp(28), fontWeight: '500'},
  dica: {color: '#a8b4c0', fontSize: dp(18), marginTop: dp(8), marginBottom: dp(4)},
  linhaMensagem: {flexDirection: 'row', alignItems: 'center', marginTop: dp(16)},
  progresso: {marginRight: dp(12)},
  mensagem: {color: '#a8b4c0', fontSize: dp(18), flex: 1},
  mensagemErro: {color: '#ff4d4f'},
  botoes: {flexDirection: 'row', marginTop: dp(24)},
});
