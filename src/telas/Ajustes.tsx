import React, {useState} from 'react';
import {StyleSheet, Text, TextInput, View} from 'react-native';
import {Botao} from '../componentes/Botao';
import {Enderecos} from '../core/enderecos';
import {cores, fontes, medidas, s} from '../tema';

/** Ajustes > Listas: os dois endereços no formato do Saimo. */
export const Ajustes = () => {
  const [canais, setCanais] = useState(Enderecos.canais);
  const [filmes, setFilmes] = useState(Enderecos.filmes);
  const [recado, setRecado] = useState('');
  const [focado, setFocado] = useState<'canais' | 'filmes' | null>(null);
  const salvar = async () => {
    await Enderecos.definir(canais, filmes);
    setCanais(Enderecos.canais);
    setFilmes(Enderecos.filmes);
    setRecado('Endereços salvos.');
  };
  return (
    <View style={estilos.tela}>
      <Text style={estilos.titulo}>Listas</Text>
      <Text style={estilos.ajuda}>
        Informe o endereço da lista de canais e o da lista de filmes e séries. Deixe um campo em branco para desligar
        aquela lista.
      </Text>
      <Text style={estilos.rotulo}>Canais</Text>
      <TextInput
        testID="campo-canais"
        style={[estilos.campo, focado === 'canais' && estilos.campoFocado]}
        onFocus={() => setFocado('canais')}
        onBlur={() => setFocado(null)}
        value={canais}
        onChangeText={setCanais}
        placeholder="https://..."
        placeholderTextColor={cores.textoSecundario}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Text style={estilos.rotulo}>Filmes e séries</Text>
      <TextInput
        testID="campo-filmes"
        style={[estilos.campo, focado === 'filmes' && estilos.campoFocado]}
        onFocus={() => setFocado('filmes')}
        onBlur={() => setFocado(null)}
        value={filmes}
        onChangeText={setFilmes}
        placeholder="https://..."
        placeholderTextColor={cores.textoSecundario}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <View style={estilos.linha}>
        <Botao testID="salvar" rotulo="Salvar" aoEscolher={salvar} estilo={estilos.botao} />
        {recado ? <Text style={estilos.recado}>{recado}</Text> : null}
      </View>
    </View>
  );
};

const estilos = StyleSheet.create({
  tela: {paddingHorizontal: medidas.margem, paddingTop: s(60)},
  titulo: {color: cores.texto, fontSize: fontes.titulo, fontWeight: '700'},
  ajuda: {color: cores.textoSecundario, fontSize: fontes.normal, marginTop: s(18), maxWidth: s(1800), lineHeight: s(51)},
  rotulo: {color: cores.texto, fontSize: fontes.normal, marginTop: s(48), marginBottom: s(15)},
  campo: {
    width: s(1650),
    height: s(108),
    borderRadius: medidas.raio,
    backgroundColor: cores.fundoCartao,
    borderWidth: 2,
    borderColor: cores.borda,
    color: cores.texto,
    fontSize: fontes.normal,
    paddingHorizontal: s(36),
    paddingVertical: 0,
    textAlignVertical: 'center',
  },
  campoFocado: {borderColor: cores.acento, backgroundColor: cores.fundoCartaoFoco},
  linha: {flexDirection: 'row', alignItems: 'center', marginTop: s(54)},
  botao: {backgroundColor: 'rgba(255,255,255,0.12)'},
  recado: {color: cores.acento, fontSize: fontes.normal, marginLeft: s(36)},
});
