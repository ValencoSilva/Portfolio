# Publicação com plano gratuito

O site continua em https://valencosilva.github.io/Portfolio/.
Esta API usa Cloudflare Workers, Workers AI e D1 no plano **Workers Free**.
Não ative Workers Paid, créditos pré-pagos ou modelos que exigem faturamento.

## Limites e comportamento

- Não existe hospedagem gratuita ilimitada. Workers AI e D1 possuem cotas.
- A aplicação limita novas consultas de IA a 200/dia e guarda respostas em cache
  por sete dias. As perguntas não são salvas como texto; a chave é um hash.
- A cota é compartilhada por todos os visitantes. Ao atingir o limite, ou se a IA
  estiver indisponível, a busca usa tecnologias e informa esse modo corretamente.
- Se a cota do D1 terminar, leituras/envios do ranking podem ficar indisponíveis
  até a renovação. Os jogos e a busca local continuam funcionando.
- Os apelidos são públicos e não autenticados. O ranking é casual, sem garantia
  antitrapaça. Use uma única instância do banco para todos os visitantes.
- O Worker limpa partidas expiradas, cache vencido e contadores diariamente.
- O modelo `@cf/baai/bge-m3` é multilíngue e executado na Cloudflare: visitantes
  não baixam pesos nem precisam fazer login. Consultas são enviadas à Cloudflare.

## Preparação (já feita no código)

O contrato `/api/status`, `/api/search`, `/api/runs`, `/api/scores` e
`/api/leaderboard` é o mesmo da versão local. O frontend não recebe tokens de
conta, chaves de API ou permissões para acessar diretamente o D1.

## Publicar depois de criar a conta

1. Crie sua conta em https://dash.cloudflare.com/sign-up e confirme o e-mail.
2. Na pasta `cloudflare`, execute `npm ci` e `npm run login`. Autorize somente
   depois de conferir a conta. Não envie senhas ou tokens pelo chat.
3. Execute `npm run database:create`. Copie o `database_id` retornado para
   `wrangler.toml`, substituindo `REPLACE_WITH_D1_DATABASE_ID`.
4. Execute `npm run database:migrate` e `npm run deploy`.
5. Abra a URL HTTPS retornada com `/api/status` e confira a disponibilidade.
6. Configure a URL do Worker, sem `/api`, em `assets/js/service-config.js`:

```js
window.PortfolioServiceConfig = Object.freeze({
    apiBase: 'https://SEU-WORKER.SEU-SUBDOMINIO.workers.dev'
});
```

7. Publique `index.html` e `assets/` atualizados no GitHub Pages. Para GitHub
   Pages publicado da raiz, mantenha a pasta `cloudflare` fora de qualquer build
   npm automático; o frontend continua sendo HTML/CSS/JS estático.
8. Valide busca em português, inglês e espanhol e salve uma partida pelo site.
   Confirme o ranking em outro navegador. O modelo da nuvem é diferente do local;
   a relevância da busca deve ser conferida com o modelo real após a publicação.

A origem autorizada é `https://valencosilva.github.io`, sem `/Portfolio`.
O domínio `.workers.dev` fornecido pelo serviço dispensa comprar um domínio.
O ID do banco é configuração, não uma senha. `.wrangler/` e `build/` são ignorados.

## Verificações

`npm run check` empacota o Worker sem publicar nem criar cobranças.
Na raiz do projeto, `npm test` testa o contrato da API e as migrações reais em
SQLite, usando um provedor de embeddings simulado. Isso não substitui validar
a inferência real na conta Cloudflare após a publicação.

Documentação consultada:
- https://developers.cloudflare.com/workers-ai/platform/pricing/
- https://developers.cloudflare.com/d1/reference/faq/
- https://developers.cloudflare.com/workers-ai/models/bge-m3/
