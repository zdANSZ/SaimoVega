import {lugarDoMenu} from './tema_saimo/disposicao';
import {FundoDaTela} from './componentes/FundoDaTela';
import {folha} from './tema_saimo/folha';
import {arquivo, Temas} from './tema_saimo/loja';
import {EfeitosDoTema} from './tema_saimo/Efeitos';
import React, {useEffect, useRef, useState} from 'react';
import {aoComando, avisarEstado, iniciarConnect, informarTela} from './core/connect';
import {ImageBackground, StatusBar, View, StyleSheet} from 'react-native';
import {BarraDoTopo, Aba} from './componentes/BarraDoTopo';
import {Inicio} from './telas/Inicio';
import {Ajustes} from './telas/Ajustes';
import {AoVivo} from './telas/AoVivo';
import {Aviso} from './telas/Aviso';
import {OnDemand} from './telas/OnDemand';
import {Ficha, PedidoDeVideo} from './telas/Ficha';
import {PlayerVod} from './telas/PlayerVod';
import {FavoritosTela} from './telas/FavoritosTela';
import {BuscaTela} from './telas/BuscaTela';
import {RadiosTela} from './telas/RadiosTela';
import {PerfisTela} from './telas/PerfisTela';
import {Perfis} from './core/perfis';
import type {Titulo} from './core/listaVod';
import {PainelRaiz} from './componentes/Painel';
import {cores} from './tema';
import {iniciarConta} from './core/conta';
import {iniciarMedicao, marcar} from './core/medicao';
import {VERSAO} from './versao';

iniciarMedicao(VERSAO);

function horaAgora(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Nomes de tela do Connect (os mesmos do TV Box e das TVs) e as abas daqui. */
const ABA_DO_CONNECT: Record<string, Aba> = {
  inicio: 'inicio',
  aovivo: 'aovivo',
  ondemand: 'ondemand',
  favoritos: 'favoritos',
  radios: 'radios',
  busca: 'buscar',
  ajustes: 'ajustes',
};
const TELA_DO_CONNECT: Partial<Record<Aba, string>> = {
  inicio: 'home',
  aovivo: 'live',
  ondemand: 'ondemand',
  favoritos: 'favorites',
  radios: 'radios',
  buscar: 'search',
  ajustes: 'settings',
};

export const App = () => {
  const [pronto, setPronto] = useState(false);
  const [aba, setAba] = useState<Aba>('inicio');
  const [relogio, setRelogio] = useState(horaAgora());
  /** On Demand: a ficha aberta e o vídeo tocando (telas cheias, sem o menu do topo). */
  const [ficha, setFicha] = useState<Titulo | null>(null);
  const [video, setVideo] = useState<PedidoDeVideo | null>(null);
  const [canalInicial, setCanalInicial] = useState<string | undefined>(undefined);
  /** Rádio tocando em tela cheia (sem o menu do topo). */
  const [radioCheia, setRadioCheia] = useState(false);

  const [geracao, setGeracao] = useState(Temas.geracao);
  useEffect(() => {
    // Refazer a tela pararia o vídeo ou a rádio: com algo tocando (ou digitando na busca), o tema novo espera.
    const parar = Temas.aoMudar(() => {
      if (!tocando.current) setGeracao(Temas.geracao);
    });
    let pararDeVigiar = () => {};
    void Temas.carregar().then(() => {
      pararDeVigiar = Temas.vigiar();
    });
    return () => {
      parar();
      pararDeVigiar();
    };
  }, []);
  const tocando = useRef(false);
  tocando.current = !!video || aba === 'buscar' || aba === 'aovivo' || (aba === 'radios' && radioCheia);
  useEffect(() => {
    if (!tocando.current) setGeracao(Temas.geracao);
  }, [video, aba, radioCheia]);

  // Saimo Connect: o celular manda abrir telas, sintonizar, voltar e ir ao início.
  const vivo = useRef({aba, ficha, video});
  vivo.current = {aba, ficha, video};
  useEffect(() => {
    informarTela(() => {
      const {aba: a, video: v, ficha: f} = vivo.current;
      return {
        mode: v ? 'vod' : a === 'aovivo' ? 'live' : 'idle',
        playing: !!v || a === 'aovivo',
        screen: v ? 'player' : f ? 'ficha' : TELA_DO_CONNECT[a] ?? a,
        title: v ? v.titulo.titulo : f ? f.titulo : undefined,
      };
    });
    void iniciarConnect();
    return aoComando((m) => {
      const t = String(m.t ?? '');
      if (t === 'abrir') {
        const destino = ABA_DO_CONNECT[String(m.tela ?? '')];
        if (destino) {
          setVideo(null);
          setFicha(null);
          setAba(destino);
        }
      } else if (t === 'tune' && typeof m.channel === 'string') {
        setVideo(null);
        setFicha(null);
        // Já no Ao vivo, a própria tela troca de canal (ouve o mesmo comando).
        if (vivo.current.aba !== 'aovivo') {
          setCanalInicial(m.channel);
          setAba('aovivo');
        }
      } else if (t === 'key') {
        const code = String(m.code ?? '');
        if (code === 'HOME') {
          setVideo(null);
          setFicha(null);
          setAba('inicio');
        } else if (code === 'BACK') {
          const {video: v, ficha: f, aba: a} = vivo.current;
          if (v) setVideo(null);
          else if (f) setFicha(null);
          else if (a !== 'inicio') setAba('inicio');
        }
      }
    });
  }, []);
  useEffect(() => {
    avisarEstado();
  }, [aba, ficha, video]);
  useEffect(() => {
    marcar('tela', {aba});
  }, [aba]);
  
  useEffect(() => {
    void iniciarConta();
    // Perfis carregados antes da primeira tela; com 2 ou mais, abre em "Quem está assistindo?".
    Perfis.carregar().then(() => {
      if (Perfis.lista().length >= 2) setAba('perfil');
      setPronto(true);
    });
    const sair = () => undefined;
    const t = setInterval(() => setRelogio(horaAgora()), 15000);
    return () => {
      sair();
      clearInterval(t);
    };
  }, []);

  const tela = () => {
    switch (aba) {
      case 'ajustes':
        return <Ajustes />;
      case 'aovivo':
        return <Aviso titulo="Ao vivo" texto="Os canais da sua lista aparecem aqui." />;
      case 'ondemand':
        return <OnDemand aoEscolher={(e) => setFicha(e.titulo)} />;
      case 'favoritos':
        return (
          <FavoritosTela
            aoAbrirCanal={(nome) => {
              setCanalInicial(nome);
              setAba('aovivo');
            }}
            aoEscolher={setFicha}
          />
        );
      case 'buscar':
        return (
          <BuscaTela
            aoAbrirCanal={(nome) => {
              setCanalInicial(nome);
              setAba('aovivo');
            }}
            aoEscolher={setFicha}
          />
        );
      case 'eventos':
        return <Aviso titulo="Eventos" texto="Os jogos nos canais da sua lista, com o placar ao vivo." />;
      case 'radios':
        return <RadiosTela aoTelaCheia={setRadioCheia} />;
      case 'apoie':
        return <Aviso titulo="Apoie o Saimo" texto="O Saimo é gratuito e mantido por quem usa." />;
      case 'perfil':
        return <PerfisTela aoEscolher={() => setAba('inicio')} />;
      default:
        return <Inicio />;
    }
  };

  if (video) {
    return (
      <View style={estilos.app}>
        <StatusBar hidden />
        <PlayerVod key={`${video.titulo.id}-${video.temporada}-${video.episodio}`} pedido={video} aoSair={() => setVideo(null)} />
      </View>
    );
  }

  if (ficha) {
    return (
      <View style={estilos.app}>
        <StatusBar hidden />
        <Ficha titulo={ficha} aoVoltar={() => setFicha(null)} aoTocar={setVideo} />
        <PainelRaiz />
      </View>
    );
  }

  // Ao vivo é tela cheia, sem o menu do topo (como a MainActivity do TV Box); VOLTAR volta ao Início.
  if (aba === 'aovivo') {
    return (
      <View style={estilos.app}>
        <StatusBar hidden />
        <AoVivo
          canalInicial={canalInicial}
          aoIrPara={(destino) => {
            setCanalInicial(undefined);
            setAba(destino);
          }}
          aoSair={() => {
            setCanalInicial(undefined);
            setAba('inicio');
          }}
        />
        <PainelRaiz />
      </View>
    );
  }

  const temaFundo = Temas.atual?.tema.fundo;
  const imagemDoTema = arquivo(temaFundo?.imagem);
  const escurecer = temaFundo?.escurecer ?? 0;
  return (
    <ImageBackground
      key={geracao}
      // Tema sem imagem: fica a cor de fundo dele, não a foto de sempre.
      source={imagemDoTema ? {uri: imagemDoTema} : temaFundo ? undefined : require('./assets/fundo_app.jpg')}
      resizeMode="cover"
      style={estilos.app}>
      <StatusBar hidden />
      {escurecer > 0 ? <View style={[StyleSheet.absoluteFill, {backgroundColor: `rgba(0,0,0,${escurecer})`}]} /> : null}
      <FundoDaTela />
      {/* Rádio tocando em tela cheia: some o menu, a tela da rádio continua a mesma (não reinicia). */}
      {/* O tema pode pôr o menu em qualquer beirada: ele e a tela dividem o espaço, um nunca cobre o outro. */}
      <View style={{flex: 1, flexDirection: direcaoDoMenu()}}>
        {aba === 'radios' && radioCheia ? null : <BarraDoTopo aba={aba} aoEscolher={setAba} relogio={relogio} />}
        {pronto ? <View style={estilos.conteudo}>{tela()}</View> : null}
      </View>
      <EfeitosDoTema />
      <PainelRaiz />
    </ImageBackground>
  );
};

const direcaoDoMenu = () =>
  ({topo: 'column', baixo: 'column-reverse', esquerda: 'row', direita: 'row-reverse'} as const)[lugarDoMenu()?.beirada ?? 'topo'];

const estilos = folha({
  app: {flex: 1, backgroundColor: cores.fundo},
  conteudo: {flex: 1},
});
