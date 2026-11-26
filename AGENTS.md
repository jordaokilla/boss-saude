<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## BOSS Saúde

- Aplicação do módulo BOSS Saúde (clínicas e centros de estética), em `saude.boss.ao`. Segue a aplicação do
  restaurante (`boss-restaurante`): os mesmos estilos (`app/globals.css`), a mesma `Moldura`, a mesma `Folha`.
- Os dados vêm só das funções do esquema `saude` (`lib/api.ts`; formas em `lib/tipos.ts`). As migrações estão no
  repositório `appbossao` (`supabase/migrations/*_saude*.sql`). Nenhuma tabela se lê directamente.
- O sigilo vive na base: a recepção não vê dados de saúde, a enfermagem vê os alertas e as medições, e quem
  atende vê a ficha das suas pessoas. Um ecrã nunca mostra mais do que a função devolve.
- Português de Angola formal, com palavras simples. A casa pode ser clínica, estética ou as duas
  (`eu.casa.tipo`); as funções ligadas estão em `eu.casa.funcoes`.
- As provas da base correm em `base-de-testes/provas.mjs`, contra a base de testes.
