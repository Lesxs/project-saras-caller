# Arquitetura de transmissão P2P em estrela — S.A.R.A.S. Caller

## Decisão atual

A mídia usa WebRTC P2P em topologia estrela:

- Um desktop atua como transmissor.
- Cada espectador estabelece sua própria conexão direta com o transmissor.
- Os espectadores não se conectam entre si e não retransmitem mídia.
- Android permanece exclusivamente como espectador (watch-only).

A topologia estrela não exige servidor de mídia. A sinalização e a descoberta de participantes continuam separadas do transporte de áudio/vídeo.

## Servidores STUN configurados

A configuração ICE usa uma lista redundante de STUN públicos:

- Cloudflare: `stun:stun.cloudflare.com:3478`
- Google: `stun:stun.l.google.com:19302`
- Google: `stun:stun1.l.google.com:19302`
- Google: `stun:stun2.l.google.com:19302`
- Google: `stun:stun3.l.google.com:19302`
- Google: `stun:stun4.l.google.com:19302`

O navegador/WebRTC coleta candidatos ICE usando os servidores configurados. A presença de vários STUN aumenta as opções de descoberta, mas não garante que todos estejam disponíveis em todas as redes.

## O que STUN faz — e o que não faz

STUN ajuda cada ponta a descobrir endereços/candidatos que podem permitir uma conexão direta. STUN não transporta nem retransmite o vídeo.

Sem TURN, algumas combinações de NAT, firewall ou bloqueio de UDP podem impedir a conexão P2P. Adicionar mais STUN não resolve todos esses casos. O aplicativo deve registrar a falha, tentar a recuperação P2P e explicar que a rede pode impedir a conexão direta.

## Regras de implementação

1. P2P direto é a rota de mídia padrão e única nesta etapa.
2. Não adicionar servidores de retransmissão de mídia ou serviços que exijam cartão/billing.
3. Não adicionar credenciais inventadas ou embutidas no cliente.
4. Preservar o diagnóstico local e registrar estado ICE, conexão, RTT, perda e rota selecionada sem expor IPs ou candidatos completos.
5. A recuperação deve distinguir desconexões temporárias de falhas ICE persistentes.
6. Não prometer que vários STUN garantem conexão em qualquer rede.

## Testes obrigatórios

- Desktop transmissor → desktop espectador.
- Desktop transmissor → Android espectador (Android watch-only).
- Um transmissor com vários espectadores simultâneos.
- Redes diferentes, incluindo pelo menos uma rede móvel e uma rede residencial.
- Áudio e vídeo, entrada/saída de espectadores e reconexão.
- Perfis 720p/1080p em 30/60 FPS.
- Verificar no diagnóstico se o par ICE selecionado é direto e se há falhas na coleta de candidatos.

## Estado

A lista redundante de STUN está preparada no branch `feat/p2p-star-stun-resilience`. A validação de sintaxe e os testes reais desta alteração ainda precisam ser executados. Nenhuma alteração foi publicada ou mesclada.


## Implementação validada no código — 2026-12-18

- O PeerJS do transmissor é criado com `RTC_CONFIG`; cada espectador também cria seu PeerJS com a mesma configuração ICE.
- O transmissor mantém um único PeerJS de sinalização e chama `hp.call(id, stream)` individualmente para cada espectador aprovado. Cada espectador recebe seu próprio fluxo direto; não existe encaminhamento de mídia entre espectadores.
- O botão **Enviar diagnóstico para análise** monta um relatório compacto com até 120 eventos recentes e o resumo do analista local.
- O relatório compartilhado remove campos de identificação e credenciais, filtra URLs e endereços IP e limita o tamanho a 16 mil caracteres. O compartilhamento só ocorre após ação explícita do usuário, usando o menu nativo do dispositivo quando disponível ou cópia para a área de transferência.
- Nenhum endpoint de coleta, API de IA, TURN ou SFU foi adicionado. O usuário escolhe compartilhar o texto com o ChatGPT.
- A atualização do service worker usa o cache `tp-v8` para evitar servir a interface anterior.

## Validação pendente

A sintaxe e o fluxo de compartilhamento precisam ser verificados em navegador real; a coleta de eventos e o comportamento ICE precisam ser exercitados em transmissão real com dois ou mais espectadores e redes distintas. A configuração de STUN e a topologia estão presentes no código, mas isso não comprova melhora de conectividade até os testes.


## Estabilidade de FPS

O pipeline e o método de medição/adaptação estão descritos em [Plano de estabilidade de 60 FPS](PLANO-ESTABILIDADE-FPS-60.md). A regra é medir cada fase separadamente e priorizar 720p60 antes de reduzir para 30 FPS, sem criar quadros artificiais. Android continua watch-only.


## Correção do diretório — 2026-12-18

A publicação de anúncios não pode ser feita diretamente pelo navegador para ntfy.sh: o serviço bloqueia publicações originadas de páginas de terceiros. O cliente continua usando SSE para receber anúncios, mas a publicação on/off agora passa por um Cloudflare Worker server-side. O Worker usa a API JSON correta do ntfy (POST na raiz com topic e message no corpo) e não transporta mídia.

O Worker é apenas um relay de sinalização/descoberta, sem armazenamento, TURN ou SFU. A mídia permanece WebRTC P2P em estrela. A prévia da branch é servida pelo próprio Worker e não substitui o GitHub Pages de produção. A implantação e o teste em navegador ainda são necessários.
