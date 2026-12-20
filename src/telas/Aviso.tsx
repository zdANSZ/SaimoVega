import {folha} from '../tema_saimo/folha';
import React from 'react';
import {Text, View} from 'react-native';
import {Botao} from '../componentes/Botao';
import {cores, fontes, medidas, s} from '../tema';

interface Props {
  titulo: string;
  texto: string;
  acao?: {rotulo: string; aoEscolher: () => void};
}

/** Tela de recado: título, explicação e, se houver, um botão para resolver. */
export const Aviso = ({titulo, texto, acao}: Props) => (
  <View style={estilos.caixa}>
    <Text style={estilos.titulo}>{titulo}</Text>
    <Text style={estilos.texto}>{texto}</Text>
    {acao ? (
      <View style={estilos.acao}>
        <Botao rotulo={acao.rotulo} aoEscolher={acao.aoEscolher} estilo={estilos.botao} />
      </View>
    ) : null}
  </View>
);

const estilos = folha({
  caixa: {paddingHorizontal: medidas.margem, paddingTop: s(120)},
  titulo: {color: cores.texto, fontSize: fontes.titulo, fontWeight: '700'},
  texto: {color: cores.textoSecundario, fontSize: fontes.subtitulo, marginTop: s(24), maxWidth: s(1800), lineHeight: s(60)},
  acao: {flexDirection: 'row', marginTop: s(60)},
  botao: {backgroundColor: 'rgba(255,255,255,0.12)'},
});
