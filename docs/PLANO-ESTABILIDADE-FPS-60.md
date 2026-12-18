# Plano de estabilidade de 60 FPS — S.A.R.A.S. Caller

## Objetivo

Manter a transmissão o mais próximo possível de 60 FPS reais, identificando em qual etapa os quadros são perdidos e reagindo antes que filas e atrasos se acumulem. 60 FPS correspondem a aproximadamente 16,67 ms por quadro. Esse orçamento não é ping nem latência total da rede.

## Arquitetura de conexão

- Topologia P2P em estrela: o desktop transmissor abre uma conexão WebRTC direta e independente para cada espectador.
- Espectadores não retransmitem mídia e não formam malha entre si.
- PeerJS permanece na sinalização; WebRTC transporta diretamente áudio e vídeo.
- ICE usa seis servidores STUN públicos configurados (Cloudflare e Google STUN 0–4) como opções redundantes para descoberta de candidatos.
- Não há TURN, SFU ou servidor de retransmissão de mídia. Não adicionar serviço que exija cartão, cobrança ou custo.
- STUN não transporta mídia e não contorna todo NAT simétrico, firewall restritivo ou bloqueio de UDP; algumas redes podem impedir P2P direto.
- Android permanece somente espectador (watch-only).
- O upload agregado cresce com o número de espectadores, pois cada um recebe seu fluxo direto próprio.

## Perfis e prioridade

Tetos internos: 1080p60 = 6 Mbps; 720p60 = 4 Mbps; 1080p30 = 4,5 Mbps; 720p30 = 2,5 Mbps. A ordem de adaptação é 1080p60 → 720p60 → 1080p30 → 720p30, respeitando os limites escolhidos pelo transmissor. O sender usa `degradationPreference = maintain-framerate` para priorizar FPS e reduzir resolução antes de sacrificar quadros. O bitrate também respeita a estimativa de banda por espectador.

## Pipeline que será medido separadamente

1. Captura: taxa solicitada, dimensões e taxa informada pela track.
2. Entrada no WebRTC: contadores e FPS de `media-source`, quando expostos.
3. Codificação: `framesEncoded`, `framesPerSecond`, `totalEncodeTime`, encoder/codec e limitação indicada pelo navegador.
4. Envio: `framesSent`, bitrate, atraso médio de fila de pacotes e banda estimada.
5. Rede/ICE: rota selecionada, RTT, jitter e perda.
6. Recepção: FPS recebido, quadros decodificados/descartados e freezes.
7. Exibição: quadros apresentados e FPS do elemento de vídeo.

Não confundir FPS do jogo, captura, codificação, envio, recepção, decodificação e apresentação. O navegador/Chromium controla parte da captura, composição e encoder; uma página não pode obrigar o sistema a produzir 60 quadros se a fonte ou o navegador não os entrega.

## Método implementado nesta etapa

- A captura solicita `frameRate: { ideal: f, max: f }`; isso já existia. Agora o relatório registra taxa solicitada, taxa efetiva reportada, dimensões e limites/capacidades da track quando disponíveis.
- A amostragem do transmissor separa FPS derivado dos contadores, FPS informado por `media-source`, FPS codificado por delta, FPS informado por `outbound-rtp`, FPS enviado e quadros descartados pelo encoder quando disponíveis.
- O relatório registra duração da janela e número de quadros codificados nessa janela.
- `encodeMsPerFrameWindowAverage` é média da janela entre amostras (normalmente cerca de 2 s), não p95/p99. Não apresentar como máximo ou percentil.
- O analista local aponta possível gargalo de captura quando a taxa informada fica abaixo da solicitada e possível gargalo de encoder quando a captura entrega mais quadros do que a codificação ou o navegador sinaliza limitação por CPU.
- Mantém a ordem FPS-first e `maintain-framerate`; não fabrica quadros com timers nem adiciona fila artificial.

## Por que não aplicar fila manual ou WebCodecs agora

A fonte atual é `getDisplayMedia()` conectada ao pipeline WebRTC/PeerJS. O código não possui pipeline próprio com `MediaStreamTrackProcessor`/Worker em que uma fila de tamanho 1 possa ser aplicada com segurança. Impor timers ou descartar frames fora desse pipeline pode aumentar atraso ou duplicar o controle do navegador. WebCodecs exigiria pipeline próprio de codificação, packetização e transporte; fica para experimento futuro, não para esta rodada.

## Limitações

- `getDisplayMedia()` depende do navegador, sistema, compositor, superfície capturada e permissões.
- `framesPerSecond`, `encoderImplementation`, `powerEfficientEncoder` e estatísticas de descarte variam entre navegadores.
- A média de encode por janela não revela p95/p99 nem toda a fila interna do encoder.
- FPS baixo no espectador pode vir de rede, decoder, compositor ou tela; precisa ser correlacionado com as fases anteriores.
- 60 FPS estáveis não são garantidos por configuração; o objetivo é medir, adaptar e evitar piora desnecessária.

## Plano de teste

1. Desktop → desktop em 1080p60 e 720p60.
2. Comparar RX 6700 XT e RTX 4070 nos lados disponíveis.
3. Testar um e depois múltiplos espectadores, observando upload agregado.
4. Repetir com jogo, vídeo em tela cheia e janela normal.
5. Desktop → Android (watch-only).
6. Comparar captura, codificação, envio, recepção, decodificação, exibição, codec/encoder, rota ICE, RTT, jitter, perda, freezes e perfil aplicado.
7. Só propor mudança de pipeline após identificar a fase limitante nos relatórios reais.

## Estado em 2026-12-18

- Arquitetura P2P/STUN e este plano registrados no branch `feat/p2p-star-stun-resilience`.
- Instrumentação inicial de captura/encoder implementada e scripts inline validados.
- Testes reais e comparação AMD/NVIDIA pendentes.
- PR #13 permanece draft; nenhuma integração à `main`, publicação ou deploy foi realizada.
