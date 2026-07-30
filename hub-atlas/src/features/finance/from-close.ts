import { prisma } from "@/lib/prisma";

/**
 * Ao fechar um negócio (lead vira CLIENT com valor), cria um contrato no
 * financeiro — se ainda não houver — pra que faturamento e métricas de venda
 * reflitam o fechamento na hora.
 *
 * Cria um ONE_OFF à vista (1 parcela hoje) com o valor fechado; o time depois
 * reparcela na tela do Financeiro se precisar. Guardado por "já tem contrato",
 * então re-salvar o lead não duplica.
 *
 * Não é um "use server" de propósito: é chamado de dentro de outra action.
 */
export async function ensureContractFromClose(contactId: string) {
  const contato = await prisma.contact.findUnique({ where: { id: contactId } });
  if (!contato || contato.type !== "CLIENT") return;
  if (!contato.contractValueCents || contato.contractValueCents <= 0) return;

  const jaTem = await prisma.contract.findFirst({ where: { contactId } });
  if (jaTem) return;

  await prisma.contract.create({
    data: {
      type: "ONE_OFF",
      totalCents: contato.contractValueCents,
      serviceId: contato.serviceId,
      contactId,
      title: "Fechamento",
      installments: {
        create: [
          { number: 1, amountCents: contato.contractValueCents, dueDate: new Date() },
        ],
      },
    },
  });
}
