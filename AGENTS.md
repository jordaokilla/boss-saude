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

## Produção

- A aplicação está em `https://saude.boss.ao` (projecto Vercel `boss-saude`, ramo `main`; as variáveis `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` de produção apontam para a base do BOSS; sem elas, e nas pré-visualizações, a aplicação liga-se à base de testes).
- A base do BOSS recebe as migrações `*_saude*.sql` do repositório `appbossao` pela mesma ordem dos ficheiros. Depois de as aplicar, confere-se com `base-de-testes/conferir_funcoes.py` (as funções, ao carácter) e compara-se a estrutura do esquema `saude` com a da base de testes.
- Um módulo novo ou com outro nome publica-se primeiro no ecrã do BOSS (Lovable) e só depois na base: o separador Configurações › Módulos antigo parte-se com um módulo que não conhece.
- A demonstração para os comerciais é a empresa «Clínica Vida (Demonstração)», criada por `producao/01_demonstracao.sql`. Contas (pelo nome de utilizador): `saude.dono`, `saude.recepcao`, `saude.enfermagem`, `saude.medico`, `saude.medica` e `saude.estetica`, com a mesma senha da demonstração do restaurante (só o hash fica guardado, em `saude.demo`). Repõe-se sozinha de 30 em 30 minutos quando ninguém está a mexer, e quem gere pode repô-la em Gestão › Casa.

## Sem internet

- A peça comum está em `lib/sem-rede/` (copiada tal e qual do `boss-hotel`; ver o README dela) e a ligação à Saúde em `lib/semRede.ts`.
- Sem internet abrem a agenda e a fila de hoje, da cópia guardada no aparelho (IndexedDB, por pessoa e empresa, apagada ao sair). A cópia guarda só o mínimo (`marcacaoMinima`): sem telefone, data de nascimento, nota da marcação nem chave de «a sua vez». Marcar, receber, fichas, triagem e atendimento pedem ligação.
- Dados de saúde no aparelho (fichas, triagem e notas por enviar) esperam pela decisão do Jordão. Na base já existem `saude.triagem_sem_rede` e `saude.notas_sem_rede` (migração `20270421090000_saude_sem_rede.sql` no `appbossao`), que recusam repetidos por `saude.envios`.
- Prova no navegador, com a base simulada: `base-de-testes/sem-rede/provas_navegador.mjs`. Provas das funções da base: `base-de-testes/sem-rede/provas_base.sql`.
