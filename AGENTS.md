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
- Sem internet abrem a agenda e a fila de hoje, da cópia guardada no aparelho (IndexedDB, por pessoa e empresa, apagada ao sair). A cópia guarda só o mínimo (`marcacaoMinima`): sem telefone, data de nascimento, nota da marcação nem chave de «a sua vez».
- Dados de saúde (decisão do Jordão, 22/12/2026: «Sim, cifradas e só do dia»): vivem só no cofre (`lib/cofre.ts`), cifrados com AES-GCM por uma chave não exportável do dia, da pessoa e da empresa. Entram as triagens e os atendimentos de hoje que a pessoa pode ver (`saude.copia_sem_rede`, que não muda nada e regista cada pessoa copiada em `saude.acessos` uma vez por dia, motivo «Cópia para trabalhar sem internet») e o que foi escrito sem internet (triagem e notas). As cópias só se lêem no próprio dia e apagam-se no dia seguinte (`arrumarCofre`); o que foi escrito apaga-se logo que o servidor responde; tudo sai ao sair da conta. A fila (`lib/sem-rede/fila.ts`) leva só o número da marcação, a referência do cofre e o nome da pessoa: nunca dados de saúde em claro. Sem WebCrypto não se guarda nada de saúde. Limite: a chave fica no perfil do navegador, não em hardware; quem copie o perfil inteiro leva-a. O que reduz o risco é o disco do aparelho cifrado, o ecrã bloqueado e sair da conta no fim do turno.
- Na base: `saude.triagem_sem_rede` e `saude.notas_sem_rede` (migração `20270421093000_saude_sem_rede.sql` no `appbossao`) recusam repetidos por `saude.envios`; `saude.copia_sem_rede` está em `20270421100000_saude_copia_sem_rede.sql`.
- Receber sem internet (pedido do Jordão, 25/12/2026, a mesma regra do BOSS Loja e do Restaurante): a Factura-Recibo sai no aparelho, com a menção «Emitido em contingência, pendente de autorização», e segue para o BOSS e para a AGT quando a ligação volta (`lib/contingencia.ts`, contas em `lib/contingenciaContas.ts`, ecrãs em `components/conta/SemInternet.tsx`). A série é do aparelho (`saude.contingencia_preparar` pela função `contingencia-serie`, peça comum `public._contingencia_*` do `appbossao`); o número e o hash encadeado fazem-se no aparelho; `saude.pagar_contingencia` confere a sequência e cria a conta. Só serviços com valor a pagar (sem pacotes, sem «sem cobrança», sem registos só do seguro). Cliente: o da pessoa, Consumidor final, um guardado no aparelho ou nome e NIF escritos (com a regra de `saude.cliente_criar`).
- Os dados das facturas por enviar ficam no cofre como os outros envios (Jordão, 25/12/2026: «Só do dia, como o resto»): passam a meia-noite até seguirem, mas apagam-se ao sair da conta. Em claro só ficam o número, o total e o hash. Sair com facturas por enviar pede confirmação; uma factura apagada antes de seguir fica «recusada» e a série do aparelho pára (é preciso o suporte do BOSS).
- Provas: `node --experimental-strip-types --test base-de-testes/contingencia/contas.test.mjs` (contas contra um Postgres local) e `base-de-testes/contingencia/provas_navegador.mjs` (base simulada).
- Marcar, chamar, concluir, documentos, emendas, assinatura, avaliação, alertas e o BOSS AI pedem ligação.
- Prova no navegador, com a base simulada: `base-de-testes/sem-rede/provas_navegador.mjs`. Provas das funções da base: `base-de-testes/sem-rede/provas_base.sql`.
