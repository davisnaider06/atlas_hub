import { prisma } from "@/lib/prisma";
import type { AgencyAgent } from "@/generated/prisma/client";
import { ehEstagioGanho } from "@/features/crm/stage-utils";
import { formatarCentavos } from "@/features/crm/money";
import { adicionarMeses, gerarVencimentos } from "@/features/finance/installments";
import { abrirDecisao } from "./decisions";
import { AgencyError } from "./errors";
import { nomeDoLead } from "./labels";
import { getSettings } from "./settings";

const MESES_GERADOS = 12;

export function descreverPreco(v: { setupCents: number | null; monthlyCents: number | null }) {
  return (
    [
      v.setupCents ? formatarCentavos(v.setupCents) : null,
      v.monthlyCents ? `${formatarCentavos(v.monthlyCents)}/mês` : null,
    ]
      .filter(Boolean)
      .join(" + ") || "Sem preço"
  );
}

/** O que é cobrado para fechar: implantação ou, sem ela, a primeira mensalidade. */
export function valorDaCobranca(v: { setupCents: number | null; monthlyCents: number | null }) {
  return v.setupCents || v.monthlyCents || 0;
}

/**
 * Venda feita por agente. O preço sai do catálogo, por código: o agente manda só
 * QUAL oferta, nunca quanto custa. As primeiras vendas passam por uma pessoa.
 */
export async function venderPeloAgente(
  agente: AgencyAgent,
  v: { leadId: string; offerSlug: string; notes?: string | null; idempotencyKey?: string | null },
) {
  if (v.idempotencyKey) {
    const existente = await prisma.agencySale.findUnique({
      where: { idempotencyKey: v.idempotencyKey },
    });
    if (existente) return existente;
  }

  const [lead, oferta, ajustes, liberadas] = await Promise.all([
    prisma.agencyLead.findUnique({ where: { id: v.leadId } }),
    prisma.agencyOffer.findUnique({ where: { slug: v.offerSlug } }),
    getSettings(),
    prisma.agencySale.count({
      where: { agentId: { not: null }, status: { in: ["AWAITING_PAYMENT", "PAID"] } },
    }),
  ]);
  if (!lead) throw new AgencyError("Lead não encontrado", 404);
  if (lead.humanOwned) throw new AgencyError("Uma pessoa assumiu este lead", 409);
  if (lead.stage === "DO_NOT_CONTACT") {
    throw new AgencyError("Este lead pediu para não ser contatado", 409);
  }
  if (!oferta || oferta.status !== "ACTIVE") {
    throw new AgencyError("Oferta não existe ou não está ativa", 404);
  }
  if (!oferta.sellsAlone) {
    throw new AgencyError("Esta oferta precisa de uma pessoa para fechar", 409);
  }

  const precisaOk = liberadas < ajustes.reviewFirstSales;
  const venda = await prisma.$transaction(async (tx) => {
    const criada = await tx.agencySale.create({
      data: {
        status: precisaOk ? "REVIEW" : "AWAITING_PAYMENT",
        leadId: lead.id,
        offerId: oferta.id,
        offerVersion: oferta.version,
        offerName: oferta.name,
        setupCents: oferta.setupCents,
        monthlyCents: oferta.monthlyCents,
        agentId: agente.id,
        notes: v.notes ?? null,
        idempotencyKey: v.idempotencyKey ?? null,
      },
    });
    await tx.agencyLead.update({
      where: { id: lead.id },
      data: {
        ...(lead.stage === "WON" ? {} : { stage: "OFFERED" as const }),
        events: {
          create: {
            text: `Venda registrada: ${oferta.name}, ${descreverPreco(oferta)}`,
            author: agente.name,
          },
        },
      },
    });
    return criada;
  });

  if (precisaOk) {
    await abrirDecisao({
      type: "APPROVAL",
      title: `Vender ${oferta.name} para ${nomeDoLead(lead)}`,
      detail: [
        descreverPreco(oferta),
        v.notes,
        lead.summary && `Resumo: ${lead.summary}`,
      ]
        .filter(Boolean)
        .join("\n"),
      agentId: agente.id,
      leadId: lead.id,
      saleId: venda.id,
    });
  }
  return venda;
}

/** Venda registrada por uma pessoa: pode ter desconto e já nasce liberada. */
export async function venderPelaPessoa(
  v: {
    leadId: string;
    offerId: string;
    setupCents: number | null;
    monthlyCents: number | null;
    notes: string | null;
  },
  quem: string,
) {
  if (!valorDaCobranca(v)) throw new AgencyError("Informe implantação ou mensalidade");
  const oferta = await prisma.agencyOffer.findUnique({ where: { id: v.offerId } });
  if (!oferta) throw new AgencyError("Escolha uma oferta do catálogo");

  await prisma.$transaction(async (tx) => {
    await tx.agencySale.create({
      data: {
        ...v,
        status: "AWAITING_PAYMENT",
        offerVersion: oferta.version,
        offerName: oferta.name,
      },
    });
    await tx.agencyLeadEvent.create({
      data: {
        leadId: v.leadId,
        text: `Venda registrada: ${oferta.name}, ${descreverPreco(v)}`,
        author: quem,
      },
    });
    await tx.agencyLead.updateMany({
      where: { id: v.leadId, stage: { not: "WON" } },
      data: { stage: "OFFERED" },
    });
  });
}

export async function liberarVenda(id: string) {
  await prisma.agencySale.updateMany({
    where: { id, status: "REVIEW" },
    data: { status: "AWAITING_PAYMENT" },
  });
}

export async function cancelarVenda(id: string) {
  await prisma.agencySale.updateMany({
    where: { id, status: { in: ["REVIEW", "AWAITING_PAYMENT"] } },
    data: { status: "CANCELED" },
  });
  await prisma.agencyDecision.updateMany({
    where: { saleId: id, status: "OPEN" },
    data: { status: "ANSWERED", answer: "Venda cancelada", answeredAt: new Date() },
  });
}

/**
 * Pagamento confirmado: o lead vira cliente no CRM e o contrato entra no
 * Financeiro, tudo na mesma transação (ou acontece inteiro, ou não acontece).
 *
 * Hoje uma pessoa confirma na tela. Quando houver provedor de cobrança, o
 * webhook dele chama esta mesma função. Agente nunca chama.
 */
export async function confirmarPagamento(id: string, quem: string) {
  await prisma.$transaction(async (tx) => {
    const agora = new Date();
    // o filtro por status impede que dois cliques gerem dois contratos
    const { count } = await tx.agencySale.updateMany({
      where: { id, status: "AWAITING_PAYMENT" },
      data: { status: "PAID", paidAt: agora },
    });
    if (count === 0) throw new AgencyError("Esta venda não está aguardando pagamento", 409);

    const venda = await tx.agencySale.findUniqueOrThrow({
      where: { id },
      include: { lead: true },
    });
    const { lead } = venda;

    // segunda compra do mesmo lead usa o cliente que já existe
    const anterior = await tx.agencySale.findFirst({
      where: { leadId: lead.id, contactId: { not: null } },
      select: { contactId: true },
    });
    let contactId = anterior?.contactId ?? null;
    if (!contactId) {
      const estagios = await tx.pipelineStage.findMany({ orderBy: { order: "asc" } });
      const ganho = estagios.find((e) => ehEstagioGanho(e.name));
      if (!ganho) {
        throw new AgencyError('O pipeline não tem um estágio "Fechado - Ganho"', 409);
      }
      const contato = await tx.contact.create({
        data: {
          name: lead.person || nomeDoLead(lead),
          company: lead.company,
          email: lead.email,
          phone: lead.phone,
          notes: lead.summary,
          type: "CLIENT",
          stageId: ganho.id,
          contractValueCents: valorDaCobranca(venda),
        },
      });
      contactId = contato.id;
    }

    if (venda.setupCents) {
      await tx.contract.create({
        data: {
          title: venda.offerName,
          type: "ONE_OFF",
          totalCents: venda.setupCents,
          contactId,
          installments: {
            create: {
              number: 1,
              amountCents: venda.setupCents,
              dueDate: agora,
              status: "PAID",
              paidAt: agora,
            },
          },
        },
      });
    }
    if (venda.monthlyCents) {
      const valor = venda.monthlyCents;
      // com implantação, a mensalidade começa no mês seguinte; sem ela, a
      // primeira mensalidade é o próprio pagamento que acabou de entrar
      const primeiraPaga = !venda.setupCents;
      const vencimentos = gerarVencimentos(
        primeiraPaga ? agora : adicionarMeses(agora, 1),
        MESES_GERADOS,
      );
      await tx.contract.create({
        data: {
          title: `${venda.offerName} (mensal)`,
          type: "RECURRING",
          monthlyCents: valor,
          contactId,
          installments: {
            create: vencimentos.map((dueDate, i) => ({
              number: i + 1,
              amountCents: valor,
              dueDate,
              ...(primeiraPaga && i === 0
                ? { status: "PAID" as const, paidAt: agora }
                : {}),
            })),
          },
        },
      });
    }

    await tx.agencySale.update({ where: { id }, data: { contactId } });
    await tx.agencyLead.update({
      where: { id: lead.id },
      data: {
        stage: "WON",
        events: {
          create: {
            text: `Pagamento confirmado: ${venda.offerName}, ${descreverPreco(venda)}`,
            author: quem,
          },
        },
      },
    });
  });
}
