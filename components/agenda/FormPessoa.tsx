"use client";
import { useId, useState } from "react";
import { api, mensagem } from "@/lib/api";
import { hoje } from "@/lib/formato";
import type { Pessoa, PessoaDados, PessoaResumo } from "@/lib/tipos";
import { Erro } from "@/components/Moldura";
import { linhaDaPessoa, ProcurarPessoa } from "./comum";

/**
 * A identificação e os contactos de uma pessoa: cria uma nova ou muda a que recebe.
 * `curto` pede só o essencial (nome, telefone, nascimento e sexo), para criar a meio de uma marcação.
 */
export function FormPessoa({ pessoa, nomeInicial = "", curto = false, textoGuardar, onGuardada, onCancelar }: {
  pessoa?: Pessoa;
  nomeInicial?: string;
  curto?: boolean;
  textoGuardar?: string;
  onGuardada: (p: Pessoa) => void;
  onCancelar?: () => void;
}) {
  const id = useId();
  const completo = !curto || !!pessoa;
  const [nome, setNome] = useState(pessoa?.nome ?? nomeInicial);
  const [telefone, setTelefone] = useState(pessoa?.telefone ?? "");
  const [email, setEmail] = useState(pessoa?.email ?? "");
  const [nascimento, setNascimento] = useState(pessoa?.nascimento ?? "");
  const [sexo, setSexo] = useState<"" | "f" | "m">(pessoa?.sexo ?? "");
  const [documento, setDocumento] = useState(pessoa?.documento ?? "");
  const [morada, setMorada] = useState(pessoa?.morada ?? "");
  const [emergencia, setEmergencia] = useState(pessoa?.contacto_emergencia ?? "");
  const [observacoes, setObservacoes] = useState(pessoa?.observacoes ?? "");
  const [responsavel, setResponsavel] = useState<PessoaResumo | null>(pessoa?.responsavel ?? null);
  const [procura, setProcura] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setOcupado(true);
    // A função da base grava todos os campos que recebe e limpa os que faltam: ao mudar, vai tudo, incluindo
    // o cliente da factura (que este formulário não mostra, mas não pode perder-se).
    const dados: PessoaDados & { billing_client_id?: string | null } = {
      nome: nome.trim(),
      telefone: telefone.trim() || null,
      nascimento: nascimento || null,
      sexo: sexo || null,
    };
    if (completo) {
      dados.email = email.trim() || null;
      dados.documento = documento.trim() || null;
      dados.morada = morada.trim() || null;
      dados.contacto_emergencia = emergencia.trim() || null;
      dados.observacoes = observacoes.trim() || null;
      dados.responsavel_id = responsavel?.id ?? null;
    }
    if (pessoa) {
      dados.id = pessoa.id;
      dados.billing_client_id = pessoa.billing_client_id;
    }
    try {
      onGuardada(await api.pessoaGuardar(dados));
    } catch (err) {
      setErro(mensagem(err));
      setOcupado(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={guardar}>
      <div>
        <label className="field-label" htmlFor={`${id}-nome`}>Nome completo</label>
        <input id={`${id}-nome`} className="field" value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={120} autoComplete="off" />
      </div>
      <div>
        <label className="field-label" htmlFor={`${id}-tel`}>Telefone</label>
        <input id={`${id}-tel`} className="field" type="tel" inputMode="tel" placeholder="923 000 000" value={telefone} onChange={(e) => setTelefone(e.target.value)} maxLength={30} autoComplete="off" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor={`${id}-nasc`}>Data de nascimento</label>
          <input id={`${id}-nasc`} className="field" type="date" min="1900-01-01" max={hoje()} value={nascimento} onChange={(e) => setNascimento(e.target.value)} />
        </div>
        <div>
          <label className="field-label" htmlFor={`${id}-sexo`}>Sexo</label>
          <select id={`${id}-sexo`} className="field" value={sexo} onChange={(e) => setSexo(e.target.value as "" | "f" | "m")}>
            <option value="">Não indicado</option>
            <option value="f">Feminino</option>
            <option value="m">Masculino</option>
          </select>
        </div>
      </div>

      {completo && (
        <>
          <div>
            <label className="field-label" htmlFor={`${id}-email`}>Email</label>
            <input id={`${id}-email`} className="field" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} autoComplete="off" />
          </div>
          <div>
            <label className="field-label" htmlFor={`${id}-doc`}>Documento de identificação</label>
            <input id={`${id}-doc`} className="field" placeholder="N.º do bilhete ou do passaporte" value={documento} onChange={(e) => setDocumento(e.target.value)} maxLength={40} autoComplete="off" />
          </div>
          <div>
            <label className="field-label" htmlFor={`${id}-morada`}>Morada</label>
            <input id={`${id}-morada`} className="field" value={morada} onChange={(e) => setMorada(e.target.value)} maxLength={200} autoComplete="off" />
          </div>
          <div>
            <label className="field-label" htmlFor={`${id}-emerg`}>Contacto de emergência</label>
            <input id={`${id}-emerg`} className="field" placeholder="Nome e telefone" value={emergencia} onChange={(e) => setEmergencia(e.target.value)} maxLength={120} autoComplete="off" />
          </div>
          <div>
            <label className="field-label" htmlFor={`${id}-obs`}>Observações</label>
            <textarea id={`${id}-obs`} className="field" rows={3} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} maxLength={1000} />
            <p className="hint">Notas de contacto e de marcação. Os dados de saúde ficam na ficha de saúde, não aqui.</p>
          </div>

          <fieldset className="rounded-xl border border-line p-3.5">
            <legend className="px-1 text-sm font-semibold">Responsável, para crianças</legend>
            {responsavel ? (
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 text-[15px]">
                  <span className="block font-semibold">{responsavel.nome}</span>
                  <span className="block text-xs text-muted">{linhaDaPessoa(responsavel)}</span>
                </p>
                <button type="button" className="btn btn-ghost btn-sm min-h-11 shrink-0" onClick={() => setResponsavel(null)}>Tirar</button>
              </div>
            ) : (
              <>
                <ProcurarPessoa
                  rotulo="Procurar o responsável"
                  texto={procura}
                  onTexto={setProcura}
                  minimo={2}
                  limite={5}
                  excluir={pessoa?.id}
                  onEscolher={(p) => {
                    setResponsavel(p);
                    setProcura("");
                  }}
                />
                <p className="hint">Opcional. O responsável tem de estar registado primeiro.</p>
              </>
            )}
          </fieldset>
        </>
      )}

      <Erro>{erro}</Erro>
      <div className={onCancelar ? "grid grid-cols-2 gap-2" : ""}>
        {onCancelar && <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={onCancelar}>Voltar</button>}
        <button type="submit" className="btn btn-primary w-full" disabled={ocupado || !nome.trim()}>{ocupado ? "A guardar…" : textoGuardar ?? "Guardar"}</button>
      </div>
    </form>
  );
}
