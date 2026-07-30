/**
 * Régua de follow-up (lógica pura, testável).
 *
 * Até 12 toques. Os gaps ficam entre 2 e 4 dias, esticando conforme a sequência
 * avança (mais frequente no começo, mais espaçado no fim).
 */

export const MAX_TOQUES = 12;

/** Dias entre o toque N e o N+1. 11 gaps para 12 toques. */
const GAPS_DIAS = [2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4];

import type { FollowUpOutcome } from "@/generated/prisma/enums";

/** Desfechos que ENCERRAM a sequência (não geram próximo toque). */
const ENCERRAM: FollowUpOutcome[] = ["ENGAGED", "NOT_INTERESTED"];

export function encerra(outcome: FollowUpOutcome) {
  return ENCERRAM.includes(outcome);
}

/** Soma dias a uma data preservando a hora. */
export function addDias(base: Date, dias: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + dias);
  return d;
}

/**
 * Data do próximo toque a partir do passo atual (1-based).
 * Retorna null quando a régua acabou (passo atual = 12, sem próximo).
 */
export function proximoVencimento(passoAtual: number, base: Date = new Date()): Date | null {
  if (passoAtual >= MAX_TOQUES) return null;
  const gap = GAPS_DIAS[passoAtual - 1] ?? GAPS_DIAS[GAPS_DIAS.length - 1];
  return addDias(base, gap);
}

/** Rótulos dos desfechos, pros botões da UI. */
export const ROTULO_OUTCOME: Record<FollowUpOutcome, string> = {
  NO_ANSWER: "Não atendeu",
  AWAITING: "Mandei msg, aguardando",
  WILL_RESPOND: "Ficou de responder",
  ENGAGED: "Respondeu / avançou",
  NOT_INTERESTED: "Sem interesse",
};

/** Ordem em que os botões aparecem (encerram por último). */
export const OUTCOMES_EM_ORDEM: FollowUpOutcome[] = [
  "NO_ANSWER",
  "AWAITING",
  "WILL_RESPOND",
  "ENGAGED",
  "NOT_INTERESTED",
];
