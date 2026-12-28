import { prisma } from "@/lib/prisma";
import { rotaDoAgente } from "@/features/agency/api";

/** Só o que está ativo. O agente não tem como oferecer rascunho. */
export const GET = rotaDoAgente("offers.read", async () => ({
  offers: await prisma.agencyOffer.findMany({
    where: { status: "ACTIVE" },
    orderBy: { order: "asc" },
  }),
}));
