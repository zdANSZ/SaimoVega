import React from 'react';
import {Aviso} from './Aviso';
import {Enderecos} from '../core/enderecos';

function saudacao(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export const Inicio = ({abrirAjustes}: {abrirAjustes: () => void}) => {
  const temLista = !!(Enderecos.canais || Enderecos.filmes);
  return temLista ? (
    <Aviso titulo={saudacao()} texto="O que vamos assistir? Use o menu do topo para ir ao Ao vivo ou ao On Demand." />
  ) : (
    <Aviso
      titulo={`${saudacao()}! Bem-vindo ao Saimo`}
      texto="Para começar, informe em Ajustes o endereço da sua lista de canais e o da lista de filmes e séries."
      acao={{rotulo: 'Ir para Ajustes', aoEscolher: abrirAjustes}}
    />
  );
};
