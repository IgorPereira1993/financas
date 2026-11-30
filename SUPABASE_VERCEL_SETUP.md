# Supabase e Vercel

## 1. Criar e proteger o banco no Supabase

Os arquivos SQL devem ser executados no SQL Editor do projeto Supabase:

1. Faça backup do banco antes de alterar tabelas existentes.
2. Para um banco novo, execute `supabase-schema.sql` para criar as tabelas e categorias padrão.
3. Configure e publique a nova versão do app no Vercel.
4. Execute `supabase-auth-migration.sql` para configurar Supabase Auth, remover senhas legadas em texto puro e aplicar políticas RLS por família. Faça isso antes de voltar a usar o app; a versão anterior ainda dependia da coluna de senha.
5. Em `Authentication > URL Configuration`, defina `Site URL` como o endereço de produção do Vercel e adicione esse endereço (incluindo `/?resetPassword=1`) em `Redirect URLs`. Adicione `http://localhost:3000/**` somente para testes locais. Links solicitados quando o app está aberto em `localhost` retornam para o ambiente local.
6. Mantenha a confirmação de e-mail ativada em `Authentication > Providers > Email`.

Para bancos antigos nos quais `users.family_id` ainda não existe, a migração adiciona as colunas necessárias e agrupa os perfis legados sem família em uma família de migração. Ao final, o SQL Editor mostra a chave de convite `legacy_family_invite_code`; guarde-a e informe-a no cadastro Auth para vincular novas contas aos perfis e transações antigos.

O schema inclui as tabelas:
- `users`
- `categories`
- `credit_cards`
- `incomes`
- `expenses`
- `installment_groups`
- `financial_goals`
- `families`

O arquivo de migração preserva IDs e referências de usuários existentes por e-mail. Quando um usuário legado confirmar o e-mail ao criar uma conta no Auth, o perfil correspondente é vinculado; transações existentes mantêm seus IDs de usuário. A senha antiga é removida e cada pessoa define uma nova senha no Supabase Auth.

**Não desative RLS e não crie políticas públicas `WITH CHECK (true)`.** O app usa a sessão Supabase Auth e as políticas limitam operações aos membros da mesma família.

---

## 2. Como configurar deploy / versionamento no Vercel

### Passo 1: Colocar o projeto no Git
1. Crie um repositório remoto no GitHub, GitLab ou Bitbucket.
2. No projeto local, execute:
```powershell
git init
git add .
git commit -m "Inicial commit"
git branch -M main
git remote add origin <URL_DO_REPOSITORIO>
git push -u origin main
```

### Passo 2: Conectar o repositório ao Vercel
1. Acesse https://vercel.com.
2. Clique em `New Project` e conecte o repositório Git.
3. Escolha o projeto correto.

### Passo 3: Configurar build no Vercel
Use estas configurações padrão:
- Framework Preset: `Vite`
- Build Command: `npm run build`
- Output Directory: `dist`

### Passo 4: Variáveis de ambiente (se usar Supabase)
No dashboard do Vercel, adicione as variáveis em `Project Settings > Environment Variables`:
- `VITE_SUPABASE_URL` = sua URL do Supabase
- `VITE_SUPABASE_ANON_KEY` = sua chave anônima do Supabase

> No app do Vite, as variáveis devem começar com `VITE_` para serem acessíveis no runtime.

Use somente a chave `anon`/publishable no frontend. Nunca coloque a `service_role` no Vercel como variável `VITE_*`.

### Passo 5: Versionamento no Vercel
O Vercel faz versionamento automaticamente com o Git:
- `main` (ou `master`) normalmente vira a produção
- branches criam deploys de preview
- cada commit/push gera uma nova versão

Se quiser controlar versões manualmente:
- crie branches nomeadas como `feature/...`, `fix/...`, `release/...`
- faça pull request / merge para `main`
- use tags Git para marcar versões, por exemplo `v1.0.0`

---

## Dica rápida
- Para rodar localmente: `npm install` e `npm run dev`
- Para deploy automático: fazer push para o Git conectado ao Vercel
- Para usar banco Supabase: execute os dois arquivos SQL na ordem descrita e configure as variáveis no Vercel
