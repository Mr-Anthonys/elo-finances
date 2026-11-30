# ELO — FINANÇAS A DOIS
## Prompt mestre para Claude Code: React + Node.js + Supabase + Vercel

> Como usar: coloque este arquivo na raiz do projeto e mantenha a pasta `prototipo/` ao lado dele. Abra o Claude Code nessa raiz e envie: **“Leia integralmente o arquivo Prompt_Claude_Code_Elo_Producao.md, examine prototipo/ e execute o desenvolvimento por etapas até a aplicação estar implementada, validada e com o deploy automático preparado. Comece agora.”**

---

## 1. Seu papel e o resultado esperado

Atue como desenvolvedor full stack sênior, com experiência em React, Node.js, PostgreSQL, Supabase Auth, segurança com RLS e implantação na Vercel.

Desenvolva o **Elo — Finanças a dois**, uma aplicação web de organização financeira para casais. O produto deve transformar o protótipo visual aprovado em um sistema real, com persistência, autenticação, regras financeiras consistentes e publicação automática.

O casal terá **um único acesso compartilhado**, com um e-mail e uma senha. Ao incluir uma receita, despesa, pagamento ou aporte, será obrigatório escolher qual das duas pessoas está registrando a informação. Essas duas pessoas são perfis internos do casal, não duas contas de autenticação.

O produto será desktop primeiro, responsivo para tablet e celular, em português do Brasil, com BRL, datas brasileiras e fuso `America/Sao_Paulo`.

Não entregue apenas planejamento ou telas com dados fixos. Implemente os fluxos reais, banco, migrações, testes relevantes, documentação e configuração de implantação.

### Forma de trabalhar

1. Leia instruções existentes, este documento e todos os arquivos do protótipo antes de alterar o projeto.
2. Examine o repositório e preserve trabalho existente. Não sobrescreva arquivos do usuário sem entender sua função.
3. Registre um plano curto em `docs/PLANO_IMPLEMENTACAO.md` e comece a implementar em seguida.
4. Trabalhe em etapas completas, validando cada integração. Não peça autorização para decisões técnicas rotineiras nem encerre a execução após cada etapa.
5. Consulte a documentação oficial atual das bibliotecas e plataformas antes de configurar APIs, autenticação e deploy. Fixe versões compatíveis em lockfile e registre decisões em `docs/ARQUITETURA.md`.
6. Solicite somente dados ou acessos realmente indispensáveis quando chegar à etapa que depende deles. Nunca peça senhas, tokens ou chaves secretas no chat: indique onde configurá-los localmente, no GitHub, Supabase ou Vercel.
7. Se uma etapa externa estiver bloqueada, continue tudo o que puder ser feito e validado localmente. Identifique precisamente o bloqueio; não declare a publicação concluída sem uma URL verificada.
8. Não instale serviços pagos, compre domínio ou mude permissões de contas sem instrução específica. Documente os requisitos do plano disponível, sem presumir gratuidade.
9. Não reutilize as datas fixas, autenticação simulada ou armazenamento financeiro em localStorage do protótipo como implementação de produção.

## 2. Referência visual obrigatória

Referência navegável aprovada: https://elo-financas-a-dois.prettymint35.chatgpt.site

A referência hospedada pode exigir o acesso do proprietário. Os arquivos locais em `prototipo/` são a referência que você deve inspecionar diretamente:

- `prototipo/index.html`
- `prototipo/styles.css`
- `prototipo/app.js`

O protótipo é uma especificação visual e de experiência. Sua lógica é demonstrativa e não substitui as regras deste documento. Em divergências sobre segurança, cálculo, persistência, competência ou integração, siga este prompt e preserve a aparência aprovada.

### Identidade e experiência

- Nome: **elo.** / **FINANÇAS A DOIS**.
- Estética minimalista, clara, leve, simples e intuitiva.
- Fundo próximo de `#f7f8fc`, cartões brancos, texto escuro próximo de `#292739`.
- Roxo principal próximo de `#7864db`, verde suave para entradas, coral suave para despesas.
- Sidebar branca, bordas discretas, cartões arredondados e sombras leves.
- Preserve a carteira roxa em 3D do protótipo. Reaproveite o SVG e recrie seu movimento suave em um componente React; não substitua por emoji ou ilustração genérica.
- Gráficos elegantes, tooltips, transições curtas e animações leves. A carteira e o gráfico de distribuição podem ter profundidade 3D sem exigir WebGL.
- Respeite `prefers-reduced-motion` e ofereça opção de pausar animações.
- Reaproveite os textos e a hierarquia visual do protótipo quando adequados.
- Garanta contraste legível, foco visível, navegação por teclado, labels associados e estados de erro claros.
- Texto principal preferencialmente a partir de 16 px; labels e informações importantes a partir de 14 px. Metadados podem ser menores sem comprometer a leitura.
- Teste em 1440/1280 px, tablet de 768 px e celulares de 390/360 px. Não pode haver rolagem horizontal da página. Tabelas extensas podem ter rolagem interna.
- No celular, menu lateral recolhível, formulários confortáveis e ações acessíveis por toque.

### Menu do produto

1. Visão geral.
2. Lançamentos.
3. Nossa carteira.
4. Contas fixas.
5. Salários.
6. Nossos planos.
7. Insights & dicas.
8. Nosso espaço.

Não crie landing page comercial, assinatura, anúncios ou painel administrativo separado: o foco é a aplicação financeira do casal.

## 3. Stack e organização

### Frontend

- React com TypeScript e Vite.
- React Router para rotas e layouts protegidos.
- TanStack Query para dados remotos e invalidação de cache.
- React Hook Form + Zod para formulários e validação.
- Biblioteca de gráficos compatível com React, como Recharts.
- Lucide React para ícones; SVG original para a carteira e marca.
- CSS organizado por tokens/componentes ou Tailwind, escolhendo uma única estratégia principal. Preserve a identidade em qualquer uma delas.
- Animações com CSS e, se necessário, Motion. Não adicione uma engine 3D pesada sem necessidade concreta.

### Backend

- Node.js com TypeScript e Express.
- Runtime LTS suportado pela Vercel na data de implementação; alinhe a versão no desenvolvimento, `engines` e CI.
- REST API versionada em `/api/v1`.
- Supabase PostgreSQL, Supabase Auth e, se necessário, Supabase Realtime.
- A aplicação Express deve ser exportada pelo entrypoint suportado pela documentação atual da Vercel. Separe o listener local do app quando necessário.
- Não dependa de PM2, processos sempre ativos, `setInterval`, cron dentro do processo, disco local persistente ou estado em memória entre requisições.
- Regras financeiras centralizadas em serviços e operações transacionais no banco.

### Repositório

Use um monorepo com pnpm workspaces e lockfile. Estrutura sugerida:

```text
elo/
  apps/
    web/
      src/
        app/
        components/
        features/
        hooks/
        lib/
        styles/
      public/
      .env.example
      vercel.json
      package.json
    api/
      src/
        index.ts
        app.ts
        middleware/
        routes/
        services/
        repositories/
        jobs/
        lib/
      .env.example
      vercel.json
      package.json
  packages/
    shared/
      src/
        schemas/
        types/
        money/
        dates/
  supabase/
    migrations/
    tests/
    seed.sql
    config.toml
  scripts/
  tests/e2e/
  docs/
  prototipo/
  .github/workflows/
  .gitignore
  .env.example
  pnpm-workspace.yaml
  package.json
  README.md
```

Adapte detalhes ao ambiente existente. Não invente plugins ou flags de configuração. O pacote compartilhado não pode expor módulos de servidor ou segredos ao frontend.

### Implantação definida

Use **um repositório e dois projetos na Vercel**:

| Projeto | Diretório raiz | Responsabilidade |
| --- | --- | --- |
| `elo-web` | `apps/web` | React/Vite e rotas da interface |
| `elo-api` | `apps/api` | API Node.js/Express e rotinas de atualização |

Ambos fazem parte do mesmo produto. Não há uma segunda interface para o usuário acessar.

O frontend chamará a URL da API via `VITE_API_URL`. Configure CORS por origens exatas e ambientes. Não use `*` como solução de autenticação e não confunda CORS com autorização.

## 4. Autenticação: uma conta e duas pessoas

Implemente com Supabase Auth:

- Cadastro do casal, confirmação de e-mail, login, logout, recuperação e redefinição de senha.
- Uma identidade `auth.users` representa o acesso compartilhado de um casal.
- O onboarding coleta nome do casal/opcional, nome da pessoa 1 e da pessoa 2, localidade e saldo inicial com data de início.
- Cada casal possui exatamente dois perfis internos ativos, identificados por UUID estável. Renomear um perfil preserva o histórico.
- Não crie duas contas de autenticação nem convites individuais nesta versão.
- Os dois dispositivos podem acessar a mesma conta e visualizar os mesmos registros persistidos.
- Não armazene nem replique senha em tabelas próprias.
- Use os fluxos oficiais do SDK, tratamento de expiração e rotas de callback/recovery.
- Configure corretamente `Site URL` e URLs de redirecionamento nos ambientes; evite curingas amplos em produção.
- No backend, valide o access token com `getClaims(token)` ou mecanismo oficialmente recomendado que verifique assinatura, emissor e validade. Use `getUser(token)` quando precisar de um usuário confirmado no servidor ou do estado atualizado da conta.
- Não use `getSession()` ou simples decode do JWT como prova de identidade na API.
- Crie um cliente Supabase por requisição com chave publishable e JWT do usuário para consultas sujeitas a RLS. Nunca compartilhe esse cliente mutável entre usuários.
- Encaminhe o JWT do usuário no header `Authorization: Bearer ...` da API. Não confunda JWT do usuário com a chave publishable do projeto.
- Ao sair, limpe caches privados. Invalide ou recarregue os dados quando houver mudança de sessão.

**Limite de autoria:** como o login é compartilhado, “Quem incluiu?” é uma informação declarada no lançamento. Não existe prova de identidade individual. Registre o usuário autenticado compartilhado e o perfil selecionado sem prometer rastreabilidade individual que o modelo não oferece.

## 5. Isolamento de dados e RLS

O sistema pode atender vários casais, mas um casal jamais pode acessar os dados de outro.

- Crie `households` vinculando cada casal a seu `owner_user_id` de `auth.users`; nesta versão, cada usuário autenticado pertence ao seu único casal.
- As tabelas privadas devem conter `household_id` e políticas de RLS em leitura, inserção, atualização e exclusão conforme aplicável.
- Derive a identidade da sessão autenticada. Um `household_id` enviado no corpo da requisição não comprova acesso.
- Verifique no banco se perfis, contas, categorias, metas, salários e despesas referenciados pertencem ao mesmo casal.
- Use FKs compostas com `household_id` ou mecanismo equivalente que também proteja escritas diretas na Data API.
- Não permita alterar `household_id`/proprietário de registros para transferi-los a outro casal.
- Faça o onboarding inicial de forma atômica e idempotente, com validação de que o usuário ainda não possui um casal.
- Views e RPCs não podem contornar o isolamento. Prefira `security invoker` e verifique o comportamento real com RLS.
- Em funções que precisarem de `security definer`, fixe `search_path`, qualifique objetos, valide `auth.uid()`, restrinja `EXECUTE` e documente a necessidade.
- Tabelas de mercado compartilhadas são somente leitura para usuários; apenas rotina autorizada pode atualizá-las.
- A chave `sb_secret_...` é exclusiva do servidor e pode ignorar RLS. Não a use no CRUD normal como atalho para resolver políticas.
- Não coloque chaves secretas, tokens, dados de acesso ou conteúdo de `.env` no navegador, no Git, em logs ou no protótipo.

Teste as políticas com dois casais reais de teste e também por chamadas diretas ao Supabase, não apenas pela interface.

## 6. Modelo financeiro e persistência

Escolha um modelo pequeno e consistente, documentado antes das migrações. Use eventos financeiros e lançamentos nas contas para que cada operação tenha um único efeito financeiro.

### Entidades esperadas

| Grupo | Entidades e finalidade |
| --- | --- |
| Casal | `households`, `household_people`, preferências |
| Organização | categorias, contas disponíveis e contas de investimento |
| Movimentos | eventos financeiros, lançamentos nas contas, chaves de idempotência |
| Recorrências | regras de contas fixas e ocorrências por competência |
| Salários | contratos/configurações, folhas por competência, rubricas e tabelas de cálculo versionadas |
| Objetivos | metas e alocações de recursos vinculadas às contas |
| Mercado | séries/fontes, observações, histórico de sincronização |
| Orientações | regras editoriais, recomendações calculadas e contexto da geração |
| Operação | avisos internos e log de auditoria |

Pode agregar preferências em JSONB e simplificar tabelas sem sacrificar integridade. Não coloque todos os dados financeiros em um único JSON nem utilize localStorage como banco.

### Dinheiro, datas e saldos

- Use `numeric`/`decimal` no PostgreSQL e valores monetários decimais em string nos contratos da API, por exemplo `"1234.56"`.
- Faça a aritmética com SQL decimal ou biblioteca decimal. Não calcule finanças com ponto flutuante binário sem controle de arredondamento.
- Preserve a precisão também na leitura: se o cliente Supabase desserializar `numeric` como `number`, exponha valores monetários como texto por RPC/view adequada ou outro contrato seguro. Converter para string depois de perder precisão não resolve o problema.
- Valide valor positivo nas operações usuais, precisão, escala e limites. Os sinais são definidos pelo tipo da operação.
- Separe data financeira e competência (`date`) de timestamps de auditoria (`timestamptz`).
- Consultas mensais devem usar intervalos reais de data; não use datas artificiais como dia 31 em todos os meses.
- Use a data atual do relógio com o fuso do casal. Datas de exemplo do protótipo nunca devem definir o “hoje” de produção.
- O saldo inicial deve ser datado e rastreável. Não somar uma constante de saldo inicial a todos os meses indiscriminadamente.
- Calcule saldo pela movimentação confirmada até a data de corte. Diferencie saldo disponível atual, fechamento de mês anterior e previsão futura.
- Movimentos agendados/previstos não alteram saldo disponível até a confirmação.

### Efeito de cada operação

| Operação | Efeito em disponível | Efeito em investimentos | Receita/despesa do orçamento |
| --- | --- | --- | --- |
| Receita recebida | Aumenta | Nenhum | Receita |
| Despesa paga | Reduz | Nenhum | Despesa |
| Transferência entre contas disponíveis | Move entre contas | Nenhum | Nenhum |
| Aporte | Reduz | Aumenta | Não é despesa |
| Resgate do principal | Aumenta | Reduz | Não é receita operacional |
| Reavaliação de investimento | Nenhum | Ajusta valor acompanhado | Não é salário nem entrada de caixa |
| Reserva para uma meta sem transferência | Nenhum | Nenhum | Apenas alocação de recurso existente |
| FGTS informativo | Nenhum | Não entra na carteira disponível | Não é desconto salarial nem entrada disponível |

O botão “Guardar” de uma meta deve perguntar se o usuário vai **aportar dinheiro novo do disponível** ou **alocar dinheiro que já está investido**. A primeira opção cria transferência e alocação na mesma operação transacional; a segunda apenas aloca e não pode duplicar patrimônio.

- Vincule aportes/resgates às contas de origem e destino.
- Metas são destinações de recursos, não um terceiro patrimônio somado ao saldo e aos investimentos.
- Não permita alocar o mesmo valor livre em várias metas simultaneamente.
- Em redução do valor de mercado, apresente eventual insuficiência das alocações sem inventar dinheiro.
- Bloqueie aporte/resgate acima do saldo aplicável, considerando concorrência e data da operação. Despesas reais podem resultar em saldo negativo, com aviso claro.
- Use transação SQL/RPC com locks apropriados para operações compostas. Várias chamadas HTTP em sequência não oferecem atomicidade.
- Reenvios, cliques duplos e retries devem ser idempotentes. Uma chave repetida com payload diferente deve gerar conflito.
- Alterações/exclusões financeiras devem preservar histórico e desfazer o efeito de forma consistente. Prefira estorno/cancelamento auditável a apagar evidências.
- Não mantenha saldos independentes editáveis em várias tabelas sem mecanismo transacional de consistência.

## 7. Telas e funcionalidades

### 7.1 Visão geral

Preserve a composição do protótipo:

- Saudação com os dois nomes.
- Filtro mensal e alternância “Nós dois / Pessoa 1 / Pessoa 2”.
- Cartão roxo de saldo com carteira 3D animada e opção de ocultar valores.
- Receitas e despesas do período, quantidade de movimentos e comparação somente quando houver dados comparáveis.
- Gráfico diário/semanal com receitas e despesas reais acumuladas; tooltips e legenda interativa.
- Próximos capítulos/metas com progresso.
- Últimos movimentos e autoria declarada.
- Próximos vencimentos e total ainda a pagar.
- Chamada para insights ligados aos objetivos.

O filtro de pessoa deve ter significado explícito: por padrão, filtra **quem incluiu**. Se houver um filtro de beneficiário/responsável financeiro, ele precisa ser separado e rotulado. O saldo total do casal deve continuar identificado como total; não o apresente como se fosse calculado pelo filtro de autoria.

Inclua carregamento, erro com opção de tentar novamente e estado vazio real. Um casal recém-cadastrado não recebe os saldos de Ana e Lucas.

### 7.2 Lançamentos

- Listar, buscar, filtrar, paginar, cadastrar, editar e cancelar/estornar.
- Tipos: receita, despesa, transferência/aporte e resgate, conforme o modelo financeiro.
- Campos: descrição, valor, data, competência quando relevante, categoria, conta, uso pessoal/compartilhado e quem está incluindo.
- Quem inclui é obrigatório em toda criação/alteração financeira, inclusive pagamentos e recebimentos rápidos.
- Beneficiário ou dono do salário pode ser diferente de quem registra; não confunda os campos.
- No uso pessoal, o outro perfil continua tendo acesso porque a conta é compartilhada. “Pessoal” é classificação, não privacidade individual.
- Exportar CSV dos filtros atuais, com separador apropriado para Excel brasileiro, encoding UTF-8 e proteção contra injeção de fórmulas.
- Após salvar, atualizar todos os totais afetados sem exigir recarregar a página.

### 7.3 Nossa carteira

- Saldo disponível, valor investido e patrimônio acompanhado.
- Contas bancárias/disponíveis e posições/contas de investimento cadastráveis.
- Para investimentos: nome, tipo, instituição/emissor quando conhecido, indexador, liquidez, vencimento opcional, valor acompanhado, data e origem da última atualização.
- Suporte inicial a cadastro manual de Tesouro Selic, CDB, Tesouro IPCA+ e outros tipos.
- Aportes, resgates e atualização manual do valor de mercado com histórico.
- Gráfico de distribuição com profundidade visual e opção de pausar movimento.
- Diferencie aporte, saldo atual e rendimento. Saldo maior após aporte não é “lucro”.
- Não simule cotação em tempo real ou rentabilidade de um ativo sem fonte. Série macroeconômica não é cotação de uma posição individual.
- Não execute compra de ativos, integração bancária ou movimentação real de dinheiro nesta versão.

### 7.4 Contas fixas

- Cadastro de descrição, categoria, valor previsto, dia do vencimento, responsável e conta preferida.
- Recorrência mensal com início, término opcional e pausa.
- Cada mês tem sua própria ocorrência com vencimento, valor previsto, valor pago, situação e vínculo ao pagamento.
- Dias 29/30/31 devem se ajustar ao último dia do mês quando necessário.
- Não transfira automaticamente o vencimento por cair em feriado sem regra explícita do compromisso.
- Estados: previsto, a vencer, vence hoje, vencido, pago e cancelado conforme aplicável.
- “Marcar como pago” solicita data, valor efetivo, conta e quem está registrando.
- Pagamento único e criação do movimento devem ocorrer atomicamente. Cliques repetidos não geram despesas duplicadas.
- Pagar uma conta de competência novembro em dezembro baixa a ocorrência de novembro e gera saída de caixa em dezembro.
- Editar a regra futura não reescreve pagamentos nem ocorrências passadas. Deixe claro se a alteração afeta só esta ocorrência ou as próximas.
- Geração de ocorrências deve ser idempotente, com unicidade por regra e competência. Pode ser garantida sob demanda sem depender de agendamento perfeito.

### 7.5 Salários e descontos

Cada pessoa pode configurar seu salário. Implemente inicialmente vínculo CLT mensal, deixando o cadastro preparado para outras rendas sem aplicar regras CLT indevidamente.

Campos e rubricas:

- Salário bruto e adicionais/proventos aplicáveis.
- INSS do empregado.
- IRRF.
- Convênio/plano de saúde.
- Vale-transporte.
- Outros descontos com descrição.
- Dependentes e parâmetros necessários quando houver cálculo automático de IRRF.
- FGTS do empregador separado, com regra/percentual aplicável ao vínculo.
- Salário líquido calculado e discriminado.

**FGTS não é desconto do empregado, não reduz o líquido e não aumenta o dinheiro disponível.** Não some o depósito de FGTS à carteira resgatável. Se houver total de patrimônio restrito, exiba-o separadamente com origem e data.

Regras de competência e pagamento:

- A folha é da competência trabalhada; o pagamento pode ocorrer no mês seguinte.
- Exemplo conceitual: competência novembro, pagamento previsto no início de dezembro. O dashboard de dezembro recebe o caixa somente quando o recebimento for confirmado.
- Exiba competência, previsão e data efetiva em campos separados.
- Regra padrão configurável de salário mensal: até o 5º dia útil do mês seguinte.
- Para esta contagem salarial, sábado é dia útil; domingos e feriados aplicáveis são excluídos. Não use calendário bancário de segunda a sexta indiscriminadamente.
- Considere calendário nacional e feriados estaduais/municipais da localidade. Registre a origem do calendário e permita ajuste manual justificado.
- Feriados móveis precisam ser tratados conforme sua aplicabilidade/localidade; não presuma que todo ponto facultativo seja feriado.
- Permita data de pagamento contratual anterior ao limite e confirmação do recebimento antecipado.
- Adiantamentos precisam ser relacionados ao restante do salário para não duplicar a renda. Caso não sejam cobertos na primeira entrega, bloqueie o recurso e documente a limitação visível; não simule suporte.

Cálculos:

- INSS progressivo, com faixas e teto válidos para a competência, a partir de tabela oficial verificada.
- IRRF deve observar tabela, deduções e regras de redução vigentes na competência. Não reutilize fórmula antiga quando houver mudanças legais.
- Tabelas de parâmetros devem ter vigência, fonte oficial, data de conferência e testes de borda.
- Ofereça modo de informar valores do holerite e ajuste manual auditável. Não apresente estimativa como cálculo oficial de folha.
- Se não houver tabela validada para determinada competência/vínculo, avise e solicite os valores do holerite; não invente alíquotas nem reutilize ano anterior silenciosamente.
- Guardar a folha de uma competência gera um snapshot de proventos, descontos, parâmetros e líquido. Atualizar o contrato não altera folhas nem recebimentos históricos.
- Confirmar recebimento gera uma única receita vinculada à folha e registra quem incluiu. Não gere receita de caixa apenas por salvar salário previsto.
- Não implemente eSocial, guias de recolhimento ou processamento contábil empresarial como parte deste escopo.

### 7.6 Nossos planos

Tipos: reserva de emergência, casa, carro, viagem, quitar dívidas e objetivo personalizado.

- Nome, tipo, valor alvo, prazo, prioridade e motivo.
- Valor reservado, conta/posição de origem, percentual e quanto falta.
- Aporte sugerido por mês, com hipótese transparente. A simulação padrão pode considerar retorno zero e, opcionalmente, cenários parametrizados, sempre identificados como simulação.
- Guardar, realocar ou liberar recursos com histórico.
- Metas podem ser criadas, editadas, concluídas ou arquivadas sem apagar o histórico financeiro.
- Para dívida, permitir saldo informado, taxa/CET com unidade e prazo quando conhecidos, sem apresentar como certo um custo que o usuário não informou.
- Progresso deve refletir recursos realmente alocados; não permitir alterar o valor acumulado sem operação rastreável.

### 7.7 Insights & dicas com cenário atualizado

Substitua a seção estática do protótipo por conteúdo estruturado, fontes consultáveis e personalização baseada nos registros reais do casal.

#### Dados de mercado

- Integre pelo backend fontes oficiais, inicialmente Banco Central/SGS para indicadores relevantes.
- Confirme na documentação oficial o identificador, a unidade e a periodicidade de cada série. Não confunda Selic meta, Selic efetiva, CDI diário e percentual anual.
- Armazene observação, data de referência, unidade, URL da fonte, data da consulta e resultado da sincronização.
- Faça cache compartilhado por indicador; não consulte o mercado novamente para cada casal ou renderização.
- Não use o valor fixo de Selic do protótipo como dado vigente.
- Atualização diária é suficiente para a versão inicial. A frequência precisa respeitar o plano Vercel e as fontes.
- Configure job HTTP de produção com autenticação por `CRON_SECRET`, timeout, retries limitados, idempotência e execução registrada.
- Não use agendamento dentro do processo Node. Se a integração de cron nativa do backend escolhido exigir configuração adicional, use a forma oficialmente suportada e valide o disparo; não suponha que um campo `crons` funciona sem testar a rota Express.
- Em falha, preserve o último dado válido e exiba referência e condição de atualização. Não substitua por número inventado nem finja atualização recente.
- Diferencie “consultado hoje” de “taxa definida em data anterior”: uma taxa sem mudança não é automaticamente uma informação vencida.
- Não habilite jobs de produção em previews e não permita que previews sobrescrevam a base de produção.

#### Personalização

Implemente primeiro um motor de regras determinístico e testável. Não torne o funcionamento básico dependente de contratar uma API de IA.

Considere, quando existirem dados suficientes:

- Renda líquida efetivamente recebida e renda futura prevista, separadas.
- Gastos essenciais configuráveis e média de meses completos, com período informado.
- Contas próximas do vencimento e risco de insuficiência de caixa.
- Reserva disponível e meta de reserva definida pelo casal.
- Objetivos, prazos, prioridades e aportes possíveis.
- Dívidas e custo informado.
- Liquidez e concentração da carteira.
- Preferência/tolerância de risco declarada em formulário simples, sem apresentar isso como suitability regulatório completo.

Exemplos de regras esperadas:

1. Se houver dívida de custo elevado conhecido, orientar comparar o CET com retorno líquido e risco antes de aumentar investimentos, mantendo margem para imprevistos.
2. Se a reserva estiver abaixo da meta, sugerir prioridade à liquidez e menor oscilação, considerando a necessidade do casal.
3. Para viagem ou carro em prazo curto, explicar compatibilidade de vencimento, liquidez e previsibilidade.
4. Para casa no longo prazo, explicar proteção contra inflação e oscilação de títulos antes do vencimento, sem transformar um tipo de título em recomendação universal.
5. Se compromissos previstos superarem entradas disponíveis/previstas, propor revisar gastos e datas antes de novos aportes.
6. Sem dados suficientes, orientar cadastro e revisão; não gerar diagnóstico financeiro categórico.

Cada orientação precisa explicar **por que apareceu**, quais dados e datas utilizou, a ação prática sugerida e uma fonte quando depender de mercado ou regra externa.

Conteúdo educativo, sem prometer rentabilidade, prever preços, inventar notícias, indicar “o melhor ativo” de forma universal ou executar ordens. Não trate FGC, tributação, isenção ou regras de títulos como fatos fixos sem verificação aplicável.

Se no futuro for adicionada IA, deixe-a opcional e executada no servidor, com limites e minimização de dados. A ausência da chave não pode quebrar o aplicativo. Não envie dados financeiros identificáveis a terceiros sem configuração e consentimento adequados.

### 7.8 Nosso espaço

- Nomes das duas pessoas, nome do casal, e-mail compartilhado via fluxo oficial de Auth, localidade, moeda BRL e fuso.
- Feriados locais e ajustes do calendário.
- Preferências de animação e privacidade dos valores, aplicadas de maneira consistente em cartões, tabelas, gráficos e detalhes.
- Gerenciar categorias, contas e saldos iniciais datados.
- Alterar senha e recuperar acesso por fluxo Supabase, sem senha em banco próprio.
- Exportação dos dados do casal.
- Modo demonstração isolado de contas reais; restaurar exemplos não pode apagar dados de produção.
- Não inclua um botão de “restaurar demonstração” que remova registros reais.

## 8. API e consistência

Implemente contratos tipados com validação no servidor e exemplos de payloads. Rotas esperadas, ajustáveis ao modelo:

```text
GET    /health
GET    /api/v1/me
POST   /api/v1/household/onboarding
PATCH  /api/v1/household
GET    /api/v1/dashboard
GET    /api/v1/transactions
POST   /api/v1/transactions
PATCH  /api/v1/transactions/:id
POST   /api/v1/transactions/:id/reverse
GET    /api/v1/accounts
POST   /api/v1/accounts
POST   /api/v1/transfers
GET    /api/v1/bills
POST   /api/v1/bill-rules
POST   /api/v1/bill-occurrences/:id/pay
GET    /api/v1/payrolls
POST   /api/v1/payrolls/preview
POST   /api/v1/payrolls
POST   /api/v1/payrolls/:id/receive
GET    /api/v1/goals
POST   /api/v1/goals
POST   /api/v1/goals/:id/allocate
GET    /api/v1/market
GET    /api/v1/insights
GET    /api/v1/exports/transactions.csv
GET    /api/internal/jobs/market-refresh
```

- CRUDs que faltarem nessa lista devem existir quando necessários às telas.
- Paginação, busca, filtros e limites no servidor.
- Formato uniforme de erro: código, mensagem para o usuário e identificador de correlação; sem stack trace ou segredo em produção.
- HTTP 401 para sessão inválida, 403 para ausência de acesso quando aplicável, 404 sem revelar existência de recurso de outro casal, 409 para conflito e 422 para validação, com padrão documentado.
- Logs estruturados com identificadores técnicos, sem tokens, senhas ou payloads financeiros completos.
- Requests externos com timeout e validação. Não aceite uma URL arbitrária enviada pelo usuário como fonte a ser buscada pelo servidor.
- Não guarde dados privados em cache público/CDN. Limite cache e chaves de consulta por sessão/casal.
- Se usar Realtime para atualizar dois dispositivos, filtre por casal, preserve RLS e recarregue cálculos oficiais do servidor. Realtime não substitui transações.
- Não use rate limit apenas em memória de uma função serverless para alegar proteção distribuída; documente e implemente o mecanismo efetivamente disponível.

## 9. Variáveis de ambiente

Crie exemplos separados por aplicação e um inventário em `docs/VARIAVEIS_AMBIENTE.md` com ambiente, finalidade, onde configurar e se a variável é pública.

### `apps/web/.env.example`

```dotenv
VITE_APP_ENV=development
VITE_APP_URL=http://localhost:5173
VITE_API_URL=http://localhost:4000
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_ENABLE_DEMO=false
```

Toda variável `VITE_*` é pública e pode ser embutida no bundle. Nunca coloque chave secret, token de deploy ou senha do banco nesse prefixo.

### `apps/api/.env.example`

```dotenv
NODE_ENV=development
APP_ENV=development
PORT=4000
WEB_ORIGINS=http://localhost:5173
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_PUBLISHABLE_KEY=
# Apenas se uma operação privilegiada do servidor realmente precisar:
SUPABASE_SECRET_KEY=
CRON_SECRET=
MARKET_SYNC_ENABLED=false
APP_TIMEZONE=America/Sao_Paulo
```

Prefira as chaves publishable/secret atuais. Em ambiente local, use as chaves efetivamente fornecidas pela versão da CLI e documente compatibilidade com instalações legadas quando necessário. Não coloque uma chave de API no lugar do JWT do usuário.

### Segredos de CI/CD

```text
VERCEL_TOKEN
VERCEL_ORG_ID
VERCEL_WEB_PROJECT_ID
VERCEL_API_PROJECT_ID
SUPABASE_ACCESS_TOKEN
SUPABASE_PRODUCTION_PROJECT_REF
SUPABASE_PRODUCTION_DB_PASSWORD
```

Se houver homologação, use valores próprios e separados. Não copie valores reais para exemplos. Nunca comite `.env`, credenciais CLI, `.vercel`, dumps ou tokens temporários gerados durante o deploy.

## 10. Ambientes Supabase e migrações

- Desenvolvimento: Supabase local quando Docker estiver disponível; caso contrário, projeto remoto de desenvolvimento isolado.
- Homologação/preview: projeto ou branch de banco separado, usando dados sintéticos.
- Produção: projeto Supabase próprio, com URL, chaves e referência confirmadas.
- Não configure preview para acessar a base de produção por conveniência.
- Todas as tabelas, índices, constraints, funções e RLS devem estar em migrações versionadas.
- Teste migrações partindo de banco vazio e atualizando uma versão anterior suportada.
- Gere e atualize tipos TypeScript a partir do schema real.
- Seed somente local/teste/demo. Produção deve iniciar vazia e passar pelo onboarding.
- Não execute `db reset` contra banco remoto de produção.
- Antes de aplicar migrações remotas, confirme explicitamente o projeto vinculado no ambiente/configuração e revise o diff/dry-run disponível na versão da CLI.
- Registre a migração executada e falhe o pipeline se ocorrer erro. Não publique aplicação que depende de schema ausente.
- Use alterações compatíveis com a versão anterior durante a atualização. Remoções de colunas e transformações destrutivas exigem uma estratégia separada de migração, backup e recuperação.

## 11. Deploy automático: GitHub Actions + Vercel

Objetivo: depois da configuração inicial, fazer push/merge em `main` deve executar validações, aplicar migrações e publicar API e frontend automaticamente, sem deploy manual a cada alteração.

### Projetos Vercel

1. Configure `elo-api` e `elo-web` no mesmo repositório com seus respectivos Root Directories.
2. A API usa a integração Express oficialmente suportada, com entrypoint e runtime compatíveis.
3. O frontend usa o preset Vite, build e output reais do projeto.
4. O frontend precisa abrir rotas como `/carteira` e `/salarios` diretamente e após refresh, sem 404 de SPA.
5. Configure variáveis por ambiente. `VITE_API_URL` de produção aponta para o alias estável de produção da API.
6. Configure CORS com a URL efetiva do frontend. Evite dependência circular: crie os projetos, obtenha seus aliases, configure as variáveis e faça o deploy final.
7. Se previews de frontend/backend forem pareados, use a solução oficial apropriada ou homologação com URLs estáveis. Não faça preview chamar API de produção silenciosamente.
8. Se a proteção de preview bloquear requests da API, implemente a configuração oficialmente suportada mantendo os tokens de bypass exclusivamente no servidor/CI. Nunca embuta token de proteção em `VITE_*`.

### Pipeline escolhido

Crie:

- `.github/workflows/ci.yml`: validação de PRs e commits.
- `.github/workflows/deploy-production.yml`: implantação automática após push em `main`, dependente das mesmas validações.

O pipeline de produção deve:

1. Fazer checkout da revisão exata.
2. Instalar a versão fixa de Node/pnpm e dependências com lockfile congelado.
3. Executar typecheck, lint configurado, testes financeiros, testes de integração/RLS e builds.
4. Aplicar migrações pendentes ao Supabase de produção, com referência de projeto validada e segredos do ambiente.
5. Publicar a API na Vercel e verificar `/health` e disponibilidade das rotas necessárias.
6. Publicar o frontend na Vercel.
7. Executar smoke checks com dados de teste apropriados, sem criar dados fictícios nas contas reais.
8. Registrar URLs de produção e SHA implantado no resumo do workflow.

Use deploy por CLI/API oficialmente suportada e IDs explícitos de projeto. Os comandos de `pull`, `build` e `deploy --prebuilt --prod`, se escolhidos, precisam ser validados no monorepo real, com diretório de execução e artefatos corretos. Não entregue um YAML meramente ilustrativo dizendo que já funciona.

### Evitar concorrência e publicações duplicadas

- Serialize os deploys de produção com `concurrency` e não cancele uma migração em andamento para começar outra.
- O deploy de produção deve ser controlado por esse workflow, para garantir migração antes da aplicação.
- Desative o deploy automático de produção por Git nativo da Vercel para `main` nos dois projetos, usando a configuração atual documentada. Preserve previews quando apropriado. Não desabilite o deploy por CLI utilizado pelo workflow.
- Não mantenha dois mecanismos publicando produção em paralelo.
- Não configure aprovação manual a cada push como padrão: a automação pedida é contínua após passar nas validações.
- Em falha, interrompa as etapas dependentes e preserve a versão anterior quando possível. Documente rollback da aplicação e o fato de que rollback de código não desfaz automaticamente migrações do banco.
- Estratégia de migrações deve permitir intervalo curto com API e frontend de versões consecutivas.

### Rotinas agendadas

- Atualização de mercado deve rodar apenas na API de produção, na frequência permitida pelo plano confirmado.
- Documente horário em UTC e seu equivalente em São Paulo.
- Teste a autenticação do job, o caminho real publicado, falha de fornecedor e preservação de dados anteriores.
- Avisos internos de vencimento podem ser calculados nas consultas; não prometa push/e-mail se nenhum provedor foi configurado.

## 12. Testes que comprovam o funcionamento

Use ferramentas compatíveis com o projeto: Vitest para domínio, testes de API/banco e Playwright para jornadas. Priorize comportamento real e integridade, sem testes que apenas repitam detalhes da implementação.

### Obrigatórios

1. Dois casais isolados por RLS, incluindo acesso direto, IDs forjados, RPCs e filtros.
2. Sessão inválida/expirada não consegue acessar nem escrever dados privados.
3. Quem inclui é obrigatório; ID de perfil de outro casal é recusado.
4. Receita/despesa confirmada altera o saldo uma única vez.
5. Transferência/aporte/resgate não duplica receita, despesa nem patrimônio.
6. Alocar dinheiro já investido numa meta não reduz disponível nem cria novo investimento.
7. Contas recorrentes sem duplicação, dias 28/29/30/31, fevereiro bissexto e pagamento em mês diferente da competência.
8. Dois pagamentos simultâneos da mesma ocorrência não criam duas despesas.
9. Recebimento salarial não duplica em retries e fica no mês da data efetiva.
10. FGTS não reduz líquido e não entra no disponível.
11. INSS e IRRF verificados nas faixas/limites da competência; ausência de tabela não resulta em cálculo inventado.
12. Quinto dia útil salarial com sábado, domingo, feriados nacionais e locais; teste também competência dezembro com pagamento no ano seguinte.
13. Mudança de salário/regra recorrente não reescreve histórico confirmado.
14. Estorno recalcula saldo, pendências e metas de forma coerente.
15. Concorrência de aportes não permite gastar duas vezes o mesmo saldo.
16. Falha na fonte de mercado preserva dado anterior e informa referência; nenhum número fictício aparece como atual.
17. Insights explicam os dados usados e não recomendam categoricamente com contexto insuficiente.
18. Reload e segundo dispositivo/sessão compartilham o mesmo banco, não um estado local isolado.
19. Exportação CSV respeita filtros, centavos e proteção contra fórmulas.
20. Rotas SPA, responsividade, teclado, estados vazios/erro e redução de movimento.

Jornada E2E mínima: criar conta de teste → confirmar acesso no ambiente de teste → cadastrar os dois perfis → registrar saldo inicial → incluir receita/despesa → cadastrar e pagar conta fixa → configurar salário → registrar recebimento → aportar → alocar meta → conferir dashboard/carteira → sair e entrar novamente.

Dados do protótipo podem ser usados como cenário sintético de teste:

- Saldo inicial disponível: R$ 2.900,00.
- Receitas confirmadas: R$ 14.300,00.
- Despesas confirmadas: R$ 6.780,00.
- Aportes do período: R$ 2.000,00.
- Saldo disponível esperado: R$ 8.420,00.
- Investimentos anteriores: R$ 42.500,00; com aportes, R$ 44.500,00.
- Patrimônio acompanhado esperado: R$ 52.920,00, sem somar metas nem FGTS novamente.

Esses valores pertencem ao fixture demonstrativo, nunca ao onboarding de contas reais.

## 13. Sequência de implementação

Execute de forma contínua:

### Etapa 1 — Inspeção e preparação

Leia o protótipo, identifique assets/tokens/componentes, registre decisões e crie a estrutura. Confirme versões nas fontes oficiais. Prepare scripts de desenvolvimento portáveis para Windows/PowerShell e Linux.

### Etapa 2 — Banco, RLS e autenticação

Crie migrações, tipos, isolamento, onboarding, autenticação e testes de acesso antes de conectar dados financeiros reais às telas.

### Etapa 3 — Layout React fiel

Converta o visual em componentes: AppShell, Sidebar, Topbar, MonthPicker, CoupleFilter, StatCard, AnimatedWallet, MoneyInput, gráficos, tabelas, modal acessível, formulários e estados. Use IDs únicos em SVGs para não colidir gradientes quando houver vários componentes montados.

### Etapa 4 — Financeiro principal

Implemente contas, saldo inicial, lançamentos, busca, filtros, exportação, aportes/resgates, operações atômicas e dashboard real.

### Etapa 5 — Contas fixas e salários

Implemente ocorrências mensais, pagamentos, folhas por competência, cálculo e registro de recebimento com idempotência.

### Etapa 6 — Carteira e metas

Conclua o acompanhamento manual dos investimentos, histórico de avaliação, alocações, progresso e simulações transparentes.

### Etapa 7 — Mercado e insights

Integre fontes oficiais, persistência de observações, job autenticado e motor de recomendações explicáveis.

### Etapa 8 — Validação e documentação

Execute testes, valide telas no navegador e corrija falhas encontradas. Complete estados vazios, acessibilidade e responsividade. Não encerre com botões sem ação ou fluxos essenciais simulados.

### Etapa 9 — Deploy e automação

Prepare workflow completo. Com os acessos configurados, conecte Supabase/GitHub/Vercel, valide migrações e faça a primeira publicação. Verifique URLs, recuperação de senha e chamadas da interface para a API. Comprove que um push de teste executa o fluxo automático sem deploy manual duplicado.

Se os acessos externos ainda não existirem, entregue a implementação pronta e um roteiro exato para configurar cada acesso; diga expressamente que a publicação ainda depende disso.

## 14. Arquivos de entrega obrigatórios

Além do código:

- `CLAUDE.md`: contexto persistente do projeto, comandos, regras de integridade e caminhos importantes para as próximas sessões.
- `docs/STATUS_IMPLEMENTACAO.md`: etapas realmente concluídas, pendências e próximo passo, atualizado com evidências de validação.
- `README.md`: iniciar localmente, comandos reais, requisitos e links úteis.
- `docs/ARQUITETURA.md`: responsabilidades, modelo de conta compartilhada, modelo financeiro e implantação.
- `docs/BANCO_E_RLS.md`: entidades, relações, migrações, funções e políticas.
- `docs/REGRAS_FINANCEIRAS.md`: sinais, saldo, caixa/competência, transferências, metas, folhas e estornos.
- `docs/VARIAVEIS_AMBIENTE.md`: públicas versus secretas, por projeto e ambiente.
- `docs/GUIA_SUPABASE.md`: criar projeto, identificar referência, configurar Auth/URLs/SMTP conforme necessário, aplicar migrações, conferir tabelas no projeto certo e validar RLS.
- `docs/GUIA_VERCEL_GITHUB.md`: criar os dois projetos, Root Directories, ambiente, CORS, URLs, segredos do GitHub, deploy automático e troubleshooting.
- `docs/MERCADO_E_INSIGHTS.md`: fontes, séries/unidades, frequência, regras, validade e tratamento de falhas.
- `docs/TESTES_E_VALIDACAO.md`: comandos executados, resultado e limitações reais.
- `docs/OPERACAO_E_ROLLBACK.md`: logs, falhas de jobs, backup conforme plano e recuperação de deploy.
- `.env.example` de cada aplicação, migrações versionadas, workflows e seed sintético isolado.

O passo a passo deve servir para alguém que tem experiência técnica, mas precisa de instruções concretas. Não diga apenas “configure no painel”. Informe qual projeto, qual campo, qual valor público deve vir de qual lugar e como verificar que deu certo. Forneça comandos compatíveis com PowerShell quando houver diferenças de shell.

## 15. Critérios de aceite e resposta final

Considere concluído somente quando:

- O visual continua reconhecível em relação ao protótipo aprovado.
- Login compartilhado real, recuperação e onboarding funcionam no ambiente configurado.
- Os dois perfis são selecionáveis em todos os registros financeiros.
- Os dados persistem no Supabase e são isolados entre casais.
- Saldos, receitas, despesas, investimentos, metas, contas fixas e salários respeitam este documento.
- Cenário de mercado tem fonte e referência reais; atualizações e falhas são visíveis.
- Não existem chaves secretas no bundle ou no Git.
- Checks e jornadas essenciais passaram, ou uma limitação externa está explicitamente identificada.
- Configuração de deploy automático é funcional e, quando houver acessos, foi executada e verificada.

Na resposta final, apresente o resultado, os comandos para rodar, o que foi testado, as URLs efetivamente publicadas e qualquer bloqueio externo restante. Não apresente URL inventada, botão sem comportamento ou checklist “concluído” sem evidência.

**Comece agora pela leitura dos arquivos e inspeção do repositório. Depois avance para a implementação, sem aguardar nova confirmação para cada etapa.**

---

## Fontes técnicas para conferência durante o desenvolvimento

Consultadas na preparação deste documento em 19/11/2026. A implementação deve confirmar a versão atual e os recursos disponíveis no plano contratado.

- Express na Vercel: https://vercel.com/docs/frameworks/backend/express
- Monorepos na Vercel: https://vercel.com/docs/monorepos
- Configuração de deploy por Git: https://vercel.com/docs/project-configuration/git-configuration
- GitHub Actions com Vercel: https://vercel.com/guides/how-can-i-use-github-actions-with-vercel
- Limites de rotinas agendadas: https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing
- Chaves de API Supabase: https://supabase.com/docs/guides/getting-started/api-keys
- RLS Supabase: https://supabase.com/docs/guides/database/postgres/row-level-security
- Validação de JWT: https://supabase.com/docs/guides/auth/jwts
- `getClaims`: https://supabase.com/docs/reference/javascript/auth-getclaims
- Ambientes e migrações: https://supabase.com/docs/guides/deployment/managing-environments
- Banco Central, dados abertos: https://www.bcb.gov.br/acessoinformacao/dadosabertos
- INSS, tabelas oficiais: https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-contribuicao-mensal
- Receita Federal, IRPF: https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda

As fontes são referências de implementação. Nenhum número de salário, alíquota, cotação ou exemplo visual deste kit deve ser tratado como dado financeiro atual de um usuário real.
