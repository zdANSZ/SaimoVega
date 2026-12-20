import {folha} from '../tema_saimo/folha';
import React, {useEffect, useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import {Icone, NomeIcone} from '../componentes/Icone';
import {MinhasListas} from '../core/minhasListas';
import {Enderecos} from '../core/enderecos';
import {AdicionarLista} from './AdicionarLista';
import {cores, dp} from '../tema';

function saudacao(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Botão largo do vazio do TV Box (Início sem lista). */
const BotaoDoVazio = ({rotulo, icone, aoEscolher, focoInicial}: {rotulo: string; icone: NomeIcone; aoEscolher: () => void; focoInicial?: boolean}) => {
  const [foco, setFoco] = useState(false);
  const cor = foco ? '#0b0e14' : cores.texto;
  return (
    <Pressable
      role="button"
      aria-label={rotulo}
      hasTVPreferredFocus={focoInicial}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[estilos.botao, foco && estilos.botaoFoco]}>
      <Icone nome={icone} tamanho={dp(26)} cor={cor} />
      <Text style={[estilos.botaoTexto, {color: cor}]}>{rotulo}</Text>
    </Pressable>
  );
};

export const Inicio = () => {
  const [temLista, setTemLista] = useState<boolean | null>(null);
  const [formulario, setFormulario] = useState(false);
  const [volta, setVolta] = useState(0);
  useEffect(() => {
    // Lista própria ou endereço do Saimo (vindo dos Ajustes, da conta ou do celular pelo Connect).
    const ver = () =>
      Promise.all([MinhasListas.listas(), Enderecos.carregar()]).then(([l]) => setTemLista(l.length > 0 || !!Enderecos.canais || !!Enderecos.filmes));
    ver();
    const a = MinhasListas.aoMudar(ver);
    const b = Enderecos.aoMudar(ver);
    return () => {
      a();
      b();
    };
  }, []);
  if (temLista === null) return null;
  return (
    <View style={estilos.tela}>
      <Text style={estilos.titulo}>{saudacao()}</Text>
      <Text style={estilos.meta}>O que vamos assistir?</Text>
      {temLista ? null : (
        <View style={estilos.vazio}>
          <Text style={estilos.vazioTexto}>
            Bem-vindo ao Saimo! Para começar, adicione a sua lista: o link M3U ou o servidor com usuário e senha.
          </Text>
          <BotaoDoVazio key={volta} rotulo="Adicionar lista (M3U ou usuário e senha)" icone="link" focoInicial aoEscolher={() => setFormulario(true)} />
        </View>
      )}
      {formulario ? (
        <AdicionarLista
          aoFechar={() => {
            setFormulario(false);
            setVolta((v) => v + 1);
          }}
        />
      ) : null}
    </View>
  );
};

const estilos = folha({
  tela: {flex: 1, paddingLeft: dp(56), paddingTop: dp(16)},
  titulo: {color: cores.texto, fontSize: dp(32), fontWeight: '500'},
  meta: {color: cores.acento, fontSize: dp(17), marginTop: dp(4)},
  vazio: {position: 'absolute', left: 0, right: 0, top: dp(110), alignItems: 'center', paddingHorizontal: dp(120)},
  vazioTexto: {color: cores.texto, fontSize: dp(26), textAlign: 'center', lineHeight: dp(36)},
  botao: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: dp(36),
    minWidth: dp(560),
    minHeight: dp(70),
    paddingHorizontal: dp(32),
    borderRadius: dp(16),
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  botaoFoco: {backgroundColor: cores.texto},
  botaoTexto: {fontSize: dp(24), fontWeight: '500', marginLeft: dp(14)},
});
