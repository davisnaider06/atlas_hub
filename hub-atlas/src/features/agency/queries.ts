import { prisma } from "@/lib/prisma";
import type { AgencyLeadStage, AgencyTaskStatus } from "@/generated/prisma/enums";
import { inicioDoDia } from "./agents";
import { PRIORIDADE_DECISAO } from "./labels";

export async function getFila() {
  const abertas = await prisma.agencyDecision.findMany({
    where: { status: "OPEN" },
    include: {
      agent: { select: { id: true, name: true } },
      lead: true,
    },
    orderBy: { createdAt: "asc" },
  });
  return abertas.sort((a, b) => PRIORIDADE_DECISAO[a.type] - PRIORIDADE_DECISAO[b.type]);
}
export type DecisaoDaFila = Awaited<ReturnType<typeof getFila>>[number];

export function contarFila() {
  return prisma.agencyDecision.count({ where: { status: "OPEN" } });
}

export function getRespondidas() {
  return prisma.agencyDecision.findMany({
    where: { status: "ANSWERED" },
    include: { agent: { select: { name: true } } },
    orderBy: { answeredAt: "desc" },
    take: 8,
  });
}

/** Números do dia e da semana. Alimenta a tela e o boletim do Gerente (API). */
export async function getResumo() {
  const hoje = inicioDoDia();
  const semana = new Date(hoje.getTime() - 6 * 86_400_000);
  const agora = new Date();

  const [
    naFila,
    prontasSemana,
    atrasadas,
    falhas,
    abordados,
    qualificados,
    vendas,
    gastoHoje,
    gastoSemana,
  ] = await Promise.all([
    contarFila(),
    prisma.agencyTask.count({ where: { status: "DONE", doneAt: { gte: semana } } }),
    prisma.agencyTask.count({
      where: { status: { in: ["TODO", "DOING"] }, dueAt: { lt: agora } },
    }),
    prisma.agencyTask.count({ where: { status: "FAILED" } }),
    prisma.agencyLead.count({ where: { stage: "CONTACTED" } }),
    prisma.agencyLead.count({ where: { stage: "QUALIFIED" } }),
    prisma.agencySale.findMany({
      where: { status: "PAID", paidAt: { gte: semana } },
      select: { setupCents: true, monthlyCents: true },
    }),
    prisma.agencyRun.aggregate({
      _sum: { costMicros: true },
      where: { startedAt: { gte: hoje } },
    }),
    prisma.agencyRun.aggregate({
      _sum: { costMicros: true },
      where: { startedAt: { gte: semana } },
    }),
  ]);

  return {
    waitingForHuman: naFila,
    tasksDone7d: prontasSemana,
    tasksOverdue: atrasadas,
    tasksFailed: falhas,
    leadsContacted: abordados,
    leadsQualified: qualificados,
    salesPaid7d: vendas.length,
    // o que entrou de fato: implantação ou, sem ela, a primeira mensalidade
    revenueCents7d: vendas.reduce((s, v) => s + (v.setupCents || v.monthlyCents || 0), 0),
    costMicrosToday: gastoHoje._sum.costMicros ?? 0,
    costMicros7d: gastoSemana._sum.costMicros ?? 0,
  };
}

export async function getTime() {
  const hoje = inicioDoDia();
  const [agentes, gastos, tarefas] = await Promise.all([
    prisma.agencyAgent.findMany({
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      include: {
        nextAgent: { select: { name: true } },
        tasks: { orderBy: { updatedAt: "desc" }, take: 1 },
      },
    }),
    prisma.agencyRun.groupBy({
      by: ["agentId"],
      _sum: { costMicros: true },
      where: { startedAt: { gte: hoje } },
    }),
    prisma.agencyTask.groupBy({
      by: ["agentId"],
      _count: true,
      where: { status: { in: ["TODO", "DOING"] } },
    }),
  ]);
  return agentes.map((a) => ({
    ...a,
    gastoHoje: gastos.find((g) => g.agentId === a.id)?._sum.costMicros ?? 0,
    pendentes: tarefas.find((t) => t.agentId === a.id)?._count ?? 0,
  }));
}

export function getAgente(id: string) {
  return prisma.agencyAgent.findUnique({
    where: { id },
    include: {
      versions: { orderBy: { version: "desc" }, take: 20 },
      runs: {
        orderBy: { startedAt: "desc" },
        take: 10,
        include: { task: { select: { id: true, title: true } } },
      },
    },
  });
}

export function getOpcoesDeAgente() {
  return prisma.agencyAgent.findMany({
    select: { id: true, name: true },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
  });
}

export function getTarefas(filtro: { agentId?: string; status?: AgencyTaskStatus }) {
  return prisma.agencyTask.findMany({
    where: filtro,
    include: { agent: { select: { id: true, name: true } } },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
}

export function getTarefa(id: string) {
  return prisma.agencyTask.findUnique({
    where: { id },
    include: {
      agent: { select: { id: true, name: true } },
      parent: { select: { id: true, title: true, agent: { select: { name: true } } } },
      children: { select: { id: true, title: true, agent: { select: { name: true } } } },
      runs: { orderBy: { startedAt: "desc" } },
      decisions: { orderBy: { createdAt: "desc" } },
    },
  });
}

/** Últimos leads de cada etapa, com o total: a prospecção gera centenas. */
export async function getFunil(etapas: readonly AgencyLeadStage[]) {
  const [totais, ...listas] = await Promise.all([
    prisma.agencyLead.groupBy({ by: ["stage"], _count: true }),
    ...etapas.map((stage) =>
      prisma.agencyLead.findMany({
        where: { stage },
        orderBy: { updatedAt: "desc" },
        take: 30,
      }),
    ),
  ]);
  return etapas.map((stage, i) => ({
    stage,
    total: totais.find((t) => t.stage === stage)?._count ?? 0,
    leads: listas[i],
  }));
}

export function getLead(id: string) {
  return prisma.agencyLead.findUnique({
    where: { id },
    include: {
      agent: { select: { name: true } },
      events: { orderBy: { createdAt: "desc" }, take: 50 },
      sales: { orderBy: { createdAt: "desc" } },
    },
  });
}

export function getOfertas() {
  return prisma.agencyOffer.findMany({
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { sales: { where: { status: "PAID" } } } } },
  });
}

export function getOferta(id: string) {
  return prisma.agencyOffer.findUnique({ where: { id } });
}
