import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { AgencyAgent } from "@/generated/prisma/client";
import { abrirDecisao } from "./decisions";
import { AgencyError } from "./errors";
import { formatarCusto, lerParametros, type Parametro } from "./labels";

/** Depois de duas falhas seguidas o agente para e chama uma pessoa. */
const FALHAS_PARA_PARAR = 2;

export type Especificacao = {
  instructions: string;
  params: Parametro[];
  scopes: string[];
  needsApproval: boolean;
  routine: string | null;
  dailyCapMicros: number | null;
};

export function especificacaoDe(a: AgencyAgent): Especificacao {
  return {
    instructions: a.instructions,
    params: lerParametros(a.params),
    scopes: a.scopes,
    needsApproval: a.needsApproval,
    routine: a.routine,
    dailyCapMicros: a.dailyCapMicros,
  };
}

const assinatura = (e: Especificacao) =>
  JSON.stringify([
    e.instructions,
    e.params.map((p) => [p.label, p.value]),
    [...e.scopes].sort(),
    e.needsApproval,
    e.routine,
    e.dailyCapMicros,
  ]);

/**
 * Salva a especificação criando uma versão nova. Salvar sem mudar nada não gera
 * versão. `versaoLida` impede que duas abas abertas se sobrescrevam em silêncio.
 */
export async function salvarEspecificacao(
  id: string,
  nova: Especificacao,
  quem: string,
  versaoLida: number,
  nota?: string | null,
) {
  const agente = await prisma.agencyAgent.findUnique({ where: { id } });
  if (!agente) throw new AgencyError("Agente não encontrado", 404);
  if (assinatura(especificacaoDe(agente)) === assinatura(nova)) return agente.version;

  const version = versaoLida + 1;
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.agencyAgent.updateMany({
      where: { id, version: versaoLida },
      data: { ...nova, version },
    });
    if (count === 0) {
      throw new AgencyError(
        "Este agente foi alterado em outra aba. Recarregue a página antes de salvar.",
        409,
      );
    }
    await tx.agencyAgentVersion.create({
      data: { agentId: id, version, spec: nova, createdBy: quem, note: nota ?? null },
    });
  });
  return version;
}

/** Impede A -> B -> A: a passagem automática nunca terminaria. */
export async function validarProximo(agentId: string | null, nextAgentId: string | null) {
  const vistos = new Set<string>(agentId ? [agentId] : []);
  let atual = nextAgentId;
  while (atual) {
    if (vistos.has(atual)) {
      throw new AgencyError("Essa passagem fecha um círculo entre os agentes");
    }
    vistos.add(atual);
    const a: { nextAgentId: string | null } | null = await prisma.agencyAgent.findUnique({
      where: { id: atual },
      select: { nextAgentId: true },
    });
    if (!a) throw new AgencyError("Próximo agente não existe");
    atual = a.nextAgentId;
  }
}

const hash = (chave: string) => createHash("sha256").update(chave).digest("hex");

/** Gera (ou troca) a chave. A anterior deixa de funcionar na hora. */
export async function gerarChave(agentId: string) {
  const chave = `agy_${randomBytes(24).toString("base64url")}`;
  await prisma.agencyAgent.update({
    where: { id: agentId },
    data: { apiKeyHash: hash(chave), apiKeyPrefix: chave.slice(0, 8) },
  });
  return chave;
}

export function agentePorChave(chave: string) {
  // chave aleatória de 192 bits: sha256 simples basta (não é senha de pessoa)
  return prisma.agencyAgent.findUnique({ where: { apiKeyHash: hash(chave) } });
}

export function inicioDoDia(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export async function gastoDeHoje(agentId: string) {
  const soma = await prisma.agencyRun.aggregate({
    _sum: { costMicros: true },
    where: { agentId, startedAt: { gte: inicioDoDia() } },
  });
  return soma._sum.costMicros ?? 0;
}

/** Para o agente e avisa uma vez só (o updateMany garante quem foi o primeiro). */
export async function pararAgente(agente: AgencyAgent, motivo: string) {
  const { count } = await prisma.agencyAgent.updateMany({
    where: { id: agente.id, status: "ACTIVE" },
    data: { status: "FAILED" },
  });
  if (count === 0) return;
  await abrirDecisao({
    type: "STOPPED",
    title: `${agente.name} parou`,
    detail: motivo,
    agentId: agente.id,
  });
}

/** Atualiza o contador de falhas depois de uma execução e para se precisar. */
export async function contabilizarExecucao(agente: AgencyAgent, erro: string | null) {
  if (!erro) {
    await prisma.agencyAgent.update({
      where: { id: agente.id },
      data: { consecutiveFailures: 0 },
    });
  } else {
    const { consecutiveFailures } = await prisma.agencyAgent.update({
      where: { id: agente.id },
      data: { consecutiveFailures: { increment: 1 } },
    });
    if (consecutiveFailures >= FALHAS_PARA_PARAR) {
      await pararAgente(
        agente,
        `Falhou ${consecutiveFailures} vezes seguidas. Último erro: ${erro}`,
      );
      return;
    }
  }
  await pararSePassouDoTeto(agente);
}

export async function pararSePassouDoTeto(agente: AgencyAgent) {
  if (agente.dailyCapMicros === null) return false;
  const gasto = await gastoDeHoje(agente.id);
  if (gasto < agente.dailyCapMicros) return false;
  await pararAgente(
    agente,
    `Gastou ${formatarCusto(gasto)} hoje e o teto diário é ${formatarCusto(agente.dailyCapMicros)}. Religar no mesmo dia só adianta se você aumentar o teto.`,
  );
  return true;
}

export async function religarAgente(id: string) {
  await prisma.agencyAgent.update({
    where: { id },
    data: { status: "ACTIVE", consecutiveFailures: 0 },
  });
  // religou pela tela do agente: o aviso "parou" na fila perde o sentido
  await prisma.agencyDecision.updateMany({
    where: { agentId: id, type: "STOPPED", status: "OPEN" },
    data: { status: "ANSWERED", answer: "Religado", answeredAt: new Date() },
  });
}
