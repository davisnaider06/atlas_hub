import { ROTULO_DECISAO } from "./labels";
import { prisma } from "@/lib/prisma";
import { getSettings } from "./settings";

/**
 * Aviso no WhatsApp do dono, pelo Twilio (mesmas credenciais do opus-agents).
 *
 * Texto livre só chega se a pessoa falou com o número nas últimas 24 h. Para
 * chegar a qualquer hora é preciso um modelo aprovado: AGENCY_TWILIO_TEMPLATE_SID
 * com três variáveis (1 = tipo, 2 = título, 3 = link).
 */
export function whatsappConfigurado() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_WHATSAPP_FROM,
  );
}

const endereco = (numero: string) => `whatsapp:+${numero.replace(/\D/g, "")}`;

async function enviarWhatsapp(para: string, tipo: string, titulo: string, link: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const modelo = process.env.AGENCY_TWILIO_TEMPLATE_SID;
  const corpo = new URLSearchParams({
    From: endereco(process.env.TWILIO_WHATSAPP_FROM!),
    To: endereco(para),
    ...(modelo
      ? {
          ContentSid: modelo,
          ContentVariables: JSON.stringify({ "1": tipo, "2": titulo, "3": link }),
        }
      : { Body: `*${tipo}*\n${titulo}\n${link}` }),
  });

  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization:
          "Basic " +
          Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: corpo,
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(`Twilio ${res.status}: ${json.message ?? "sem detalhe"}`);
  }
}

/**
 * Avisa e registra o resultado na decisão. Nunca lança: a decisão já está na
 * fila, e uma falha do WhatsApp não pode derrubar o pedido do agente.
 */
export async function notificarDecisao(id: string) {
  const [decisao, ajustes] = await Promise.all([
    prisma.agencyDecision.findUnique({ where: { id } }),
    getSettings(),
  ]);
  if (!decisao || decisao.status !== "OPEN") return;

  let erro: string | null = null;
  if (!ajustes.ownerWhatsapp) erro = "Falta cadastrar o seu WhatsApp nos Ajustes.";
  else if (!whatsappConfigurado()) erro = "WhatsApp ainda não configurado no servidor.";
  else {
    try {
      await enviarWhatsapp(
        ajustes.ownerWhatsapp,
        ROTULO_DECISAO[decisao.type],
        decisao.title,
        `${process.env.APP_URL ?? ""}/dashboard/agency`,
      );
    } catch (e) {
      erro = e instanceof Error ? e.message : "Falha ao enviar";
    }
  }

  await prisma.agencyDecision.update({
    where: { id },
    data: erro ? { notifyError: erro } : { notifiedAt: new Date(), notifyError: null },
  });
}
