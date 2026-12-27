#!/bin/sh
# Prova o corte das fraudes da equipa no BOSS Saúde (migração 20270680 do appbossao) num Postgres local.
# Uso: ./repor.sh <appbossao> <boss-restaurante>   (Postgres em /tmp, porta 5499; ver o README da contingência)
set -e
cd "$(dirname "$0")"
M="$1/supabase/migrations"; R="$2/base-de-testes"
P="psql -h /tmp -p 5499 -U postgres -q -v ON_ERROR_STOP=1"
$P -c "drop database if exists sau_fraudes" -c "create database sau_fraudes" >/dev/null 2>&1
awk '/^-- =+ restaurante/{exit} {print}' "$M/20270615090000_restaurante_contingencia.sql" > /tmp/contingencia_comum.sql
$P -d sau_fraudes -f 00_auth.sql -f "$R/01_nucleo_boss_minimo.sql" -f "$R/01b_estabelecimentos_minimo.sql" \
  -f ../01_boss_agenda_minima.sql >/dev/null 2>/tmp/sau_erros.txt || { grep -v NOTICE /tmp/sau_erros.txt; exit 1; }
# A tabela dos módulos (o resto desta migração precisa do restaurante e falha sem estragar nada).
psql -h /tmp -p 5499 -U postgres -q -d sau_fraudes -f "$M/20270101090000_modulos_dos_verticais.sql" >/dev/null 2>&1 || true
$P -d sau_fraudes -c "create or replace function public.regime_sem_iva_codigo(uuid) returns text language sql as \$\$ select null::text \$\$" >/dev/null
for f in 20270107090000_saude.sql 20270108090000_saude_atendimento.sql 20270109090000_saude_pagamento.sql \
  20270111090000_saude_ia.sql 20270112090000_saude_afinacoes.sql 20270113090000_saude_lembretes.sql \
  20270208090000_saude_avisos.sql 20270421093000_saude_sem_rede.sql 20270421100000_saude_copia_sem_rede.sql; do
  $P -d sau_fraudes -f "$M/$f" >/dev/null 2>>/tmp/sau_erros.txt || { grep -v NOTICE /tmp/sau_erros.txt; exit 1; }
done
$P -d sau_fraudes -f /tmp/contingencia_comum.sql -f "$M/20270625090000_saude_contingencia.sql" \
  -f "$M/20270680090000_saude_cortar_fraudes.sql" -f 10_dados.sql >/dev/null 2>>/tmp/sau_erros.txt \
  || { grep -v NOTICE /tmp/sau_erros.txt; exit 1; }
$P -d sau_fraudes -f 20_provas.sql 2>&1 | grep -v -E "^(DO)$" | sed 's/^psql:[^ ]* //'
