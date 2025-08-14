# Contribuindo para Optivoo Receevi

Obrigado por contribuir! Siga estas diretrizes:

- Use Node 20 e npm 10.
- Commits devem seguir **Conventional Commits**.
- Execute localmente antes de abrir PR:
  - `npm run format:check`
  - `npm run lint:ci`
  - `npm run typecheck`
  - `npm run test:ci`
  - `npm run build`
- Não exponha segredos. Use variáveis de ambiente.
- PRs devem ser pequenos, testáveis e focados.

## Ambiente
- Copie `.env.example` para `.env.local` e preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY`.
- Stack nativa Supabase (sem Prisma/Knex): Postgres + RLS, Auth, Storage, Supabase JS, CLI de migrações SQL.

## Padrões de Código
- ESLint + Prettier. Sem avisos.
- Tests com Jest e Testing Library.

## Segurança e LGPD
- Não suba dados sensíveis.
- Respeite preferências de usuários e retenção por tenant.
