import {folha} from '../tema_saimo/folha';
import React, {useRef, useState} from 'react';
import {Acumulo, estourarEm} from '../tema_saimo/Efeitos';
import {Pressable, Text, View, ViewStyle} from 'react-native';
import {cores, fontes, medidas, s} from '../tema';

interface Props {
  rotulo: string;
  aoEscolher: () => void;
  ativo?: boolean;
  focoInicial?: boolean;
  estilo?: ViewStyle;
  aoFocar?: () => void;
  testID?: string;
}

/**
 * Botão em pílula para o controle remoto: no foco ganha fundo claro e texto
 * escuro (o padrão das outras TVs do Saimo); "ativo" marca a aba aberta.
 */
export const Botao = ({rotulo, aoEscolher, ativo, focoInicial, estilo, aoFocar, testID}: Props) => {
  const [focado, setFocado] = useState(false);
  const caixa = useRef<View>(null);
  return (
    <Pressable
      testID={testID}
      role="button"
      aria-label={rotulo}
      hasTVPreferredFocus={focoInicial}
      onFocus={() => {
        setFocado(true);
        aoFocar?.();
      }}
      onBlur={() => setFocado(false)}
      onPress={() => {
        estourarEm(caixa.current);
        aoEscolher();
      }}
      style={[estilos.base, ativo && estilos.ativo, estilo, focado && estilos.focado]}>
      <View ref={caixa}>
        <Acumulo em="botoes" />
        <Text style={[estilos.texto, focado && estilos.textoFocado]}>{rotulo}</Text>
      </View>
    </Pressable>
  );
};

const estilos = folha({
  base: {
    paddingHorizontal: s(42),
    paddingVertical: s(18),
    borderRadius: medidas.raioPilula,
    backgroundColor: 'transparent',
  },
  ativo: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  focado: {
    backgroundColor: cores.texto,
    transform: [{scale: 1.06}],
  },
  texto: {
    color: cores.texto,
    fontSize: fontes.normal,
    fontWeight: '500',
  },
  textoFocado: {
    color: cores.textoNoAcento,
  },
});
