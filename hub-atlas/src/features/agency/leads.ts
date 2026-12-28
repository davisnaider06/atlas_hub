import { prisma } from "@/lib/prisma";
import type { AgencyAgent, AgencyLead } from "@/generated/prisma/client";
import type { AgencyLeadStage } from "@/generated/prisma/enums";
import { normalizarTelefone } from "@/features/whatsapp/link";
import { AgencyError } from "./errors";
import { ETAPAS, ROTULO_ETAPA } from "./labels";

export type DadosLead = {
  company?: string | null;
  person?: string | null;
  phone?: string | null;
  instagram?: string | null;
  email?: string | null;
  source?: string | null;
  consent?: boolean;
  pain?: string | null;
  summary?: string | null;
  outreach?: string | null;
  lossReason?: string | null;
};

function normalizar(d: DadosLead): DadosLead {
  const saida = { ...d };
  if (d.phone) {
    const phone = normalizarTelefone(d.phone);
    if (!phone) throw new AgencyError("Telefone inválido. Envie com DDD.");
    saida.phone = phone;
  }
  if (d.instagram) {
    saida.instagram = d.instagram
      .trim()
      .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
      .replace(/^@/, "")
      .replace(/[/?].*$/, "")
      .toLowerCase();
  }
  return saida;
}

export function etapaValida(valor: unknown): AgencyLeadStage {
  if (!ETAPAS.includes(valor as AgencyLeadStage)) {
    throw new AgencyError(`Etapa inválida. Use uma de: ${ETAPAS.join(", ")}`);
  }
  return valor as AgencyLeadStage;
}

/** Procura por telefone ou Instagram, pra mesma empresa não entrar duas vezes. */
function acharExistente(d: DadosLead) {
  const chaves = [
    ...(d.phone ? [{ phone: d.phone }] : []),
    ...(d.instagram ? [{ instagram: d.instagram }] : []),
  ];
  return chaves.length ? prisma.agencyLead.findFirst({ where: { OR: chaves } }) : null;
}

/**
 * Cria o lead, ou devolve o que já existe SEM alterar. Assim uma empresa que
 * pediu pra não ser contatada não volta ao funil quando é encontrada de novo.
 */
export async function criarLead(
  dados: DadosLead,
  autor: { nome: string; agentId?: string },
): Promise<{ lead: AgencyLead; criado: boolean }> {
  const d = normalizar(dados);
  if (!d.company && !d.person && !d.phone && !d.instagram) {
    throw new AgencyError("Informe empresa, pessoa, telefone ou Instagram");
  }
  const existente = await acharExistente(d);
  if (existente) return { lead: existente, criado: false };

  try {
    const lead = await prisma.agencyLead.create({
      data: {
        ...d,
        agentId: autor.agentId ?? null,
        events: { create: { text: "Entrou no funil", author: autor.nome } },
      },
    });
    return { lead, criado: true };
  } catch (e) {
    // corrida: outro envio criou o mesmo telefone/@ entre a busca e o insert
    const agora = await acharExistente(d);
    if (agora) return { lead: agora, criado: false };
    throw e;
  }
}

/**
 * Atualiza dados e etapa. Agente tem três limites que pessoa não tem: não mexe
 * em lead assumido por alguém, não mexe em quem pediu pra parar e não declara
 * venda ganha (isso só acontece com o pagamento).
 */
export async function atualizarLead(
  id: string,
  dados: DadosLead & { stage?: AgencyLeadStage; note?: string | null },
  autor: { nome: string; agente?: AgencyAgent },
) {
  const lead = await prisma.agencyLead.findUnique({ where: { id } });
  if (!lead) throw new AgencyError("Lead não encontrado", 404);

  const { stage, note, ...resto } = dados;
  if (autor.agente) {
    if (lead.humanOwned) throw new AgencyError("Uma pessoa assumiu este lead", 409);
    if (lead.stage === "DO_NOT_CONTACT") {
      throw new AgencyError("Este lead pediu para não ser contatado", 409);
    }
  }
  if (stage && stage !== lead.stage) {
    if (stage === "WON") {
      throw new AgencyError("Ganho só acontece quando uma venda é marcada como paga", 409);
    }
    if (lead.stage === "WON") throw new AgencyError("Este lead já comprou", 409);
  }

  const d = normalizar(resto);
  const outro = await acharExistente(d);
  if (outro && outro.id !== id) {
    throw new AgencyError("Já existe outro lead com esse telefone ou Instagram", 409);
  }

  const eventos: string[] = [];
  if (stage && stage !== lead.stage) {
    eventos.push(`${ROTULO_ETAPA[lead.stage]} → ${ROTULO_ETAPA[stage]}`);
  }
  if (note) eventos.push(note);

  return prisma.agencyLead.update({
    where: { id },
    data: {
      ...d,
      ...(stage ? { stage } : {}),
      events: { create: eventos.map((text) => ({ text, author: autor.nome })) },
    },
  });
}

export async function assumirLead(id: string, assumir: boolean, quem: string) {
  await prisma.agencyLead.update({
    where: { id },
    data: {
      humanOwned: assumir,
      events: {
        create: {
          text: assumir ? "Assumiu o atendimento" : "Devolveu para os agentes",
          author: quem,
        },
      },
    },
  });
}
