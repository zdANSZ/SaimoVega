import {folha} from '../tema_saimo/folha';
import React, {useState} from 'react';
import {ActivityIndicator, BackHandler, ScrollView, StyleSheet, Text, View} from 'react-native';
import {TVFocusGuideView} from '@amazon-devices/react-native-kepler';
import {BotaoFicha, Campo} from '../componentes/Controles';
import {MinhaLista, MinhasListas} from '../core/minhasListas';
import {linkDoFormulario} from '../compartilhado/xtream';
import {cores, dp} from '../tema';

/**
 * "Adicionar lista" / "Editar lista" do TV Box (dialogo_minha_lista.xml): link
 * M3U ou servidor, usuário e senha opcionais (Xtream) e um nome.
 */
export const AdicionarLista = ({editar, aoFechar}: {editar?: MinhaLista; aoFechar: (mudou: boolean) => void}) => {
  const [link, setLink] = useState(editar?.link ?? '');
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [nome, setNome] = useState(editar?.nome ?? '');
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{texto: string; erro: boolean} | null>(null);

  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!ocupado) aoFechar(false);
      return true;
    });
    return () => sub.remove();
  }, [ocupado, aoFechar]);

  const confirmar = async () => {
    if (ocupado) return;
    const r = linkDoFormulario(link, usuario, senha);
    if ('erro' in r) {
      setMensagem({texto: r.erro, erro: true});
      return;
    }
    setOcupado(true);
    setMensagem({texto: 'Baixando a lista…', erro: false});
    try {
      if (editar) await MinhasListas.editar(editar.id, nome, r.link);
      else await MinhasListas.adicionar(r.link, nome);
      aoFechar(true);
    } catch (e) {
      setMensagem({texto: e instanceof Error ? e.message : 'Não consegui adicionar essa lista', erro: true});
      setOcupado(false);
    }
  };

  return (
    <View style={estilos.fundo}>
      <TVFocusGuideView style={estilos.caixa} trapFocusUp trapFocusDown trapFocusLeft trapFocusRight>
        <ScrollView contentContainerStyle={estilos.conteudo}>
          <Text style={estilos.titulo}>{editar ? 'Editar lista' : 'Adicionar lista'}</Text>
          <Text style={estilos.dica}>
            Cole o link da sua lista M3U: só isso já basta. Usuário e senha são opcionais, para listas que pedem login.
          </Text>
          <Campo rotulo="Link da lista (M3U) ou servidor" value={link} onChangeText={setLink} hasTVPreferredFocus />
          <Campo
            rotulo="Usuário — opcional (deixe em branco se a sua lista é só um link)"
            placeholder="Usuário"
            value={usuario}
            onChangeText={setUsuario}
          />
          <Campo rotulo="Senha — opcional" placeholder="Senha" value={senha} onChangeText={setSenha} secureTextEntry />
          <Campo rotulo="Nome (opcional)" value={nome} onChangeText={setNome} />
          {mensagem ? (
            <View style={estilos.linhaMensagem}>
              {ocupado ? <ActivityIndicator color={cores.acento} style={estilos.progresso} /> : null}
              <Text style={[estilos.mensagem, mensagem.erro && estilos.mensagemErro]}>{mensagem.texto}</Text>
            </View>
          ) : null}
          <View style={estilos.botoes}>
            <BotaoFicha rotulo={editar ? 'Salvar' : 'Adicionar'} icone="check" aoEscolher={confirmar} />
            <BotaoFicha rotulo="Fechar" icone="close" aoEscolher={() => !ocupado && aoFechar(false)} />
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
