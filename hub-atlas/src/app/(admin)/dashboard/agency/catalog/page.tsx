import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge, EmptyState } from "@/components/ui/field";
import { IconPlus, IconServices } from "@/components/ui/icons";
import { exigirSocio } from "@/features/agency/guard";
import { ROTULO_OFERTA, TOM_OFERTA } from "@/features/agency/labels";
import { getOfertas } from "@/features/agency/queries";
import { descreverPreco } from "@/features/agency/sales";

export default async function CatalogPage() {
  await exigirSocio();
  const ofertas = await getOfertas();
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Catálogo</h1>
          <p className="mt-1 max-w-[65ch] text-sm text-muted">
            O que os agentes podem oferecer. Eles só enxergam oferta ativa, e o preço da venda
            sempre sai daqui.
          </p>
        </div>
        <Link href="/dashboard/agency/catalog/new" className={buttonClasses("primary")}>
          <IconPlus className="size-4" />
          Nova oferta
        </Link>
      </div>
      <Card>
        {ofertas.length === 0 ? (
          <EmptyState
            icon={<IconServices className="size-6" />}
            title="Nenhuma oferta"
            description="Sem catálogo, o Closer só consegue chamar você."
          />
        ) : (
          <ul className="divide-y divide-border">
            {ofertas.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/dashboard/agency/catalog/${o.id}`}
                  className="grid gap-x-6 gap-y-2 p-4 transition-colors hover:bg-surface-hover sm:px-5 md:grid-cols-[minmax(0,1fr)_14rem_11rem_7rem] md:items-center"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{o.name}</p>
                    {o.includes && (
                      <p className="mt-0.5 line-clamp-1 text-sm text-muted">{o.includes}</p>
                    )}
                  </div>
                  <p className="text-sm tabular-nums">{descreverPreco(o)}</p>
                  <p className="text-sm text-muted">
                    {o.sellsAlone ? "Agente fecha" : "Você fecha"}
                    <span className="block text-xs text-subtle">
                      {o._count.sales} {o._count.sales === 1 ? "venda paga" : "vendas pagas"}
                    </span>
                  </p>
                  <div className="md:justify-self-end">
                    <Badge tone={TOM_OFERTA[o.status]}>{ROTULO_OFERTA[o.status]}</Badge>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
