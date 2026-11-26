#!/usr/bin/env python3
"""Confere que as funções do BOSS Saúde numa base são as dos ficheiros de migração.

Uso: python3 conferir_funcoes.py <pasta supabase/migrations do appbossao>
Escreve a impressão digital esperada e a consulta a correr na base; as duas têm de dar o mesmo valor.
Vale a última definição de cada função (uma migração posterior pode substituir uma função).
"""
import glob, hashlib, re, sys

pasta = sys.argv[1] if len(sys.argv) > 1 else "../appbossao/supabase/migrations"
funcoes = {}
for ficheiro in sorted(glob.glob(f"{pasta}/*_saude*.sql")):
    texto = open(ficheiro, encoding="utf-8").read()
    for m in re.finditer(r"create or replace function (saude|public)\.(\w+)\((.*?)as \$\$(.*?)\$\$;", texto, re.S):
        funcoes[f"{m.group(1)}.{m.group(2)}"] = hashlib.md5(m.group(4).encode()).hexdigest()

linhas = sorted(f"{nome}:{md5}" for nome, md5 in funcoes.items())
print("funções:", len(funcoes))
print("impressão esperada:", hashlib.md5("\n".join(linhas).encode()).hexdigest())
nomes = ",".join(f"'{n}'" for n in sorted(funcoes))
print("consulta:")
print("select md5(string_agg(ns.nspname || '.' || p.proname || ':' || md5(p.prosrc), E'\\n' "
      "order by ns.nspname || '.' || p.proname collate \"C\")) as tudo, count(*) as funcoes "
      "from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace "
      f"where ns.nspname || '.' || p.proname in ({nomes});")
