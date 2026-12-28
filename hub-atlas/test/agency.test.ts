/**
 * Regras e API da micro agency contra um Postgres de verdade.
 *
 *   TEST_DATABASE_URL=postgresql://... npm test
 *
 * O banco é APAGADO a cada teste, por isso o nome precisa terminar em "_test".
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { after, before, beforeEach, test } from "node:test";

const url = process.env.TEST_DATABASE_URL ?? "";
if (!/_test(\?|$)/.test(url)) {
  throw new Error('Defina TEST_DATABASE_URL com um banco cujo nome termine em "_test"');
}
process.env.DATABASE_URL = url;
process.env.DIRECT_URL = url;
for (const v of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_WHATSAPP_FROM"]) {
  delete process.env[v];
}

type Mod<T> = T extends Promise<infer U> ? U : never;
const carregar = async () => ({
  ...(await import("@/lib/prisma")),
  ...(await import("@/features/agency/agents")),
  ...(await import("@/features/agency/answer")),
  ...(await import("@/features/agency/initial-team")),
  ...(await import("@/features/agency/leads")),
  ...(await import("@/features/agency/sales")),
  ...(await import("@/features/agency/tasks")),
  rotas: {
    me: await import("@/app/api/agency/v1/me/route"),
    tasks: await import("@/app/api/agency/v1/tasks/route"),
    next: await import("@/app/api/agency/v1/tasks/next/route"),
    task: await import("@/app/api/agency/v1/tasks/[id]/route"),
    decisions: await import("@/app/api/agency/v1/decisions/route"),
    leads: await import("@/app/api/agency/v1/leads/route"),
    lead: await import("@/app/api/agency/v1/leads/[id]/route"),
    offers: await import("@/app/api/agency/v1/offers/route"),
    sales: await import("@/app/api/agency/v1/sales/route"),
    runs: await import("@/app/api/agency/v1/runs/route"),
    overview: await import("@/app/api/agency/v1/overview/route"),
  },
});
let m: Mod<ReturnType<typeof carregar>>;

before(async () => {
  execSync("npx prisma migrate deploy", { env: process.env, stdio: "pipe" });
  m = await carregar();
});
after(() => m.prisma.$disconnect());

beforeEach(async () => {
  const tabelas = await m.prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await m.prisma.$executeRawUnsafe(
    `TRUNCATE ${tabelas.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`,
  );
  await m.criarTimeInicial("Davi");
  await m.prisma.agencyAgent.updateMany({ data: { status: "ACTIVE" } });
  await m.prisma.pipelineStage.createMany({
    data: [
      { name: "Novo Lead", order: 0 },
      { name: "Fechado - Ganho", order: 1 },
    ],
  });
});

const agente = (slug: string) =>
  m.prisma.agencyAgent.findUniqueOrThrow({ where: { slug } });

async function api(
  // cada rota tem o seu tipo de params; o teste só repassa
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rota: (req: Request, ctx: any) => Promise<Response>,
  slug: string | null,
  corpo?: unknown,
  opcoes: { id?: string; busca?: string; chave?: string } = {},
) {
  const chave = opcoes.chave ?? (slug ? await m.gerarChave((await agente(slug)).id) : "");
  const res = await rota(
    new Request(`http://hub/api${opcoes.busca ?? ""}`, {
      method: corpo === undefined ? "GET" : "POST",
      headers: chave ? { authorization: `Bearer ${chave}` } : {},
      ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
    }),
    { params: Promise.resolve({ id: opcoes.id }) },
  );
  return { status: res.status, json: await res.json() };
}

async function tarefaPara(slug: string, title = "Roteiro X") {
  return m.criarTarefa({ agentId: (await agente(slug)).id, title, createdBy: "Davi" });
}
async function ativarOferta(slug = "site") {
  return m.prisma.agencyOffer.update({
    where: { slug },
    data: { status: "ACTIVE", setupCents: 150_000, monthlyCents: 9_900 },
  });
}
async function novoLead(phone = "11 98888-7777") {
  const { lead } = await m.criarLead(
    { company: "Contábil Silva", person: "Marcos", phone },
    { nome: "SDR" },
  );
  return lead;
}

test("time inicial entra uma vez só e com o fluxo ligado", async () => {
  await m.criarTimeInicial("Davi");
  assert.equal(await m.prisma.agencyAgent.count(), 8);
  assert.equal((await agente("espiao")).nextAgentId, (await agente("copywriter")).id);
});

test("API recusa chave ausente, errada, trocada e sem permissão", async () => {
  const { me, sales } = m.rotas;
  assert.equal((await api(me.GET, null)).status, 401);
  assert.equal((await api(me.GET, null, undefined, { chave: "agy_errada" })).status, 401);

  const antiga = await m.gerarChave((await agente("sdr")).id);
  assert.equal((await api(me.GET, null, undefined, { chave: antiga })).status, 200);
  await m.gerarChave((await agente("sdr")).id);
  assert.equal((await api(me.GET, null, undefined, { chave: antiga })).status, 401);

  const espiao = await api(sales.POST, "espiao", { leadId: "x", offer: "site" });
  assert.equal(espiao.status, 403);
});

test("a resposta da API não vaza o hash da chave", async () => {
  const { json } = await api(m.rotas.me.GET, "gerente");
  const geral = await api(m.rotas.overview.GET, "gerente");
  assert.equal(geral.status, 200);
  assert.doesNotMatch(JSON.stringify([json, geral.json]), /apiKey/);
  assert.equal(json.canWork, true);
});

test("tarefa com aprovação: entrega espera, aprovar passa adiante com a origem", async () => {
  const t = await tarefaPara("copywriter");
  const pega = await api(m.rotas.next.POST, "copywriter", {});
  assert.equal(pega.json.task.id, t.id);

  const fim = await api(
    m.rotas.task.PATCH,
    "copywriter",
    { result: "Roteiro pronto", costUsd: 0.012 },
    { id: t.id },
  );
  assert.equal(fim.json.status, "WAITING");
  const produtor = await agente("produtor");
  assert.equal(await m.prisma.agencyTask.count({ where: { agentId: produtor.id } }), 0);

  const d = await m.prisma.agencyDecision.findFirstOrThrow({ where: { taskId: t.id } });
  assert.equal(d.detail, "Roteiro pronto");
  await m.responderDecisao(d.id, { acao: "approve" }, "Davi");

  const filha = await m.prisma.agencyTask.findFirstOrThrow({
    where: { agentId: produtor.id },
  });
  assert.equal(filha.parentId, t.id);
  assert.match(filha.brief, /Roteiro pronto/);
  const run = await m.prisma.agencyRun.findFirstOrThrow({ where: { taskId: t.id } });
  assert.equal(run.costMicros, 12_000);
  assert.equal(run.status, "SUCCESS");

  await assert.rejects(
    m.responderDecisao(d.id, { acao: "approve" }, "Davi"),
    /já foi respondida/,
  );
});

test("pedir ajuste devolve a tarefa com o comentário; recusar cancela", async () => {
  const t = await tarefaPara("copywriter");
  const copy = await agente("copywriter");
  await m.pegarProxima(copy);
  await m.finalizarTarefa(copy, t.id, { result: "v1", costMicros: 0 });
  let d = await m.prisma.agencyDecision.findFirstOrThrow({ where: { status: "OPEN" } });
  await assert.rejects(m.responderDecisao(d.id, { acao: "adjust" }, "Davi"), /Escreva/);
  await m.responderDecisao(d.id, { acao: "adjust", nota: "Gancho mais curto" }, "Davi");

  const de_novo = await m.pegarProxima(copy);
  assert.equal(de_novo?.feedback, "Gancho mais curto");
  assert.equal(de_novo?.attempts, 2);

  await m.finalizarTarefa(copy, t.id, { result: "v2", costMicros: 0 });
  d = await m.prisma.agencyDecision.findFirstOrThrow({ where: { status: "OPEN" } });
  await m.responderDecisao(d.id, { acao: "reject" }, "Davi");
  const fim = await m.prisma.agencyTask.findUniqueOrThrow({ where: { id: t.id } });
  assert.equal(fim.status, "CANCELED");
});

test("duas rotinas ao mesmo tempo nunca pegam a mesma tarefa", async () => {
  await tarefaPara("espiao", "A");
  await tarefaPara("espiao", "B");
  const a = await agente("espiao");
  const pegas = await Promise.all([1, 2, 3].map(() => m.pegarProxima(a)));
  const ids = pegas.filter(Boolean).map((t) => t!.id);
  assert.equal(ids.length, 2);
  assert.equal(new Set(ids).size, 2);
});

test("tarefa presa volta pra fila depois do tempo limite", async () => {
  const t = await tarefaPara("espiao");
  const a = await agente("espiao");
  await m.pegarProxima(a);
  assert.equal(await m.pegarProxima(a), null);
  await m.prisma.agencyTask.update({
    where: { id: t.id },
    data: { startedAt: new Date(Date.now() - 4 * 3_600_000) },
  });
  assert.equal((await m.pegarProxima(a))?.id, t.id);
  const erros = await m.prisma.agencyRun.count({ where: { status: "ERROR" } });
  assert.equal(erros, 1);
});

test("agente em montagem ou time pausado não trabalha", async () => {
  await tarefaPara("espiao");
  await m.prisma.agencyAgent.update({ where: { slug: "espiao" }, data: { status: "SETUP" } });
  assert.equal((await api(m.rotas.next.POST, "espiao", {})).status, 409);

  await m.prisma.agencyAgent.update({ where: { slug: "espiao" }, data: { status: "ACTIVE" } });
  await m.prisma.agencySettings.upsert({
    where: { id: "default" },
    create: { id: "default", allPaused: true },
    update: { allPaused: true },
  });
  assert.equal((await api(m.rotas.next.POST, "espiao", {})).status, 409);
  assert.equal((await api(m.rotas.me.GET, "espiao")).json.canWork, false);
});

test("duas falhas seguidas param o agente, avisam uma vez, e religar limpa", async () => {
  const falhar = () => api(m.rotas.runs.POST, "espiao", { error: "timeout" });
  await falhar();
  assert.equal((await agente("espiao")).status, "ACTIVE");
  await falhar();
  await falhar();
  assert.equal((await agente("espiao")).status, "FAILED");

  const avisos = await m.prisma.agencyDecision.findMany({ where: { type: "STOPPED" } });
  assert.equal(avisos.length, 1);
  // sem WhatsApp configurado a decisão continua na fila e diz por que não avisou
  assert.match(avisos[0].notifyError ?? "", /WhatsApp/);

  await m.responderDecisao(avisos[0].id, { acao: "resume" }, "Davi");
  const a = await agente("espiao");
  assert.equal(a.status, "ACTIVE");
  assert.equal(a.consecutiveFailures, 0);
  const d = await m.prisma.agencyDecision.findUniqueOrThrow({ where: { id: avisos[0].id } });
  assert.equal(d.answeredBy, "Davi");
});

test("teto de gasto do dia para o agente", async () => {
  await m.prisma.agencyAgent.update({
    where: { slug: "espiao" },
    data: { dailyCapMicros: 1_000_000 },
  });
  await api(m.rotas.runs.POST, "espiao", { costUsd: 0.6 });
  assert.equal((await agente("espiao")).status, "ACTIVE");
  await api(m.rotas.runs.POST, "espiao", { costUsd: 0.5 });
  assert.equal((await agente("espiao")).status, "FAILED");
});

test("externalId repetido não duplica", async () => {
  const corpo = { title: "Pauta", externalId: "semana-1" };
  const a = await api(m.rotas.tasks.POST, "copywriter", corpo);
  const b = await api(m.rotas.tasks.POST, "copywriter", corpo);
  assert.equal(a.json.id, b.json.id);
  // o mesmo id vindo de outro agente é outro envio
  const c = await api(m.rotas.tasks.POST, "espiao", corpo);
  assert.notEqual(a.json.id, c.json.id);
});

test("criar tarefa para outro agente exige permissão", async () => {
  const corpo = { agent: "copywriter", title: "Pauta" };
  assert.equal((await api(m.rotas.tasks.POST, "espiao", corpo)).status, 403);
  assert.equal((await api(m.rotas.tasks.POST, "gerente", corpo)).status, 200);
});

test("lead repetido não duplica nem ressuscita quem pediu pra parar", async () => {
  const lead = await novoLead();
  await m.atualizarLead(lead.id, { stage: "DO_NOT_CONTACT" }, { nome: "Davi" });
  const r = await api(m.rotas.leads.POST, "prospector", {
    company: "Outro nome",
    phone: "+55 (11) 98888-7777",
  });
  assert.equal(r.json.created, false);
  assert.equal(r.json.lead.stage, "DO_NOT_CONTACT");
  const patch = await api(m.rotas.lead.PATCH, "sdr", { stage: "REPLIED" }, { id: lead.id });
  assert.equal(patch.status, 409);
});

test("busca por telefone inválido não devolve o funil inteiro", async () => {
  await novoLead();
  const r = await api(m.rotas.leads.GET, "sdr", undefined, { busca: "?phone=123" });
  assert.deepEqual(r.json.leads, []);
});

test("agente não declara ganho nem mexe em lead assumido por uma pessoa", async () => {
  const lead = await novoLead();
  const ganho = await api(m.rotas.lead.PATCH, "closer", { stage: "WON" }, { id: lead.id });
  assert.equal(ganho.status, 409);

  const aviso = { type: "CUSTOMER", title: "Marcos quer falar hoje", leadId: lead.id };
  const um = await api(m.rotas.decisions.POST, "sdr", aviso);
  const dois = await api(m.rotas.decisions.POST, "sdr", aviso);
  assert.equal(um.json.id, dois.json.id);
  await m.responderDecisao(um.json.id, { acao: "take" }, "Davi");
  const patch = await api(m.rotas.lead.PATCH, "sdr", { stage: "REPLIED" }, { id: lead.id });
  assert.equal(patch.status, 409);
});

test("venda: preço vem do catálogo, passa por ok e só o pagamento gera cliente", async () => {
  const lead = await novoLead();
  const vender = (extra = {}) =>
    api(m.rotas.sales.POST, "closer", { leadId: lead.id, offer: "site", ...extra });

  assert.equal((await vender()).status, 404); // rascunho não vende
  await ativarOferta("site");
  const { json: venda } = await vender({ setupCents: 1, externalId: "v1" });
  assert.equal(venda.setupCents, 150_000);
  assert.equal(venda.status, "REVIEW");
  assert.equal((await vender({ externalId: "v1" })).json.id, venda.id);
  await assert.rejects(m.confirmarPagamento(venda.id, "Davi"), /aguardando pagamento/);

  const d = await m.prisma.agencyDecision.findFirstOrThrow({ where: { saleId: venda.id } });
  await m.responderDecisao(d.id, { acao: "approve" }, "Davi");
  assert.equal(await m.prisma.contact.count(), 0);

  await ativarOferta("site").then(() =>
    m.prisma.agencyOffer.update({ where: { slug: "site" }, data: { setupCents: 999_999 } }),
  );
  const cliques = await Promise.allSettled([
    m.confirmarPagamento(venda.id, "Davi"),
    m.confirmarPagamento(venda.id, "Davi"),
  ]);
  assert.equal(cliques.filter((c) => c.status === "fulfilled").length, 1);

  const contato = await m.prisma.contact.findFirstOrThrow({
    include: { contracts: { include: { installments: { orderBy: { number: "asc" } } } } },
  });
  assert.equal(await m.prisma.contact.count(), 1);
  assert.equal(contato.type, "CLIENT");
  const unico = contato.contracts.find((c) => c.type === "ONE_OFF")!;
  assert.equal(unico.totalCents, 150_000); // valor da venda, não o do catálogo de hoje
  assert.equal(unico.installments[0].status, "PAID");
  const mensal = contato.contracts.find((c) => c.type === "RECURRING")!;
  assert.equal(mensal.installments.length, 12);
  assert.ok(mensal.installments.every((p) => p.status === "PENDING"));
  const final = await m.prisma.agencyLead.findUniqueOrThrow({ where: { id: lead.id } });
  assert.equal(final.stage, "WON");
});

test("depois das vendas revisadas, o closer fecha sozinho", async () => {
  await ativarOferta("site");
  await m.prisma.agencySettings.upsert({
    where: { id: "default" },
    create: { id: "default", reviewFirstSales: 0 },
    update: { reviewFirstSales: 0 },
  });
  const lead = await novoLead();
  const r = await api(m.rotas.sales.POST, "closer", { leadId: lead.id, offer: "site" });
  assert.equal(r.json.status, "AWAITING_PAYMENT");
});

test("oferta que precisa de uma pessoa não é vendida pelo agente", async () => {
  await ativarOferta("stella");
  const lead = await novoLead();
  const r = await api(m.rotas.sales.POST, "closer", { leadId: lead.id, offer: "stella" });
  assert.equal(r.status, 409);
});

test("especificação: versão sobe só quando muda, e aba velha não sobrescreve", async () => {
  const a = await agente("sdr");
  const spec = m.especificacaoDe(a);
  assert.equal(await m.salvarEspecificacao(a.id, spec, "Davi", 1), 1);
  assert.equal(
    await m.salvarEspecificacao(a.id, { ...spec, instructions: "nova" }, "Davi", 1),
    2,
  );
  await assert.rejects(
    m.salvarEspecificacao(a.id, { ...spec, instructions: "outra" }, "Olavo", 1),
    /outra aba/,
  );
  assert.equal((await agente("sdr")).instructions, "nova");
});

test("passagem em círculo é recusada", async () => {
  const produtor = await agente("produtor");
  const espiao = await agente("espiao");
  await assert.rejects(m.validarProximo(produtor.id, espiao.id), /círculo/);
  await assert.rejects(m.validarProximo(espiao.id, espiao.id), /círculo/);
  await m.validarProximo(null, espiao.id);
});

test("corpo malformado vira 400 com o nome do campo", async () => {
  const r = await api(m.rotas.tasks.POST, "gerente", { title: 5 });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /title/);
  const custo = await api(m.rotas.runs.POST, "gerente", { costUsd: "caro" });
  assert.equal(custo.status, 400);
});
