import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/field";
import { IconPlus } from "@/components/ui/icons";
import { mudarStatusAgente } from "@/features/agency/actions";
import { haQuantoTempo } from "@/features/agency/dates";
import { ActionButton } from "@/features/agency/form";
import { exigirSocio } from "@/features/agency/guard";
import {
  AREAS,
  formatarCusto,
  ROTULO_AGENTE,
  ROTULO_AREA,
  TOM_AGENTE,
} from "@/features/agency/labels";
import { getTime } from "@/features/agency/queries";

export default async function TeamPage() {
  await exigirSocio();
  const time = await getTime();

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Time</h1>
          <p className="mt-1 text-sm text-muted">
            Ligar aqui libera o agente para pegar tarefas. Quem executa a rotina é o lugar onde
            ele roda.
          </p>
        </div>
        <Link href="/dashboard/agency/team/new" className={buttonClasses("primary")}>
          <IconPlus className="size-4" />
          Novo agente
        </Link>
      </div>

      {AREAS.map((area) => {
        const agentes = time.filter((a) => a.area === area);
        if (agentes.length === 0) return null;
        return (
          <section key={area} className="space-y-3">
            <h2 className="text-base font-semibold tracking-tight">{ROTULO_AREA[area]}</h2>
            <Card>
              <ul className="divide-y divide-border">
                {agentes.map((a) => (
                  <li
                    key={a.id}
                    className="grid gap-x-6 gap-y-3 p-4 sm:px-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_7rem] lg:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/dashboard/agency/team/${a.id}`}
                          className="text-sm font-semibold hover:text-brand"
                        >
                          {a.name}
                        </Link>
                        <Badge tone={TOM_AGENTE[a.status]}>{ROTULO_AGENTE[a.status]}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted">{a.role}</p>
                    </div>
                    <div className="min-w-0 text-sm">
                      <p>{a.routine ?? "Rotina a definir"}</p>
                      <p className="truncate text-xs text-subtle">
                        {a.nextAgent
                          ? `Entrega para ${a.nextAgent.name}`
                          : (a.runsOn ?? "Onde roda: a definir")}
                      </p>
                    </div>
                    <div className="min-w-0 text-sm">
                      <p className="truncate">
                        {a.tasks[0]?.title ?? "Nenhuma tarefa ainda"}
                      </p>
                      <p className="text-xs text-subtle">
                        {a.pendentes} na fila · {formatarCusto(a.gastoHoje)} hoje ·{" "}
                        {a.lastSeenAt
                          ? `falou ${haQuantoTempo(a.lastSeenAt)}`
                          : "nunca conectou"}
                      </p>
                    </div>
                    <div className="lg:justify-self-end">
                      {a.status === "ACTIVE" ? (
                        <ActionButton action={mudarStatusAgente.bind(null, a.id, false)}>
                          Pausar
                        </ActionButton>
                      ) : (
                        <ActionButton action={mudarStatusAgente.bind(null, a.id, true)}>
                          Ligar
                        </ActionButton>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        );
      })}
    </>
  );
}
