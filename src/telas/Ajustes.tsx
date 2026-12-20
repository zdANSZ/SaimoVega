import {folha} from '../tema_saimo/folha';
import {Temas} from '../tema_saimo/loja';
import React, {useCallback, useEffect, useState} from 'react';
import {ScrollView, Text, View} from 'react-native';
import {TVFocusGuideView} from '@amazon-devices/react-native-kepler';
import {LinhaPainel, Painel} from '../componentes/Painel';
import {detalheDaLista, MinhaLista, MinhasListas} from '../core/minhasListas';
import {AdicionarLista} from './AdicionarLista';
import {EnderecosSaimo} from './EnderecosSaimo';
import {ContaTela} from './ContaTela';
import {ConnectTela} from './ConnectTela';
import {aoMudarConnect, estadoConnect} from '../core/connect';
import {AdicionarAddon} from './AdicionarAddon';
import {Addons} from '../core/addons';
import type {AddonRecord} from '../compartilhado/addonProtocol';
import {aoMudarConta, estadoConta} from '../core/conta';
import {Enderecos} from '../core/enderecos';
import {MODOS, Regionais, TITULOS, type Modo} from '../core/canaisRegionais';
import {cores, dp} from '../tema';
import {VERSAO} from '../versao';
import {verificarConexao} from '../core/verificarConexao';
import {resumoDeUso} from '../core/uso';

/**
 * Ajustes do TV Box (activity_ajustes.xml, versão de loja): o nome à
 * esquerda e, à direita, as listas à vista e os grupos de ajustes.
 */
export const Ajustes = () => {
  const [listas, setListas] = useState<MinhaLista[]>([]);
  const [formulario, setFormulario] = useState<{editar?: MinhaLista} | null>(null);
  const [enderecos, setEnderecos] = useState(false);
  const [contaAberta, setContaAberta] = useState(false);
  const [connectAberto, setConnectAberto] = useState(false);
  const [connect, setConnect] = useState(estadoConnect());
  useEffect(() => aoMudarConnect(setConnect), []);
  const [addons, setAddons] = useState<AddonRecord[]>([]);
  const [novoAddon, setNovoAddon] = useState(false);
  useEffect(() => {
    const ler = () => Addons.todos().then((l) => setAddons([...l]));
    ler();
    return Addons.aoMudar(ler);
  }, []);
  const abrirAddon = (a: AddonRecord) => {
    setUltima(a.id);
    Painel.mostrar(
      a.manifest.name,
      [
        {texto: a.enabled ? 'Desligar' : 'Ligar', icone: 'check', acao: () => Addons.alternar(a.id)},
        {
          texto: 'Remover',
          icone: 'delete',
          fecha: false,
          acao: () =>
            Painel.mostrar(`Remover "${a.manifest.name}"?`, [
              {texto: 'Sim, remover', icone: 'delete', acao: () => Addons.remover(a.id)},
              {texto: 'Não', icone: 'close', fecha: false, acao: () => abrirAddon(a)},
            ]),
        },
      ],
      a.manifestUrl.replace(/^https?:\/\//, '').slice(0, 60),
      devolverFoco,
    );
  };
  const [conta, setConta] = useState(estadoConta());
  const [uso, setUso] = useState<{plataformas: string; tipos: string; titulos: string[]}>({plataformas: '', tipos: '', titulos: []});
  useEffect(() => {
    resumoDeUso().then(setUso);
  }, [conta]);
  useEffect(() => aoMudarConta(setConta), []);
  const [resumoSaimo, setResumoSaimo] = useState('');
  useEffect(() => {
    const ler = () =>
      Enderecos.carregar().then(() =>
        setResumoSaimo(`Canais: ${Enderecos.canais ? 'ativa' : 'desligada'} · Filmes e séries: ${Enderecos.filmes ? 'ativa' : 'desligada'}`),
      );
    ler();
    return Enderecos.aoMudar(ler);
  }, []);
  /** De que linha o painel ou o formulário saiu: o foco volta a ela ao fechar. */
  const [ultima, setUltima] = useState('adicionar');
  const [volta, setVolta] = useState(0);
  const devolverFoco = () => setVolta((v) => v + 1);
  // Só redesenha: recriar as linhas (volta) logo ao abrir deixava o foco numa linha que
  // não existia mais, e as setas paravam de entrar na lista.
  const [, setRegionaisLidos] = useState(false);
  useEffect(() => {
    Regionais.carregar().then(() => setRegionaisLidos(true));
  }, []);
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

  const testarConexao = () => {
    const fechar = {texto: 'Fechar', icone: 'close' as const, acao: () => undefined};
    Painel.mostrar('Verificando a conexão…', [fechar], 'Aguarde cerca de um minuto', devolverFoco);
    verificarConexao(() => undefined).then(({veredito, linhas}) =>
      // Cada linha do relatório é um item: o foco rola por todas, sem cortar texto.
      Painel.mostrar(
        veredito,
        [
          ...linhas.map((l) => {
            const [titulo, ...resto] = l.texto.split('\n');
            return {
              texto: `${l.ok === null ? '–' : l.ok ? '✓' : '✗'} ${titulo}`,
              detalhe: resto.join('\n') || undefined,
              longo: true,
              fecha: false,
              acao: () => undefined,
            };
          }),
          fechar,
        ],
        undefined,
        devolverFoco,
      ),
    );
  };

  const verMaisAssistidos = () => {
    Painel.mostrar(
      'O que você mais assistiu',
      [{texto: 'Fechar', icone: 'close' as const, acao: () => undefined}],
      uso.titulos.join('\n') || 'Ainda nada',
      devolverFoco,
    );
  };

  const escolherTema = async () => {
    const lista = await Temas.galeria().catch(() => null);
    Painel.mostrar(
      'Temas',
      [
        {texto: 'Padrão do Saimo', detalhe: 'O visual de sempre', marcado: !Temas.atual, acao: () => void Temas.remover()},
        ...(lista ?? []).map((t) => ({
          texto: t.nome,
          detalhe: `por ${t.autor}`,
          marcado: Temas.atual?.id === t.id,
          acao: () => void Temas.aplicar(t.id).catch(() => Painel.mostrar('Não consegui baixar esse tema', [{texto: 'Fechar', icone: 'close' as const, acao: () => undefined}])),
        })),
      ],
      lista ? 'Crie o seu em saimo-tv.com.br/temas' : 'Sem conexão com a galeria agora',
      devolverFoco,
    );
  };

  const escolherRegionais = () => {
    const definir = (m: Modo) => {
      Regionais.definirModo(m).then(() => setVolta((v) => v + 1));
    };
    Painel.mostrar(
      'Canais regionais',
      MODOS.map((m) => ({texto: TITULOS[m], detalhe: m === 'escolher' ? 'No Vega vale a lista inteira; marque as praças no celular ou no site' : undefined, acao: () => definir(m)})),
      'Globo, SBT, Record e Band têm um canal por praça',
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
          <Text style={estilos.secao}>APARÊNCIA</Text>
          <LinhaPainel
            key={`tema-${volta}`}
            item={{texto: 'Temas', detalhe: Temas.atual ? 'Tema em uso' : 'Mudar o visual do Saimo', acao: () => void escolherTema()}}
            aoEscolher={() => void escolherTema()}
          />
          <Text style={estilos.secao}>CONTA</Text>
          <LinhaPainel
            key={`conta-${volta}`}
            primeiro={volta > 0 && ultima === 'conta'}
            item={{
              texto: 'Conta Saimo',
              detalhe: conta.token ? `${conta.email || 'Conectada'} · sincroniza onde parou e as listas` : 'Entrar pelo celular (QR) para sincronizar',
              acao: () => setContaAberta(true),
            }}
            aoEscolher={() => {
              setUltima('conta');
              setContaAberta(true);
            }}
          />
          <LinhaPainel
            key={`connect-${volta}`}
            primeiro={volta > 0 && ultima === 'connect'}
            item={{
              texto: 'Controlar pelo celular',
              detalhe: connect.conectado ? `Conectado a ${connect.nome || connect.celular}` : 'Saimo Connect: o celular vira controle',
              acao: () => setConnectAberto(true),
            }}
            aoEscolher={() => {
              setUltima('connect');
              setConnectAberto(true);
            }}
          />
          <LinhaPainel
            key={`uso-${volta}`}
            item={{texto: 'Horas em todas as plataformas', detalhe: uso.plataformas, acao: () => undefined}}
            aoEscolher={() => undefined}
          />
          <LinhaPainel
            key={`uso-tipos-${volta}`}
            item={{texto: 'Filmes, séries e TV ao vivo', detalhe: uso.tipos, acao: () => verMaisAssistidos()}}
            aoEscolher={() => verMaisAssistidos()}
          />
          <Text style={estilos.secao}>CANAIS REGIONAIS</Text>
          <LinhaPainel
            key={`regionais-${volta}`}
            primeiro={volta > 0 && ultima === 'regionais'}
            item={{
              texto: 'Canais regionais (Globo, SBT, Record e Band)',
              detalhe: TITULOS[Regionais.modo()],
              acao: () => escolherRegionais(),
            }}
            aoEscolher={() => {
              setUltima('regionais');
              escolherRegionais();
            }}
          />
          <Text style={estilos.secao}>MINHAS LISTAS</Text>
          <LinhaPainel
            key={`saimo-${volta}`}
            primeiro={volta > 0 && ultima === 'saimo'}
            item={{texto: 'Endereços das listas do Saimo', detalhe: resumoSaimo, acao: () => setEnderecos(true)}}
            aoEscolher={() => {
              setUltima('saimo');
              setEnderecos(true);
            }}
          />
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
          <Text style={estilos.secao}>ADDONS</Text>
          {addons.map((a) => (
            <LinhaPainel
              key={`${a.id}-${volta}`}
              primeiro={volta > 0 && ultima === a.id}
              item={{
                texto: a.manifest.name,
                detalhe: (a.enabled ? '' : 'Desligado · ') + (a.manifest.description || a.manifest.types.join(', ')).slice(0, 80),
                acao: () => abrirAddon(a),
              }}
              aoEscolher={() => abrirAddon(a)}
            />
          ))}
          <LinhaPainel
            key={`addon-novo-${volta}`}
            primeiro={volta > 0 && ultima === 'addon-novo'}
            item={{texto: 'Adicionar addon Stremio', detalhe: 'Link do manifest.json', acao: () => setNovoAddon(true)}}
            aoEscolher={() => {
              setUltima('addon-novo');
              setNovoAddon(true);
            }}
          />
          <Text style={estilos.secao}>CONEXÃO</Text>
          <LinhaPainel
            key={`conexao-${volta}`}
            primeiro={volta > 0 && ultima === 'conexao'}
            item={{texto: 'Verificar conexão', detalhe: 'Internet, servidor, DNS, bloqueios e velocidade', acao: () => testarConexao()}}
            aoEscolher={() => {
              setUltima('conexao');
              testarConexao();
            }}
          />
        </ScrollView>
      </TVFocusGuideView>
      {novoAddon ? (
        <AdicionarAddon
          aoFechar={() => {
            setNovoAddon(false);
            devolverFoco();
          }}
        />
      ) : null}
      {connectAberto ? (
        <ConnectTela
          aoFechar={() => {
            setConnectAberto(false);
            devolverFoco();
          }}
        />
      ) : null}
      {contaAberta ? (
        <ContaTela
          aoFechar={() => {
            setContaAberta(false);
            devolverFoco();
          }}
        />
      ) : null}
      {enderecos ? (
        <EnderecosSaimo
          aoFechar={() => {
            setEnderecos(false);
            devolverFoco();
          }}
        />
      ) : null}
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

const estilos = folha({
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
