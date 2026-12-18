# Versão de teste — diretório de transmissões

## Causa confirmada

O código anterior publicava diretamente de index.html em ntfy.sh/{topic}. A documentação oficial do ntfy informa que ntfy.sh bloqueia publicações originadas em páginas de terceiros, normalmente exibidas como erro CORS. A assinatura SSE continua permitida. Além disso, a API JSON do ntfy exige POST na raiz https://ntfy.sh/ com o tópico dentro do corpo, e não POST JSON na URL do tópico.

## Arquitetura desta versão

- O navegador continua assinando o tópico por SSE no ntfy.
- A publicação on/off passa por um Cloudflare Worker server-side, sem banco, KV, Durable Objects, TURN ou SFU.
- O Worker valida a origem, o código do grupo e o formato da mensagem; calcula o mesmo tópico SHA-256 e publica server-side na raiz JSON do ntfy.
- O código do grupo não é persistido nem incluído nos logs.
- O Worker serve uma prévia estática desta branch a partir do GitHub Raw, sem alterar o GitHub Pages de produção.
- Endpoint configurado: https://saras-caller-directory-test-20261218-test-20261218.leosinrx.workers.dev. Se a conta Cloudflare usar outro subdomínio workers.dev, ajuste WORKER_ORIGIN no Worker e DIRECTORY_API em index.html para o mesmo host.

## Publicar a prévia

Na raiz do repositório, com a branch fix/ntfy-browser-publish-relay selecionada:

1. Execute npx wrangler login e autentique a conta Cloudflare.
2. Execute npx wrangler deploy --config wrangler.toml.
3. Abra https://saras-caller-directory-test-20261218-test-20261218.leosinrx.workers.dev/health e confirme ok: true.
4. Abra https://saras-caller-directory-test-20261218-test-20261218.leosinrx.workers.dev/ para testar esta branch.

O plano Workers Free inclui até 100.000 requisições por dia e 10 ms de CPU por requisição. Esta implementação não usa armazenamento nem recursos Durable Objects; o tráfego de vídeo continua P2P entre os navegadores. Consulte:
- https://developers.cloudflare.com/workers/platform/limits/
- https://docs.ntfy.sh/publish/

## Teste de descoberta

1. Abra a URL de teste em dois computadores/navegadores.
2. Entre nos dois com exatamente o mesmo código de grupo.
3. Inicie uma transmissão no desktop e confirme que ela aparece na lista do outro dispositivo.
4. Entre na live e confirme que o canal de controle PeerJS e a chamada WebRTC são iniciados.
5. Encerre a live e confirme que o anúncio desaparece.
6. Repita com live privada e pública.

O Android continua somente espectador. Esta alteração corrige a publicação do diretório; não comprova, por si só, conectividade P2P em redes restritivas nem estabilidade de 60 FPS.

## Validações incluídas

- Testes do Worker para CORS, origem rejeitada, código inválido, publicação JSON na raiz ntfy, ausência de encaminhamento do cabeçalho Origin, rate limit e falha de rede.
- Validação de sintaxe dos scripts inline, service worker, JSON do manifesto e IDs HTML.
- CI executa os testes em cada push e pull request.

## Reversão

Reverter a PR restaura a publicação direta anterior. O Worker pode ser removido com npx wrangler delete --name saras-caller-directory-test-20261218; isso não altera o GitHub Pages de produção.
