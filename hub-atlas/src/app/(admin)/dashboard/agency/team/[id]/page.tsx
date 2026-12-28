import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardHeading } from "@/components/ui/card";
import { Badge, Field, fieldClasses } from "@/components/ui/field";
import {
  mudarStatusAgente,
  restaurarVersao,
  salvarAgente,
} from "@/features/agency/actions";
import { BackLink } from "@/features/agency/back-link";
import { formatarQuando } from "@/features/agency/dates";
import { ActionButton, ActionForm } from "@/features/agency/form";
import { exigirSocio } from "@/features/agency/guard";
import { KeyManager } from "@/features/agency/key-manager";
import {
  ESCOPOS,
  formatarCusto,
  lerParametros,
  ROTULO_AGENTE,
  TOM_AGENTE,
} from "@/features/agency/labels";
import { ParamsEditor } from "@/features/agency/params-editor";
import { getAgente, getOpcoesDeAgente } from "@/features/agency/queries";

export default async function AgentPage({ params }: { params: Promise<{ id: string }> }) {
  await exigirSocio();
  const { id } = await params;
  const [agente, todos] = await Promise.all([getAgente(id), getOpcoesDeAgente()]);
  if (!agente) notFound();

  const parametros = lerParametros(agente.params);
  const aDefinir = parametros.filter((p) => !p.value);

  return (
    <>
      <BackLink href="/dashboard/agency/team">Voltar para o time</BackLink>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight">{agente.name}</h1>
            <Badge tone={TOM_AGENTE[agente.status]}>{ROTULO_AGENTE[agente.status]}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">
            {agente.role} · versão {agente.version}
          </p>
        </div>
        {agente.status === "ACTIVE" ? (
          <ActionButton action={mudarStatusAgente.bind(null, id, false)}>Pausar</ActionButton>
        ) : (
          <ActionButton action={mudarStatusAgente.bind(null, id, true)} variant="primary">
            Ligar
          </ActionButton>
        )}
      </div>

      {aDefinir.length > 0 && (
        <p className="rounded-xl bg-warning-subtle px-4 py-3 text-sm text-warning">
          Falta definir: {aDefinir.map((p) => p.label).join(", ")}.
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="p-5">
          <ActionForm
            action={salvarAgente.bind(null, id)}
            submitLabel="Salvar especificação"
            className="space-y-6"
          >
            {/* a chave recarrega os campos quando outra versão entra no ar */}
            <div key={agente.version} className="space-y-6">
              <input type="hidden" name="version" value={agente.version} />
              <Field
                label="Instruções"
                hint="O agente lê isto antes de cada rotina. Mudou aqui, muda na próxima vez que ele trabalhar."
              >
                <textarea
                  name="instructions"
                  rows={12}
                  defaultValue={agente.instructions}
                  className={`${fieldClasses} resize-y leading-relaxed`}
                />
              </Field>

              <fieldset>
                <legend className="mb-2 text-sm font-medium">Parâmetros</legend>
                <ParamsEditor iniciais={parametros} />
              </fieldset>

              <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
                <Field label="Rotina">
                  <input
                    name="routine"
                    placeholder="Ex: segunda, 8h"
                    defaultValue={agente.routine ?? ""}
                    className={fieldClasses}
                  />
                </Field>
                <Field label="Teto de gasto por dia (US$)" hint="Vazio = sem teto">
                  <input
                    name="dailyCap"
                    inputMode="decimal"
                    placeholder="1,00"
                    defaultValue={
                      agente.dailyCapMicros === null
                        ? ""
                        : String(agente.dailyCapMicros / 1_000_000).replace(".", ",")
                    }
                    className={fieldClasses}
                  />
                </Field>
              </div>

              <fieldset className="space-y-2.5">
                <legend className="mb-2 text-sm font-medium">O que ele pode fazer</legend>
                <label className="flex items-start gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    name="needsApproval"
                    defaultChecked={agente.needsApproval}
                    className="mt-0.5 size-4 accent-[var(--brand)]"
                  />
                  Toda entrega espera o meu ok antes de seguir
                </label>
                {ESCOPOS.map((e) => (
                  <label key={e.id} className="flex items-start gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      name="scopes"
                      value={e.id}
                      defaultChecked={agente.scopes.includes(e.id)}
                      className="mt-0.5 size-4 accent-[var(--brand)]"
                    />
                    {e.label}
                  </label>
                ))}
              </fieldset>

              <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
                <Field label="Nome">
                  <input
                    name="name"
                    required
                    defaultValue={agente.name}
                    className={fieldClasses}
                  />
                </Field>
                <Field label="Função">
                  <input
                    name="role"
                    required
                    defaultValue={agente.role}
                    className={fieldClasses}
                  />
                </Field>
                <Field label="Quando termina, passa para">
                  <select
                    name="nextAgentId"
                    defaultValue={agente.nextAgentId ?? ""}
                    className={fieldClasses}
                  >
                    <option value="">Ninguém</option>
                    {todos
                      .filter((a) => a.id !== id)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label="Onde roda">
                  <input
                    name="runsOn"
                    defaultValue={agente.runsOn ?? ""}
                    className={fieldClasses}
                  />
                </Field>
              </div>

              <Field label="O que mudou (opcional)">
                <input
                  name="note"
                  placeholder="Ex: pergunta de orçamento mais cedo"
                  className={fieldClasses}
                />
              </Field>
            </div>
          </ActionForm>
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <CardHeading title="Acesso à API" />
            <p className="mt-2 text-sm">
              Identificador: <code className="font-mono">{agente.slug}</code>
            </p>
            <div className="mt-2">
              <KeyManager id={id} prefixo={agente.apiKeyPrefix} />
            </div>
          </Card>

          <Card className="p-5">
            <CardHeading title="Últimas execuções" />
            {agente.runs.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Ele ainda não trabalhou.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {agente.runs.map((r) => (
                  <li key={r.id} className="py-2.5 text-sm">
                    {r.task ? (
                      <Link
                        href={`/dashboard/agency/tasks/${r.task.id}`}
                        className="line-clamp-1 hover:text-brand"
                      >
                        {r.task.title}
                      </Link>
                    ) : (
                      <span className="line-clamp-1">{r.summary ?? "Execução avulsa"}</span>
                    )}
                    {r.error && (
                      <p className="line-clamp-2 text-xs text-danger">{r.error}</p>
                    )}
                    <p className="text-xs text-subtle">
                      {r.status === "RUNNING" ? "em andamento · " : ""}
                      {formatarQuando(r.startedAt)} · {formatarCusto(r.costMicros)} · v
                      {r.agentVersion}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <CardHeading title="Versões" />
            <ul className="mt-2 divide-y divide-border">
              {agente.versions.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0 text-sm">
                    <p className="truncate">
                      v{v.version} · {v.note ?? "Sem descrição"}
                    </p>
                    <p className="text-xs text-subtle">
                      {[v.createdBy, formatarQuando(v.createdAt)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {v.version === agente.version ? (
                    <Badge tone="success">Em uso</Badge>
                  ) : (
                    <ActionButton
                      variant="ghost"
                      action={restaurarVersao.bind(null, id, v.version)}
                      confirmar={`Voltar para a versão ${v.version}?`}
                    >
                      Voltar
                    </ActionButton>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
