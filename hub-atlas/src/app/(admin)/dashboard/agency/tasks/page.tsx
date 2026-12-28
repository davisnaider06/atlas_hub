import Link from "next/link";
import { Card, CardHeading } from "@/components/ui/card";
import { Badge, EmptyState, Field, fieldClasses } from "@/components/ui/field";
import { buttonClasses } from "@/components/ui/button";
import { IconRoutine } from "@/components/ui/icons";
import { novaTarefa } from "@/features/agency/actions";
import { formatarQuando } from "@/features/agency/dates";
import { ActionForm } from "@/features/agency/form";
import { exigirSocio } from "@/features/agency/guard";
import { ROTULO_TAREFA, STATUS_TAREFA, TOM_TAREFA } from "@/features/agency/labels";
import { getOpcoesDeAgente, getTarefas } from "@/features/agency/queries";
import type { AgencyTaskStatus } from "@/generated/prisma/enums";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ agente?: string; status?: string }>;
}) {
  await exigirSocio();
  const { agente, status } = await searchParams;
  const filtroStatus = STATUS_TAREFA.find((s) => s === status) as
    | AgencyTaskStatus
    | undefined;
  const [tarefas, agentes] = await Promise.all([
    getTarefas({ agentId: agente || undefined, status: filtroStatus }),
    getOpcoesDeAgente(),
  ]);
  const agora = new Date();

  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Tarefas</h1>
        <p className="mt-1 text-sm text-muted">
          O que cada agente recebeu, está fazendo e entregou.
        </p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="p-5">
          <form className="flex flex-wrap items-end gap-3">
            <select
              name="agente"
              aria-label="Agente"
              defaultValue={agente ?? ""}
              className={`${fieldClasses} sm:w-52`}
            >
              <option value="">Todos os agentes</option>
              {agentes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              name="status"
              aria-label="Situação"
              defaultValue={filtroStatus ?? ""}
              className={`${fieldClasses} sm:w-48`}
            >
              <option value="">Qualquer situação</option>
              {STATUS_TAREFA.map((s) => (
                <option key={s} value={s}>
                  {ROTULO_TAREFA[s]}
                </option>
              ))}
            </select>
            <button type="submit" className={buttonClasses("secondary")}>
              Filtrar
            </button>
          </form>

          {tarefas.length === 0 ? (
            <EmptyState
              icon={<IconRoutine className="size-6" />}
              title="Nenhuma tarefa aqui"
              description="Crie uma ao lado ou deixe os agentes criarem as deles."
            />
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {tarefas.map((t) => {
                const atrasada =
                  t.dueAt && t.dueAt < agora && ["TODO", "DOING"].includes(t.status);
                return (
                  <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                    <div className="min-w-0 flex-1 basis-60">
                      <Link
                        href={`/dashboard/agency/tasks/${t.id}`}
                        className="line-clamp-1 text-sm font-medium hover:text-brand"
                      >
                        {t.title}
                      </Link>
                      <p className="text-xs text-subtle">
                        {[t.agent.name, t.kind, formatarQuando(t.updatedAt)]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    {atrasada && <Badge tone="danger">Atrasada</Badge>}
                    <Badge tone={TOM_TAREFA[t.status]}>{ROTULO_TAREFA[t.status]}</Badge>
                  </li>
                );
              })}
            </ul>
          )}
          {tarefas.length === 100 && (
            <p className="mt-3 text-xs text-subtle">
              Mostrando as 100 mais recentes. Use o filtro para achar as outras.
            </p>
          )}
        </Card>

        <Card className="p-5">
          <CardHeading title="Nova tarefa" />
          <div className="mt-4">
            <ActionForm action={novaTarefa} submitLabel="Criar tarefa" limparAoSalvar>
              <Field label="Agente">
                <select name="agentId" required className={fieldClasses}>
                  {agentes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Título">
                <input name="title" required className={fieldClasses} />
              </Field>
              <Field label="O que ele precisa saber">
                <textarea name="brief" rows={5} className={`${fieldClasses} resize-y`} />
              </Field>
              <Field label="Prazo (opcional)">
                <input type="date" name="dueAt" className={fieldClasses} />
              </Field>
            </ActionForm>
          </div>
        </Card>
      </div>
    </>
  );
}
