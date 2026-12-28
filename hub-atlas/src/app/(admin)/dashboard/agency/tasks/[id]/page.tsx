import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardHeading } from "@/components/ui/card";
import { Badge } from "@/components/ui/field";
import { cancelar, refazer } from "@/features/agency/actions";
import { BackLink } from "@/features/agency/back-link";
import { formatarQuando } from "@/features/agency/dates";
import { ActionButton } from "@/features/agency/form";
import { exigirSocio } from "@/features/agency/guard";
import {
  formatarCusto,
  linkSeguro,
  ROTULO_TAREFA,
  TOM_TAREFA,
} from "@/features/agency/labels";
import { getTarefa } from "@/features/agency/queries";

function Bloco({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <section>
      <h2 className="text-sm font-semibold">{titulo}</h2>
      <p className="mt-1.5 max-w-[75ch] whitespace-pre-wrap break-words text-sm leading-relaxed text-muted">
        {texto}
      </p>
    </section>
  );
}

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  await exigirSocio();
  const { id } = await params;
  const t = await getTarefa(id);
  if (!t) notFound();

  const link = linkSeguro(t.link);
  const custo = t.runs.reduce((s, r) => s + r.costMicros, 0);
  const encerrada = t.status === "DONE" || t.status === "CANCELED";

  return (
    <>
      <BackLink href="/dashboard/agency/tasks">Voltar para as tarefas</BackLink>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
            <Badge tone={TOM_TAREFA[t.status]}>{ROTULO_TAREFA[t.status]}</Badge>
            <Link href={`/dashboard/agency/team/${t.agent.id}`} className="hover:text-brand">
              {t.agent.name}
            </Link>
            {t.dueAt && <span>prazo {formatarQuando(t.dueAt)}</span>}
            {custo > 0 && <span>{formatarCusto(custo)}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {t.status === "FAILED" && (
            <ActionButton action={refazer.bind(null, id)} variant="primary">
              Tentar de novo
            </ActionButton>
          )}
          {!encerrada && (
            <ActionButton
              action={cancelar.bind(null, id)}
              variant="ghost"
              confirmar="Cancelar esta tarefa?"
            >
              Cancelar tarefa
            </ActionButton>
          )}
        </div>
      </div>

      {t.status === "WAITING" && (
        <p className="rounded-xl bg-brand-subtle px-4 py-3 text-sm">
          Esperando o seu ok.{" "}
          <Link href="/dashboard/agency" className="font-medium text-brand hover:underline">
            Responder na fila
          </Link>
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="space-y-6 p-5">
          {t.error && <Bloco titulo="Erro" texto={t.error} />}
          {t.feedback && <Bloco titulo="Ajuste pedido" texto={t.feedback} />}
          {t.result && <Bloco titulo="Entrega" texto={t.result} />}
          {t.link && (
            <section>
              <h2 className="text-sm font-semibold">Arquivo</h2>
              {link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1.5 block break-all text-sm text-brand hover:underline"
                >
                  {link}
                </a>
              ) : (
                <p className="mt-1.5 break-all text-sm text-muted">{t.link}</p>
              )}
            </section>
          )}
          <Bloco titulo="O que foi pedido" texto={t.brief || "Sem detalhes."} />
        </Card>

        <div className="space-y-5">
          {(t.parent || t.children.length > 0) && (
            <Card className="p-5">
              <CardHeading title="Linha de produção" />
              <ul className="mt-3 space-y-2 text-sm">
                {t.parent && (
                  <li>
                    <span className="text-subtle">Veio de </span>
                    <Link
                      href={`/dashboard/agency/tasks/${t.parent.id}`}
                      className="text-brand hover:underline"
                    >
                      {t.parent.agent.name}: {t.parent.title}
                    </Link>
                  </li>
                )}
                {t.children.map((c) => (
                  <li key={c.id}>
                    <span className="text-subtle">Seguiu para </span>
                    <Link
                      href={`/dashboard/agency/tasks/${c.id}`}
                      className="text-brand hover:underline"
                    >
                      {c.agent.name}: {c.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card className="p-5">
            <CardHeading title="Histórico" />
            <ul className="mt-2 divide-y divide-border text-sm">
              {t.decisions
                .filter((d) => d.status === "ANSWERED")
                .map((d) => (
                  <li key={d.id} className="py-2.5">
                    {d.answer}
                    {d.note && <p className="text-muted">{d.note}</p>}
                    <p className="text-xs text-subtle">
                      {[d.answeredBy, d.answeredAt && formatarQuando(d.answeredAt)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </li>
                ))}
              {t.runs.map((r) => (
                <li key={r.id} className="py-2.5">
                  {r.status === "RUNNING"
                    ? "Trabalhando"
                    : r.status === "SUCCESS"
                      ? "Entregou"
                      : "Falhou"}
                  <p className="text-xs text-subtle">
                    {formatarQuando(r.startedAt)} · instruções v{r.agentVersion} ·{" "}
                    {formatarCusto(r.costMicros)}
                  </p>
                </li>
              ))}
              <li className="py-2.5">
                Criada
                <p className="text-xs text-subtle">
                  {[t.createdBy, formatarQuando(t.createdAt)].filter(Boolean).join(" · ")}
                </p>
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
