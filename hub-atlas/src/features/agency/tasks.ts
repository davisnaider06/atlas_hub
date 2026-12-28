import { prisma } from "@/lib/prisma";
import type { AgencyAgent } from "@/generated/prisma/client";
import { contabilizarExecucao, pararSePassouDoTeto } from "./agents";
import { abrirDecisao } from "./decisions";
import { AgencyError } from "./errors";
import { getSettings } from "./settings";

/** Tarefa "fazendo" há mais que isto é de um agente que caiu: volta pra fila. */
const HORAS_ATE_LIBERAR = 3;

/** Trava comum a tudo que o agente FAZ (ler e avisar continua permitido). */
export async function exigirLigado(agente: AgencyAgent) {
  if ((await getSettings()).allPaused) {
    throw new AgencyError("O time inteiro está pausado", 409);
  }
  if (agente.status !== "ACTIVE") {
    throw new AgencyError(`${agente.name} não está ligado`, 409);
  }
}

export async function criarTarefa(t: {
  agentId: string;
  title: string;
  kind?: string | null;
  brief?: string;
  dueAt?: Date | null;
  parentId?: string | null;
  createdBy: string;
  idempotencyKey?: string | null;
}) {
  if (t.idempotencyKey) {
    const existente = await prisma.agencyTask.findUnique({
      where: { idempotencyKey: t.idempotencyKey },
    });
    if (existente) return existente;
  }
  return prisma.agencyTask.create({ data: t });
}

/**
 * Entrega a próxima tarefa ao agente e abre a execução.
 *
 * SKIP LOCKED: duas rotinas do mesmo agente rodando juntas nunca pegam a mesma
 * tarefa. Devolve null quando não há o que fazer.
 */
export async function pegarProxima(agente: AgencyAgent) {
  await exigirLigado(agente);
  if (await pararSePassouDoTeto(agente)) {
    throw new AgencyError("Teto de gasto do dia atingido", 409);
  }

  const agora = new Date();
  const limite = new Date(agora.getTime() - HORAS_ATE_LIBERAR * 3_600_000);

  return prisma.$transaction(async (tx) => {
    const [linha] = await tx.$queryRaw<{ id: string }[]>`
      SELECT "AgencyTask"."id"
      FROM "AgencyTask"
      WHERE "AgencyTask"."agentId" = ${agente.id}
        AND ("AgencyTask"."status" = 'TODO'
          OR ("AgencyTask"."status" = 'DOING' AND "AgencyTask"."startedAt" < ${limite}))
      ORDER BY "AgencyTask"."dueAt" ASC NULLS LAST, "AgencyTask"."createdAt" ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED`;
    if (!linha) return null;

    await tx.agencyRun.updateMany({
      where: { taskId: linha.id, status: "RUNNING" },
      data: { status: "ERROR", error: "Não terminou a tempo", finishedAt: agora },
    });
    const tarefa = await tx.agencyTask.update({
      where: { id: linha.id },
      data: {
        status: "DOING",
        startedAt: agora,
        error: null,
        attempts: { increment: 1 },
      },
      include: {
        parent: { select: { id: true, title: true, result: true, link: true } },
      },
    });
    await tx.agencyRun.create({
      data: { agentId: agente.id, taskId: tarefa.id, agentVersion: agente.version },
    });
    return tarefa;
  });
}

/**
 * O agente termina a tarefa. Se as entregas dele passam por aprovação, a tarefa
 * espera uma pessoa; senão, conclui e segue para o próximo agente.
 */
export async function finalizarTarefa(
  agente: AgencyAgent,
  taskId: string,
  r: { result?: string; link?: string | null; error?: string | null; costMicros: number },
) {
  const erro = r.error || null;
  if (!erro && !r.result && !r.link) {
    throw new AgencyError("Envie result, link ou error");
  }
  const agora = new Date();
  const status = erro ? "FAILED" : agente.needsApproval ? "WAITING" : "DONE";

  await prisma.$transaction(async (tx) => {
    // o filtro por DOING torna o reenvio inofensivo: a segunda chamada não acha nada
    const { count } = await tx.agencyTask.updateMany({
      where: { id: taskId, agentId: agente.id, status: "DOING" },
      data: erro
        ? { status, error: erro }
        : {
            status,
            result: r.result ?? null,
            link: r.link ?? null,
            doneAt: status === "DONE" ? agora : null,
          },
    });
    if (count === 0) {
      throw new AgencyError("Essa tarefa não está em andamento com você", 409);
    }
    await tx.agencyRun.updateMany({
      where: { taskId, status: "RUNNING" },
      data: {
        status: erro ? "ERROR" : "SUCCESS",
        error: erro,
        costMicros: r.costMicros,
        finishedAt: agora,
      },
    });
  });

  await contabilizarExecucao(agente, erro);

  const tarefa = await prisma.agencyTask.findUniqueOrThrow({ where: { id: taskId } });
  if (tarefa.status === "WAITING") {
    await abrirDecisao({
      type: "APPROVAL",
      title: tarefa.title,
      detail: tarefa.result ?? "",
      link: tarefa.link,
      agentId: agente.id,
      taskId,
    });
  }
  if (tarefa.status === "DONE") await passarAdiante(taskId);
  return tarefa;
}

/** Cria a tarefa do próximo agente, com a entrega anterior como origem. */
async function passarAdiante(taskId: string) {
  const tarefa = await prisma.agencyTask.findUniqueOrThrow({
    where: { id: taskId },
    include: { agent: true },
  });
  if (!tarefa.agent.nextAgentId) return;
  await criarTarefa({
    agentId: tarefa.agent.nextAgentId,
    title: tarefa.title,
    parentId: tarefa.id,
    brief: `Entrega de ${tarefa.agent.name}:\n\n${tarefa.result ?? tarefa.link ?? ""}`,
    createdBy: tarefa.agent.name,
    idempotencyKey: `fluxo:${tarefa.id}`,
  });
}

export async function aprovarTarefa(taskId: string) {
  const { count } = await prisma.agencyTask.updateMany({
    where: { id: taskId, status: "WAITING" },
    data: { status: "DONE", doneAt: new Date(), feedback: null },
  });
  if (count > 0) await passarAdiante(taskId);
}

export async function pedirAjuste(taskId: string, feedback: string) {
  await prisma.agencyTask.updateMany({
    where: { id: taskId, status: "WAITING" },
    data: { status: "TODO", feedback },
  });
}

/** Cancela e tira da fila a aprovação pendente dela. */
export async function cancelarTarefa(taskId: string) {
  await prisma.agencyTask.updateMany({
    where: { id: taskId, status: { in: ["TODO", "DOING", "WAITING", "FAILED"] } },
    data: { status: "CANCELED" },
  });
  await prisma.agencyRun.updateMany({
    where: { taskId, status: "RUNNING" },
    data: { status: "ERROR", error: "Tarefa cancelada", finishedAt: new Date() },
  });
  await prisma.agencyDecision.updateMany({
    where: { taskId, status: "OPEN" },
    data: { status: "ANSWERED", answer: "Tarefa cancelada", answeredAt: new Date() },
  });
}

export async function tentarDeNovo(taskId: string) {
  await prisma.agencyTask.updateMany({
    where: { id: taskId, status: "FAILED" },
    data: { status: "TODO", error: null },
  });
}
