import {folha} from '../tema_saimo/folha';
import React, {useState} from 'react';
import {Pressable, Text, TextInput, TextInputProps, View} from 'react-native';
import {Icone, NomeIcone} from './Icone';
import {cores, dp} from '../tema';

/** Botão das fichas e diálogos do TV Box (style BotaoListas / botao_ficha.xml). */
export const BotaoFicha = ({
  rotulo,
  icone,
  aoEscolher,
  focoInicial,
}: {
  rotulo: string;
  icone?: NomeIcone;
  aoEscolher: () => void;
  focoInicial?: boolean;
}) => {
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
      {icone ? (
        <View style={estilos.botaoIcone}>
          <Icone nome={icone} tamanho={dp(22)} cor={cor} />
        </View>
      ) : null}
      <Text style={[estilos.botaoTexto, {color: cor}]}>{rotulo}</Text>
    </Pressable>
  );
};

/**
 * Campo de texto do TV Box (bg_campo.xml): focado ganha o contorno ciano.
 * Como no TV Box, o teclado só abre com OK: navegando com o controle o campo
 * é um botão que mostra o texto; o OK troca pelo TextInput já focado.
 */
export const Campo = (props: TextInputProps & {rotulo: string}) => {
  const [foco, setFoco] = useState(false);
  const [editando, setEditando] = useState(false);
  // Depois de digitar, o foco volta para este mesmo campo.
  const [voltou, setVoltou] = useState(false);
  const valor = props.value ?? '';
  const mostrado = props.secureTextEntry ? '•'.repeat(valor.length) : valor;
  return (
    <View>
      <Text style={estilos.campoRotulo}>{props.rotulo}</Text>
      {editando ? (
        <TextInput
          {...props}
          autoFocus
          placeholder={props.placeholder ?? props.rotulo}
          placeholderTextColor="rgba(255,255,255,0.4)"
          autoCapitalize="none"
          autoCorrect={false}
          onSubmitEditing={(e) => {
            setEditando(false);
            props.onSubmitEditing?.(e);
          }}
          onBlur={(e) => {
            setEditando(false);
            props.onBlur?.(e);
          }}
          style={[estilos.campo, estilos.campoFoco]}
        />
      ) : (
        <Pressable
          role="button"
          aria-label={props.rotulo}
          onFocus={() => setFoco(true)}
          onBlur={() => setFoco(false)}
          hasTVPreferredFocus={voltou || props.hasTVPreferredFocus}
          onPress={() => {
            setVoltou(true);
            setEditando(true);
          }}
          style={[estilos.campo, foco && estilos.campoFoco]}>
          <Text
            numberOfLines={1}
            style={[estilos.campoTexto, !mostrado && estilos.campoVazio]}>
            {mostrado || (props.placeholder ?? props.rotulo)}
          </Text>
        </Pressable>
      )}
    </View>
  );
};

const estilos = folha({
  botao: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: dp(56),
    paddingHorizontal: dp(24),
    marginRight: dp(12),
    borderRadius: dp(10),
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  botaoFoco: {backgroundColor: cores.texto},
  botaoIcone: {marginRight: dp(10)},
  botaoTexto: {fontSize: dp(20), fontWeight: '500'},
  campoRotulo: {color: '#a8b4c0', fontSize: dp(16), marginTop: dp(16)},
  campo: {
    marginTop: dp(6),
    padding: dp(14),
    borderRadius: dp(12),
    borderWidth: dp(3),
    borderColor: 'transparent',
    backgroundColor: 'rgba(255,255,255,0.12)',
    color: cores.texto,
    fontSize: dp(20),
  },
  campoTexto: {color: cores.texto, fontSize: dp(20)},
  campoVazio: {color: 'rgba(255,255,255,0.4)'},
  campoFoco: {borderColor: cores.acento, backgroundColor: 'rgba(255,255,255,0.15)'},
});
