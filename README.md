# Saimo TV para Fire TV (Vega OS)

App nativo do Saimo para os Fire TV com Vega OS, em React Native para Vega
(SDK 2.0, RN 0.83). Tem de ser idêntico ao TV Box (SaimoTV-Android): as
medidas em `dp(n)` (src/tema.ts) são os mesmos dp dos layouts do TV Box, que
desenha numa tela lógica de 960x540 como o Vega; os ícones são os mesmos
vetores Material (`src/icones.json`, gerado de `res/drawable/ic_*.xml`); o
fundo é o `fundo_app.jpg` do TV Box.

## Ambiente
- O SDK não aceita caminho com espaço ("SSD 1TB"). Tudo fica numa imagem no SSD,
  `DEV/VegaDev/VegaDev.sparsebundle`, montada em `/Volumes/VegaDev`
  (`hdiutil attach "/Volumes/SSD 1TB/DEV/VegaDev/VegaDev.sparsebundle"`).
  `~/vega` aponta para `/Volumes/VegaDev/vega`; o projeto real está em
  `/Volumes/VegaDev/SaimoVega` (atalho em `DEV/Saimo/SaimoVega`).
- `source ~/vega/env` antes dos comandos `vega`.

## Rodar
- `npm run build:debug` e `vega run-app build/aarch64-debug/saimovega_aarch64.vpkg br.com.saimo.vega.main -d VirtualDevice`
- Aparelho virtual: `vega virtual-device start`.
- Controle remoto: `vda shell "inputd-cli button_press KEY_DOWN"` (KEY_UP/LEFT/RIGHT/ENTER/BACK).
- Print: console do emulador na porta 5554 (`screenrecord screenshot <pasta>`, com o token de `~/.emulator_console_auth_token`); as ferramentas de print do próprio Vega travam no aparelho virtual.
- Pacote da loja: `npm run build:app` → `build/armv7-release/saimovega_armv7.vpkg`.

## Módulos nativos
Declarados em `manifest.toml` ([needs]): async storage (`IAsyncStorage__AsyncStorage_1`), svg (`ISVG_0`),
sistema de arquivos (`IKeplerFileSystem_0`) e mídia (`IW3cmedia_3`). Sem a declaração o módulo chega nulo.
Os serviços de mídia (mediametrics, mediabuffer, mediatransform, audio.stream/control/system, media.server,
playersession) e o teclado (inputmethod) ficam em [wants], como pede a página "Media Player setup" da
Vega 2.0: sem eles o sistema nega a ligação e o vídeo carrega mas não sai.

## Versão de loja
`LOJA = true` (src/versao.ts), como o TV Box da Play e o Roku da loja: sem Apoie, Eventos, addons nem
endereços do Saimo; o conteúdo entra por Minhas listas (M3U ou usuário e senha). Para testar,
`https://saimo-tv.com.br/demo.m3u` (vídeos de licença aberta; é o mesmo link do revisor da Play).

## Código compartilhado
`src/compartilhado/` são cópias de `Saimo-TV/src/utils` (leitorM3u, xtream, classificarM3u): a mesma
leitura de listas do site e das TVs. Mudou lá, copiar de novo (fora do lint).

## Estado
- Etapa 1: menu do topo igual ao do TV Box (ícones Material, avatar, relógio; Apoie/Eventos fora na loja),
  fundo do app, Painel lateral (painel_lateral.xml), Ajustes com Minhas listas, formulário
  Adicionar/Editar lista (dialogo_minha_lista.xml), Início vazio igual ao TV Box. Listas baixadas e lidas
  (M3U e Xtream), canais guardados em /data (kepler-file-system).
- Etapa 2 (Ao vivo): `src/componentes/Player.tsx` (W3C Media + hls.js da Amazon para HLS, URL direta para
  MP4/MKV) e `src/telas/AoVivo.tsx`: canal em tela cheia, ↑/↓ e CH+/CH− trocam de canal, OK abre a lista
  (alvo invisível de tela cheia recebe o foco: sem nada focável o OK não chega como "select"), VOLTAR fecha
  a lista ou sai, faixa com logo/número/nome/servidor por 5 s, fonte que falha passa para a próxima, e canal
  que já tocou e caiu é reaberto no mesmo servidor até 3 vezes antes de desistir. Campos de texto: o teclado
  só abre com OK (como no TV Box); navegando, o campo é um botão que mostra o texto.
- No emulador o som do vídeo falha às vezes (`novaaudiosink ... InvalidArgumentError`): é do emulador;
  a reabertura cobre.
- Reinstalar o pacote de desenvolvimento apaga os dados do app (listas somem).
