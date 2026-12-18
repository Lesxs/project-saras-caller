# Auditoria técnica — Sarascale (project-saras-caller)

> Documento vivo de continuidade. Atualizar este arquivo em toda alteração relevante integrada à `main`.
> Última revisão: 2026-12-02.

## 1. Escopo e identidade

- Repositório: [Lesxs/project-saras-caller](https://github.com/Lesxs/project-saras-caller)
- Produto: Sarascale, aplicação web/PWA para transmissão de tela/áudio por WebRTC.
- Branch de produção: `main`.
- Este documento cobre somente este repositório. Não confundir com S.A.R.A.S. Desktop ou outros projetos.
- Arquitetura observada: aplicação estática centrada em `index.html`, com `manifest.webmanifest` e `sw.js`; sinalização/descoberta usa PeerJS e tópicos ntfy.sh; mídia é transportada por WebRTC.
- Como aplicação web, depende das APIs e decisões internas do navegador. Não presumir acesso direto ao Windows Graphics Capture, Media Foundation, filas internas do encoder ou temporização de callbacks internos.

## 2. Estado atual confirmado na main

Último commit de produto auditado nesta revisão:
- `8d9a0ca58dc4e09eb649b5810b7e836eaaef98f9` — **Add bounded transmission session diagnostics**.
- PR #2: https://github.com/Lesxs/project-saras-caller/pull/2
- Integrado em 2026-12-02 por squash.
- Arquivo de produto alterado pelo PR: somente `index.html` (187 adições, 14 remoções).

### 2.1 Funcionalidades preexistentes preservadas

A aplicação já possui fluxo de transmissão e espectador baseado em WebRTC/PeerJS, descoberta/sinalização via ntfy.sh, seleção de parâmetros de transmissão, estatísticas WebRTC e adaptação de perfil por espectador. O PR #2 acrescentou instrumentação ao fluxo existente; não substituiu o transporte nem implementou um novo encoder.

### 2.2 Implementado no PR #2 — diagnóstico por sessão

- Abre um registro técnico quando uma transmissão começa.
- Registra tempo relativo baseado em `performance.now()` e horário de início.
- Limita o histórico a 1.800 linhas e aproximadamente 180 KB de caracteres; descarta linhas antigas ao exceder o limite.
- Persiste localmente apenas o relatório mais recente em `localStorage` (`tp_diag_last_v1`), para consulta após parar/recarregar.
- Disponibiliza botão de cópia durante a transmissão e para o último relatório após encerrá-la.
- Usa Clipboard API com fallback de cópia via `document.execCommand('copy')`.
- Finaliza o relatório ao parar, cancelar a captura ou sair/recarregar a página.

### 2.3 Eventos registrados

- Sessão e captura: início, captura pronta, mute/unmute, faixa encerrada e cancelamento.
- Configurações: resolução, FPS reportado, bitrate, prioridade, preferência de codec, visibilidade, áudio e user-agent técnico.
- Sinalização e conexões: sinalização pronta/aberta/desconectada/erro, espectador aceito, encerramento/erro de chamada, encerramento do canal de controle e estado da conexão WebRTC.
- Adaptação: mudança de perfil para baixo/cima e alterações de configuração.
- Execução: visibilidade da página, intervalo/atraso do agendador de estatísticas e duração da coleta de estatísticas.

### 2.4 Métricas incluídas quando o navegador as disponibiliza

- Origem de mídia: FPS da fonte reportado via WebRTC.
- Transmissor: FPS codificado/enviado, tempo médio de codificação por quadro, bitrate, bitrate de saída disponível, RTT, motivo de limitação de qualidade, estimativa de quadros não codificados, implementação do encoder e codec.
- Espectador: FPS recebido, decodificado e, quando suportado, exibido; quadros descartados na apresentação; perda, jitter, RTT e congelamentos.
- A métrica de apresentação usa `getVideoPlaybackQuality()` quando disponível e é enviada junto às estatísticas remotas.

### 2.5 Privacidade e limites

- O relatório não registra nomes de participantes, IDs de peer/sala, IPs, SDP, ICE candidates, tokens ou credenciais.
- O user-agent é registrado como informação técnica do navegador.
- A plataforma web não expõe de forma padronizada tempos internos de callback de captura, conversão, GPU readback nem profundidade da fila interna do encoder. Esses campos não são inventados.
- `STATS_SCHEDULER` mede o agendamento de `getStats()`; não representa o callback interno de captura.
- FPS da fonte depende de existir PeerConnection/sender para um espectador; sem espectador, o relatório indica espera em vez de fabricar uma medição.
- `getVideoPlaybackQuality()` pode não existir em todos os navegadores.

### 2.6 Validação realizada e pendente

Realizado:
- Sintaxe do JavaScript inline compilada/verificada com sucesso.
- Revisão do diff confirmou que o PR #2 alterou somente `index.html`.
- PR #2 foi integrado à `main`.

Pendente:
- Teste real de transmissão com um segundo dispositivo como espectador.
- Teste durante gameplay por alguns minutos, observando estabilidade e possíveis quedas.
- Coleta e análise do relatório real antes de propor otimizações de FPS.

**Importante:** a integração do diagnóstico não comprova melhoria de FPS nem estabilidade real em rede. Nenhuma otimização de encoder/qualidade foi implementada pelo PR #2.

## 3. CI / GitHub Actions — situação verificada em 2026-12-02

- O commit `8d9a0ca` teve uma execução `pages build and deployment` concluída com sucesso em 2026-12-02.
- Isso comprova a execução/publicação do GitHub Pages, não uma validação completa de código.
- O workflow `S.A.R.A.S - Validate and Build` aparece no histórico em execuções de uma branch de trabalho, mas não foi confirmado como workflow ativo na `main` nesta auditoria.
- A PR #1, que propõe `.github/workflows/ci.yml`, permanece aberta como draft e **não está integrada à main**. Portanto, não tratar sua pipeline como ativa na produção.
- Próxima melhoria de engenharia recomendada: configurar e validar CI na `main` para sintaxe, testes automatizados, build e verificação dos artefatos, sem confundir isso com teste real de transmissão.

## 4. Propostas ainda não integradas

### PR #1 — draft, não faz parte da main

- PR: https://github.com/Lesxs/project-saras-caller/pull/1
- Estado consultado: aberta, draft, não merged.
- Propõe workflow de validação/build, política adaptativa separada, autoteste local WebRTC, ajustes de interface/diretório e alterações de cache PWA.
- Esses itens são propostas daquela branch. Não afirmar que estão em produção nem depender deles até revisão, validação e merge explícitos.
- Antes de reaproveitar qualquer parte, comparar a branch com a `main` atual e verificar compatibilidade com as mudanças posteriores.

## 5. Próximas etapas técnicas

1. Executar teste real com transmissor e espectador em dispositivos distintos e coletar o relatório da sessão.
2. Analisar separadamente captura/origem, codificação, envio, rede, recepção, decodificação e apresentação.
3. Identificar gargalo sustentado com evidências e intervalos de tempo; não concluir por um único FPS médio.
4. Implementar uma alteração pequena e direcionada por vez, preservando qualidade visual e estabilidade.
5. Repetir o mesmo cenário de teste e comparar antes/depois.
6. Configurar CI confiável na `main` e documentar seus resultados. CI não substitui teste real em dispositivos/redes.

## 6. Regras obrigatórias para futuras alterações grandes

Para cada mudança relevante que for proposta para integração:

1. Trabalhar em branch própria e abrir PR para revisão, sempre que possível.
2. Atualizar este documento no mesmo PR da alteração de produto.
3. Registrar: data, objetivo, motivo/evidência, arquivos e módulos alterados, comportamento anterior/novo, commit/PR, validações executadas e seus resultados, testes reais pendentes, limitações, riscos e plano de reversão.
4. Distinguir explicitamente **implementado**, **validado automaticamente**, **testado em uso real**, **pendente** e **apenas planejado**.
5. Não declarar sucesso de performance sem medição comparável.
6. Após merge, registrar o SHA final da `main` e confirmar que a auditoria também foi integrada.
7. Não apagar o histórico anterior: acrescentar uma nova entrada datada e corrigir informações antigas somente quando houver evidência.

## 7. Modelo de registro para cada entrega futura

```md
### AAAA-MM-DD — Título da alteração
- Estado: planejado / implementado / integrado / validado / pendente
- Evidência e objetivo:
- PR e commit:
- Arquivos alterados:
- Mudanças técnicas:
- Validação automática:
- Teste real:
- Limitações e riscos:
- Reversão:
- Próximo passo:
```

## 8. Histórico de entregas

### 2026-12-02 — Diagnóstico técnico por sessão
- Estado: integrado; sintaxe validada; teste real pendente.
- PR #2 / merge commit `8d9a0ca58dc4e09eb649b5810b7e836eaaef98f9`.
- Arquivo alterado: `index.html`.
- Resultado: relatório técnico limitado e copiável com métricas WebRTC de transmissor/espectador, eventos e limites explícitos do navegador.
- Não houve otimização de FPS/encoder nesta entrega.


### 2026-12-02 — Interface minimalista do transmissor e indicador de FPS
- Estado: implementado na branch `ui/minimal-live-fps`; validação sintática automática concluída; revisão e teste real de transmissão pendentes.
- Objetivo: reduzir a poluição visual para que o transmissor veja somente o estado ao vivo e o FPS efetivamente enviado, mantendo a telemetria detalhada disponível no relatório técnico.
- Arquivos alterados:
  - `index.html`
  - `docs/AUDITORIA-TECNICA.md`
- Mudanças técnicas:
  - Adicionado indicador discreto sobre a prévia local: `AO VIVO · N FPS`.
  - O número usa a taxa de quadros enviados (`framesSent`) medida por deltas sucessivos de `getStats()`, agregada pela média dos espectadores com amostras válidas.
  - Enquanto ainda não há espectador/amostra, a interface informa `aguardando espectador` ou `medindo FPS`; não inventa um valor.
  - Codec, encoder, métricas detalhadas e diagnóstico por espectador deixam de aparecer na interface normal. O painel de diagnóstico e os textos de identificação técnica ficam ocultos, mas a coleta/eventos para o relatório permanecem.
  - O botão de copiar relatório fica oculto durante a transmissão e reaparece ao encerrar, quando o relatório está pronto. Um relatório anterior salvo continua disponível fora de uma sessão.
  - A alteração é de apresentação; não muda constraints de captura, seleção de codec, bitrate, perfil adaptativo, PeerJS, WebRTC ou transporte.
- Validação automática:
  - JavaScript inline compilado com `new Function()`: OK.
  - Verificados os elementos do indicador, ocultação da telemetria, visibilidade do botão de relatório após finalizar e uso de `framesSent`: OK.
- Teste real:
  - Ainda não executado. É necessário conferir o valor exibido com um espectador conectado e validar em desktop/mobile.
- Limitações e riscos:
  - O FPS exibido é FPS enviado pelo navegador, calculado em janelas sucessivas de estatísticas (atualização aproximada a cada 2 segundos); não é uma medição de FPS exibido no dispositivo espectador.
  - Sem espectador conectado não existe amostra de envio por peer, portanto o indicador mostra estado de espera.
  - O selo é uma sobreposição da interface local sobre a prévia; não é desenhado dentro do fluxo de vídeo transmitido.
- Reversão:
  - Reverter o PR desta entrega restaura a interface anterior sem alterar a instrumentação da sessão adicionada no PR #2.
- Próximo passo:
  - Revisar o PR, integrar à `main` e então realizar o teste real de transmissão com dois dispositivos.


### 2026-12-02 — Instrumentação da descoberta de transmissões (ntfy / PeerJS)
- Estado: implementado na branch `fix/directory-diagnostics`; validação sintática automática concluída; revisão, integração e teste real em PC/Android pendentes.
- Evidência: relatório de sessão de 100,89 s mostrou captura 1920×1080 com trilha informando 60 FPS e PeerJS aberto, mas zero espectadores; não registrou o resultado do POST de anúncio nem o estado da assinatura SSE. Portanto, a causa da ausência da live na lista ainda não estava determinada.
- Objetivo: distinguir falha de publicação, falha/indisponibilidade da assinatura SSE, anúncio recebido mas rejeitado por idade/formato e falha posterior de conexão PeerJS/WebRTC.
- Arquivos alterados: `index.html` e `docs/AUDITORIA-TECNICA.md`.
- Mudanças técnicas:
  - O relatório registra o contexto da sessão (`transmitter` ou `directory`). Ao entrar em um grupo, o espectador inicia diagnóstico local mesmo se a lista estiver vazia; ao sair do grupo/fluxo de espectador, o relatório é finalizado e fica copiável.
  - O transmissor registra `LIVE_ANNOUNCE_RESULT` com número da tentativa, sucesso HTTP, status e duração, sem registrar tópico, código de grupo, ID ou nome.
  - A assinatura ntfy registra `DIRECTORY_SSE_OPEN`, mudanças relevantes de `DIRECTORY_SSE_ERROR` e `DIRECTORY_MESSAGE_RECEIVED` com tipo, visibilidade, idade, decisão de aceitação e motivo. Mensagens inválidas geram `DIRECTORY_MESSAGE_PARSE_ERROR`.
  - O espectador registra solicitação de entrada, abertura/erro PeerJS, abertura/fechamento/erro do canal de controle, estado WebRTC, recebimento de mídia e erro de chamada. O transmissor registra conexão de controle recebida, abertura do canal, recebimento do handshake do espectador e erros do canal.
  - Nenhum parâmetro de captura, encoder, bitrate, perfil adaptativo, PeerJS de transmissão ou transporte de mídia foi alterado.
- Validação automática: JavaScript inline compilado com `new Function()`: OK. Revisão de escopo confirma que os eventos adicionados não incluem código de grupo, tópico, IDs de peer, nomes, IPs, SDP, ICE candidates ou credenciais.
- Teste real: pendente. É necessário abrir o mesmo grupo no PC e Android, coletar os dois relatórios se a lista não funcionar e comparar publicação, assinatura e tentativa de entrada.
- Limitações e riscos: EventSource pode emitir eventos de erro transitórios enquanto tenta reconectar; o log registra mudanças de estado, não cada repetição. A ausência de anúncio recebido no celular não prova, isoladamente, falha do servidor: pode indicar tópico/grupo diferente ou conectividade do dispositivo.
- Reversão: reverter este PR remove apenas a instrumentação adicional e o relatório de descoberta; mantém a captura e o transporte WebRTC existentes.
- Próximo passo: testar PC + Android no mesmo grupo e usar os eventos para localizar precisamente a etapa que falha.


### 2026-12-02 — Interface mobile exclusiva para espectador
- Estado: integrado à `main` via PR #6; validação sintática e estrutural concluída; teste real em celular e desktop pendente.
- Merge commit: `6f113fd5c281c8a0efd90e37abae3d68aa90c749`.
- Objetivo: manter uma única aplicação web/PWA, mas oferecer no navegador de celular somente a experiência de espectador. A interface desktop e seus recursos de transmissão devem permanecer inalterados.
- Evidência/decisão de arquitetura:
  - A aplicação é estática e compartilhada: `index.html`, `manifest.webmanifest` e `sw.js`; transmissão e espectador usam o mesmo código e a mesma camada PeerJS/WebRTC.
  - A identificação mobile usa `navigator.userAgentData.mobile` quando disponível, com fallback pelo user-agent e detecção de iPadOS por toque. Não depende apenas da largura da janela.
- Arquivos alterados:
  - `index.html`
  - `manifest.webmanifest`
  - `sw.js`
  - `docs/AUDITORIA-TECNICA.md`
- Mudanças técnicas:
  - No mobile, oculta integralmente o painel de transmissão, incluindo resolução, FPS, bitrate, privacidade da live, codec, áudio, câmera, captura e controles de transmissão.
  - Adiciona uma orientação curta de modo espectador e renomeia a lista para “Transmissões disponíveis”.
  - A função `start()` também verifica o modo mobile antes de chamar `getDisplayMedia()`, evitando que a captura seja iniciada por acionamento indireto, não apenas escondendo o botão.
  - Mantém no mobile o acesso ao grupo, à lista de lives e aos controles de reprodução do espectador.
  - Mantém o desktop sem alterações visuais ou funcionais intencionais.
  - Não altera PeerJS, ntfy, sinalização, WebRTC, ICE, captura no desktop, encoder, bitrate, FPS ou adaptação de qualidade.
  - Atualiza a descrição do PWA para comunicar o uso pelo computador e celular.
  - Incrementa o cache do service worker de `tp-v1` para `tp-v2`, invalidando o cache anterior na ativação; a estratégia continua rede-primeiro.
- Validação automática:
  - Os dois scripts inline de `index.html` foram compilados com `new Function()`: OK.
  - `sw.js` foi compilado com `new Function()`: OK.
  - `manifest.webmanifest` foi analisado como JSON: OK.
  - IDs HTML duplicados: nenhum.
  - Verificações estruturais confirmaram detector mobile, ocultação do painel de transmissão, bloqueio de `start()` antes de `getDisplayMedia()` e preservação da lista/controles do espectador: OK.
  - A revisão do diff confirmou que os módulos PeerJS/WebRTC e as rotinas de captura/encoder não foram alterados.
- Teste real:
  - Pendente: abrir no Chrome Android e confirmar que o painel de transmissão não aparece, que o grupo/lista continuam acessíveis e que uma live pode ser assistida.
  - Pendente: confirmar no desktop que o painel de transmissão continua disponível e funcional.
- Limitações e riscos:
  - Navegadores em modo “site para computador” podem alterar o user-agent e reduzir a confiabilidade da detecção; navegadores atuais que expõem `userAgentData.mobile` oferecem o sinal preferencial.
  - A alteração não corrige nem pretende corrigir a falha atual de conexão do vídeo; ela é exclusivamente de interface e restrição do modo de uso no celular.
- Reversão:
  - Reverter este PR restaura a interface compartilhada anterior e o cache PWA anterior, sem tocar no motor de transmissão.
- Próximo passo:
  - Aguardar a publicação do GitHub Pages e testar no Chrome Android e no desktop. Depois, retomar o diagnóstico da conexão PC ↔ Android com relatórios `transmitter` e `viewer`.


### 2026-12-02 — Acesso ao diagnóstico no modo espectador mobile
- Estado: preparado para revisão em PR; teste real Android pendente.
- Objetivo: manter o relatório de diagnóstico acessível no celular, mesmo com o painel de transmissão oculto, e permitir cancelar uma tentativa de entrada que ainda não recebeu mídia.
- Evidência: o botão `diagcopy` estava dentro de `#transmit-panel`, que é ocultado integralmente no modo mobile. Além disso, `#stage` (e o botão Sair) só aparecia após o recebimento da mídia; portanto, se a conexão falhasse antes disso, o espectador não tinha um controle visível para encerrar a tentativa e finalizar o relatório.
- Arquivos alterados: `index.html` e esta auditoria.
- Mudanças:
  - Movido o botão de cópia do relatório para fora de `#transmit-panel`, preservando o comportamento de desktop e permitindo sua exibição no mobile após o término da sessão.
  - Criado um painel de estado da conexão com botão **Cancelar entrada**, visível enquanto o espectador aguarda a conexão/mídia.
  - Ao cancelar, a função existente `leave()` encerra a tentativa e finaliza o relatório de contexto `directory`; o botão de cópia aparece em seguida.
  - Se o PeerJS informar `peer-unavailable`, a tentativa também é encerrada e o relatório é finalizado, em vez de deixar o espectador preso sem controle.
  - Nenhuma alteração em PeerJS, ntfy, WebRTC, ICE, captura, encoder, bitrate ou adaptação de qualidade.
- Validação automática: scripts inline compilados com `new Function()`; IDs HTML verificados sem duplicatas.
- Teste real: pendente em Chrome Android e desktop.
- Limitações: a mudança torna o relatório acessível e registra melhor o encerramento da tentativa; não corrige, por si só, a falha de conexão. A causa será determinada pelo relatório do celular comparado ao relatório do transmissor.
- Reversão: reverter este PR restaura a posição anterior do botão e remove o controle de cancelamento.
- Próximo passo: integrar após revisão; reproduzir a falha no Android, cancelar a tentativa e enviar o relatório do celular junto com o relatório correspondente do PC.


### 2026-12-02 — Diagnóstico da conexão ICE / DataChannel (PC ↔ Android)
- Estado: implementado na branch `feat/webrtc-ice-datachannel-diagnostics`; validação sintática executada antes do PR; teste real PC/Android pendente.
- Evidência: relatórios anteriores registraram eventos de conexão recebida no transmissor e timeout de abertura do canal no espectador, sem estados ICE/DataChannel suficientes para localizar a falha.
- Arquivos alterados: `index.html`, `sw.js` e esta auditoria.
- Mudanças:
  - Observa a PeerConnection interna associada à conexão de dados PeerJS nos dois lados, sem alterar a criação da conexão.
  - Registra `connectionState`, `iceConnectionState`, `iceGatheringState`, `signalingState` e estado SCTP quando disponíveis.
  - Registra erros ICE com código e texto resumido, sem URL, IP, SDP ou candidatos completos.
  - Consulta `getStats()` em até seis amostras para identificar tipo/protocolo do par de candidatos selecionado e RTT, sem registrar endereços ou IDs.
  - Mantém os eventos existentes de PeerJS para distinguir conexão recebida, abertura do canal, erro, fechamento e handshake.
  - Incrementa o cache PWA de `tp-v2` para `tp-v3`.
- Escopo preservado: não altera PeerJS 1.5.4, sinalização, STUN/TURN, configuração ICE, criação do DataChannel, captura, encoder, codec, bitrate, FPS ou transporte de mídia.
- Validação automática: scripts inline compilados com `new Function()`; service worker compilado; manifest validado como JSON.
- Teste real: pendente. Reproduzir uma tentativa PC → Android com transmissão ativa e copiar os relatórios de ambos os dispositivos.
- Limitações: a PeerConnection interna pode não estar exposta pelo PeerJS em todos os estados; nesse caso o relatório indicará ausência de observação. Os candidatos selecionados só aparecem depois de existir um par válido.
- Reversão: reverter este PR remove a instrumentação e restaura o cache anterior; não requer alteração de servidor.
- Próximo passo: usar os estados ICE/SCTP e os eventos de abertura do canal para escolher a correção mínima; avaliar STUN/TURN somente se os dados indicarem falha de conectividade.

### 2026-12-02 — Timeouts do espectador e preservação de diagnóstico parcial
- Estado: implementado em branch; validação sintática concluída; revisão e teste real PC/Android pendentes.
- Evidência: o timeout de 18 segundos existia apenas para lives públicas; em tentativas privadas, PeerJS/canal de controle podiam permanecer pendentes. Ao esgotar cinco reconexões, o código apenas mostrava uma mensagem e não finalizava o diagnóstico. O relatório só era persistido em `diagFinish()`, então uma sessão interrompida antes disso podia perder eventos ainda em memória.
- Branch: `fix/viewer-timeouts-and-diagnostic-checkpoints`.
- Arquivo alterado: `index.html`.
- Mudanças:
  - Adicionado timeout de 18 segundos para abertura do PeerJS e do canal de controle, também em tentativas privadas. Após a aprovação, a negociação da mídia também tem timeout; em live pública, acompanha a espera pelo início do vídeo.
  - Ao esgotar cinco tentativas, registra `VIEWER_RETRY_EXHAUSTED`, encerra a tentativa e finaliza o relatório.
  - O relatório parcial é salvo nos eventos críticos, no máximo a cada cinco segundos durante atividade e no evento `pagehide`.
  - Erros do canal de controle passam a acionar a rotina de reconexão, preservando o evento técnico.
- Escopo preservado: nenhuma alteração em PeerJS, ntfy, WebRTC/ICE, STUN/TURN, captura, encoder, codec, bitrate ou qualidade de vídeo.
- Validação automática: os dois scripts inline foram compilados com `new Function()`: OK.
- Teste real: pendente em Chrome Android com live privada e pública, correlacionando relatório do espectador e do transmissor.
- Limitação: os ajustes tornam falhas observáveis e evitam espera indefinida nas etapas iniciais; não comprovam nem corrigem a causa raiz da falha PC ↔ Android.
- Reversão: reverter o commit desta branch remove os timeouts e checkpoints sem alterar o motor de mídia.
- Próximo passo: abrir PR para revisão e realizar teste real com os dois relatórios.


### 2026-12-12 — Adaptação antecipada ao orçamento de quadro
- Estado: implementado na branch `perf/adaptive-frame-budget`; validação sintática e teste real ainda pendentes.
- Objetivo: reduzir quedas de FPS e acúmulo de atraso quando a codificação se aproxima do limite de tempo disponível por quadro.
- Evidência: o transmissor já mede `totalEncodeTime` e `framesEncoded` via WebRTC `getStats()`, mas a adaptação anterior não usava diretamente o tempo médio de codificação por quadro.
- Arquivos alterados: `index.html`, `docs/AUDITORIA-TECNICA.md`.
- Mudanças:
  - Calcula o orçamento de quadro a partir do perfil ativo (16,67 ms em 60 FPS; 33,33 ms em 30 FPS).
  - Considera pressão de CPU/encoder quando o tempo médio de codificação atinge 75% do orçamento, antes de ultrapassar o prazo do quadro.
  - Torna a detecção de perda de FPS/quadros descartados um pouco mais sensível.
  - Exige seis amostras boas para subir a qualidade, reduzindo oscilações entre perfis.
  - Envia as métricas de adaptação do espectador a cada 2 segundos em vez de 3,5 segundos.
  - Registra no relatório quando a redução ocorreu por pressão no orçamento do encoder.
- Escopo preservado: PeerJS, sinalização ntfy, ICE/STUN, captura, codecs, áudio, transporte WebRTC e bitrate máximo não foram substituídos.
- Validação automática: pendente nesta etapa.
- Teste real: pendente em dois dispositivos, com comparação dos relatórios antes/depois em 1080p/60 FPS e 720p/60 FPS.
- Limitações: o tempo de codificação é uma métrica exposta pelo navegador e não mede todo o tempo de captura, rede, decodificação ou apresentação. A meta de 16,67 ms refere-se ao orçamento de cada quadro, não ao RTT da internet.
- Reversão: reverter o commit desta branch restaura os limiares e o intervalo anteriores.
- Próximo passo: validar sintaxe, revisar o diff e executar teste real antes de integrar à `main`.


### 2026-12-12 — Diagnóstico da rota ICE da mídia
- Estado: implementado na branch `perf/adaptive-frame-budget`; validação sintática pendente nesta etapa; teste real pendente.
- Objetivo: identificar se vídeo/áudio estão usando rota host, srflx (STUN) ou relay e correlacionar isso com RTT, jitter e FPS.
- Evidência: a instrumentação ICE anterior observava principalmente o canal de controle PeerJS; as métricas de mídia já consultavam o par ICE, mas não registravam o tipo de candidato selecionado nem os estados ICE da PeerConnection de mídia.
- Mudanças:
  - Registra `connectionState` e `iceConnectionState` da conexão de mídia no transmissor e espectador.
  - Identifica tipo de candidato local/remoto, protocolo e se a rota selecionada usa relay, sem registrar IPs, portas, candidatos completos ou credenciais.
  - Adiciona amostras de mídia no relatório do espectador com FPS recebido/decodificado/exibido, RTT, jitter, perda, codec e decoder.
  - Prefere o par marcado como `selected`, mantendo fallback para par nomeado/sucedido em navegadores que não expõem esse campo.
- Escopo preservado: nenhuma alteração nos servidores ICE, PeerJS, ntfy, captura, codec, bitrate, áudio ou transporte.
- Validação automática: pendente nesta etapa.
- Teste real: pendente; comparar relatório do transmissor e espectador na mesma sessão.
- Limitação: STUN ajuda a descobrir rotas, mas não garante conectividade em todas as combinações de NAT/firewall. Sem TURN, algumas redes restritas podem não formar uma rota P2P; não será adicionado serviço pago ou credencial fictícia.
- Reversão: reverter o commit desta branch remove a telemetria adicional sem mudar o transporte.
- Próximo passo: validar sintaxe e usar as métricas de rota em teste real para decidir se há um problema de NAT/rota ou de desempenho de codificação.

### 2026-12-13 — Controle de bitrate pela estimativa de banda WebRTC
- Estado: implementado na branch `perf/adaptive-frame-budget`; validação sintática concluída; teste real em duas redes pendente.
- Objetivo: proteger a fluidez de 60 FPS sem enviar continuamente acima da capacidade estimada da rota.
- Mudanças:
  - Suaviza a estimativa `availableOutgoingBitrate` com média móvel exponencial (65% da amostra anterior e 35% da nova) para reduzir oscilações.
  - Limita o teto de bitrate por espectador a 82% da banda de saída estimada, respeitando também o limite configurado e o perfil de resolução/FPS.
  - Quando a estimativa não está disponível, preserva o teto do perfil e deixa o controle de congestionamento nativo do WebRTC atuar.
  - Considera pressão de rede mais cedo: perda acima de 2%, jitter acima de 35 ms, RTT acima de 350 ms ou banda estimada abaixo do necessário para o perfil.
  - Detecta lacuna de FPS entre captura e codificação e registra o motivo específico da redução de perfil.
  - Registra a banda suavizada e o teto de bitrate aplicado por espectador.
  - Mantém a preferência `maintain-framerate`: em congestionamento, a estratégia continua priorizando FPS e reduzindo resolução/bitrate antes de reduzir a taxa de quadros.
- Escopo preservado: não adiciona TURN pago, não troca PeerJS, ntfy, STUN, codecs nem a arquitetura P2P; não força um codec ou encoder físico.
- Limitações: `availableOutgoingBitrate` é uma estimativa do navegador e pode não existir em algumas implementações. RTT alto isoladamente não prova congestionamento; é usado como sinal conservador em conjunto com as demais métricas. A meta de 16 ms é de processamento por quadro, não de ping.
- Teste real pendente: comparar 1080p/60 e 720p/60 em dois dispositivos, observar bitrate aplicado, FPS enviado/recebido/exibido, perda, jitter, RTT e rota ICE.
- Próximo passo: revisar o diff e executar teste real em duas redes antes de qualquer integração à `main`.
- Complemento: a adaptação também considera o FPS efetivamente apresentado no elemento de vídeo do espectador quando a API `getVideoPlaybackQuality()` está disponível; essa métrica ajuda a separar recepção/decodificação de apresentação.
- O teto de bitrate é reaplicado quando a estimativa suavizada de banda muda pelo menos 15%, evitando chamadas de `setParameters()` em toda amostra.
- Complemento de diagnóstico: calcula o atraso médio de enfileiramento de pacotes no transmissor a partir de `totalPacketSendDelay / packetsSent` por intervalo e registra `targetBitrate`, quando expostos pelo navegador. Atraso de fila acima de 50 ms também sinaliza pressão de rede.
- Recuperação de conexão: no transmissor, um estado WebRTC `disconnected` persistente por 6 segundos agora solicita reconexão do espectador; se a conexão voltar a `connected`, o temporizador é cancelado. Estados `failed/closed` continuam acionando recuperação imediata. Isso evita reiniciar por oscilações curtas e reduz espera em desconexões persistentes.



### 2026-12-17 — Perfis fixos de transmissão e atualização visual
- Estado: implementado na branch de preparação P2P; validação sintática anterior concluída; teste real ainda pendente.
- Objetivo: limitar as escolhas a 720p/1080p e 30/60 FPS, remover controles manuais de bitrate e melhorar a hierarquia visual.
- Arquivos alterados: `index.html`, `sw.js`.
- Mudanças:
  - Removidas as opções 1440p, bitrate manual e prioridade manual.
  - Mantidos somente 720p/1080p e 30/60 FPS.
  - Tetos internos por perfil: 1080p60 = 6 Mbps; 1080p30 = 4,5 Mbps; 720p60 = 4 Mbps; 720p30 = 2,5 Mbps.
  - A adaptação por espectador pode reduzir dentro dos perfis permitidos, sem cair abaixo de 720p.
  - Cache do service worker atualizado.
- Teste real: desktop↔desktop e desktop→Android ainda pendentes.

### 2026-12-17 — Analista local de diagnóstico
- Estado: primeira versão implementada; validação sintática anterior concluída; testes reais de transmissão pendentes.
- Objetivo: identificar automaticamente sintomas comuns de falha e qualidade ruim sem exigir que o usuário copie relatórios técnicos.
- Implementação:
  - Painel "Analista inteligente S.A.R.A.S." dentro da interface.
  - Análise heurística local, sem API externa, sem custo de IA e sem envio de logs a terceiros.
  - Regras sobre estados WebRTC/ICE, erros de chamada, timeout de mídia, limitação por CPU/banda, perda de pacotes, RTT, congelamentos e gargalos de decodificação.
  - Apresenta possíveis causas e próximas ações em linguagem simples.
- Limitações: é um diagnóstico heurístico, não uma IA generativa nem prova definitiva da causa. As conclusões dependem das métricas expostas pelo navegador e precisam ser ajustadas com testes reais.

### 2026-12-18 — P2P em estrela e redundância STUN
- Decisão de arquitetura: manter PeerJS/WebRTC em topologia estrela. O transmissor abre uma conexão direta independente para cada espectador; os espectadores não retransmitem mídia entre si.
- Transporte: P2P direto como única rota de mídia nesta etapa. Não há servidor de retransmissão de vídeo.
- Descoberta ICE: configurados Cloudflare STUN e os endpoints públicos Google STUN 0–4 como fontes redundantes de candidatos.
- Aplicação: a mesma configuração ICE é entregue ao PeerJS do transmissor e ao PeerJS usado para receber/visualizar; o WebRTC coleta candidatos conforme a disponibilidade de cada servidor.
- Limitação fundamental: múltiplos STUN não substituem TURN e não garantem conexão em redes com NAT simétrico, UDP bloqueado ou firewalls restritivos. Nesses casos, a conexão pode falhar mesmo com vários STUN.
- Custo e privacidade: nenhum serviço pago, cartão, credencial TURN ou retransmissão de mídia foi adicionado.
- Validação automática desta alteração: pendente. Testar sintaxe, coleta ICE e conexão real em redes distintas antes de integrar à versão principal.
- Teste de aceitação: desktop transmissor com dois ou mais espectadores, desktop↔desktop, desktop→Android (Android somente espectador), reconexão, áudio, vídeo e estabilidade em 720p/1080p a 30/60 FPS.


### 2026-12-18 — Relatório compacto para compartilhamento com o ChatGPT
- Estado: implementado na branch `feat/p2p-star-stun-resilience`; validação em navegador e teste real ainda pendentes.
- Objetivo: permitir que o usuário compartilhe o diagnóstico da transmissão em uma única ação, sem precisar localizar/copiar logs extensos.
- Mudanças em `index.html`:
  - Botão renomeado para **Enviar diagnóstico para análise** e mantido visível durante a transmissão, permitindo compartilhar um relatório parcial sem encerrar a live.
  - Em navegadores compatíveis, abre o compartilhamento nativo com o relatório; em caso de indisponibilidade, usa a área de transferência e fallback por textarea.
  - Inclui o resumo do analista local e até 120 eventos técnicos recentes, com limite total de 16 mil caracteres para caber facilmente em uma mensagem do ChatGPT.
  - Aplica filtro reforçado de campos de identificação/credenciais e remove URLs, IPv4/IPv6 e identificadores longos do texto exportado.
  - O analista também interpreta os estados de cada chamada de mídia no transmissor (`WEBRTC_CONNECTION_STATE` e `WEBRTC_DISCONNECTED_TIMEOUT`), além dos estados já monitorados no espectador. O relatório não é enviado automaticamente a nenhum servidor.
  - Corrige a experiência de status para orientar o usuário a selecionar ChatGPT no menu de compartilhamento ou colar o texto na conversa.
- Arquitetura confirmada no código: `new Peer(..., { config: RTC_CONFIG })` no transmissor e `new Peer({ config: RTC_CONFIG })` no espectador; o transmissor usa `hp.call(id, stream)` para abrir uma chamada WebRTC independente por espectador aprovado. Isso implementa a estrela P2P, sem retransmissão entre espectadores.
- Cache PWA incrementado de `tp-v5` para `tp-v8`.
- Privacidade: o compartilhamento é iniciado somente pelo clique do usuário; não foi adicionado endpoint remoto, telemetria externa ou serviço pago. O filtro reduz dados sensíveis, mas deve ser conferido com relatórios reais antes de tratar a saída como prova formal de anonimização.
- Validação pendente: compilar scripts inline, testar Web Share/clipboard em desktop e Android, conferir o tamanho do relatório e executar testes reais de transmissão em duas ou mais redes.
- Nenhum merge, deploy ou publicação realizado.


### 2026-12-18 — Instrumentação de captura e encoder para estabilidade de 60 FPS
- Estado: implementado no branch `feat/p2p-star-stun-resilience`; scripts inline validados; teste real pendente.
- O evento `CAPTURE_READY` registra FPS solicitado, FPS efetivo informado pela track, dimensões e limites/capacidades quando disponíveis.
- `SENDER_SAMPLE` separa FPS por deltas de contadores, FPS de `media-source`, FPS codificado por delta e FPS informado por `outbound-rtp`; registra duração da janela, quadros codificados e descartes do encoder quando expostos.
- A métrica `encodeMsPerFrameWindowAverage` é explicitamente uma média da janela entre amostras, não p95/p99.
- O analista local aponta possível limitação na captura ou no encoder a partir da comparação dessas métricas.
- Estratégia preservada: perfis FPS-first, `maintain-framerate`, bitrate adaptativo por espectador; sem quadros artificiais, TURN, SFU ou retransmissão.
- Limitações: campos WebRTC variam por navegador; média de encode não mede p95/p99 nem a fila interna completa. A causa final exige comparar relatórios de transmissor e espectador.
- Teste real pendente: desktop↔desktop em 1080p60/720p60, comparação RX 6700 XT/RTX 4070, múltiplos espectadores e desktop→Android (watch-only).
- Nenhum merge, deploy ou publicação realizado.


### 2026-12-18 — Proteção contra redução inútil quando a captura é a origem do limite
- Estado: implementado no branch `feat/p2p-star-stun-resilience`; scripts inline validados; teste real pendente.
- Quando as métricas indicam que a própria captura está entregando menos de 85% da taxa-alvo e a codificação acompanha essa taxa baixa, o adaptador segura o perfil atual em vez de reduzir resolução/bitrate sem possibilidade de recuperar quadros.
- O evento `ADAPTIVE_HOLD_SOURCE_LIMITED` registra FPS-alvo, FPS de captura e FPS codificado. O analista local apresenta uma hipótese de limitação na origem e orienta verificar FPS do jogo, modo de tela, compositor e superfície capturada.
- A proteção é heurística e só atua quando há amostras positivas de captura e codificação; não prova a causa nem força a origem a produzir 60 FPS.
- Teste real pendente para confirmar que não impede uma redução útil quando houver gargalo simultâneo de CPU/rede.


### 2026-12-18 — Correção da publicação do diretório ntfy
- Estado: implementado na branch `fix/ntfy-browser-publish-relay`; testes automatizados adicionados; prévia Cloudflare ainda precisa ser implantada e testada em navegador real.
- Evidência: o relatório do transmissor mostrou duas falhas de anúncio com status 0, enquanto PeerJS abriu e nenhum espectador foi conectado. A inspeção do código revelou publicação direta do navegador para ntfy.sh.
- Causa confirmada pela documentação oficial: ntfy.sh bloqueia publicações originadas em páginas de terceiros; a assinatura SSE permanece permitida. O código anterior também enviava JSON para a URL do tópico, embora a API JSON exija POST na raiz com topic e message no corpo.
- Arquivos: index.html, sw.js, worker/index.mjs, worker/index.test.mjs, wrangler.toml, scripts/validate.mjs, .github/workflows/validate.yml, docs/DEPLOY-TESTE-DIRETORIO.md.
- Mudanças: publicação on/off via Worker server-side; hash do tópico recalculado no Worker; CORS restrito às origens de produção/teste; validação de payload e tamanho; throttling best-effort por IP e grupo (60/20 por minuto, local ao isolate); preservação de status upstream e Retry-After; logs passam a guardar código/tipo resumido da falha; 4xx não repetem automaticamente; cache PWA atualizado para tp-v10.
- Arquitetura preservada: PeerJS continua sinalização; WebRTC continua transporte P2P em estrela; ntfy continua diretório/SSE; nenhum TURN, SFU, banco, KV ou Durable Object foi adicionado; Android permanece watch-only.
- Validação automática: testes unitários e workflow adicionados; resultado será registrado após execução do CI.
- Teste real: pendente até publicar o Worker e testar transmissor/espectador em dois navegadores.
- Limitação: o Worker usa o plano Free dentro das cotas atuais; exceder 100.000 requisições/dia pode interromper chamadas até o reset. Não há garantia de P2P em NAT/firewalls restritivos nem de 60 FPS.
- Reversão: reverter a PR e excluir o Worker de teste.
- Próximo passo: implantar a prévia e validar descoberta, entrada e encerramento antes de qualquer merge à main.
