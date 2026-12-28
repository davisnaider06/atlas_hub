import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/field";
import { IconPlus } from "@/components/ui/icons";
import { haQuantoTempo } from "@/features/agency/dates";
import { exigirSocio } from "@/features/agency/guard";
import { ETAPAS, nomeDoLead, ROTULO_ETAPA } from "@/features/agency/labels";
import { getFunil } from "@/features/agency/queries";

const ENCERRADAS = ["LOST", "DO_NOT_CONTACT"] as const;

export default async function FunnelPage({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string }>;
}) {
  await exigirSocio();
  const vendoEncerrados = (await searchParams).ver === "encerrados";
  const etapas = vendoEncerrados
    ? ENCERRADAS
    : ETAPAS.filter((e) => e !== "LOST" && e !== "DO_NOT_CONTACT");
  const colunas = await getFunil(etapas);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Funil</h1>
          <p className="mt-1 text-sm text-muted">
            Leads da micro agency. Quem paga vira cliente no CRM, com contrato no Financeiro.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/dashboard/agency/funnel${vendoEncerrados ? "" : "?ver=encerrados"}`}
            className={buttonClasses("secondary")}
          >
            {vendoEncerrados ? "Ver em andamento" : "Ver encerrados"}
          </Link>
          <Link href="/dashboard/agency/funnel/new" className={buttonClasses("primary")}>
            <IconPlus className="size-4" />
            Novo lead
          </Link>
        </div>
      </div>

      <div className="overflow-x-auto pb-3">
        <div className="flex min-w-max items-start gap-4">
          {colunas.map((c) => (
            <section key={c.stage} className="w-64 shrink-0">
              <h2 className="flex items-center justify-between px-1 text-sm font-semibold">
                {ROTULO_ETAPA[c.stage]}
                <span className="font-normal tabular-nums text-subtle">{c.total}</span>
              </h2>
              <ul className="mt-3 space-y-2.5">
                {c.leads.map((l) => (
                  <li key={l.id}>
                    <Link href={`/dashboard/agency/funnel/${l.id}`} className="block">
                      <Card className="p-3.5 transition-colors hover:border-brand-border">
                        <p className="truncate text-sm font-medium">{nomeDoLead(l)}</p>
                        {l.company && l.person && (
                          <p className="truncate text-xs text-muted">{l.person}</p>
                        )}
                        {(l.pain ?? l.summary) && (
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">
                            {l.pain ?? l.summary}
                          </p>
                        )}
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-subtle">
                            {haQuantoTempo(l.updatedAt)}
                          </span>
                          {l.humanOwned && <Badge tone="brand">Com você</Badge>}
                        </div>
                      </Card>
                    </Link>
                  </li>
                ))}
                {c.leads.length === 0 && (
                  <li className="rounded-2xl border border-dashed border-border px-3 py-6 text-center text-xs text-subtle">
                    Ninguém aqui
                  </li>
                )}
                {c.total > c.leads.length && (
                  <li className="px-1 text-xs text-subtle">
                    Mostrando os {c.leads.length} mais recentes.
                  </li>
                )}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
