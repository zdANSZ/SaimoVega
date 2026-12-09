import React, {useEffect, useState} from 'react';
import {ImageBackground, StatusBar, StyleSheet, View} from 'react-native';
import {BarraDoTopo, Aba} from './componentes/BarraDoTopo';
import {Inicio} from './telas/Inicio';
import {Ajustes} from './telas/Ajustes';
import {Aviso} from './telas/Aviso';
import {Enderecos} from './core/enderecos';
import {cores} from './tema';

function horaAgora(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const App = () => {
  const [pronto, setPronto] = useState(false);
  const [aba, setAba] = useState<Aba>('inicio');
  const [relogio, setRelogio] = useState(horaAgora());
  const [, setVersao] = useState(0);

  useEffect(() => {
    Enderecos.carregar().then(() => setPronto(true));
    const sair = Enderecos.aoMudar(() => setVersao((v) => v + 1));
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
        return <Aviso titulo="On Demand" texto="Filmes, séries, animes e doramas da sua lista aparecem aqui." />;
      case 'favoritos':
        return <Aviso titulo="Favoritos" texto="Os canais, filmes e séries que você marcar aparecem aqui." />;
      case 'buscar':
        return <Aviso titulo="Buscar" texto="Busque canais, filmes e séries." />;
      case 'eventos':
        return <Aviso titulo="Eventos" texto="Os jogos nos canais da sua lista, com o placar ao vivo." />;
      case 'radios':
        return <Aviso titulo="Rádios" texto="As rádios da sua lista." />;
      case 'apoie':
        return <Aviso titulo="Apoie o Saimo" texto="O Saimo é gratuito e mantido por quem usa." />;
      case 'perfil':
        return <Aviso titulo="Perfis" texto="Quem está assistindo?" />;
      default:
        return <Inicio abrirAjustes={() => setAba('ajustes')} />;
    }
  };

  return (
    <ImageBackground source={require('./assets/fundo_app.jpg')} resizeMode="cover" style={estilos.app}>
      <StatusBar hidden />
      <BarraDoTopo aba={aba} aoEscolher={setAba} relogio={relogio} />
      {pronto ? <View style={estilos.conteudo}>{tela()}</View> : null}
    </ImageBackground>
  );
};

const estilos = StyleSheet.create({
  app: {flex: 1, backgroundColor: cores.fundo},
  conteudo: {flex: 1},
});
