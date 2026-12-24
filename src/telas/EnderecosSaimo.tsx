import {folha} from '../tema_saimo/folha';
import React, {useEffect, useState} from 'react';
import {ActivityIndicator, BackHandler, ScrollView, StyleSheet, Text, View} from 'react-native';
import {TVFocusGuideView} from '@amazon-devices/react-native-kepler';
import {BotaoFicha, Campo} from '../componentes/Controles';
import {Enderecos, normalizar} from '../core/enderecos';
import {medir} from '../core/medicao';
import {buscarTexto} from '../core/rede';
import {cores, dp} from '../tema';

/**
 * "Endereços das listas do Saimo" do TV Box: o endereço dos canais e o dos
 * filmes e séries, no formato do Saimo. Em branco, aquela lista fica desligada.
 * Ao salvar, confere se cada endereço responde.
 */
export const EnderecosSaimo = ({aoFechar}: {aoFechar: () => void}) => {
  const [canais, setCanais] = useState(Enderecos.canais);
  const [filmes, setFilmes] = useState(Enderecos.filmes);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{texto: string; erro: boolean} | null>(null);

  useEffect(() => {
    Enderecos.carregar().then(() => {
      setCanais(Enderecos.canais);
      setFilmes(Enderecos.filmes);
    });
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!ocupado) aoFechar();
      return true;
    });
    return () => sub.remove();
  }, [ocupado, aoFechar]);

  const responde = async (base: string, arquivo: string, etapa: string) => {
    const fim = medir(etapa);
    try {
      const t = await buscarTexto(`${base}${arquivo}?t=${Date.now()}`, undefined, base);
      fim({ok: t.length > 0, chars: t.length});
      return t.length > 0;
    } catch {
      fim({ok: false});
      return false;
    }
  };

  const salvar = async () => {
    if (ocupado) return;
    setOcupado(true);
    setMensagem({texto: 'Conferindo os endereços…', erro: false});
    const c = normalizar(canais);
    const f = normalizar(filmes);
    const erros: string[] = [];
    if (c && !(await responde(c, 'catalogo.txt', 'conferir-canais'))) erros.push('o de canais não respondeu');
    // `indice.txt` é o obrigatório do formato e o que os outros apps testam; `busca.txt`
    // traz o acervo inteiro e seria decifrado na thread do JS.
    if (f && !(await responde(f, 'indice.txt', 'conferir-filmes'))) erros.push('o de filmes e séries não respondeu');
    if (erros.length) {
      setMensagem({texto: `Não salvei: ${erros.join(' e ')}. Nada foi alterado. Confira e tente de novo.`, erro: true});
      setOcupado(false);
      return;
    }
    const fim = medir('definir-enderecos');
    try {
      await Enderecos.definir(c, f);
    } catch (e) {
      fim({ok: false});
      throw e;
    }
    fim({ok: true});
    aoFechar();
  };

  return (
    <View style={estilos.fundo}>
      <TVFocusGuideView style={estilos.caixa} trapFocusUp trapFocusDown trapFocusLeft trapFocusRight>
        <ScrollView contentContainerStyle={estilos.conteudo}>
          <Text style={estilos.titulo}>Endereços das listas do Saimo</Text>
          <Text style={estilos.dica}>
            Os endereços que você recebeu do Saimo: canais ao vivo e filmes e séries. Deixe em branco para desligar.
          </Text>
          <Campo rotulo="Canais ao vivo" value={canais} onChangeText={setCanais} hasTVPreferredFocus />
          <Campo rotulo="Filmes e séries" value={filmes} onChangeText={setFilmes} />
          {mensagem ? (
            <View style={estilos.linhaMensagem}>
              {ocupado ? <ActivityIndicator color={cores.acento} style={estilos.progresso} /> : null}
              <Text style={[estilos.mensagem, mensagem.erro && estilos.mensagemErro]}>{mensagem.texto}</Text>
            </View>
          ) : null}
          <View style={estilos.botoes}>
            <BotaoFicha rotulo="Salvar" icone="check" aoEscolher={salvar} />
            <BotaoFicha rotulo="Fechar" icone="close" aoEscolher={() => !ocupado && aoFechar()} />
          </View>
        </ScrollView>
      </TVFocusGuideView>
    </View>
  );
};

const estilos = folha({
  fundo: {...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center'},
  caixa: {
    width: dp(760),
    maxHeight: '92%',
    backgroundColor: '#0b0e14',
    borderWidth: dp(1),
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: dp(24),
  },
  conteudo: {paddingLeft: dp(44), paddingRight: dp(44), paddingTop: dp(36), paddingBottom: dp(32)},
  titulo: {color: cores.texto, fontSize: dp(28), fontWeight: '500'},
  dica: {color: '#a8b4c0', fontSize: dp(18), marginTop: dp(8), marginBottom: dp(4)},
  linhaMensagem: {flexDirection: 'row', alignItems: 'center', marginTop: dp(16)},
  progresso: {marginRight: dp(12)},
  mensagem: {color: '#a8b4c0', fontSize: dp(18), flex: 1},
  mensagemErro: {color: '#ff4d4f'},
  botoes: {flexDirection: 'row', marginTop: dp(24)},
});
