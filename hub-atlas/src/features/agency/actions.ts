"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireCapability } from "@/features/auth/current-user";
import { paraCentavos } from "@/features/crm/money";
import { normalizarTelefone } from "@/features/whatsapp/link";
import type { AgencyArea, AgencyOfferStatus } from "@/generated/prisma/enums";
import {
  especificacaoDe,
  gerarChave,
  religarAgente,
  salvarEspecificacao,
  validarProximo,
  type Especificacao,
} from "./agents";
import { responderDecisao, type Resposta } from "./answer";
import { AgencyError } from "./errors";
import { criarTimeInicial } from "./initial-team";
import { AREAS, ESCOPOS, lerParametros } from "./labels";
import { assumirLead, atualizarLead, criarLead, etapaValida } from "./leads";
import { notificarDecisao } from "./notify";
import { cancelarVenda, confirmarPagamento, valorDaCobranca, venderPelaPessoa } from "./sales";
import { cancelarTarefa, criarTarefa, tentarDeNovo } from "./tasks";

/**
 * Toda action devolve { erro } em vez de lançar: em produção o Next esconde a
 * mensagem de um erro lançado, e a pessoa precisa saber o que corrigir.
 */
export type Resultado = { erro?: string; ok?: string; chave?: string };

async function executar(fn: (quem: string) => Promise<Resultado | void>): Promise<Resultado> {
  const user = await requireCapability("agency.manage");
  try {
    const r = await fn(user.name ?? user.email);
    revalidatePath("/dashboard/agency", "layout");
    return r ?? {};
  } catch (e) {
    if (e instanceof AgencyError) return { erro: e.message };
    if ((e as { code?: string })?.code === "P2002") {
      return { erro: "Já existe um registro com esse identificador." };
    }
    throw e;
  }
}

function texto(fd: FormData, campo: string) {
  return String(fd.get(campo) ?? "").trim() || null;
}
function obrigatorio(fd: FormData, campo: string, rotulo: string) {
  const v = texto(fd, campo);
  if (!v) throw new AgencyError(`${rotulo} é obrigatório`);
  return v;
}
function slugDe(nome: string) {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/* --------------------------------- time --------------------------------- */

export async function montarTimeInicial(): Promise<Resultado> {
  return executar((quem) => criarTimeInicial(quem));
}

export async function criarAgente(_: Resultado, fd: FormData): Promise<Resultado> {
  let id = "";
  const r = await executar(async () => {
    const name = obrigatorio(fd, "name", "Nome");
    const area = String(fd.get("area")) as AgencyArea;
    if (!AREAS.includes(area)) throw new AgencyError("Área inválida");
    const ultimo = await prisma.agencyAgent.aggregate({ _max: { order: true } });
    const agente = await prisma.agencyAgent.create({
      data: {
        slug: slugDe(name),
        name,
        role: obrigatorio(fd, "role", "Função"),
        area,
        order: (ultimo._max.order ?? -1) + 1,
        versions: {
          create: {
            version: 1,
            note: "Versão inicial",
            spec: {
              instructions: "",
              params: [],
              scopes: [],
              needsApproval: true,
              routine: null,
              dailyCapMicros: null,
            },
          },
        },
      },
    });
    id = agente.id;
  });
  if (r.erro) return r;
  redirect(`/dashboard/agency/team/${id}`);
}

export async function salvarAgente(
  id: string,
  _: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return executar(async (quem) => {
    const name = obrigatorio(fd, "name", "Nome");
    const role = obrigatorio(fd, "role", "Função");
    const nextAgentId = texto(fd, "nextAgentId");
    await validarProximo(id, nextAgentId);

    const tetoTexto = texto(fd, "dailyCap");
    const teto = tetoTexto === null ? null : Number(tetoTexto.replace(",", "."));
    if (teto !== null && (!Number.isFinite(teto) || teto <= 0 || teto > 1000)) {
      throw new AgencyError("O teto por dia deve ser um valor em dólar entre 0 e 1000");
    }

    const labels = fd.getAll("paramLabel").map(String);
    const values = fd.getAll("paramValue").map(String);
    const nova: Especificacao = {
      instructions: String(fd.get("instructions") ?? "").replace(/\r\n/g, "\n").trim(),
      params: lerParametros(
        labels.map((label, i) => ({
          label,
          value: (values[i] ?? "").replace(/\r\n/g, "\n").trim(),
        })),
      ),
      scopes: ESCOPOS.map((e) => e.id).filter((e) => fd.getAll("scopes").includes(e)),
      needsApproval: fd.get("needsApproval") !== null,
      routine: texto(fd, "routine"),
      dailyCapMicros: teto === null ? null : Math.round(teto * 1_000_000),
    };
    const lida = Number(fd.get("version"));
    const versao = await salvarEspecificacao(id, nova, quem, lida, texto(fd, "note"));

    // identidade e fluxo não são "comportamento": mudam sem gerar versão
    await prisma.agencyAgent.update({
      where: { id },
      data: {
        name,
        role,
        runsOn: texto(fd, "runsOn"),
        nextAgentId,
      },
    });
    return { ok: versao === lida ? "Salvo." : `Salvo como versão ${versao}.` };
  });
}

export async function restaurarVersao(
  agentId: string,
  version: number,
): Promise<Resultado> {
  return executar(async (quem) => {
    const [agente, antiga] = await Promise.all([
      prisma.agencyAgent.findUnique({ where: { id: agentId } }),
      prisma.agencyAgentVersion.findUnique({
        where: { agentId_version: { agentId, version } },
      }),
    ]);
    if (!agente || !antiga) throw new AgencyError("Versão não encontrada");
    // completa com o atual: a foto pode ser de antes de um campo novo existir
    const spec = {
      ...especificacaoDe(agente),
      ...(antiga.spec as Partial<Especificacao>),
    };
    await salvarEspecificacao(
      agentId,
      spec,
      quem,
      agente.version,
      `Voltou para a versão ${version}`,
    );
  });
}

export async function mudarStatusAgente(id: string, ligar: boolean): Promise<Resultado> {
  return executar(async () => {
    if (ligar) return religarAgente(id);
    await prisma.agencyAgent.update({ where: { id }, data: { status: "PAUSED" } });
  });
}

export async function novaChave(id: string): Promise<Resultado> {
  return executar(async () => ({ chave: await gerarChave(id) }));
}

export async function revogarChave(id: string): Promise<Resultado> {
  return executar(async () => {
    await prisma.agencyAgent.update({
      where: { id },
      data: { apiKeyHash: null, apiKeyPrefix: null },
    });
  });
}

/* --------------------------------- fila --------------------------------- */

export async function responder(
  id: string,
  acao: Resposta,
  extra: { opcao?: string; nota?: string } = {},
): Promise<Resultado> {
  return executar((quem) =>
    responderDecisao(
      id,
      { acao, opcao: extra.opcao, nota: extra.nota?.trim() || null },
      quem,
    ),
  );
}

export async function reenviarAviso(id: string): Promise<Resultado> {
  return executar(async () => {
    await notificarDecisao(id);
    const d = await prisma.agencyDecision.findUnique({ where: { id } });
    if (d?.notifyError) return { erro: d.notifyError };
  });
}

/* -------------------------------- tarefas -------------------------------- */

export async function novaTarefa(_: Resultado, fd: FormData): Promise<Resultado> {
  return executar(async (quem) => {
    const prazo = texto(fd, "dueAt");
    await criarTarefa({
      agentId: obrigatorio(fd, "agentId", "Agente"),
      title: obrigatorio(fd, "title", "Título"),
      kind: texto(fd, "kind"),
      brief: texto(fd, "brief") ?? "",
      // fim do dia no fuso do servidor (o container roda em America/Sao_Paulo)
      dueAt: prazo ? new Date(`${prazo}T23:59:59`) : null,
      createdBy: quem,
    });
    return { ok: "Tarefa criada." };
  });
}

export async function cancelar(id: string): Promise<Resultado> {
  return executar(() => cancelarTarefa(id));
}
export async function refazer(id: string): Promise<Resultado> {
  return executar(() => tentarDeNovo(id));
}

/* --------------------------------- funil --------------------------------- */

function dadosLead(fd: FormData) {
  return {
    company: texto(fd, "company"),
    person: texto(fd, "person"),
    phone: texto(fd, "phone"),
    instagram: texto(fd, "instagram"),
    email: texto(fd, "email"),
    source: texto(fd, "source"),
    pain: texto(fd, "pain"),
    summary: texto(fd, "summary"),
    outreach: texto(fd, "outreach"),
    consent: fd.get("consent") !== null,
  };
}

export async function novoLead(_: Resultado, fd: FormData): Promise<Resultado> {
  let id = "";
  const r = await executar(async (quem) => {
    const { lead, criado } = await criarLead(dadosLead(fd), { nome: quem });
    if (!criado) throw new AgencyError("Já existe um lead com esse telefone ou Instagram");
    id = lead.id;
  });
  if (r.erro) return r;
  redirect(`/dashboard/agency/funnel/${id}`);
}

export async function salvarLead(
  id: string,
  _: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return executar(async (quem) => {
    await atualizarLead(id, dadosLead(fd), { nome: quem });
    return { ok: "Salvo." };
  });
}

export async function moverLead(
  id: string,
  _: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return executar(async (quem) => {
    const stage = etapaValida(fd.get("stage"));
    const motivo = texto(fd, "note");
    if (stage === "LOST" && !motivo) {
      throw new AgencyError("Escreva o motivo da perda: ele corrige a prospecção");
    }
    await atualizarLead(
      id,
      { stage, note: motivo, ...(stage === "LOST" ? { lossReason: motivo } : {}) },
      { nome: quem },
    );
    return { ok: "Atualizado." };
  });
}

export async function assumir(id: string, assumindo: boolean): Promise<Resultado> {
  return executar((quem) => assumirLead(id, assumindo, quem));
}

/* --------------------------------- vendas -------------------------------- */

export async function novaVenda(
  leadId: string,
  _: Resultado,
  fd: FormData,
): Promise<Resultado> {
  return executar(async (quem) => {
    await venderPelaPessoa(
      {
        leadId,
        offerId: obrigatorio(fd, "offerId", "Oferta"),
        setupCents: paraCentavos(fd.get("setup")),
        monthlyCents: paraCentavos(fd.get("monthly")),
        notes: texto(fd, "notes"),
      },
      quem,
    );
    return { ok: "Venda registrada." };
  });
}

export async function marcarPaga(id: string): Promise<Resultado> {
  const r = await executar((quem) => confirmarPagamento(id, quem));
  for (const rota of ["/dashboard/clients", "/dashboard/finance", "/dashboard/pipeline"]) {
    revalidatePath(rota);
  }
  return r;
}
export async function cancelarVendaAction(id: string): Promise<Resultado> {
  return executar(() => cancelarVenda(id));
}

/* -------------------------------- catálogo ------------------------------- */

export async function salvarOferta(
  id: string | null,
  _: Resultado,
  fd: FormData,
): Promise<Resultado> {
  const r = await executar(async () => {
    const status = String(fd.get("status")) as AgencyOfferStatus;
    if (!["DRAFT", "ACTIVE", "PAUSED"].includes(status)) {
      throw new AgencyError("Situação inválida");
    }
    const dados = {
      name: obrigatorio(fd, "name", "Nome"),
      status,
      audience: texto(fd, "audience"),
      includes: texto(fd, "includes"),
      excludes: texto(fd, "excludes"),
      deliveryTime: texto(fd, "deliveryTime"),
      clientSends: texto(fd, "clientSends"),
      cancellation: texto(fd, "cancellation"),
      setupCents: paraCentavos(fd.get("setup")),
      monthlyCents: paraCentavos(fd.get("monthly")),
      sellsAlone: fd.get("sellsAlone") !== null,
    };
    if (status === "ACTIVE" && !valorDaCobranca(dados)) {
      throw new AgencyError("Oferta ativa precisa de preço: implantação ou mensalidade");
    }
    if (id) {
      await prisma.agencyOffer.update({
        where: { id },
        data: { ...dados, version: { increment: 1 } },
      });
    } else {
      await prisma.agencyOffer.create({ data: { ...dados, slug: slugDe(dados.name) } });
    }
  });
  if (r.erro) return r;
  redirect("/dashboard/agency/catalog");
}

/* --------------------------------- ajustes ------------------------------- */

export async function pausarTudo(pausar: boolean): Promise<Resultado> {
  return executar(async () => {
    await prisma.agencySettings.upsert({
      where: { id: "default" },
      create: { id: "default", allPaused: pausar },
      update: { allPaused: pausar },
    });
  });
}

export async function salvarAjustes(_: Resultado, fd: FormData): Promise<Resultado> {
  return executar(async () => {
    const digitado = texto(fd, "ownerWhatsapp");
    const ownerWhatsapp = normalizarTelefone(digitado);
    if (digitado && !ownerWhatsapp) throw new AgencyError("WhatsApp inválido. Use DDD + número.");
    const reviewFirstSales = Number(fd.get("reviewFirstSales"));
    if (!Number.isInteger(reviewFirstSales) || reviewFirstSales < 0 || reviewFirstSales > 10_000) {
      throw new AgencyError("Quantidade de vendas revisadas inválida");
    }
    const dados = { ownerWhatsapp, reviewFirstSales };
    await prisma.agencySettings.upsert({
      where: { id: "default" },
      create: { id: "default", ...dados },
      update: dados,
    });
    return { ok: "Salvo." };
  });
}
