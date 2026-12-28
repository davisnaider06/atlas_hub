import type { AgencyAgent } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { agentePorChave } from "./agents";
import { AgencyError } from "./errors";
import type { Escopo } from "./labels";

/** Camada HTTP dos agentes: autentica pela chave, confere escopo, traduz erro. */

const TAMANHO_MAXIMO = 200_000;

type Contexto<P> = { params: Promise<P> };

export function rotaDoAgente<P = Record<string, never>>(
  escopo: Escopo | null,
  executar: (agente: AgencyAgent, request: Request, params: P) => Promise<unknown>,
) {
  return async (request: Request, contexto: Contexto<P>) => {
    try {
      const chave = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
      const agente = chave ? await agentePorChave(chave) : null;
      if (!agente) throw new AgencyError("Chave ausente ou inválida", 401);
      if (escopo && !agente.scopes.includes(escopo)) {
        throw new AgencyError(`${agente.name} não tem a permissão ${escopo}`, 403);
      }
      await prisma.agencyAgent.update({
        where: { id: agente.id },
        data: { lastSeenAt: new Date() },
      });
      return Response.json(await executar(agente, request, await contexto.params));
    } catch (e) {
      if (e instanceof AgencyError) {
        return Response.json({ error: e.message }, { status: e.status });
      }
      // dois envios iguais ao mesmo tempo: o índice único barrou o segundo
      if ((e as { code?: string })?.code === "P2002") {
        return Response.json({ error: "Envio repetido, tente de novo" }, { status: 409 });
      }
      console.error("[agency api]", e);
      return Response.json({ error: "Erro interno" }, { status: 500 });
    }
  };
}

/** Corpo JSON com leitura tipada. Campo com tipo errado vira 400 com o nome dele. */
export async function lerCorpo(request: Request) {
  const bruto = await request.text();
  if (bruto.length > TAMANHO_MAXIMO) throw new AgencyError("Corpo grande demais", 413);
  let json: unknown;
  try {
    json = JSON.parse(bruto || "{}");
  } catch {
    throw new AgencyError("JSON inválido");
  }
  if (!json || typeof json !== "object" || Array.isArray(json)) {
    throw new AgencyError("Envie um objeto JSON");
  }
  const corpo = json as Record<string, unknown>;

  /** undefined = não veio (não mexe); null ou "" = limpar. */
  function lerTexto(campo: string) {
    const v = corpo[campo];
    if (v === undefined) return undefined;
    if (v === null) return null;
    if (typeof v !== "string") throw new AgencyError(`"${campo}" deve ser texto`);
    return v.trim() || null;
  }

  return {
    texto: lerTexto,
    obrigatorio(campo: string) {
      const v = lerTexto(campo);
      if (!v) throw new AgencyError(`"${campo}" é obrigatório`);
      return v;
    },
    booleano(campo: string) {
      const v = corpo[campo];
      if (v === undefined) return undefined;
      if (typeof v !== "boolean") throw new AgencyError(`"${campo}" deve ser true ou false`);
      return v;
    },
    lista(campo: string) {
      const v = corpo[campo];
      if (v === undefined) return [];
      if (!Array.isArray(v) || v.some((x) => typeof x !== "string" || !x.trim())) {
        throw new AgencyError(`"${campo}" deve ser uma lista de textos`);
      }
      return v as string[];
    },
    data(campo: string) {
      const v = lerTexto(campo);
      if (!v) return null;
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) throw new AgencyError(`"${campo}" deve ser uma data ISO`);
      return d;
    },
    /** Custo em dólar -> milionésimos inteiros. */
    custo() {
      const v = corpo.costUsd;
      if (v === undefined || v === null) return 0;
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1000) {
        throw new AgencyError('"costUsd" deve ser um número entre 0 e 1000');
      }
      return Math.round(v * 1_000_000);
    },
    /** Identificador do envio, isolado por agente. Repetir não duplica. */
    chaveUnica(agente: AgencyAgent) {
      const v = lerTexto("externalId");
      return v ? `${agente.id}:${v}` : null;
    },
  };
}
