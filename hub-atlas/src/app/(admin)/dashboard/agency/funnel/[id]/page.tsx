import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardHeading } from "@/components/ui/card";
import { Badge, Field, fieldClasses } from "@/components/ui/field";
import { IconWhatsApp } from "@/components/ui/icons";
import {
  assumir,
  cancelarVendaAction,
  marcarPaga,
  moverLead,
  novaVenda,
  salvarLead,
} from "@/features/agency/actions";
import { BackLink } from "@/features/agency/back-link";
import { formatarQuando } from "@/features/agency/dates";
import { ActionButton, ActionForm } from "@/features/agency/form";
import { exigirSocio } from "@/features/agency/guard";
import {
  ETAPAS,
  nomeDoLead,
  ROTULO_ETAPA,
  ROTULO_VENDA,
  TOM_VENDA,
} from "@/features/agency/labels";
import { LeadFields } from "@/features/agency/lead-fields";
import { getLead, getOfertas } from "@/features/agency/queries";
import { descreverPreco } from "@/features/agency/sales";
import { linkWhatsApp } from "@/features/whatsapp/link";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  await exigirSocio();
  const { id } = await params;
  const [lead, ofertas] = await Promise.all([getLead(id), getOfertas()]);
  if (!lead) notFound();

  const semContato = lead.stage === "DO_NOT_CONTACT";
  // a abordagem só vai pré-escrita no primeiro contato
  const mensagem = lead.stage === "FOUND" ? (lead.outreach ?? undefined) : undefined;
  const whatsapp = semContato ? null : linkWhatsApp(lead.phone, mensagem);

  return (
    <>
      <BackLink href="/dashboard/agency/funnel">Voltar para o funil</BackLink>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">{nomeDoLead(lead)}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
            <Badge tone={lead.stage === "WON" ? "success" : semContato ? "danger" : "brand"}>
              {ROTULO_ETAPA[lead.stage]}
            </Badge>
            {lead.humanOwned && <Badge>Com você</Badge>}
            {lead.agent && <span>trazido por {lead.agent.name}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses("primary")}
            >
              <IconWhatsApp className="size-4" />
              Abrir no WhatsApp
            </a>
          )}
          <ActionButton action={assumir.bind(null, id, !lead.humanOwned)}>
            {lead.humanOwned ? "Devolver aos agentes" : "Assumir"}
          </ActionButton>
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-5">
          <Card className="p-5">
            <CardHeading title="Vendas" />
            {lead.sales.length > 0 && (
              <ul className="mt-2 divide-y divide-border">
                {lead.sales.map((v) => (
                  <li key={v.id} className="space-y-2 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{v.offerName}</span>
                      <span className="text-sm tabular-nums text-muted">
                        {descreverPreco(v)}
                      </span>
                      <Badge tone={TOM_VENDA[v.status]}>{ROTULO_VENDA[v.status]}</Badge>
                      {v.contactId && (
                        <Link
                          href={`/dashboard/leads/${v.contactId}`}
                          className="text-sm text-brand hover:underline"
                        >
                          Ver no CRM
                        </Link>
                      )}
                    </div>
                    {v.notes && <p className="text-sm text-muted">{v.notes}</p>}
                    {v.status === "REVIEW" && (
                      <p className="text-sm text-muted">
                        <Link
                          href="/dashboard/agency"
                          className="text-brand hover:underline"
                        >
                          Responder na fila
                        </Link>
                      </p>
                    )}
                    {v.status === "AWAITING_PAYMENT" && (
                      <div className="flex flex-wrap gap-2">
                        <ActionButton
                          action={marcarPaga.bind(null, v.id)}
                          variant="primary"
                          confirmar="O dinheiro já caiu na conta? Isto cria o cliente no CRM e o contrato no Financeiro."
                        >
                          Pagamento caiu
                        </ActionButton>
                        <ActionButton
                          action={cancelarVendaAction.bind(null, v.id)}
                          variant="ghost"
                          confirmar="Cancelar esta venda?"
                        >
                          Cancelar venda
                        </ActionButton>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium text-brand">
                Registrar venda
              </summary>
              <div className="mt-4">
                <ActionForm
                  action={novaVenda.bind(null, id)}
                  submitLabel="Registrar"
                  limparAoSalvar
                >
                  <Field label="Oferta">
                    <select name="offerId" required className={fieldClasses}>
                      {ofertas.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} ({descreverPreco(o)})
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Implantação ou valor único (R$)">
                      <input name="setup" inputMode="decimal" className={fieldClasses} />
                    </Field>
                    <Field label="Mensalidade (R$)">
                      <input name="monthly" inputMode="decimal" className={fieldClasses} />
                    </Field>
                  </div>
                  <Field label="Observação (opcional)">
                    <input name="notes" className={fieldClasses} />
                  </Field>
                </ActionForm>
              </div>
            </details>
          </Card>

          <Card className="p-5">
            <CardHeading title="Dados" />
            <div className="mt-4">
              <ActionForm action={salvarLead.bind(null, id)} submitLabel="Salvar">
                <LeadFields lead={lead} />
              </ActionForm>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          {lead.stage !== "WON" && (
            <Card className="p-5">
              <CardHeading title="Mudar etapa" />
              <div className="mt-4">
                <ActionForm action={moverLead.bind(null, id)} submitLabel="Mudar">
                  <Field label="Etapa" hint="Ganho acontece sozinho quando a venda é paga.">
                    <select
                      key={lead.stage}
                      name="stage"
                      defaultValue={lead.stage}
                      className={fieldClasses}
                    >
                      {ETAPAS.filter((e) => e !== "WON").map((e) => (
                        <option key={e} value={e}>
                          {ROTULO_ETAPA[e]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Observação ou motivo da perda">
                    <input name="note" className={fieldClasses} />
                  </Field>
                </ActionForm>
              </div>
            </Card>
          )}
          <Card className="p-5">
            <CardHeading title="Histórico" />
            <ul className="mt-2 divide-y divide-border">
              {lead.events.map((e) => (
                <li key={e.id} className="py-2.5 text-sm">
                  {e.text}
                  <p className="text-xs text-subtle">
                    {e.author} · {formatarQuando(e.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
