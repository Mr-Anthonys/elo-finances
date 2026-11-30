# Elo — kit para desenvolver com Claude Code

1. Extraia o ZIP dentro de uma pasta nova para o projeto, por exemplo `Elo`.
2. Mantenha o arquivo `Prompt_Claude_Code_Elo_Producao.md` e a pasta `prototipo/` na raiz dessa pasta.
3. Abra o terminal nessa raiz e inicie o Claude Code com `claude`.
4. Envie a instrução abaixo:

```text
Leia integralmente o arquivo Prompt_Claude_Code_Elo_Producao.md.
Examine os arquivos index.html, styles.css e app.js da pasta prototipo/.
Desenvolva o Elo com React + TypeScript, Node.js + TypeScript,
Supabase e deploy automático na Vercel, seguindo todas as regras do prompt.
Preserve o design aprovado e implemente dados e autenticação reais.
Execute as etapas em sequência, valide os fluxos e produza o passo a passo
de configuração do Supabase, GitHub e Vercel.
Comece agora e avance sem pedir confirmação para cada etapa rotineira.
```

O protótipo pode ser aberto por `prototipo/index.html` para visualizar o design. Ele contém dados fictícios, login demonstrativo e cenário financeiro datado; o prompt exige substituir isso por implementação real.

O Claude deverá criar a estrutura de frontend, API, banco, testes e documentação. A arquitetura prevista usa um repositório com dois projetos Vercel: frontend React e API Node. Após a configuração inicial, o GitHub Actions coordena validações, migrações e publicação automática.

Configure as credenciais somente nos arquivos locais ignorados pelo Git e nos painéis/segredos indicados. Não coloque tokens ou senhas na conversa nem dentro de `prototipo/`.

O kit é uma especificação e referência visual. Ele não é a aplicação de produção já desenvolvida.
