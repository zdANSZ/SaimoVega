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
Declarados em `manifest.toml` ([needs]): async storage (`IAsyncStorage__AsyncStorage_1`) e svg (`ISVG_0`). Sem a declaração o módulo chega nulo.

## Estado
- Etapa 1: menu do topo igual ao do TV Box, Início, Ajustes (endereços), armazenamento, foco do controle.
