import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardHeading } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/field";
import { IconAgents, IconBell } from "@/components/ui/icons";
import { formatarCentavos } from "@/features/crm/money";
import { montarTimeInicial } from "@/features/agency/actions";
import { formatarQuando, haQuantoTempo } from "@/features/agency/dates";
import { DecisionCard } from "@/features/agency/decision-card";
import { ActionButton } from "@/features/agency/form";
import { exigirSocio } from "@/features/agency/guard";
import { formatarCusto } from "@/features/agency/labels";
import {
  getFila,
  getOpcoesDeAgente,
  getRespondidas,
  getResumo,
} from "@/features/agency/queries";

function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <div>
      <p className="text-xs text-subtle">{rotulo}</p>
      <p className="mt-0.5 text-xl font-semibold tracking-tight tabular-nums">{valor}</p>
      {detalhe && <p className="text-xs text-muted">{detalhe}</p>}
    </div>
  );
}

export default async function AgencyPage() {
  await exigirSocio();
  const agentes = await getOpcoesDeAgente();

  if (agentes.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<IconAgents className="size-6" />}
          title="Seu time de agentes ainda está vazio"
          description="Comece com os oito agentes do documento e um catálogo em rascunho. Todos entram desligados, e tudo pode ser editado depois."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <ActionButton action={montarTimeInicial} variant="primary">
                Montar time inicial
              </ActionButton>
              <Link href="/dashboard/agency/team/new" className={buttonClasses("secondary")}>
                Criar do zero
              </Link>
            </div>
          }
        />
      </Card>
    );
  }

  const [fila, resumo, respondidas] = await Promise.all([
    getFila(),
    getResumo(),
    getRespondidas(),
  ]);

  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Precisa de você</h1>
        <p className="mt-1 text-sm text-muted">
          {fila.length === 0
            ? "Nada esperando. O time segue sozinho."
            : `${fila.length} ${fila.length === 1 ? "decisão" : "decisões"}, com cliente esperando no topo.`}
        </p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-4">
          {fila.length === 0 ? (
            <Card>
              <EmptyState
                icon={<IconBell className="size-6" />}
                title="Fila limpa"
                description="Entregas para aprovar, clientes que pedem uma pessoa e agentes que pararem aparecem aqui."
              />
            </Card>
          ) : (
            fila.map((d) => (
              <DecisionCard key={d.id} d={d} quando={haQuantoTempo(d.createdAt)} />
            ))
          )}
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <CardHeading title="Últimos 7 dias" />
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5">
              <Numero
                rotulo="Vendas pagas"
                valor={String(resumo.salesPaid7d)}
                detalhe={formatarCentavos(resumo.revenueCents7d) ?? undefined}
              />
              <Numero rotulo="Tarefas prontas" valor={String(resumo.tasksDone7d)} />
              <Numero
                rotulo="Gasto com IA"
                valor={formatarCusto(resumo.costMicros7d)}
                detalhe={`${formatarCusto(resumo.costMicrosToday)} hoje`}
              />
              <Numero
                rotulo="Atrasadas"
                valor={String(resumo.tasksOverdue)}
                detalhe={
                  resumo.tasksFailed > 0 ? `${resumo.tasksFailed} com falha` : undefined
                }
              />
            </div>
            <p className="mt-5 border-t border-border pt-3 text-sm text-muted">
              No funil agora: abordados {resumo.leadsContacted}, qualificados{" "}
              {resumo.leadsQualified}.
            </p>
          </Card>

          {respondidas.length > 0 && (
            <Card className="p-5">
              <CardHeading title="Já respondidas" />
              <ul className="mt-3 divide-y divide-border">
                {respondidas.map((d) => (
                  <li key={d.id} className="py-2.5">
                    <p className="line-clamp-2 text-sm">{d.title}</p>
                    <p className="mt-0.5 text-xs text-subtle">
                      {[d.answer, d.answeredBy, d.answeredAt && formatarQuando(d.answeredAt)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
