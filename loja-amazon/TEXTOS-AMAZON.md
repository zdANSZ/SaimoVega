# Saimo TV para Fire TV (Vega OS) — textos da Amazon Appstore (pt-BR)

Pacote: `dist/SaimoTV-Vega-3.6.0-aarch64.vpkg` e `-armv7.vpkg` (id `br.com.saimo.vega`, versão 3.6.0).
A cada envio à Appstore, subir o `build-number` do `manifest.toml` (agora 1, nunca enviado).
Imagens: `loja-amazon/capturas-jpg/*.jpg` (1920x1080, sem transparência; os PNG originais estão em `capturas/`)
e `loja-amazon/icones/` (512x512 e 114x114).

## Título
Saimo TV

## Descrição curta
Player de listas M3U e Xtream feito para o controle remoto do Fire TV: canais ao vivo, guia, favoritos e perfis.

## Descrição completa
O Saimo TV é um player de vídeo para as listas que você mesmo adiciona: link M3U, lista com usuário e senha (Xtream) ou arquivo. O app não vende, não inclui e não indica canais, filmes ou séries: você usa o conteúdo a que já tem acesso.

Feito para o controle remoto da TV, sem mouse e sem toque:
• Lista de canais na lateral, sem parar o vídeo, e troca de canal com CH+ e CH−
• Guia de programação (EPG da sua própria lista)
• Filmes e séries das suas listas, com busca
• Rádios
• Favoritos e perfis (até 10), cada um com os seus favoritos e o ponto onde parou
• Controle parental com senha
• Troca automática para outra fonte quando um canal falha
• Conta Saimo opcional: leve favoritos e onde parou entre a TV e o celular (login por QR code)
• Saimo Connect: use o celular como controle remoto

Para começar: abra o app, toque em Ajustes > Minhas listas > Adicionar lista e cole o link da sua lista M3U (usuário e senha são opcionais).

## Recursos (marcadores)
1. Canais ao vivo com lista lateral e guia de programação
2. Suas listas M3U e Xtream, sem conteúdo embutido
3. Favoritos, perfis e controle parental
4. Filmes, séries e rádios das suas listas
5. Conta Saimo opcional e celular como controle (Saimo Connect)

## Notas da versão (primeira publicação, 3.6.0)
Primeira versão do Saimo TV para Fire TV: canais ao vivo com guia, filmes, séries e rádios das suas listas M3U e Xtream, favoritos, perfis, controle parental, Conta Saimo opcional e celular como controle.

## Palavras-chave
player, iptv, m3u, xtream, canais, tv ao vivo, guia de programação, epg, favoritos, perfis, controle remoto

## Dados de cadastro
- Categoria: Entretenimento / Vídeo (a que o console oferecer)
- E-mail de suporte: saimo.tv.gs@gmail.com
- Site: https://saimo-tv.com.br
- Política de privacidade: https://saimo-tv.com.br/privacidade
- Idioma: português (Brasil)
- Dispositivos: Fire TV com Vega OS (armv7 e aarch64)
- Preço: gratuito
- Classificação de conteúdo: a mesma do app de celular (controle parental e trava de adulto no app; o conteúdo vem das listas do usuário)
- Anúncios: não. Compras no app: não.

## Instruções para a revisão (teste do app)
O Saimo TV é um player: não traz conteúdo. Para testar, abra o app, escolha o perfil Principal, vá em Ajustes > Minhas listas > Adicionar lista e digite o link https://saimo-tv.com.br/demo.m3u (vídeos de licença aberta: Big Buck Bunny, Tears of Steel e exemplos da Apple e da Unified Streaming). Depois, abra Ao vivo, OK mostra a lista de canais e OK em um canal reproduz. Tudo funciona pelo controle remoto (setas, OK e Voltar). Não é preciso conta nem login.

## Verificar antes de enviar
- [ ] Declarar uso de dados no console: o app envia estatísticas de uso anônimas (podem ser desligadas em Ajustes) e, com a Conta Saimo, e-mail e progresso.
- [ ] Conferir os limites de caracteres dos campos no Developer Console (cortar a descrição se pedir).
- [ ] Aumentar `build-number` no manifest.toml se já tiver enviado antes.
