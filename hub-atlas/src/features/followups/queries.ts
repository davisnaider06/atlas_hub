import { prisma } from "@/lib/prisma";

/** Sequência de follow-up de um contato (todos os toques) + o pendente atual. */
export async function getContactFollowUps(contactId: string) {
  const toques = await prisma.followUp.findMany({
    where: { contactId },
    orderBy: { step: "asc" },
    include: { assignedTo: { select: { name: true, email: true } } },
  });
  const pendente = toques.find((t) => t.status === "PENDING") ?? null;
  return { toques, pendente };
}

/** Follow-ups vencidos ou de hoje de um usuário — pra rotina/modal. */
export function getDueFollowUps(userId: string, ate: Date = new Date()) {
  const fimDoDia = new Date(ate);
  fimDoDia.setHours(23, 59, 59, 999);
  return prisma.followUp.findMany({
    where: { assignedToId: userId, status: "PENDING", dueAt: { lte: fimDoDia } },
    include: { contact: { select: { id: true, name: true, company: true, phone: true } } },
    orderBy: { dueAt: "asc" },
    take: 30,
  });
}

export type DueFollowUp = Awaited<ReturnType<typeof getDueFollowUps>>[number];
