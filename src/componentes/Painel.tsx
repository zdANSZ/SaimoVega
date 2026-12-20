import {folha} from '../tema_saimo/folha';
import React, {useEffect, useState} from 'react';
import {BackHandler, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {TVFocusGuideView} from '@amazon-devices/react-native-kepler';
import {Icone, NomeIcone} from './Icone';
import {cores, dp} from '../tema';

/**
 * O painel lateral do TV Box (Painel.kt, painel_lateral.xml, item_painel.xml):
 * todos os menus do app são ele. Abre à direita, escurece o resto, o foco
 * começa no item marcado e VOLTAR fecha.
 */
export interface ItemPainel {
  texto: string;
  detalhe?: string;
  icone?: NomeIcone;
  marcado?: boolean;
  /** Falso: o painel fica aberto depois da ação (ela abre outro, por exemplo). */
  fecha?: boolean;
  /** Mostra o texto inteiro (relatórios). */
  longo?: boolean;
  acao: () => void;
}

interface Estado {
  titulo: string;
  subtitulo?: string;
  itens: ItemPainel[];
  aoFechar?: () => void;
}

let abrir: ((e: Estado | null) => void) | null = null;

export const Painel = {
  mostrar(titulo: string, itens: ItemPainel[], subtitulo?: string, aoFechar?: () => void) {
    abrir?.({titulo, subtitulo, itens, aoFechar});
  },
  fechar() {
    abrir?.(null);
  },
};

/** Uma linha no formato do item_painel.xml (também usada nas listas de Ajustes). */
export const LinhaPainel = ({item, primeiro, aoEscolher, destaque}: {item: ItemPainel; primeiro?: boolean; aoEscolher: () => void; destaque?: boolean}) => {
  const [foco, setFoco] = useState(false);
  const cor = foco ? '#0b0e14' : cores.texto;
  return (
    <Pressable
      role="button"
      aria-label={item.texto}
      hasTVPreferredFocus={primeiro}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[estilos.item, destaque && estilos.itemDestaque, foco && estilos.itemFoco]}>
      {item.icone ? (
        <View style={estilos.itemIcone}>
          <Icone nome={item.icone} tamanho={dp(24)} cor={cor} />
        </View>
      ) : null}
      <View style={estilos.itemTextos}>
        <Text numberOfLines={item.longo ? undefined : 2} style={[estilos.itemTexto, item.longo && estilos.itemTextoLongo, {color: cor}]}>
          {item.texto}
        </Text>
        {item.detalhe ? (
          <Text numberOfLines={item.longo ? undefined : 2} style={[estilos.itemDetalhe, foco && estilos.itemDetalheFoco]}>
            {item.detalhe}
          </Text>
        ) : null}
      </View>
      {item.marcado ? (
        <View style={estilos.marca}>
          <Icone nome="check" tamanho={dp(24)} cor={cor} />
        </View>
      ) : null}
    </Pressable>
  );
};

/** Montado uma vez na raiz do app; Painel.mostrar() o preenche. */
export const PainelRaiz = () => {
  const [estado, setEstado] = useState<Estado | null>(null);
  useEffect(() => {
    abrir = (e) => {
      setEstado((anterior) => {
        if (!e) anterior?.aoFechar?.();
        return e;
      });
    };
    return () => {
      abrir = null;
    };
  }, []);
  useEffect(() => {
    if (!estado) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      Painel.fechar();
      return true;
    });
    return () => sub.remove();
  }, [estado]);
  if (!estado) return null;
  const inicio = Math.max(0, estado.itens.findIndex((i) => i.marcado));
  return (
    <View style={estilos.fundo}>
      <Pressable style={estilos.fora} focusable={false} onPress={() => Painel.fechar()} />
      <TVFocusGuideView style={estilos.painel} trapFocusUp trapFocusDown trapFocusLeft trapFocusRight>
        <Text numberOfLines={2} style={estilos.titulo}>
          {estado.titulo}
        </Text>
        {estado.subtitulo ? <Text style={estilos.subtitulo}>{estado.subtitulo}</Text> : null}
        <ScrollView style={estilos.lista} contentContainerStyle={estilos.listaConteudo}>
          {estado.itens.map((item, i) => (
            <LinhaPainel
              key={`${estado.titulo}-${i}`}
              item={item}
              primeiro={i === inicio}
              aoEscolher={() => {
                if (item.fecha !== false) Painel.fechar();
                item.acao();
              }}
            />
          ))}
        </ScrollView>
        <Text style={estilos.dica}>OK escolhe · VOLTAR fecha</Text>
      </TVFocusGuideView>
    </View>
  );
};

const estilos = folha({
  fundo: {...StyleSheet.absoluteFillObject, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.35)'},
  fora: {flex: 1},
  painel: {
    width: dp(520),
    height: '100%',
    backgroundColor: 'rgba(11,14,20,0.95)',
    borderTopLeftRadius: dp(24),
    borderBottomLeftRadius: dp(24),
    paddingLeft: dp(36),
    paddingTop: dp(44),
    paddingRight: dp(40),
    paddingBottom: dp(32),
  },
  titulo: {color: cores.texto, fontSize: dp(28), fontWeight: '500'},
  subtitulo: {color: '#a8b4c0', fontSize: dp(17), marginTop: dp(6)},
  lista: {flex: 1, marginTop: dp(22)},
  listaConteudo: {paddingVertical: dp(4)},
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: dp(64),
    paddingHorizontal: dp(20),
    paddingVertical: dp(10),
    marginVertical: dp(3),
    borderRadius: dp(12),
  },
  itemFoco: {backgroundColor: cores.texto},
  itemDestaque: {borderWidth: dp(2), borderColor: '#2dd4bf'},
  itemIcone: {marginRight: dp(14)},
  itemTextos: {flex: 1},
  itemTexto: {fontSize: dp(21), fontWeight: '500'},
  itemTextoLongo: {fontSize: dp(18)},
  itemDetalhe: {fontSize: dp(16), color: '#a8b4c0', marginTop: dp(2)},
  itemDetalheFoco: {color: 'rgba(11,14,20,0.8)'},
  marca: {marginLeft: dp(12)},
  dica: {color: 'rgba(255,255,255,0.4)', fontSize: dp(15), marginTop: dp(14)},
});
