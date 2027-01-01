# LC Deals

## Catálogo e ordenação

- **Grandes ofertas** segue a vitrine de [promoções da Nintendo Brasil](https://www.nintendo.com/pt-br/store/sales-and-deals/). **Mais vendidos** segue a [lista de vendas](https://www.nintendo.com/pt-br/store/games/best-sellers/), inclusive a preço cheio. Ao abrir uma dessas abas, a função `/api/nintendo` atualiza preços e posições com a página brasileira, com cache de cinco minutos. Se a consulta falhar, continua valendo a última lista disponível. Edições de Switch e Switch 2 mantêm os respectivos NSUIDs, preços e posições. Na aba geral, cada título reúne as ofertas das lojas.
- O coletor parte da busca pública brasileira `store_game_pt_br`. Divide resultados por preço promocional e, em caso de empate, pelo preço original. A estratégia de consulta e os sinais de popularidade foram inspirados no [RK Deals](https://github.com/rk-fox/rkdeals). Para atualizar a chave de pesquisa pública, configure o secret opcional `ALGOLIA_KEY`.
- Os preços são conferidos na API da eShop para BR em lotes de 50. Se um produto não vier em um lote válido, usa o valor BRL disponível na vitrine. Lotes vazios, listagens truncadas e falhas HTTP interrompem a atualização da Nintendo antes da limpeza. A linha `nintendo_lists` em `sync_runs` guarda as posições em JSON separadamente do resultado da coleta.
- **Relevância** considera popularidade no IsThereAnyDeal e na Nintendo, notas e, com peso menor, desconto e histórico. **Mais caçados** ordena as ofertas pelo número de pessoas que desejam o título no IsThereAnyDeal. Não mede cliques do LC Deals.
- O **ícone de PC** abre a lista de lojas. Cada loja selecionada inclui os DLCs por padrão e mostra seus produtos separadamente. É possível remover **Com DLCs** para ver apenas os jogos. **Grátis**, **Gift cards** e **Bundles** têm abas próprias.
- Steam, Epic, Nuuvem, Humble, GameBillet, Playsum, Green Man Gaming e Fanatical usam a [API do IsThereAnyDeal](https://isthereanydeal.com/) para o Brasil até a última página. A GamersGate percorre as páginas de promoções em reais e usa o IsThereAnyDeal para complementar as capas da mesma edição. Se a loja não responder em BRL ou faltar alguma página, permanece o catálogo regional do IsThereAnyDeal. A Gamesporium combina o estoque e os preços locais da variante BR em sua vitrine. Quando a loja é selecionada, a Vercel também consulta a vitrine brasileira com cache de 15 minutos. Se ela não responder, a coleta usa o catálogo regional do IsThereAnyDeal e registra a origem nas configurações. A Fanatical cobra em dólares. O símbolo ≈ identifica estimativas em reais. Preços exclusivos de assinatura, cupons, diferenças entre versões, estoque e atualizações entre coletas podem divergir da loja.
- **Gift cards → Nuuvem** lê a [vitrine de cartões](https://www.nuuvem.com/lp/pt/gift-cards/) e cada uma das opções publicadas. A página e o SKU identificam o cartão. O link abre a loja sem adicionar nada ao carrinho. Os preços são os valores publicados para cada opção, antes de cupons ou cashback.
- O site consulta uma prévia de jogos populares enquanto carrega o catálogo por cursor. As demais lojas ficam disponíveis antes do fim da leitura da Steam. A amostra de IDs define apenas os limites de cada intervalo. O site percorre todos os registros de cada intervalo. Usa uma cópia local compactada das páginas públicas, invalidada quando a execução muda. **Capas** usam o formato 2:3 e preservam a arte inteira. Quando uma oferta de PC vem sem arte, a busca na Steam exige uma única correspondência de nome e edição. Se a busca for ambígua, o cartão exibe o título. Cartões, pacotes e DLCs não herdam a imagem do jogo base.
- Se a coleta de uma loja falhar, o site sinaliza os preços anteriores e prioriza as lojas com atualização bem-sucedida para o mesmo jogo.
- A gravação compara as ofertas com o banco e pula linhas idênticas. Assim, `last_seen_at` registra a última gravação, e `sync_runs.ran_at` indica a última tentativa da fonte. Em instalações antigas, aplique `supabase/migration-003.sql` para registrar mudanças de preço só após a gravação efetiva. Essa migração preserva o histórico anterior.

## Publicação do catálogo

O último job do workflow lê somente os campos públicos de ofertas e notas com a chave anônima. Usa a chave de serviço no servidor para publicar um índice e os lotes compactados no bucket público exclusivo `lc-public-catalog` do Supabase Storage. A versão usa a data da última coleta. Cada lote é conferido na leitura e o índice só é publicado no fim. A tabela `lc_catalog_release` registra a última versão completa. Durante a publicação ou caso a leitura direta falhe, o site pode usar essa cópia por até 72 horas. Preços de fontes atualizadas depois da cópia são identificados como anteriores, e ofertas vencidas continuam fora da lista. Se esse índice ainda não estiver pronto na implantação, a Vercel tenta incluir uma cópia estática da mesma versão usando apenas as colunas públicas. Uma nova coleta invalida essa cópia. Informe `catalog` no campo de fontes para republicar apenas os arquivos, aproveitando a última coleta. Se houver erro no arquivo ou se a versão ainda não estiver pronta, a interface pode consultar o banco diretamente com as mesmas permissões públicas.

## Testes

Com Node 22 atualizado ou superior, execute `npm ci` e `npm test`. Os testes usam dados locais. `npm run sync` escreve no banco configurado.

## Passo a passo (uma vez só)

1. **Chave grátis do IsThereAnyDeal**: entre em https://isthereanydeal.com/apps/my/ , crie uma conta, clique em *Register app* (nome: LC Deals) e copie a **API Key**. Confirme o e-mail para ter limite maior.
2. **Supabase**. Somente em um banco vazio, rode `supabase/schema.sql` e as migrações de 002 a 007 em ordem. Em bancos existentes com a 004, aplique em ordem as migrações pendentes até `supabase/migration-007.sql`. Elas indexam as consultas por loja e otimizam o cálculo dos intervalos. Nunca repita o schema inicial em produção, pois ele apaga as tabelas.
3. **GitHub Actions**. Configure os secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` e `ITAD_API_KEY`.
4. Em `config.js` coloque a URL e a chave pública (anon) do Supabase. Publique o repositório completo na Vercel. Não coloque a chave de serviço no site.
5. **Actions → Sincronizar Ofertas → Run workflow**. As lojas executam em paralelo. A Steam pode levar mais tempo durante promoções sazonais.

## Como ler o resultado

- No fim do log do passo *Rodar coletor* aparece um **RESUMO** com ✔/✘ por loja e o motivo de cada falha.
- O site mostra a mesma coisa na barra de status (bolinha verde/vermelha por loja).
- Se uma loja falhar, abra a execução no Actions, desça até **Artifacts** e baixe `debug-<fonte>`: tem o print e o HTML da página que o navegador invisível viu.
- Para testar uma loja só: *Run workflow* → campo "Rodar só algumas fontes" → por exemplo `xbox,nintendo`.

O atalho `itad` seleciona todas as lojas de PC do agregador, incluindo brindes e bundles. Também é possível informar `steam`, `epic`, `nuuvem`, `humble`, `gamebillet`, `playsum`, `greenmangaming`, `gamersgate`, `gamesporium` e `fanatical` individualmente. As demais fontes são `epic_free`, `xbox`, `nintendo`, `playstation`, `nuuvem_gift`, `instant_gaming`, `loaded` e `meta`.

## Uso de recursos

Confira a cota de minutos do GitHub Actions e o uso de banco e tráfego no Supabase. A quantidade de ofertas varia muito durante promoções sazonais. O histórico grava novas linhas somente quando o preço muda. Preserve os links de oferta fornecidos pelo IsThereAnyDeal.

## Botão "Atualizar" do site (configurar uma vez)

O botão chama a função `api/refresh.js` na Vercel, que pede ao GitHub para rodar o robô.
Ela recusa um novo pedido se o robô já estiver rodando ou se a última rodada começou há menos de 30 minutos.

1. **GitHub** → foto do perfil → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token.
   - Repository access: *Only select repositories* → `lc-deals`
   - Permissions → Repository permissions → **Actions: Read and write** (o resto fica como está)
   - Expiration: a mais longa disponível. Copie o token (começa com `github_pat_`).
2. **Vercel** → projeto lc-deals → Settings → Environment Variables → adicione `GITHUB_TOKEN` com o token.
   Se o seu usuário do GitHub não for `brunoalvesabao`, adicione também `GITHUB_REPO` = `seu-usuario/lc-deals`.
3. Envie os arquivos para o GitHub (a Vercel publica sozinha). Se o token foi adicionado depois do último deploy, vá em Deployments → ⋯ → Redeploy.

## Horários automáticos

`cron: '17 3,9,15,21 * * *'` = 00h17, 06h17, 12h17 e 18h17 de Brasília (o GitHub conta em UTC, 3h à frente).
O GitHub não garante o minuto exato: em horários cheios, a execução agendada costuma começar de 10 a 60 minutos depois.

## Versão 2.5 — o que fazer uma vez

1. **config.js**: cole a chave anon do Supabase neste arquivo (não mais no index.html). As próximas atualizações não vão trazer o config.js, então você não precisa colar de novo.
2. **Supabase → SQL Editor**: rode o arquivo `supabase/migration-002.sql` (cria a tabela de notas/Metascore). Não apaga nada.
3. A nova fonte `meta` busca Metascore e "mais procurados" no IsThereAnyDeal: ~500 jogos por rodada, começando pelos mais desejados. Com 4 rodadas por dia, o catálogo de PC fica todo coberto em poucos dias. Jogos de console usam a nota do jogo de mesmo nome; exclusivos sem versão de PC ficam sem nota.

## Versão 2.8

- **Instant Gaming corrigida**: cada card agora lê só o próprio produto (antes pegava a lista inteira e repetia imagem/preço). Os gift cards partem da página `/pt/xbox/gift-cards/brands/microsoft-store/` e seguem os links das outras marcas encontrados nela.
- **Loaded (antiga CDKeys)**: nova fonte `loaded`. Primeiro tenta a API GraphQL da loja (Magento); se não der, lê as páginas `deals` e `gift-cards`. Preços em dólar são convertidos para R$ pela cotação do dia (marcados com ≈ no site).
- Lembrete: a fonte `meta` só funciona depois de rodar `supabase/migration-002.sql`.

## Versão 2.9

- Gift cards: filtro de **Tipo** (saldo/cartão presente, assinaturas, moedas de jogos) e de **Região** (Brasil é o padrão; a escolha fica salva). Cartões do Brasil aparecem primeiro.
- Instant Gaming: a plataforma do gift card vem da página onde ele aparece (Xbox, PlayStation, Nintendo, PC). O robô tenta ativar a região Brasil e também busca cartões "BRL" direto.
- Loaded: logo no menu de PC; gift cards da Loaded também ganham plataforma pelo nome.

## Ícone do LC Deals

A publicação usa uma imagem PNG, JPG ou WebP da pasta [img/brand](img/brand) no cabeçalho, na aba do navegador e no atalho da tela inicial. Deixe apenas uma imagem nessa pasta. A Vercel copia o arquivo sem alterar a resolução. Quando a pasta não tem imagem, o cabeçalho conserva a marca em texto.

## Ícones das plataformas

A barra usa símbolos e nomes em formato vetorial de `img/platforms/marks.svg`, com as cores de cada botão. O desenho do Switch usa como referência o [logo do Nintendo Switch 2](https://assets.nintendo.com/image/upload/f_png/ncom/en_US/gaming-systems/switch-2/features/logo). Os símbolos de [Xbox](https://cdn.jsdelivr.net/npm/simple-icons@v12/icons/xbox.svg) e [PlayStation](https://cdn.jsdelivr.net/npm/simple-icons@v12/icons/playstation.svg) vêm do Simple Icons v12. Em telas menores, os símbolos substituem os nomes e as contagens permanecem nos rótulos de acessibilidade.
