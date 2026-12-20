import {folha} from '../tema_saimo/folha';
import React, {useEffect, useState} from 'react';
import {BackHandler, Image, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {TVFocusGuideView} from '@amazon-devices/react-native-kepler';
import {BotaoFicha, Campo} from '../componentes/Controles';
import {AVATARES, imagemDoAvatar, MAX_PERFIS, Perfil, Perfis, PRINCIPAL} from '../core/perfis';
import {cores, dp} from '../tema';

const Avatar = ({avatar, nome, tamanho}: {avatar: string; nome: string; tamanho: number}) => {
  const img = imagemDoAvatar(avatar);
  return (
    <View style={[estilos.avatar, {width: tamanho, height: tamanho, borderRadius: tamanho * 0.22}]}>
      {img ? (
        <Image source={img} style={{width: tamanho, height: tamanho}} resizeMode="contain" />
      ) : (
        <Text style={estilos.inicial}>{nome[0] || '?'}</Text>
      )}
    </View>
  );
};

const CartaoPerfil = ({p, primeiro, aoEscolher, rotulo}: {p: {nome: string; avatar: string}; primeiro?: boolean; aoEscolher: () => void; rotulo?: string}) => {
  const [foco, setFoco] = useState(false);
  return (
    <Pressable
      role="button"
      aria-label={p.nome}
      hasTVPreferredFocus={primeiro}
      onFocus={() => setFoco(true)}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[estilos.cartao, foco && estilos.cartaoFoco]}>
      <View style={[estilos.moldura, foco && estilos.molduraFoco]}>
        <Avatar avatar={p.avatar} nome={p.nome} tamanho={dp(110)} />
      </View>
      <Text numberOfLines={1} style={[estilos.nome, foco && {color: cores.texto}]}>
        {rotulo ?? p.nome}
      </Text>
    </Pressable>
  );
};

/** Um avatar na grade: focar já escolhe (como as temporadas na ficha). */
const EscolhaAvatar = ({a, escolhido, aoEscolher}: {a: string; escolhido: boolean; aoEscolher: () => void}) => {
  const [foco, setFoco] = useState(false);
  return (
    <Pressable
      role="button"
      aria-label={a}
      onFocus={() => {
        setFoco(true);
        aoEscolher();
      }}
      onBlur={() => setFoco(false)}
      onPress={aoEscolher}
      style={[estilos.escolhaAvatar, escolhido && estilos.escolhido, foco && estilos.escolhaFoco]}>
      <Avatar avatar={a} nome={a} tamanho={dp(54)} />
    </Pressable>
  );
};

/** Criar ou editar: nome e avatar. */
const Formulario = ({editar, aoFechar}: {editar?: Perfil; aoFechar: () => void}) => {
  const [nome, setNome] = useState(editar?.nome ?? '');
  const [avatar, setAvatar] = useState(editar?.avatar ?? AVATARES[Math.floor(Math.random() * AVATARES.length)]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      aoFechar();
      return true;
    });
    return () => sub.remove();
  }, [aoFechar]);
  return (
    <View style={estilos.fundo}>
      <TVFocusGuideView style={estilos.caixa} trapFocusUp trapFocusDown trapFocusLeft trapFocusRight>
        <ScrollView>
          <Text style={estilos.titulo}>{editar ? 'Editar perfil' : 'Novo perfil'}</Text>
          <Campo rotulo="Nome" value={nome} onChangeText={(t) => setNome(t.slice(0, 20))} hasTVPreferredFocus />
          <View style={estilos.botoes}>
            <BotaoFicha
              rotulo="Salvar"
              icone="check"
              aoEscolher={async () => {
                if (editar) await Perfis.editar(editar.id, nome, avatar);
                else await Perfis.criar(nome, avatar);
                aoFechar();
              }}
            />
            {editar && editar.id !== PRINCIPAL ? (
              <BotaoFicha
                rotulo="Apagar perfil"
                icone="delete"
                aoEscolher={async () => {
                  await Perfis.apagar(editar.id);
                  aoFechar();
                }}
              />
            ) : null}
            <BotaoFicha rotulo="Fechar" icone="close" aoEscolher={aoFechar} />
          </View>
          <Text style={estilos.dica}>Avatar (é escolhido ao passar por ele)</Text>
          <View style={estilos.avatares}>
            {AVATARES.map((a) => (
              <EscolhaAvatar key={a} a={a} escolhido={a === avatar} aoEscolher={() => setAvatar(a)} />
            ))}
          </View>
        </ScrollView>
      </TVFocusGuideView>
    </View>
  );
};

/**
 * "Quem está assistindo?" (PerfisActivity do TV Box): a grade de perfis e
 * "Gerenciar perfis" (criar, renomear, trocar avatar, apagar). Trocar de perfil
 * troca favoritos e onde parou.
 */
export const PerfisTela = ({aoEscolher}: {aoEscolher: () => void}) => {
  const [lista, setLista] = useState(Perfis.lista());
  const [gerenciar, setGerenciar] = useState(false);
  const [form, setForm] = useState<{editar?: Perfil} | null>(null);
  useEffect(() => Perfis.aoMudar(() => setLista([...Perfis.lista()])), []);
  const ativo = Perfis.ativo().id;
  return (
    <View style={estilos.tela}>
      <Text style={estilos.pergunta}>{gerenciar ? 'Gerenciar perfis' : 'Quem está assistindo?'}</Text>
      <Text style={estilos.sub}>{gerenciar ? 'Escolha um perfil para editar' : 'Favoritos e onde parou são de cada perfil'}</Text>
      <View style={estilos.grade}>
        {lista.map((p, i) => (
          <CartaoPerfil
            key={p.id}
            p={p}
            primeiro={gerenciar ? i === 0 : p.id === ativo}
            aoEscolher={() => {
              if (gerenciar) setForm({editar: p});
              else Perfis.escolher(p.id).then(aoEscolher);
            }}
          />
        ))}
        {gerenciar && lista.length < MAX_PERFIS ? (
          <CartaoPerfil p={{nome: '+', avatar: ''}} rotulo="Adicionar perfil" aoEscolher={() => setForm({})} />
        ) : null}
      </View>
      <View style={estilos.rodape}>
        <BotaoFicha rotulo={gerenciar ? 'Pronto' : 'Gerenciar perfis'} icone={gerenciar ? 'check' : 'edit_perfil'} aoEscolher={() => setGerenciar((g) => !g)} />
      </View>
      {form ? <Formulario editar={form.editar} aoFechar={() => setForm(null)} /> : null}
    </View>
  );
};

/** O avatar do perfil ativo (menu do topo). */
export const AvatarDoPerfil = ({tamanho}: {tamanho: number}) => {
  const [p, setP] = useState(Perfis.ativo());
  useEffect(() => Perfis.aoMudar(() => setP(Perfis.ativo())), []);
  return <Avatar avatar={p.avatar} nome={p.nome} tamanho={tamanho} />;
};

const estilos = folha({
  tela: {flex: 1, alignItems: 'center', paddingTop: dp(50)},
  pergunta: {color: cores.texto, fontSize: dp(36), fontWeight: '700'},
  sub: {color: 'rgba(255,255,255,0.62)', fontSize: dp(16), marginTop: dp(8)},
  grade: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: dp(36), paddingHorizontal: dp(60)},
  cartao: {width: dp(140), margin: dp(10), alignItems: 'center', paddingVertical: dp(6)},
  cartaoFoco: {},
  moldura: {borderRadius: dp(26), borderWidth: dp(4), borderColor: 'transparent'},
  molduraFoco: {borderColor: cores.texto, transform: [{scale: 1.06}]},
  avatar: {overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center'},
  inicial: {color: cores.acento, fontSize: dp(40), fontWeight: '500'},
  nome: {marginTop: dp(10), color: 'rgba(255,255,255,0.7)', fontSize: dp(17), fontWeight: '500'},
  rodape: {marginTop: dp(24)},
  fundo: {...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center'},
  caixa: {width: dp(760), maxHeight: '92%', padding: dp(36), backgroundColor: '#0b0e14', borderRadius: dp(24)},
  titulo: {color: cores.texto, fontSize: dp(28), fontWeight: '500'},
  dica: {color: '#a8b4c0', fontSize: dp(16), marginTop: dp(14)},
  avatares: {flexDirection: 'row', flexWrap: 'wrap', marginTop: dp(6)},
  escolhaAvatar: {margin: dp(4), padding: dp(3), borderRadius: dp(14), borderWidth: dp(3), borderColor: 'transparent'},
  escolhido: {borderColor: cores.acento},
  escolhaFoco: {borderColor: cores.texto, transform: [{scale: 1.1}]},
  botoes: {flexDirection: 'row', marginTop: dp(20)},
});
