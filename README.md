# Saimo TV para Fire TV (Vega OS)

App nativo do Saimo para os Fire TV com Vega OS, em React Native para Vega
(SDK 2.0, RN 0.83). Tem de ser idêntico ao TV Box (SaimoTV-Android): as
medidas em `dp(n)` (src/tema.ts) são os mesmos dp dos layouts do TV Box, que
desenha numa tela lógica de 960x540 como o Vega; os ícones são os mesmos
vetores Material (`src/icones.json`, gerado de `res/drawable/ic_*.xml`); o
fundo é o `fundo_app.jpg` do TV Box.

## Temas (23/12/2026)
Fileiras seguem `layout.fileiras`, o foco usa a cor do tema e cartões deitados usam a imagem deitada do título
(`src/core/fundos.ts`). Sem fontes próprias e sem sons.

**Ao vivo em painéis** (`layout.aoVivo`): `src/telas/PaineisAoVivo.tsx`; esquerda com o canal em tela cheia abre.
A programação vem de `src/core/guia.ts`.


## Ao vivo: filtro de lista

- **Filtro de lista no Ao vivo:** escolha todas as listas ou só uma que você colocou (lista principal, "Minhas listas" ou addon de canais). Pílula acima da lista de canais: OK passa para a próxima.

## Ao vivo: fonte lembrada por canal

Cada canal abre na última fonte que você assistiu nele (a que tocou ou a que você escolheu), por perfil. Guardada pelo endereço, não pelo número; se ela saiu do catálogo, volta à primeira. Se ela não abrir, a troca automática passa pelas outras, dando a volta. `src/core/fonteDoCanal.ts`.

## Saimo Connect: procura leve do celular

`src/core/connect.ts`: a cada minuto a TV tenta só o último celular usado. A rede inteira é procurada 20 s depois
de abrir o app, a cada 10 min se não houver vídeo tocando, e sempre que a tela "Controlar pelo celular" é aberta
(8 endereços por vez). Testes em `test/connect.spec.ts`.

## Ambiente
- O SDK não aceita caminho com espaço ("SSD 1TB"). Tudo fica numa imagem no SSD,
  `DEV/VegaDev/VegaDev.sparsebundle`, montada em `/Volumes/VegaDev`
  (`hdiutil attach "/Volumes/SSD 1TB/DEV/VegaDev/VegaDev.sparsebundle"`).
  `~/vega` aponta para `/Volumes/VegaDev/vega`; o projeto real está em
  `/Volumes/VegaDev/SaimoVega` (atalho em `DEV/Saimo/SaimoVega`).
- `export PATH="/Volumes/VegaDev/vega/bin:$PATH"` antes dos comandos `vega` e do `npm run build:release`.

## Rodar
- `npm run build:debug` e `vega run-app build/aarch64-debug/saimovega_aarch64.vpkg br.com.saimo.vega.main -d VirtualDevice`
- Aparelho virtual: `vega virtual-device start`.
- Controle remoto: `vda shell "inputd-cli button_press KEY_DOWN"` (KEY_UP/LEFT/RIGHT/ENTER/BACK).
- Print: console do emulador na porta 5554 (`screenrecord screenshot <pasta>`, com o token de `~/.emulator_console_auth_token`); as ferramentas de print do próprio Vega travam no aparelho virtual.
- Lista de teste com filmes e série: um .m3u servido no Mac e aberto no aparelho virtual por `http://10.0.2.2:<porta>/`.
- Pacote da loja: `npm run build:release` → `build/armv7-release/saimovega_armv7.vpkg` e `build/aarch64-release/saimovega_aarch64.vpkg`
  (cópias com a versão em `dist/`). Versão em `manifest.toml` ([package] version) e `src/versao.ts`; a cada envio à
  Appstore, aumentar `build-number`. O ícone e as imagens da loja vão no Developer Console (fora do pacote).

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
- Etapa 3 (On Demand): `src/core/listaVod.ts` (mesma lógica do tv-native: conta Xtream pela API —
  get_vod_streams/get_series, episódios só ao abrir a série com get_series_info —, lista .m3u comum separando
  filmes e episódios dos canais; guardado em /data/vod-<id>.json, atualizado a cada 12 h; adulto fica fora),
  `src/telas/OnDemand.tsx` (activity_pagina.xml: título focado em destaque com a imagem ao fundo, fileiras
  "Continuar assistindo" e as categorias da lista; capas de item_capa.xml em `src/componentes/Capa.tsx`;
  volta ao mesmo cartão ao sair da ficha), `src/telas/Ficha.tsx` (activity_ficha.xml: capa, selos,
  Assistir/Continuar/Do começo, sinopse, temporadas em pílulas e episódios em cartões com o progresso) e
  `src/telas/PlayerVod.tsx` (barra com tempo; OK pausa; ◀/▶ 10 s no toque e, segurando, 30 s, 60 s e 2 min por
  passo — as teclas só movem o ponto e o vídeo pula uma vez, 0,6 s depois de soltar; fonte que falha passa para
  a próxima; fim do episódio abre o seguinte). De onde parou em `src/core/progresso.ts` (chave pelo nome do
  título, não pelo id).
- `[network-traffic-policy.cleartext] allowed-domains = ["*"]` no manifest: sem isso o player recusa
  `http://` ("Invalid or insecure URI scheme"), e quase toda lista de IPTV usa http.
- Lista do Saimo e sincronia (13/12, pedido do Gabriel, como a Roku da loja): Ajustes ganhou "Conta Saimo"
  (`src/telas/ContaTela.tsx` + `src/core/conta.ts`: QR do `/v1/tv/pedir`, confere `/v1/tv/estado`, pacote
  `{t:"dados"}` com onde parou, endereços das listas do Saimo e Minhas listas de link; PUT/GET `/v1/dados`, a cada
  15 min e 5 min depois de mudar algo) e "Endereços das listas do Saimo" (`src/telas/EnderecosSaimo.tsx`, confere
  `catalogo.txt`/`indice.txt` antes de salvar, mesmo cifrado e ainda não salvo). Canais do Saimo:
  `src/core/canaisSaimo.ts` (catalogo.txt, Adulto
  fora). Filmes e séries do Saimo: `src/core/acervoSaimo.ts` (fichas.txt; fontes de `filmes-<letra>.txt` e
  episódios de `series-<letra>[-n].txt` só ao abrir), fileiras por gênero no On Demand. Ainda sem perfis,
  favoritos e addons.
- Addons (13/12): Ajustes › ADDONS (`src/telas/AdicionarAddon.tsx`, `src/core/addons.ts`, registros iguais aos do site
  em `saimo_addons_v1`, protocolo em `src/compartilhado/addonProtocol.ts`). Addon de canais (tipo que não é filme
  nem série, ex. Fenix TV) entra no Ao vivo (`src/compartilhado/addonCanais.ts`, vídeo pedido ao sintonizar);
  catálogos de filmes e séries viram fileiras no On Demand (`src/core/vodAddons.ts`: episódios pelo /meta, fontes
  pelo /stream de todos os addons, só link direto). Addons vão e vêm na Conta Saimo (mesma junção do site).
- Favoritos (13/12): `src/core/favoritos.ts` (canais pelo nome, filmes/séries com os dados da ficha) e a aba
  Favoritos (`src/telas/FavoritosTela.tsx`: canal abre no Ao vivo, título abre a ficha). Favoritar: botão na ficha;
  no Ao vivo, a tecla ≡ do controle (no pacote de desenvolvimento ela abre o menu do React Native). Vão e vêm na
  Conta Saimo (favCanais/favTitulos). Ao vivo ganhou o vigia: fonte que não toca em 20 s passa para a próxima.
- Saimo Connect (13/12): `src/core/connect.ts` + Ajustes › Controlar pelo celular (`src/telas/ConnectTela.tsx`). O
  app não abre porta: como nas TVs Samsung/LG, o celular deixa a 8999 aberta (TvReversa, "sala" para Fire TV) e a
  TV liga em `ws://<celular>:8999/tv`. A TV acha o celular sozinha: pega o próprio IP (`keplerscript-netmgr-lib`,
  serviço `com.amazon.network.service` e privilégio net-info no manifest) e procura na rede /24 quem responde
  `{"app":"saimo-celular"}`; o último fica guardado. Conversa igual: tvhello, hello/welcome, ping/pong, state,
  `dados` (sincronia nos dois sentidos, mesmo pacote da Conta Saimo) e comandos (abrir tela, tune, ↑/↓/CH no Ao
  vivo, ◀/▶/OK/seek/play/pause no player, Voltar e Início). Testado: celular no emulador + Fire TV virtual
  (`adb forward tcp:8999 tcp:8999` no celular; o Fire TV acha 10.0.2.2). Com o emulador do celular ligado, o `vda`
  precisa de `-s emulator-5554`.
- Busca e Rádios (13/12): `src/telas/BuscaTela.tsx` (canais do Saimo e das listas, filmes/séries do Saimo e das
  listas; o "Escrever"/pesquisa do celular pelo Connect escreve no campo) e `src/telas/RadiosTela.tsx` +
  `src/core/radios.ts` (radios.txt do endereço de canais e rádios das listas; tocando em tela cheia, ▲▼ trocam).
  No emulador as rádios (AAC/MP3 ao vivo) dão "Internal data stream error" — o mesmo problema de som do emulador;
  conferir num Fire TV de verdade.
- Perfis (13/12, docs/perfis.md): `src/core/perfis.ts` + `src/telas/PerfisTela.tsx` ("Quem está assistindo?" com 2+
  perfis, gerenciar: criar/editar/apagar com nome e avatar; o avatar ativo fica no menu do topo). Favoritos e onde
  parou usam a chave com `@<id>` fora do principal; o pacote de sincronia (conta e Connect) leva `perfis` e
  `perfisRemovidos`. Ainda sem PIN e sem perfil Kids.
- No emulador o som do vídeo falha às vezes (`novaaudiosink ... InvalidArgumentError`): é do emulador;
  a reabertura cobre.
- Reinstalar o pacote de desenvolvimento apaga os dados do app (listas somem).

## Listas cifradas

Endereços de listas do Saimo que publicam a pasta cifrada são lidos cifrados (formato em SaimoCatalogos/docs/listas-cifradas.md), inclusive `mix-canais.pages.dev` e `mix-filmes.pages.dev`. Fire TV: `src/core/cofre.ts` e `cofreCifra.ts` (o mesmo de Samsung/LG); a chave é gerada por `scripts/chaves.mjs` antes do build e não vai para o Git.

## Loja Amazon
Textos, capturas (1920x1080) e ícones para o Developer Console em `loja-amazon/` (ver `TEXTOS-AMAZON.md`). Os PNG originais das capturas ficam só no disco (`loja-amazon/capturas/`, fora do Git).

## Favoritos e Continuar resistem à troca de fontes (17/12)

- Favoritos e "Continue assistindo" reencontram o título no acervo de hoje (id do TMDB, depois nome normalizado): mudar fonte, letra ou grafia não quebra mais o atalho. Favorito de Saimo/addon não reaproveita mais as fontes guardadas.

## Canais regionais (17/12)
Modos Agrupar/Todos (Escolher mostra tudo). Ver SaimoPlayer/docs/canais-regionais.md.

## Rádios: filtros
A lista `radios.txt` agora vem como `nome|endereço|logo|estilo|uf`. A tela de rádios filtra por estilo (15 estilos) e por estado, com fileiras "Rádios de <UF>"; sem as colunas novas, o estilo sai do nome da rádio.

## 3.8.0 (19/12/2026)

- **Verificar conexão** no fim dos Ajustes: internet, hora, servidor do Saimo, listas, DNS, proxy e velocidade, com relatório (contrato: SaimoPlayer `docs/verificar-conexao.md`).
- **Estatísticas pela conta**: horas por plataforma, horas de filmes, séries e TV ao vivo, e o que mais foi assistido (contrato: SaimoPlayer `docs/tempo-assistido.md`). Vai dentro do pacote que já era sincronizado, sem pedido novo ao Cloudflare. Conteúdo adulto não entra na lista.

## 3.8.0, correção (19/12/2026)

- Ícone do app na tela inicial (`assets/image/icone.png`, 16:9, declarado no `manifest.toml`).
- Filmes e séries que começam com número ou símbolo voltam a ter fonte (`filmes-%23.txt`).
- Busca só roda quando a digitação para e não refaz os nomes a cada letra; `marcas.txt` (5 MB) deixa de ser interpretado inteiro ao abrir um filme.
- Setas: subir volta à aba atual do menu, e os Ajustes não perdem mais o foco ao abrir.

## 3.8.1

- "Verificar conexão" diz o que travou, por quê e como resolver.

## Catálogo grande sem travar

O watchdog do Vega fecha o app se a thread do JS ficar uns 10 s ocupada. Regra: laço no catálogo vai por `src/core/lotes.ts` (`emLotes`, `objetosEmLotes`), filmes e séries das listas ficam no disco um por linha, e avisos repetidos viram uma recarga só (On Demand). Testes em `test/lotes.spec.ts` e `test/listaVod.spec.ts`.

## Temas (`.saimo`)

**Atualização sozinha** (`Temas.vigiar`): ao abrir e a cada 15 min compara a `marca` do tema em uso com a da galeria e aplica a nova. Com vídeo, rádio ou busca na tela, espera sair (teste: `test/temas.spec.ts`).

Ajustes › Aparência › Temas. O Vega pede ao servidor da conta o tema já resolvido (`/v1/temas/:id/aparelho?app=vega`): cores (`tema_saimo/folha.ts` no lugar do `StyleSheet.create`), fundo, menu (ordem, esconder, textos, ícones), efeitos de fundo, passante, estouro ao escolher e neve nos cartões. Nada por cima de vídeo. Limite de 45 partículas por efeito. Sem vídeo de fundo, sons e fontes do tema.

**Interface pelo tema**: `src/tema_saimo/disposicao.tsx` põe o menu na beirada ou no canto e dá as medidas
dos cartões; as barras do tema valem no player de filmes e séries.

**3.11.0:** no Ao vivo valem o painel atrás do cartão do canal e o selo do tema; no player de filmes, o
ícone de tocar/pausar. `src/componentes/FundoDaTela.tsx` mostra a imagem do título em foco na tela
inteira, por trás do menu de lado.
