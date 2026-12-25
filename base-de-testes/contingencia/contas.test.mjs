// Prova as contas da Factura-Recibo emitida sem internet (lib/contingenciaContas.ts) contra as da base:
// saude._iva, a parte da pessoa de saude.pagar, o texto da linha e public.generate_invoice_hash.
// Precisa de um Postgres local (psql; PGURL ou o utilizador postgres):
//   node --experimental-strip-types --test base-de-testes/contingencia/contas.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { ivaDe, linhasDaFactura, parteDaPessoaSemIva, problemaDoNif, textoDaParte, textoDoHash, totaisDe } from "../../lib/contingenciaContas.ts";

function sql(q) {
  const args = process.env.PGURL ? [process.env.PGURL, "-tAc", q] : ["-tAc", q];
  const cmd = process.env.PGURL ? "psql" : "sudo";
  return execFileSync(cmd, process.env.PGURL ? args : ["-u", "postgres", "psql", ...args], { encoding: "utf8" }).trim();
}

// Casos aleatórios, mas sempre os mesmos (semente fixa).
let s = 20270620;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const casos = Array.from({ length: 400 }, (_, i) => ({
  preco: Math.round(rnd() * (i % 3 === 0 ? 500000 : 30000) * 100) / 100,
  taxa: [14, 7, 5, 0, 14][i % 5],
  cob: i % 4 === 0 ? 0 : [80, 87.5, 50, 33.33, 100, 12.75, 99.99][i % 7],
}));

test("IVA, parte da pessoa e texto da linha iguais aos da base", () => {
  const valores = casos.map((c, i) => `(${i}, ${c.preco}::numeric, ${c.taxa}::numeric, ${c.cob}::numeric)`).join(",");
  const linhas = sql(`
    select (ceil(round(round(pu * 100) * taxa * 100) / 10000) / 100)::text || '|' ||
           (case when cob > 0 then round(pu * (100 - cob) / 100, 2) else pu end)::numeric(15,2)::text || '|' ||
           (ceil(round(round((case when cob > 0 then round(pu * (100 - cob) / 100, 2) else pu end) * 100) * taxa * 100) / 10000) / 100)::text || '|' ||
           rtrim(rtrim((100 - cob)::numeric(5, 2)::text, '0'), '.')
      from (values ${valores}) v(i, pu, taxa, cob) order by i`).split("\n");
  casos.forEach((c, i) => {
    const [ivaBase, unit, ivaUnit, parte] = linhas[i].split("|");
    assert.equal(ivaDe(c.preco, c.taxa), Number(ivaBase), `IVA de ${c.preco} a ${c.taxa}%`);
    assert.equal(parteDaPessoaSemIva(c.preco, c.cob), Number(unit), `parte de ${c.preco} com ${c.cob}%`);
    assert.equal(ivaDe(parteDaPessoaSemIva(c.preco, c.cob), c.taxa), Number(ivaUnit));
    if (c.cob > 0) assert.equal(textoDaParte(c.cob), parte);
  });
});

test("hash igual ao de public.generate_invoice_hash (SHA-256 de data;número;total;anterior)", () => {
  for (const [total, anterior] of [[1234.5, null], [0.1, "abc"], [99999.999, "f".repeat(64)], [40, "0"]]) {
    const texto = textoDoHash("2026-12-25", "FR BOSS-CT1-26/7", total, anterior);
    const daBase = sql(`select encode(extensions_sha256, 'hex') from (select sha256(convert_to('2026-12-25' || ';' || 'FR BOSS-CT1-26/7' || ';' || ${total}::numeric(15,2)::text || ';' || coalesce(${anterior ? `'${anterior}'` : "null"}, '0'), 'UTF8')) as extensions_sha256) x`);
    assert.equal(createHash("sha256").update(texto).digest("hex"), daBase);
  }
});

test("linhas e totais: seguro, isenção e regime sem IVA", () => {
  const base = { pessoa_id: "p", estado: "concluida", profissional: "Dra.", produto: "x", isencao: null };
  const l = [
    { ...base, marcacao_id: "b", dia: "2026-12-25", hora: "10:00", servico: "Consulta", preco: 10000, taxa: 14 },
    { ...base, marcacao_id: "a", dia: "2026-12-24", hora: "16:00", servico: "Análise", preco: 3333.33, taxa: 0, isencao: "M00" },
  ];
  const f = linhasDaFactura(l, 80);
  assert.deepEqual(f.map((x) => x.marcacao), ["a", "b"]);
  assert.equal(f[1].nome, "Consulta · parte do paciente (20%)");
  assert.equal(f[1].preco, 2000);
  assert.equal(f[1].iva, 280);
  assert.equal(f[1].cheio, 11400);
  assert.equal(f[0].preco, 666.67);
  assert.equal(f[0].isencao, "M00");
  assert.deepEqual(totaisDe(f), { subtotal: 2666.67, iva: 280, total: 2946.67, cheio: 14733.33 });
  const sem = linhasDaFactura(l, 0, "M10");
  assert.equal(sem[1].taxa, 0);
  assert.equal(sem[1].isencao, "M10");
  assert.equal(sem[1].preco, 11400);
  assert.equal(totaisDe(sem).total, 14733.33);
});

test("NIF escrito sem internet: a regra de saude.cliente_criar", () => {
  assert.equal(problemaDoNif("5417 0379 21"), null);
  assert.equal(problemaDoNif("004567890LA042"), null);
  assert.notEqual(problemaDoNif("999999999"), null);
  assert.notEqual(problemaDoNif("12345"), null);
  assert.notEqual(problemaDoNif("ABCDEFGHIJ"), null);
  assert.notEqual(problemaDoNif("000000000"), null);
});
