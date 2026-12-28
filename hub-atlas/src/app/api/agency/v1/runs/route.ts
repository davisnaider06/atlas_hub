import { prisma } from "@/lib/prisma";
import { contabilizarExecucao } from "@/features/agency/agents";
import { lerCorpo, rotaDoAgente } from "@/features/agency/api";

/**
 * Registra trabalho que não nasceu de uma tarefa (ex: uma conversa da Stella):
 * { summary, costUsd, error }. Conta para o teto de gasto e para as falhas.
 */
export const POST = rotaDoAgente(null, async (agente, request) => {
  const c = await lerCorpo(request);
  const idempotencyKey = c.chaveUnica(agente);
  if (idempotencyKey) {
    const existente = await prisma.agencyRun.findUnique({ where: { idempotencyKey } });
    if (existente) return existente;
  }
  const error = c.texto("error") ?? null;
  const execucao = await prisma.agencyRun.create({
    data: {
      agentId: agente.id,
      agentVersion: agente.version,
      status: error ? "ERROR" : "SUCCESS",
      error,
      summary: c.texto("summary") ?? null,
      costMicros: c.custo(),
      finishedAt: new Date(),
      idempotencyKey,
    },
  });
  await contabilizarExecucao(agente, error);
  return execucao;
});
