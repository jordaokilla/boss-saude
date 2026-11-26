# BOSS Saúde

Aplicação do módulo BOSS Saúde (clínicas e centros de estética), em `saude.boss.ao`.

- A base vive no esquema `saude` da base do BOSS; as migrações estão no repositório `appbossao`
  (`supabase/migrations/*_saude*.sql`).
- As provas da base correm aqui, contra uma base de testes, nunca contra a do BOSS:

```bash
cd base-de-testes
URL=https://<projecto>.supabase.co CHAVE=<chave publicável> SENHA=<senha dos utilizadores de teste> node provas.mjs
```

## Base de testes

A base de testes é a mesma do BOSS Restaurante. Por ordem:

1. `boss-restaurante/base-de-testes/01_nucleo_boss_minimo.sql` (o mínimo do BOSS);
2. `base-de-testes/01_boss_agenda_minima.sql` (turnos, férias, reuniões, acessos por empresa e avisos);
3. as migrações `*_saude*.sql` do `appbossao`, por ordem;
4. `base-de-testes/02_ajudas_de_teste.sql` (ajudas das provas);
5. `base-de-testes/03_dados_de_teste.sql`, depois de `set teste.senha = '<senha>';`.

Para repetir as provas do princípio: `base-de-testes/04_repor.sql`.
