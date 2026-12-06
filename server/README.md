# Serviços do portfólio

## Executar no computador

Requer Node.js 24 ou mais recente. Na pasta principal do portfólio:

```sh
npm ci
npm start
```

Abra http://localhost:8787. O servidor publica o próprio site e sua API.
A primeira inicialização baixa o modelo público multilíngue
`Xenova/paraphrase-multilingual-MiniLM-L12-v2` do Hugging Face. Depois os
arquivos ficam em `server/models/` e o modelo pode funcionar offline.
O download e o carregamento inicial podem levar alguns minutos. Não requer
chave de API nem serviço pago de IA. O custo de hospedagem é separado.

## O que é salvo

- `server/data/portfolio.sqlite`: catálogo, vetores dos projetos, partidas e
  recordes por jogo/apelido. SQLite é um banco SQL real em arquivo.
- A busca semântica usa embeddings normalizados e similaridade, combinados com
  correspondências de tecnologias. Não gera respostas ou projetos fictícios.
- O modelo fica no servidor; visitantes não baixam os pesos no navegador.
- Quando a IA está carregando ou indisponível, a busca identifica o modo por
  tecnologias. Sem API, o site estático mantém essa busca local e os jogos.
- Nenhuma conversa ou consulta do visitante é persistida pelo aplicativo.

Os recordes são casuais. O servidor exige uma partida, limita valores e tempo,
impede reutilizar o envio e guarda apenas o melhor resultado por jogo/apelido.
Como a simulação roda no navegador, isso não é um sistema antitrapaça. Apelidos
iguais não são identidades autenticadas. Não use dados reais ou sensíveis como
apelido. O botão de envio informa que apelido e recorde serão públicos.

## Hospedar

GitHub Pages publica os arquivos estáticos, mas não executa este serviço.
Para disponibilizar IA e ranking entre visitantes, hospede esta aplicação em
um servidor com Node.js, HTTPS, memória suficiente para o modelo e disco
persistente. Não precisa separar site e API: este serviço publica ambos.

Variáveis de ambiente:

| Variável | Padrão | Uso |
| --- | --- | --- |
| `PORT` | `8787` | Porta HTTP |
| `HOST` | `127.0.0.1` | Interface; em hospedagem, use `0.0.0.0` atrás de HTTPS |
| `PORTFOLIO_DATA_DIR` | `server/data` | Diretório em volume persistente |
| `PORTFOLIO_AI` | habilitada | Use `off` para executar somente busca por tecnologias e banco |
| `PORTFOLIO_ORIGIN` | mesma origem | Origem HTTPS exata de um frontend separado, se necessário |

Se mantiver o frontend no GitHub Pages, configure `apiBase` em
`assets/js/service-config.js` com o endereço HTTPS do servidor e defina
`PORTFOLIO_ORIGIN` no servidor com a origem do site (sem caminho).

Não publique `server/data/`, `server/models/`, `node_modules/` ou `.env` no Git.
Faça backup consistente do SQLite com a aplicação parada ou com a API de
backup do SQLite. Hospedagens com disco efêmero perdem o ranking ao reiniciar.
Os limites de requisição desta versão são por processo/IP e pressupõem uma
única instância. Para crescer, use armazenamento compartilhado e proteção de
tráfego no proxy.

## Conteúdo e testes

O catálogo em `assets/js/project-data.js` fornece títulos e descrições em
português, inglês e espanhol. Ao adicionar projetos, atualize esse catálogo e
o cartão correspondente em `index.html` com o mesmo `data-project-id`.
O servidor atualiza os vetores quando o texto do projeto muda.

```sh
npm test
```

Os testes de integração criam um banco temporário separado, verificam
persistência após reiniciar a API e apagam apenas os dados de teste.
