import { prisma } from "@/lib/prisma";

const PADRAO = { allPaused: false, ownerWhatsapp: null, reviewFirstSales: 10 };

/** A linha só nasce quando alguém salva. Ler não grava: leituras simultâneas
 *  tentando criar a mesma linha derrubavam uma das duas. */
export async function getSettings() {
  return (await prisma.agencySettings.findUnique({ where: { id: "default" } })) ?? PADRAO;
}
