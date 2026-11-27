#!/usr/bin/env python3
"""Como conferir_funcoes.py, mas só para as primeiras N migrações do BOSS Saúde (para conferir a meio da aplicação).

Uso: python3 conferir_ate.py <pasta supabase/migrations> <N>
"""
import glob, hashlib, re, sys

pasta, n = sys.argv[1], int(sys.argv[2])
ficheiros = sorted(glob.glob(f"{pasta}/*_saude*.sql"))[:n]
funcoes = {}
for ficheiro in ficheiros:
    texto = open(ficheiro, encoding="utf-8").read()
    for m in re.finditer(r"create or replace function (saude|public)\.(\w+)\((.*?)as \$\$(.*?)\$\$;", texto, re.S):
        funcoes[f"{m.group(1)}.{m.group(2)}"] = hashlib.md5(m.group(4).encode()).hexdigest()
linhas = sorted(f"{nome}:{md5}" for nome, md5 in funcoes.items())
print("ficheiros:", ", ".join(f.split("/")[-1] for f in ficheiros))
print("funções:", len(funcoes))
print("impressão esperada:", hashlib.md5("\n".join(linhas).encode()).hexdigest())
nomes = ",".join(f"'{x}'" for x in sorted(funcoes))
open(f"/tmp/claude-0/-home-user/c4476579-2cc8-56c8-99b3-8715727b353c/scratchpad/conferir_{n}.sql", "w").write(
    "select md5(string_agg(ns.nspname || '.' || p.proname || ':' || md5(p.prosrc), E'\\n' "
    "order by ns.nspname || '.' || p.proname collate \"C\")) as tudo, count(*) as funcoes "
    "from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace "
    f"where ns.nspname || '.' || p.proname in ({nomes});")
