import { prisma } from "@/lib/prisma";
import { religarAgente } from "./agents";
import { AgencyError } from "./errors";
import { assumirLead, atualizarLead } from "./leads";
import { cancelarVenda, liberarVenda } from "./sales";
import { aprovarTarefa, cancelarTarefa, pedirAjuste } from "./tasks";

export type Resposta =
  | "approve"
  | "adjust"
  | "reject"
  | "take"
  | "return"
  | "decline"
  | "resume"
  | "keep"
  | "option";

const ROTULO: Record<Exclude<Resposta, "option">, string> = {
  approve: "Aprovado",
  adjust: "Pediu ajuste",
  reject: "Recusado",
  take: "Assumiu o atendimento",
  return: "Respondeu ao agente",
  decline: "Recusou o cliente",
  resume: "Religado",
  keep: "Deixou pausado",
};

/**
 * A pessoa responde uma decisão, e o efeito acontece aqui: aprovar conclui a
 * tarefa ou libera a venda, assumir tira o lead dos agentes, religar volta o
 * agente. A decisão guarda quem respondeu, quando e o quê.
 */
export async function responderDecisao(
  id: string,
  r: { acao: Resposta; opcao?: string; nota?: string | null },
  quem: string,
) {
  const d = await prisma.agencyDecision.findUnique({ where: { id } });
  if (!d) throw new AgencyError("Decisão não encontrada", 404);

  const permitidas: Resposta[] = d.options.length
    ? ["option"]
    : d.type === "CUSTOMER"
      ? ["take", "return", "decline"]
      : d.type === "STOPPED"
        ? ["resume", "keep"]
        : d.taskId
          ? ["approve", "adjust", "reject"]
          : ["approve", "reject"];
  if (!permitidas.includes(r.acao)) throw new AgencyError("Resposta inválida");
  if (r.acao === "option" && !d.options.includes(r.opcao ?? "")) {
    throw new AgencyError("Opção inválida");
  }
  if ((r.acao === "adjust" || r.acao === "return") && !r.nota) {
    throw new AgencyError("Escreva o que o agente deve fazer");
  }

  // marca como respondida ANTES do efeito: dois toques não aprovam duas vezes
  const { count } = await prisma.agencyDecision.updateMany({
    where: { id, status: "OPEN" },
    data: {
      status: "ANSWERED",
      answer: r.acao === "option" ? r.opcao : ROTULO[r.acao],
      note: r.nota || null,
      answeredBy: quem,
      answeredAt: new Date(),
    },
  });
  if (count === 0) throw new AgencyError("Essa decisão já foi respondida", 409);

  try {
    await aplicar(d, r, quem);
  } catch (e) {
    // o efeito falhou: volta pra fila, senão a pessoa acha que resolveu
    await prisma.agencyDecision.update({
      where: { id },
      data: { status: "OPEN", answer: null, note: null, answeredBy: null, answeredAt: null },
    });
    throw e;
  }
}

async function aplicar(
  d: { agentId: string; taskId: string | null; leadId: string | null; saleId: string | null },
  r: { acao: Resposta; nota?: string | null },
  quem: string,
) {
  switch (r.acao) {
    case "approve":
      if (d.taskId) await aprovarTarefa(d.taskId);
      if (d.saleId) await liberarVenda(d.saleId);
      return;
    case "adjust":
      return pedirAjuste(d.taskId!, r.nota!);
    case "reject":
      if (d.taskId) await cancelarTarefa(d.taskId);
      if (d.saleId) await cancelarVenda(d.saleId);
      return;
    case "take":
      return assumirLead(d.leadId!, true, quem);
    case "decline":
      await atualizarLead(
        d.leadId!,
        { stage: "LOST", lossReason: r.nota || "Recusado por uma pessoa" },
        { nome: quem },
      );
      return;
    case "resume":
      return religarAgente(d.agentId);
    case "keep":
      await prisma.agencyAgent.update({
        where: { id: d.agentId },
        data: { status: "PAUSED" },
      });
      return;
    case "return": // o agente lê a nota na decisão
    case "option":
      return;
  }
}
