import React, {useCallback, useEffect, useState} from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {TVFocusGuideView} from '@amazon-devices/react-native-kepler';
import {LinhaPainel, Painel} from '../componentes/Painel';
import {detalheDaLista, MinhaLista, MinhasListas} from '../core/minhasListas';
import {AdicionarLista} from './AdicionarLista';
import {cores, dp} from '../tema';
import {VERSAO} from '../versao';

/**
 * Ajustes do TV Box (activity_ajustes.xml, versão de loja): o nome à
 * esquerda e, à direita, as listas à vista e os grupos de ajustes.
 */
export const Ajustes = () => {
  const [listas, setListas] = useState<MinhaLista[]>([]);
  const [formulario, setFormulario] = useState<{editar?: MinhaLista} | null>(null);
  /** De que linha o painel ou o formulário saiu: o foco volta a ela ao fechar. */
  const [ultima, setUltima] = useState('adicionar');
  const [volta, setVolta] = useState(0);
  const devolverFoco = () => setVolta((v) => v + 1);
  const recarregar = useCallback(() => {
    MinhasListas.listas().then((l) => setListas([...l]));
  }, []);
  useEffect(() => {
    recarregar();
    return MinhasListas.aoMudar(recarregar);
  }, [recarregar]);

  const abrirLista = (l: MinhaLista) => {
    setUltima(l.id);
    Painel.mostrar(
      l.nome,
      [
        {texto: 'Editar nome e link', detalhe: l.link, icone: 'link', acao: () => setFormulario({editar: l}), fecha: true},
        {
          texto: 'Atualizar',
          icone: 'replay',
          acao: () => {
            MinhasListas.atualizar(l.id).catch(() => undefined);
          },
        },
        {texto: l.ativa ? 'Desativar' : 'Ativar', icone: 'check', acao: () => MinhasListas.alternar(l.id)},
        {
          texto: 'Remover',
          icone: 'delete',
          fecha: false,
          acao: () =>
            Painel.mostrar(`Remover "${l.nome}"?`, [
              {texto: 'Sim, remover', detalhe: 'O link e os canais desta lista são apagados', icone: 'delete', acao: () => MinhasListas.remover(l.id)},
              {texto: 'Não', icone: 'close', fecha: false, acao: () => abrirLista(l)},
            ]),
        },
      ],
      detalheDaLista(l),
      devolverFoco,
    );
  };

  return (
    <View style={estilos.tela}>
      <View style={estilos.coluna}>
        <Text style={estilos.titulo}>Ajustes</Text>
        <Text style={estilos.sobre}>{`Saimo TV ${VERSAO}`}</Text>
      </View>
      <TVFocusGuideView autoFocus style={estilos.lista}>
        <ScrollView contentContainerStyle={estilos.listaConteudo}>
          <Text style={estilos.secao}>MINHAS LISTAS</Text>
          {listas.map((l) => (
            <LinhaPainel
              key={`${l.id}-${volta}`}
              primeiro={volta > 0 && ultima === l.id}
              item={{texto: l.nome, detalhe: (l.ativa ? '' : 'Desativada · ') + detalheDaLista(l), acao: () => abrirLista(l)}}
              aoEscolher={() => abrirLista(l)}
            />
          ))}
          <LinhaPainel
            key={`adicionar-${volta}`}
            item={{texto: 'Adicionar lista', detalhe: 'Link M3U, ou usuário e senha', acao: () => setFormulario({})}}
            destaque={listas.length === 0}
            primeiro={volta === 0 || ultima === 'adicionar'}
            aoEscolher={() => {
              setUltima('adicionar');
              setFormulario({});
            }}
          />
        </ScrollView>
      </TVFocusGuideView>
      {formulario ? (
        <AdicionarLista
          editar={formulario.editar}
          aoFechar={() => {
            setFormulario(null);
            recarregar();
            devolverFoco();
          }}
        />
      ) : null}
    </View>
  );
};

const estilos = StyleSheet.create({
  tela: {flex: 1, flexDirection: 'row', paddingLeft: dp(64), paddingRight: dp(64), paddingTop: dp(48)},
  coluna: {width: dp(360)},
  titulo: {color: cores.texto, fontSize: dp(38), fontWeight: '500'},
  sobre: {color: '#a8b4c0', fontSize: dp(17), marginTop: dp(14), lineHeight: dp(25)},
  lista: {flex: 1},
  listaConteudo: {paddingBottom: dp(48)},
  secao: {
    color: cores.acento,
    fontSize: dp(15),
    fontWeight: '500',
    letterSpacing: dp(1.2),
    paddingLeft: dp(20),
    paddingTop: dp(22),
    paddingBottom: dp(6),
  },
});
