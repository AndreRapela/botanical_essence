# Botanical Essence

Loja botânica responsiva com catálogo próprio e marketplace. O projeto usa Angular no frontend, uma API PHP modular, MySQL e Nginx.

## Troca de computador e publicação

A preferência de entrega está registrada em [`AGENTS.md`](AGENTS.md): finalizar alterações validadas com **commit e push**, sem deploy. A solicitação inicial de deploy foi retirada pelo usuário em 15/10/2026. O arquivo de instruções acompanha o clone do projeto, seguindo a orientação do [OpenAI Docs sobre instruções por repositório](https://learn.chatgpt.com/docs/agent-configuration/agents-md).

Na conferência de 15/10/2026, antes desta documentação, o código local e `origin/main` coincidiam em `71c89d2dbadf74d586ac27bc768be1de882879e2`, sem alterações de código ou arquivos não ignorados pendentes. Os assets em `src/assets/` já estavam versionados. Publicar código não copia banco, arquivos ignorados ou configurações privadas.

| Item local | Como preservar para outro computador |
| --- | --- |
| Código, assets, testes, scripts e arquivos de dependências lockados | Estão no Git; clonar o repositório. |
| `.env` | Não enviar ao Git. Recriar a partir de `.env.example` e recuperar os valores por um cofre/canal privado autorizado. Nunca substituir o arquivo existente sem conferir os valores necessários. |
| Banco MySQL persistente no volume `botanicalessence_botanical_mysql` | Não está no Git. Exige backup cifrado com restauração verificada, chave guardada separadamente e destino aprovado. Ver “Backup e validação de restauração do MySQL”. Não copiar uma pasta de volume ativa nem importar dados de teste sobre uma base real. |
| `backend/storage/mail.log` | Não publicar: pode conter dados pessoais e links de autenticação de uso único. Não é necessário ao funcionamento no outro PC; se precisar do histórico, preservar somente por canal privado protegido. |
| `backend/storage/payment-worker-heartbeat` | Estado temporário local; deve ser recriado pelo worker, não transferido como prova de saúde. |
| `node_modules/`, `backend/vendor/`, `.angular/`, `dist/` | Dependências/cache/build reproduzíveis; reinstalar/reconstruir com os arquivos lockados e Dockerfiles do projeto. |
| `coverage/`, `test-results/`, `.codex-screens/`, `backend/storage-e2e/` | Artefatos locais de teste/diagnóstico. Não publicar nem usar como dados operacionais; gerar novamente quando necessário. |
| Backups, dumps e chaves | Nunca commitar. Preservar backups cifrados em armazenamento privado aprovado, com a chave separada. A extensão de backup `.bdbk` também está ignorada. |

No outro computador, clone [AndreRapela/botanical_essence](https://github.com/AndreRapela/botanical_essence), recupere a configuração privada e, se for necessário manter os dados, restaure o backup **em uma base isolada primeiro**. Só então prepare a execução do projeto. Não apague ou formate o computador antigo contando apenas com o clone: ele não recupera o banco nem o `.env`.

### Banco público de demonstração

Em 16/10/2026 o usuário confirmou que a base local contém apenas exemplos e autorizou sua publicação pública, sem criptografia. A imagem `andrerapela/botanical_essence:database-demo-20261016-317cb51` contém uma cópia sanitizada desses exemplos, **não um backup fiel nem uma base de produção**. A imagem preserva o esquema, catálogo, perfis e histórico demonstrativo; remove senhas antigas, tokens, histórico de rate limit/auditoria e anonimiza contas e contatos dos pedidos. A entrega de notificações existentes fica desativada. O volume original não é alterado, e `.env`, credenciais do MySQL, chaves Stripe e arquivos privados não fazem parte da imagem.

O snapshot publicado tem 22 tabelas, incluindo 8 contas, 6 lojas/vendedores, 7 produtos, 7 avaliações e 1 pedido de exemplo. A inicialização da imagem foi testada em MySQL descartável com rede desabilitada e dados em memória: contagens conferidas, `CHECK TABLE` aprovado nas 22 tabelas e acesso com credenciais novas verificado. O Compose fixa o digest `sha256:b8ea321b367a424e5b70bcb150ebfbe31978a2dbb467b1f59fd4586e6535644c`; o SQL embarcado tem SHA-256 `ea1d616550f6683eefb77d96f181aaa718d26cc89374707622fbb424feba64d9`. A imagem é `linux/amd64` e não é atualizada por novos commits ou alterações locais do banco.

No novo computador, prepare uma configuração local a partir de `.env.example`, com senhas novas, fortes e diferentes para `DB_PASSWORD` e `DB_ROOT_PASSWORD`. Para os exemplos, mantenha `APP_ENV=development`, `ENABLE_DEMO_ACCOUNTS=true`, `MAIL_TRANSPORT=log`, `PAYMENT_EXECUTION_MODE=local_simulation`, `PAYMENT_TEST_MODE=true` e as credenciais Stripe vazias. Não reutilize uma configuração de produção. Então, na raiz do clone:

```powershell
docker compose --env-file .env -p botanicalessence-public-demo -f docker-compose.yml -f docker-compose.demo-data.yml pull mysql
docker compose --env-file .env -p botanicalessence-public-demo -f docker-compose.yml -f docker-compose.demo-data.yml up -d --build
```

O nome de projeto separado cria o volume `botanicalessence-public-demo_botanical_mysql`, sem reutilizar o volume original `botanicalessence_botanical_mysql`. Se as portas locais já estiverem ocupadas, configure `FRONTEND_PORT`, `BACKEND_PORT` e `MYSQL_PORT` antes de iniciar. A imagem importa o snapshot **somente ao inicializar um volume vazio**; não sobrepõe uma base existente e não recebe novas alterações automaticamente. Não apague um volume para atualizar os exemplos. Os logins de senha antigos não são transferidos: use os botões de demonstração em desenvolvimento ou cadastre uma nova conta. As migrações do backend ocorrerão apenas nessa nova base demonstrativa ao iniciar o projeto; este procedimento não autoriza migrar a base original.

O Compose adicional e a imagem são apenas para demonstração: o arquivo força desenvolvimento, simulação local, e-mails em log e credenciais Stripe vazias no backend/worker, mesmo se o `.env` definir outros valores. Para dados reais, permanece obrigatório um backup privado com restauração de prova. O comportamento de inicialização é o da [imagem oficial MySQL](https://hub.docker.com/_/mysql); o isolamento por nome segue a [documentação do Docker Compose](https://docs.docker.com/compose/how-tos/project-name/).

O workflow `quality.yml` executa CI, não deploy. Na consulta de 15/10/2026, a [execução do commit `71c89d2`](https://github.com/AndreRapela/botanical_essence/actions/runs/38515879588) havia falhado em `Start isolated application stack`; o job Windows de ACL passou. Essa falha não foi diagnosticada pelos metadados públicos e não é declarada resolvida por este registro. Os testes locais anteriores estão documentados em `SECURITY_AUDIT.md`.

## O que está implementado

- Catálogo e vendedores carregados da API, com paginação e preços em EUR.
- Cadastro de cliente ou vendedor, confirmação de e-mail com código de quatro dígitos, login, logout e recuperação de senha.
- Perfil pessoal editável com histórico de compras e acesso aos próprios anúncios.
- Qualquer conta de usuário pode criar um perfil vendedor, preparar rascunhos, publicar, editar estoque e arquivar seus produtos.
- Administração completa de contas, lojas e produtos, além de aprovação/revogação de vendedores, aviso por e-mail de novas lojas e trilha de auditoria.
- Sessão no servidor com cookie `HttpOnly`/`SameSite`, rotação, validade ociosa/absoluta, CSRF com recuperação automática e limitação de tentativas.
- Senhas com Argon2id, rehash automático e limites separados por IP, conta e combinação conta/IP. O cadastro informa se o e-mail já existe. A recuperação de senha mantém a mesma resposta para endereços conhecidos e desconhecidos.
- JSON e campos validados de forma estrita, inclusive objetos internos do checkout; propriedades inesperadas são rejeitadas.
- Carrinho e favoritos locais reconciliados com preço e estoque atuais do servidor.
- Página de checkout com endereço europeu, cálculo estimativo de frete bpost no servidor e total em EUR. Cartão, Bancontact e débito direto SEPA dependem da configuração da conta Stripe.
- A API cria pedidos de forma idempotente, valida o payload e reserva estoque em transação; o checkout pode encaminhar a cobrança para o Stripe hospedado ou concluir uma simulação local explicitamente limitada ao desenvolvimento.
- Histórico de pedidos, formulário de contato e newsletter persistidos.
- CSP e demais headers de segurança, CORS por allowlist, segredos por ambiente e portas Docker locais.
- Assets WebP, cache para arquivos versionados, gzip, lazy-friendly routing e budgets de bundle.

Em desenvolvimento, a tela de login oferece acesso em um clique a contas de administrador, usuário e vendedor. Nenhuma senha é enviada ao navegador. As contas são marcadas no banco, protegidas contra edição administrativa e automaticamente desativadas — junto com seus anúncios — quando `APP_ENV` deixa de ser `development` ou `ENABLE_DEMO_ACCOUNTS` não está ativo. Contas antigas de catálogo continuam sem senha e desativadas para login.

## Iniciar localmente com as imagens do Docker Hub

Para executar a versão já publicada, use Docker Desktop com containers Linux e Docker Compose atualizado. Não é necessário instalar Node, npm, PHP, Composer ou MySQL no computador. O comando `docker push andrerapela/botanical_essence:tagname` é um exemplo de envio: `tagname` não é uma tag publicada. Para baixar e iniciar, use o Compose abaixo.

As imagens disponíveis são `frontend-317cb51`, `backend-317cb51` (também usada pelo worker) e `database-demo-20261016-317cb51`. O arquivo `docker-compose.hub.yml` fixa os digests do frontend/backend e remove a etapa de build, usando as [regras de merge do Compose](https://docs.docker.com/reference/compose-file/merge/). O banco e as configurações de demonstração vêm de `docker-compose.demo-data.yml`.

Na raiz do clone, prepare o ambiente local **sem sobrescrever um `.env` existente**:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
New-Item -ItemType Directory -Force backend/storage/public-demo | Out-Null
```

Antes de continuar, confira o `.env`: use os valores locais de `.env.example`, portas disponíveis e senhas novas, aleatórias e diferentes de pelo menos 32 caracteres em `DB_PASSWORD` e `DB_ROOT_PASSWORD`. Nunca use credenciais de produção. Depois:

```powershell
docker compose --env-file .env -p botanicalessence-public-demo -f docker-compose.yml -f docker-compose.demo-data.yml -f docker-compose.hub.yml config --quiet
docker compose --env-file .env -p botanicalessence-public-demo -f docker-compose.yml -f docker-compose.demo-data.yml -f docker-compose.hub.yml pull
docker compose --env-file .env -p botanicalessence-public-demo -f docker-compose.yml -f docker-compose.demo-data.yml -f docker-compose.hub.yml up -d --no-build --wait --wait-timeout 240
```

Com as portas padrão, abra [o site local](http://localhost:4300) e [a saúde da API](http://localhost:8180/api/health). Na tela de login, use os acessos de demonstração de administrador, usuário ou vendedor. Pagamentos são simulados e e-mails ficam em log local. Esse modo usa apenas o snapshot público sanitizado descrito em “Banco público de demonstração”; não recupera dados privados do outro computador.

Os dados ficam no volume `botanicalessence-public-demo_botanical_mysql`, separado do banco original. Logs e heartbeat ficam em `backend/storage/public-demo/`, ignorado pelo Git e separado do armazenamento padrão. Preserve o `.env` por canal privado e, se criar dados importantes nessa demonstração, faça backup cifrado com restauração verificada antes de trocar de computador; eles não são enviados ao Git. Para parar e manter os dados:

```powershell
docker compose --env-file .env -p botanicalessence-public-demo -f docker-compose.yml -f docker-compose.demo-data.yml -f docker-compose.hub.yml stop
```

Para retomar, repita o comando `up` acima. Não use `down --volumes`: ele apaga o banco dessa demonstração. As imagens são da versão `317cb51`; para desenvolver e executar alterações do código local, use o fluxo de build a seguir, sem `docker-compose.hub.yml`.

## Executar com Docker a partir do código local

1. Crie o arquivo de ambiente:

```powershell
Copy-Item .env.example .env
```

2. Troque `DB_PASSWORD` e `DB_ROOT_PASSWORD` por valores longos e aleatórios.

3. Suba a aplicação:

```powershell
docker compose up --build -d
docker compose ps
```

- Site: `http://localhost:4300`
- API/healthcheck: `http://localhost:8180/api/health`
- MySQL: `127.0.0.1:3317`

Cada item público possui uma página própria em `/product/{slug}`. Os cartões abrem essa rota ao clicar na foto, no nome ou na avaliação.

As migrações são idempotentes e rodam antes do Apache. O MySQL não é exposto fora da máquina local.
O catálogo e os novos pedidos usam EUR. Os valores numéricos existentes no catálogo são interpretados como euros. Revise os preços cadastrados antes de ativar pagamentos. Pedidos históricos mantêm a moeda e os dados originais.

O frete continua sendo uma estimativa local baseada na tabela pública online de tarifas empresariais bpost de 2026, consultada em 04/10/2026. Essa tabela exclui IVA e créditos de expedição; não representa o contrato do vendedor, não consulta a transportadora, não compra etiqueta nem cria rastreio. A versão é registada em cada pedido, mostrada na revisão final e deixa de ser aceita após 31/12/2026, data limite para revisão manual. Antes de vender, confirme os valores do contrato bpost e atualize as tarifas/revisão do calculador. Fonte: [bpost — tarifas empresariais](https://parcel.bpost.be/en/pricing/business).

### E-mails em desenvolvimento

Com `APP_ENV=development` e `MAIL_TRANSPORT=log`, por padrão as mensagens de confirmação, recuperação, pedido e aviso de nova loja são gravadas em `backend/storage/mail.log`. A tela de recuperação oferece **Open local reset link** apenas quando a recuperação usa o log local. O aviso de nova loja é enviado a todas as contas administradoras ativas e com e-mail confirmado.

Para enviar e-mails reais de cadastro e recuperação na demonstração com `docker-compose.demo-data.yml`, defina `DEMO_AUTH_SMTP=true` no `.env` privado, configure os campos SMTP abaixo e recrie o serviço `backend`. Mantenha `MAIL_TRANSPORT=log` para as demais mensagens. Os links usam o `APP_URL` da instalação que gerou o pedido. Se ele apontar para `localhost`, abra o link no mesmo computador. Para voltar ao modo local, defina `DEMO_AUTH_SMTP=false` e recrie o serviço.

Em `staging` e produção, configure `APP_ENV`, `APP_URL` com HTTPS, origens exatas em `CORS_ALLOWED_ORIGINS` e `MAIL_TRANSPORT=smtp`. Defina `MAIL_HOST`, `MAIL_PORT` e `MAIL_ENCRYPTION=tls` (STARTTLS, normalmente porta 587) ou `smtps` (TLS implícito, normalmente porta 465); se o relay exigir autenticação, forneça `MAIL_USERNAME` e `MAIL_PASSWORD` juntos pelo cofre de segredos. A API e o worker recusam iniciar se esses valores estiverem ausentes ou inválidos. O envio usa PHPMailer com validação TLS e não depende de MTA/sendmail local no container. `MAIL_TRANSPORT=log` só pode ser usado em development/test, pois grava links de uso único no arquivo local; `mail()` nativo não é um transporte suportado.

`ENABLE_DEMO_ACCOUNTS=true` deve ser usado somente com `APP_ENV=development`. A API exige as duas condições; em produção, os endpoints de acesso rápido ficam indisponíveis e as contas demo são desativadas pela inicialização.

No cadastro e na redefinição de senha, use pelo menos 8 caracteres, incluindo letra maiúscula, letra minúscula, número e símbolo. A regra é aplicada ao criar uma senha. Contas existentes continuam acessíveis com a senha atual.

O cadastro envia um código aleatório de quatro dígitos por e-mail. A tela de confirmação mostra o endereço informado e pede apenas o código. A sessão guarda o endereço por até 24 horas para permitir recarregar a página. Apenas o código mais recente pode ser usado, uma única vez, em até 10 minutos. O servidor permite cinco tentativas por endereço a cada 15 minutos.

Se o e-mail já estiver cadastrado, o site abre o login com uma mensagem de erro, o endereço preenchido e a senha em branco. O cadastro original é preservado. Contas já confirmadas não recebem outro código. Se a confirmação inicial ainda estiver pendente, o site oferece **Enter or resend code** no aviso e pode enviar outro código para o endereço original.

Após 30 segundos, use **Resend code** para pedir outro código. Se o primeiro envio falhar depois que a conta for salva, a tela de confirmação permite solicitar o código imediatamente, sem refazer o cadastro. Quando o reenvio funciona, o campo do código anterior é limpo. Ao concluir a confirmação, o site abre o login com o e-mail preenchido e a senha em branco.

Em outro navegador, informe o e-mail e o código ou entre com a senha da conta pendente para acessar a opção de reenvio. Caso tenha esquecido essa senha, use **Forgot password?** após confirmar o e-mail. Alterações de e-mail feitas pela administração continuam exigindo a senha atual.

Em [Entrar](http://localhost:4300/login) ou no cadastro, selecione **Forgot password?** e informe o e-mail de uma conta ativa e confirmada. A resposta é a mesma para endereços cadastrados e desconhecidos. O link enviado por e-mail vale por 30 minutos e carrega o token no fragmento da URL. Ao salvar a nova senha, o sistema invalida os outros links de recuperação e as sessões anteriores da conta. Para enviar e-mails reais, configure SMTP e `MAIL_FROM` no ambiente privado.

Se a API ficar atrás de proxies, habilite `TRUST_PROXY_HEADERS=true` e configure `TRUSTED_PROXY_IPS` com os IPs/CIDRs exatos dos proxies de borda. `TRUSTED_PROXY_HOSTS` aceita somente nomes de serviço internos simples, como `frontend` quando essa for a origem de conexão da API; verifique que o Compose passe esse host explicitamente. Sem configuração, o PHP confia apenas em loopback. O endereço do cliente é resolvido da direita para a esquerda na cadeia `X-Forwarded-For`, parando no primeiro salto não confiável, o que ignora prefixos forjados pelo cliente quando os proxies confiáveis acrescentam os endereços de origem. Cadeias inválidas, acima de 32 saltos ou acima de 4 KiB falham para o peer TCP observado. Configure cada proxy para sobrescrever ou acrescentar corretamente esse header e nunca confie em headers encaminhados diretamente da internet.

### Primeiro administrador

Não existe cadastro público de administrador. Cadastre uma conta comum, confirme o e-mail e promova-a pelo terminal do servidor:

```powershell
docker compose exec backend php bin/promote-admin.php admin@example.com
```

O comando aceita somente conta ativa e verificada, invalida sessões existentes e registra a promoção em `admin_audit_log`.

### Excluir uma conta

No [painel administrativo](http://localhost:4300/admin), vá até **All accounts**, clique em **Delete** e confira o nome e o e-mail antes de confirmar em **Delete account**. A exclusão é definitiva. Ela remove o perfil, as avaliações do usuário, a loja vazia e os códigos de confirmação e recuperação. O e-mail fica disponível para um novo cadastro e as sessões antigas perdem o acesso. Os pedidos mantêm os dados da compra e ficam desvinculados da conta. O histórico administrativo registra `user.deleted`.

O administrador não pode excluir a própria conta nem uma conta de demonstração. Um administrador de demonstração também não pode excluir outro administrador. Quando há produtos vinculados à loja, inclusive arquivados, ou solicitações de devolução ou suporte vinculadas a pedidos, a exclusão é bloqueada para preservar esses registros. Para suspender o acesso, use **Edit** e selecione **disabled** em **Status**.

## Desenvolvimento do frontend

Com a API Docker ativa na porta 8180:

```powershell
npm ci
npm start
```

O Angular abre em `http://localhost:4200` e encaminha `/api` para `http://localhost:8180` por `proxy.conf.json`.

## Testes e validações

```powershell
npm run verify:full
npm audit
docker compose config --quiet
```

`verify:full` executa o quality gate, lint PHP em imagem descartável construída do código atual, testes frontend nos dois alvos de cobertura, build de produção, regressões da configuração do CI, testes PHP, cenários HTTP e backup/restauração isolada. `npm run test:coverage` exige 75% de statements, functions e lines e 65% de branches nos módulos extraídos. `npm run test:coverage:shell` inclui o coordenador legado e suas regras extraídas; seu piso próprio (60/49/46/62%, respectivamente statements/branches/functions/lines) acompanha a dívida sem reduzir o limite principal. As contagens e os resultados datados de cada execução estão em `SECURITY_AUDIT.md`; nenhuma porcentagem comprova a ausência de falhas. Para rodar somente uma parte, use `npm run test:coverage`, `npm run test:coverage:shell`, `npm run test:ci`, `npm run test:backend`, `npm run test:api`, `npm run test:backup` ou `npm run quality`.

Os testes de navegador rodam com `npm run test:e2e` contra a aplicação que já estiver ativa; a suíte cobre viewport móvel de 320/390/768 px, varreduras axe em 11 rotas públicas e nos três perfis autenticados (desktop 1280 px e mobile 390 px), fluxos Chromium e percursos essenciais de storefront em WebKit. No CI, os mesmos percursos de storefront também rodam em Firefox. `npm run test:e2e:isolated` cria uma stack descartável independente e executa nela os testes PHP, os cenários HTTP e os percursos Chromium/WebKit antes de remover banco, contêineres e artefatos. Testes PHP que alteram dados só são executados com `ALLOW_DISPOSABLE_DB_TESTS=true` e um `DB_DATABASE` terminado em `_ci`, `_test` ou `_e2e`; em bancos normais essa parte é ignorada para evitar mutações acidentais. Instale os browsers locais necessários com `npx playwright install chromium webkit`; Firefox local é opcional (`npx playwright install firefox` e `RUN_FIREFOX_E2E=true`) quando o runtime do sistema for compatível. A criação de pedidos fica desativada por padrão no desenvolvimento.

### Credenciais e prontidão do CI

O workflow gera senhas de banco independentes de 256 bits em cada execução, registra máscaras de log antes de exportá-las por `GITHUB_ENV` e só então inicia o Compose. Não exige nem reutiliza senhas do banco real. A exportação segue os [comandos oficiais do GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands#setting-an-environment-variable). O executor E2E usa o mesmo gerador criptográfico, mas mantém seu próprio arquivo de ambiente privado e descartável.

`npm run test:ci` valida geração, máscaras, exportação, recusa fora do Actions e a ordem do workflow. Para incluir a prova real de prontidão MySQL em um projeto Compose exclusivo, execute no PowerShell:

```powershell
$env:RUN_DOCKER_CI_ENV_TEST='true'
npm run test:ci
```

Esse teste cria somente um MySQL temporário com credenciais próprias e verifica autenticação por TCP; remove apenas seu próprio projeto e volume. Não reinicia nem altera o banco persistente. No CI, essa prova está habilitada por padrão. O healthcheck usa TCP para não aprovar o servidor temporário `--skip-networking` da inicialização antes de o servidor definitivo ficar disponível. Validações locais não comprovam uma execução hospedada: o resultado completo do workflow deve ser observado depois de publicar o repositório no GitHub.

Para executar também os fluxos de compra sem tocar na aplicação ou no banco persistente, use `npm run test:e2e:isolated`. Esse comando cria um projeto Compose com nome, portas, credenciais, volume MySQL e diretório temporário exclusivos; força simulação local, contas demo descartáveis e chaves Stripe vazias; permite pedidos apenas no processo de teste; e remove contêineres, rede, volume e arquivos temporários ao terminar. Se a remoção falhar, preserva os dados temporários e informa o nome exato do projeto para limpeza manual. Não habilite `ALLOW_TEST_ORDER_CREATION=true` no `.env` ou no Compose principal: use esse executor ou outro banco comprovadamente descartável.

Para otimizar novamente os PNGs de origem:

```powershell
npm run optimize:images
```

## API principal

Todas as rotas `POST` exigem o token recebido em `GET /api/auth/session` no header `X-CSRF-Token`, usando o mesmo cookie de sessão.

| Método | Rota | Função |
| --- | --- | --- |
| GET | `/api/health` | Saúde da API e do banco |
| GET | `/api/products` | Catálogo paginado; aceita `marketplace`, `page` e `limit` |
| GET | `/api/product-reviews` | Avaliações públicas, média e avaliação do usuário para um produto |
| POST | `/api/product-reviews` | Cria ou atualiza uma única avaliação autenticada por usuário/produto |
| GET | `/api/sellers` | Vendedores paginados |
| GET | `/api/auth/session` | Usuário atual, token CSRF e endereço de cadastro pendente na sessão, quando disponível |
| GET | `/api/auth/demo-accounts` | Lista acessos rápidos somente quando a demonstração local está habilitada |
| POST | `/api/auth/demo-login` | Inicia sessão demo por papel, sem expor credenciais |
| POST | `/api/auth/register` | Cadastro e envio de confirmação (202) ou e-mail já cadastrado (409, `account_exists`) |
| POST | `/api/auth/verify-email` | Confirma o cadastro com e-mail e código de uso único. Para links de alteração de e-mail, recebe o token e a senha atual |
| POST | `/api/auth/login` | Autenticação |
| POST | `/api/auth/logout` | Encerramento da sessão |
| POST | `/api/auth/forgot-password` | Solicitação genérica de recuperação |
| POST | `/api/auth/reset-password` | Troca de senha por token de uso único |
| POST | `/api/orders` | Criação autenticada e idempotente do pedido (`idempotencyKey`) |
| GET | `/api/orders?page=1&limit=50` | Histórico paginado do usuário autenticado (máximo 100 por página), com `total` e `hasMore` |
| GET | `/api/product-reviews?productId=1&page=1&limit=20` | Avaliações públicas paginadas; resumo considera todas as avaliações visíveis |
| GET | `/api/payments/session-status` | Confirma a sessão Stripe pertencente ao usuário autenticado |
| POST | `/api/payments/webhook` | Eventos Stripe com assinatura e tolerância temporal verificadas (sem CSRF; HMAC obrigatório) |
| GET | `/api/account/profile` | Perfil pessoal autenticado |
| POST | `/api/account/profile` | Atualiza nome, biografia e localização do perfil |
| POST | `/api/contact` | Mensagem de contato |
| POST | `/api/newsletter` | Inscrição ou reativação |
| GET | `/api/seller/dashboard` | Perfil de vendas e anúncios do usuário autenticado |
| POST | `/api/seller/store` | Cria ou atualiza o perfil de vendas do usuário |
| POST | `/api/seller/products` | Cria ou atualiza produto pertencente ao usuário |
| POST | `/api/seller/products/archive` | Arquiva produto pertencente ao usuário |
| GET | `/api/admin/sellers?page=1&limit=50` | Vendedores paginados para moderação administrativa |
| POST | `/api/admin/sellers/verification` | Aprova ou revoga uma loja e registra auditoria |
| GET | `/api/admin/overview?page=1&limit=50` | Contas, produtos (inclusive rascunhos/arquivados) e avaliações paginados |
| GET | `/api/admin/audit-log?page=1&limit=50` | Histórico paginado das alterações administrativas; acesso exclusivo de administradores |
| GET | `/api/admin/orders?page=1&limit=50` | Pedidos paginados, situação do pagamento e itens |
| GET | `/api/admin/withdrawals?page=1&limit=50` | Fila paginada de solicitações de retirada, devolução e reembolso |
| GET | `/api/admin/payment-disputes?page=1&limit=50` | Disputas Stripe paginadas, ordenadas primeiro por resposta e prazo de evidência |
| GET | `/api/admin/refund-reconciliation?page=1&limit=50` | Reembolsos externos ou com retorno de fundos que precisam de revisão contábil |
| POST | `/api/admin/refund-reconciliation/resolve` | Reconsulta a Stripe e vincula, contabiliza, corrige ou encerra um caso com motivo auditado; não envia dinheiro |
| POST | `/api/admin/orders/cancel` | Cancela pedidos não enviados; reembolsa pagamentos Stripe e libera estoque |
| POST | `/api/admin/users` | Edita conta, papel, estado e verificação com proteções de último administrador |
| POST | `/api/admin/users/delete` | Exclui a conta após conferir o ID, e-mail e papel selecionados e registra a ação em auditoria |
| POST | `/api/admin/products` | Edita qualquer produto, preço, estoque, visibilidade e publicação |
| POST | `/api/admin/stores` | Edita qualquer perfil de loja |
| POST | `/api/admin/reviews/moderate` | Oculta ou restaura comentários com registro de auditoria |

## Arquitetura

O frontend separa shell/roteamento, estado de autenticação, catálogo, cartões de produto reutilizáveis, páginas informativas/legais, carrinho, comércio, políticas de checkout e traduções. Entrega, devoluções, termos, privacidade e contato são renderizados por um componente independente; o formulário emite dados tipados ao shell, que continua responsável por chamar o serviço e tratar sucesso/erro. A API separa HTTP, segurança, validação, autenticação, catálogo, inventário, normalização de carrinho, tarifas de entrega, pedidos, mensagens, e-mail e migração. O banco é sempre a fonte de verdade para usuário, preço, estoque e total do pedido; `localStorage` guarda somente IDs e quantidades não confiáveis, reconciliados com o catálogo antes de aparecerem.

## Backup e validação de restauração do MySQL

`scripts/mysql-backup.mjs create` produz um snapshot da base InnoDB com `mysqldump --single-transaction`, cifra o fluxo diretamente em AES-256-GCM sem gravar um dump em texto claro e, antes de informar sucesso, importa o arquivo em um MySQL descartável isolado para validar a restauração. Se essa verificação falhar, o artefato criptografado é preservado e o comando termina com erro — não é anunciado como backup operacionalmente válido. Antes de executar, crie um diretório de destino protegido fora deste checkout e forneça `MYSQL_BACKUP_DIR` (caminho absoluto existente) e `MYSQL_BACKUP_KEY_HEX` (64 dígitos hexadecimais obtidos de um cofre de segredos aprovado). A chave não deve estar no `.env`, em scripts, no Git ou na mesma localização do arquivo criptografado. No Windows, o comando lê a DACL real (incluindo ACEs herdadas) do destino e das pastas ancestrais, e falha fechado se proprietário/permissões não puderem ser verificados, se houver escrita não confiável no destino ou se uma conta não confiável puder excluir/substituir o diretório por uma pasta ancestral; a escrita fica limitada à identidade que executa o backup, SYSTEM e Administradores locais. O comando nunca apaga snapshots antigos nem escolhe sozinho um destino.

Valide um snapshot com `node scripts/mysql-backup.mjs verify <arquivo.bdbk>`. A autenticação GCM é verificada antes de qualquer SQL ser executado; em seguida, o dump é importado para uma instância MySQL temporária da mesma imagem fixada por digest, com rede desabilitada, sem portas, volumes persistentes ou mounts, limites de recursos e diretório de dados em `tmpfs`. A rotina verifica as tabelas essenciais e executa `CHECK TABLE` em cada tabela base, depois remove o contêiner. Esse comando não restaura nem escreve no MySQL persistente. Para bases maiores, `MYSQL_BACKUP_VERIFY_TMPFS_SIZE` e `MYSQL_BACKUP_VERIFY_MEMORY` ajustam o teto temporário (por exemplo `4g` para ambos).

O destino, a chave, retenção, cópia off-site, agendamento e alertas continuam responsabilidade operacional: configure-os antes de depender do backup e execute `create` na rotina agendada para criar e testar cada snapshot; faça também restaurações isoladas periódicas. O verificador Windows examina DACLs do destino e de todos os ancestrais para restringir escrita e impedir substituição do diretório por usuários não confiáveis; o CI tem teste dedicado em runner Windows. Suspenda migrações DDL durante a captura. `npm run test:backup` testa cifragem, integridade, a sequência criação→validação e o processo de restauração em uma base fixture descartável; `npm run verify:full` inclui essa verificação. A aplicação não executa restauração destrutiva no banco ativo.

## Pagamentos de teste e Stripe

Há quatro modos explícitos, selecionados por `PAYMENT_EXECUTION_MODE`:

- `payments_disabled`: mantém o catálogo e as demais funções da aplicação disponíveis, mas bloqueia checkout, webhooks, reembolsos e saques. Pode ser usado em staging/production enquanto a integração Stripe ainda não está configurada.
- `local_simulation`: somente em `APP_ENV=development`. O produto indicado por `PAYMENT_TEST_PRODUCT_SLUG` custa €0,01/US$0,01, o frete de teste é grátis e a compra é marcada como simulada. Não chama a Stripe e não testa Checkout, autenticação, webhooks ou reembolsos.
- `stripe_test`: usa a chave `sk_test_...` e percorre o Checkout hospedado, a confirmação/webhook e o fluxo de teste do PSP. Os preços e o frete normais são usados; o total precisa atender aos limites definidos para a conta. A Stripe não movimenta dinheiro real em test mode.
- `stripe_live`: somente em `APP_ENV=production`, com chave `sk_live_...`; cobranças reais ficam habilitadas.

Para testar a integração sem simulação local, use `PAYMENT_EXECUTION_MODE=stripe_test`, chave e segredo de webhook do sandbox (`STRIPE_SECRET_KEY=sk_test_...`, `STRIPE_WEBHOOK_SECRET=whsec_...`) e configure `STRIPE_ACCOUNT_ID`, `STRIPE_SETTLEMENT_CURRENCY` e `STRIPE_PAYMENT_LIMITS_JSON` com os dados da conta de teste. A API consulta `/v1/account` antes de criar o pedido e bloqueia se o ID ou a moeda de liquidação padrão não corresponderem à configuração. Faça o fluxo interativo no Checkout da Stripe com cartões de teste oficiais — por exemplo, Visa belga `4000 0005 6000 0004` ou o cartão de autenticação 3DS `4000 0000 0000 3220` — e teste também os eventos do webhook usando Stripe CLI ou o endpoint de sandbox. Cartões de teste nunca devem ser usados com chaves live.

Os mínimos não são uma constante global: a Stripe calcula o mínimo com base na moeda de liquidação padrão e exige que cobranças convertidas satisfaçam o equivalente nessa moeda. Por isso, a aplicação exige um mínimo explícito para cada par método/moeda e não tenta adivinhar a conversão cambial. O exemplo em `.env.example` assume liquidação EUR; seus valores devem ser confirmados e ajustados no Dashboard da conta antes do modo integrado. O teto de oito dígitos em centavos para EUR/USD respeita o limite geral de valor da Stripe. O teto Bancontact do exemplo (€10.000) é um limite comercial conservador da aplicação, não um limite universal publicado pela Stripe: bancos emissores ainda podem aplicar limites inferiores ao cliente. Revise os limites sempre que mudar conta, moeda de liquidação, método ou configuração de risco.

Registre `POST https://SEU-DOMÍNIO/api/payments/webhook` e habilite `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `refund.created`, `refund.updated`, `refund.failed` e os eventos `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`, `charge.dispute.funds_withdrawn` e `charge.dispute.funds_reinstated`. `development`, `test` e `staging` aceitam somente chaves de teste; `production` aceita somente chave live. As sessões, reembolsos e eventos precisam ter `livemode` compatível com o ambiente e com o pedido. Antes de produção, configure `APP_ENV=production`, `PAYMENT_EXECUTION_MODE=stripe_live`, `APP_URL` HTTPS, a conta/limites live e endpoint live de webhook. Stripe Checkout hospeda os dados de pagamento e gerencia autenticação SCA/3-D Secure quando exigida. Isso não substitui a configuração comercial/jurídica: VAT, incidência e apresentação de IVA, termos de venda, desistência, privacidade e dados empresariais belgas devem ser confirmados pela empresa.

No Checkout, `sepa_debit` é débito direto com mandato (não transferência bancária), só EUR; Checkout recolhe os dados e a aplicação aguarda `checkout.session.async_payment_succeeded` antes de confirmar o pedido. A capacidade `sepa_debit_payments`, os limites do método e sua disponibilidade precisam estar ativos no Stripe Dashboard. Apple Pay/Google Pay não são contratos de pagamento separados na API deste site: podem surgir dentro do Checkout como opções elegíveis da carteira, conforme conta, configuração, dispositivo e navegador.

Uma tentativa Stripe sem ID de sessão é ambígua, nunca expira automaticamente nem libera estoque. A aplicação persiste o instante da primeira chamada e um `expires_at` estável para repetir exatamente a mesma requisição/idempotency key; a repetição é bloqueada após 23 horas (margem anterior ao prazo mínimo de retenção da chave Stripe). Casos antigos sem sessão exigem reconciliação manual no Dashboard da Stripe antes de cancelar ou iniciar outra cobrança; a fila administrativa os sinaliza.

Toda confirmação (webhook, retorno/status do cliente, worker ou simulação local) atualiza o pedido e enfileira o e-mail na mesma transação; uma confirmação repetida também repara uma eventual lacuna antiga sem duplicar a notificação. O worker também procura pedidos pagos sem uma notificação no outbox, recuperando automaticamente lacunas antigas. O outbox durável é processado pelo worker `payment-operations`, que tenta novamente falhas com backoff. A cada minuto ele libera reservas expiradas sem sessão Stripe em lotes idempotentes e consulta sessões Stripe pendentes antigas; pedidos com sessão Stripe só liberam estoque depois de uma expiração/falha terminal confirmada, e pagamentos assíncronos em processamento mantêm a reserva até sucesso ou falha. O worker recupera reembolsos `pending`/`unknown` pela API Stripe (limitando cada pedido a uma consulta automática por cinco minutos), reconcilia disputas recentes por API e atualiza disputas abertas. Se o evento `refund.created` ou `refund.updated` não chegar, a reconciliação procura o reembolso pela combinação exata de PaymentIntent, pedido e tentativa; ausência temporária não é tratada como falha nem dispara um novo reembolso. Reembolsos parciais e os da fila de devoluções usam tentativas idempotentes com valores acumulados, saldo máximo, referência Stripe e auditoria; resultados desconhecidos não liberam uma nova tentativa. Devoluções processadas pela fila reembolsam somente o saldo ainda não devolvido. O admin vê disputas com prazo, abre o caso no Dashboard Stripe e pode pesquisar pedidos paginados (50 por página; até 100 por consulta).

A recuperação de disputas usa a [paginação por cursor da Stripe](https://docs.stripe.com/api/pagination) dentro de um intervalo de criação fechado e persistido. Cada rodada lê no máximo três páginas de 100 casos; o limite superior permanece o mesmo entre reinícios e rodadas. Ao terminar, a próxima busca parte desse limite, com cinco minutos de sobreposição, não do horário de conclusão: casos criados durante uma busca demorada continuam incluídos na próxima. Falhas conservam a página para repetição, e lock MySQL por banco mais atualização condicional do cursor impedem regressão por workers concorrentes. A migração `2026-10-07-dispute-backfill-window-v21` adiciona `scan_created_lte` e reinicia uma única vez a recuperação de todo o histórico, para buscar também possíveis lacunas antigas; disputas já registradas são atualizadas sem duplicação.

Essa migração não deve ser aplicada ao banco persistente sem um backup operacional validado. As migrações rodam na inicialização do backend: antes de atualizar/recriar esse serviço sobre dados existentes, configure o destino/cofre aprovados e execute a captura com restauração de prova descrita em “Backup e validação de restauração do MySQL”. Os testes isolados podem aplicar a migração livremente em seu próprio banco descartável.

A busca de reembolsos de uma tentativa também percorre todas as [páginas da Stripe](https://docs.stripe.com/api/refunds/list), não somente os primeiros 100 resultados. Ela mantém o mesmo PaymentIntent e limite de criação durante a busca, entrega uma página validada por vez e para ao encontrar a tentativa correspondente. Uma página inválida, incompleta, sobreposta ou sem avanço de cursor não significa “reembolso inexistente”: worker e consulta administrativa preservam o estado financeiro pendente, registram o erro e não enviam outra tentativa. Uma consulta que não encontre a tentativa só termina normalmente após uma página válida com `has_more=false`; ausência momentânea também não autoriza reenvio.

O relatório de segurança, incluindo os riscos corrigidos e as dependências restantes para produção, está em [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md).

A referência Stripe de uma tentativa de reembolso parcial é imutável depois do primeiro vínculo. Metadados iguais não autorizam outro `re_...` a substituir esse vínculo, mesmo em estado terminal ou após resolução manual: a comparação é feita contra a tentativa bloqueada na transação, antes de alterar valores, estados financeiros ou notificações. Eventos conflitantes são recusados com `stripe_refund_attempt_mismatch` e sua marca de processamento também é revertida; uma repetição não é aceita como duplicata bem-sucedida. O caso externo válido é registrado separadamente para revisão, sem alterar o ledger. Eventos legítimos da referência original continuam idempotentes, inclusive se seus metadados foram posteriormente alterados ou removidos.

### Conciliação de reembolsos externos e fundos retornados

O estado da tentativa mais recente não substitui o ledger inteiro: qualquer tentativa `pending`/`unknown`, inclusive histórica, bloqueia novo reembolso integral ou parcial sob lock do pedido. A compensação automática só exclui desse bloqueio a própria tentativa imutável do job; outra tentativa incerta exige revisão manual e não recebe POST. A ausência de uma referência na listagem Stripe não prova que uma operação desconhecida falhou. O admin vê referências, montantes e estados históricos e pode usar **Check refund history** para consultar o histórico completo por GET e atualizar o ledger, sem criar reembolso. Tentativas que exigem ação/dados do destinatário continuam bloqueadas até resolução efetiva no provedor; não as substitua por outra tentativa para contornar o bloqueio. A recuperação periódica de histórico permanece ativa e conserva o ponteiro da tentativa atual.

O cancelamento administrativo de um pedido parcialmente reembolsado devolve **somente o saldo restante** e só cancela/restaura estoque após confirmação de sucesso. O saldo é relido sob lock depois da consulta completa ao histórico Stripe; o montante autorizado fica imutável no ledger e é enviado explicitamente ao provedor. Se outro crédito chegar depois dessa autorização e o provedor recusar o valor, a tentativa termina como falha definitiva sem apagar o crédito já confirmado; não se reduz o valor nem se envia uma nova tentativa automaticamente. Reconsulte e revise antes de autorizar outra tentativa. Uma devolução do consumidor ainda aberta exige o fluxo da fila de devoluções, não um cancelamento paralelo.

O sucesso de uma tentativa integral significa confirmação do **montante autorizado**, não garantia de que o total cumulativo permaneceu igual desde sua abertura. Se um crédito anterior tiver sido devolvido pelo banco durante o processamento, o sucesso válido é contabilizado uma vez e o pedido fica parcialmente reembolsado, com `refund_balance_remaining`. Não há novo POST automático, cancelamento prematuro ou reposição de estoque. A fila de devoluções volta a `return_received` quando ainda há saldo; o admin precisa revisá-lo e autorizar explicitamente o complemento. Um pedido já cancelado pode receber o complemento sem liberar estoque outra vez. Se a entrega avançou, o dinheiro é registrado, mas entrega/estoque são preservados e `refund_fulfillment_review_required` exige revisão operacional. Sucessos de tentativas antigas não substituem a referência, o resultado ou o estado pendente de uma tentativa mais recente.

Os recibos de valor individual usam o montante imutável do ledger. Uma decisão manual de **não** reembolso não autoriza uma confirmação de dinheiro devolvido; uma devolução bancária conhecida e ainda não revisada bloqueia o recibo correspondente. A confirmação de reembolso integral também aguarda a resolução de casos externos não conciliados do pedido. Esses controles não substituem webhooks, worker/alertas saudáveis nem verificação junto ao provedor.

Resoluções manuais e recusas definitivas projetam o estado `paid`/`partially_refunded`/`refunded` a partir do valor cumulativo confirmado, nunca de um snapshot antigo. A recusa definitiva grava pedido, ledger e auditoria na mesma transação e não sobrescreve sucesso ou resolução manual concorrentes. Saldo negativo ou superior ao total bloqueia a operação para conciliação. Uma decisão manual continua exigindo verificação independente junto ao provedor: não deve ser usada para contornar um resultado desconhecido.

O POST administrativo `action=resolve_refund` exige `refundTarget`, a seleção imutável capturada **antes** dos diálogos de motivo/confirmação: `orderNumber`, `attempt`, `refundId`, `kind` (`full`/`partial`), `amountCents`, `refundedTotalCents`, `outcome`, `totalCents` e `currency` (`EUR`/`USD`). IDs desconhecidos são explicitamente `null`; somente uma tentativa integral legada sem ledger pode ter `amountCents=null`. A tela mostra referência e valor da tentativa atual, separados do total do pedido. A projeção usa a referência recuperada no ledger quando disponível.

O backend compara os nove campos com o pedido e a tentativa sob locks na mesma transação, **antes** de backfill, saldo, estoque, outbox ou auditoria. Esses valores do navegador são condições de concorrência, nunca autoridade para calcular dinheiro ou autorizar a operação. Mudança de tentativa, referência, resultado, montante ou saldo gera HTTP 409 `refund_target_stale`; clientes antigos sem seleção recebem `refund_target_required`. Atualize a lista e verifique novamente a tentativa no provedor; **não repita automaticamente** a decisão nem construa uma nova seleção a partir de uma resposta de erro. As regras existentes de estado, autenticação/CSRF e verificação independente continuam obrigatórias. A decisão aceita retorna `refund_resolved_manually`: apenas registra a resolução auditada, não envia um novo reembolso Stripe. Tentativas já liquidadas deixam de oferecer os botões manuais. Atualize frontend e backend juntos para esse contrato; esta etapa não adiciona migração e não remove a exigência de backup/restauração das anteriores.

Reembolsos criados diretamente na Stripe, sem tentativa local correspondente, não são associados apenas por valor. Webhooks autenticados os registram em `payment_external_refunds`; o worker também percorre o histórico completo dos PaymentIntents locais, em até dez pedidos por rodada e com intervalo mínimo de cinco minutos por pedido. Erros em páginas posteriores preservam os casos já observados e repetem a busca desde o início, sem declarar ausência nem enviar outro reembolso. Falhas de consulta aparecem no pedido administrativo; a capacidade desta varredura deve ser acompanhada e dimensionada para o volume real. Repetições de falhas financeiras já registradas não multiplicam a auditoria; uma alteração do motivo do provedor continua sendo registrada.

A fila **Refunds needing review / Remboursements à vérifier** requer acesso admin, CSRF, motivo de 10–450 caracteres e confirmação da revisão. Cada decisão reconsulta o reembolso pela API Stripe e valida identidade, PaymentIntent, moeda, valor e modo. As quatro ações fazem apenas contabilidade local:

- `link`: vincula uma tentativa existente de exatamente o mesmo valor/moeda. Não substitui outra referência; uma resolução manual já contabilizada não é somada de novo. Uma confirmação de tentativa antiga preserva a tentativa mais nova ainda pendente.
- `record`: contabiliza uma devolução externa distinta, confirmada pelo provedor, até o saldo ainda reembolsável. É bloqueada enquanto existirem tentativas pendentes/desconhecidas ou valores contados manualmente sem referência, pois poderia duplicar a contagem.
- `reverse`: corrige uma tentativa já contabilizada quando uma consulta atual confirma `failed`, `canceled` ou `requires_action`. Subtrai seu valor uma vez, preserva entrega/estoque, atualiza a solicitação de devolução e enfileira um aviso ao cliente na mesma transação. Se a Stripe ainda confirmar sucesso, o valor não é retirado. Depois de uma correção, um webhook antigo de sucesso não volta a contabilizar sozinho: a varredura precisa confirmar o estado atual via API. Se o mesmo reembolso voltar a ter sucesso e depois retornar novamente, cada correção efetiva é auditada e tem seu próprio aviso.
- `dismiss`: encerra um caso sem pedido local, ou uma devolução definitivamente falhada/cancelada não contabilizada. Não oculta um reembolso ativo de pedido local nem um saldo já contabilizado. O caso reabre se depois surgir um pedido/tentativa correspondente.

Novos reembolsos integrais/parciais fazem uma consulta prévia do histórico e falham fechado quando houver caso não conciliado ou erro na consulta; o bloqueio é confirmado sob lock do pedido. Não é possível coordenar atomicamente uma operação independente feita no Dashboard Stripe com uma solicitação do aplicativo: a Stripe continua limitando o total devolvível, e os retornos são conciliados posteriormente. Utilize um único processo operacional e não faça alterações paralelas no Dashboard durante um reembolso do aplicativo.

A Stripe pode informar que o banco retornou uma devolução anteriormente confirmada; veja [falhas e ações de reembolso](https://docs.stripe.com/refunds). A fila não inventa dados bancários nem executa um meio alternativo de devolução: corrigir dados do destinatário ou definir esse meio exige suporte e confirmação do cliente/provedor. Confirmações integrais antigas não são enviadas quando o estado já deixou de representar um reembolso integral.

A migração `2026-10-07-external-refund-reconciliation-v22` cria a fila e os campos de monitoramento, sem redefinir casos revisados. Assim como a v21, sua ativação no banco persistente exige **backup cifrado com restauração de prova** antes de atualizar/recriar backend e worker. Os testes aplicam-na somente em bancos descartáveis. Reembolsos de pagamentos sem PaymentIntent local só podem ser descobertos se seus webhooks forem entregues; a varredura não cobre toda a conta Stripe indiscriminadamente. IVA, Connect/repasses e validação com a conta real continuam dependentes das decisões/configurações empresariais descritas acima.

### Compensação durável de pagamentos recebidos após cancelamento

O webhook e a consulta de recuperação **não enviam um reembolso à Stripe**. Eles gravam o pedido, uma tentativa integral com valor exato, a fila `payment_refund_dispatches` e a auditoria na mesma transação; no webhook, a marca de processamento participa da mesma gravação. Só o worker de operações, depois do commit e sob lock do pedido, pode enviar a solicitação. Repetições de confirmação do Checkout não criam outra tentativa, inclusive após recusa definitiva ou resolução manual. O estoque de um pedido já cancelado não é restaurado de novo.

Antes do envio, o worker consulta todo o histórico válido de reembolsos. Resposta incompleta ou caso externo não conciliado impede um novo POST. A tentativa e o marcador de envio são persistidos **antes** da chamada ao provedor. O POST usa sempre o mesmo número da tentativa, chave de idempotência e montante explícito. Um timeout primeiro é recuperado por consulta; só a mesma solicitação pode ser repetida por até 23 horas desde o marcador inicial, que nunca é renovado. A margem respeita a [retenção de idempotência da Stripe](https://docs.stripe.com/api/idempotent_requests): depois de pelo menos 24 horas, uma chave pode ser removida e sua reutilização gerar uma operação nova.

O limite usa o relógio compartilhado do banco, não o relógio de cada servidor PHP. Um marcador futuro/inconsistente bloqueia o envio para revisão. Após a janela segura, o caso fica `manual_required`, com diagnóstico no pedido administrativo; a reconciliação comum continua fazendo GET, sem reenvio automático. Recusa definitiva fica `failed` com código/motivo do provedor e permite o fluxo administrativo auditado existente. Uma resposta válida cuja aplicação local falhe conserva o ID do reembolso: a reconciliação comum repete a confirmação e o outbox atomicamente, sem novo POST. Eventos já confirmados/manualizados ou tentativas substituídas não são revertidos por um erro tardio de transporte.

A migração `2026-10-07-durable-late-refund-dispatch-v23` adiciona a fila com chave estrangeira para o ledger. A sequência compartilhada em `PaymentInfrastructureSchema` mantém a ordem de migrações em bases novas/existentes. **Não atualize/recrie backend e worker sobre o banco persistente antes do backup cifrado com restauração de prova.** A operação depende de worker saudável, monitoração da fila e entrega de webhooks; não promete devolução instantânea nem substitui testes com uma conta Stripe real.
