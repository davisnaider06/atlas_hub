import { Field, fieldClasses } from "@/components/ui/field";
import { centavosParaInput } from "@/features/crm/money";
import type { AgencyOffer } from "@/generated/prisma/client";
import { salvarOferta } from "./actions";
import { ActionForm } from "./form";
import { ROTULO_OFERTA } from "./labels";

const area = `${fieldClasses} resize-y`;

export function OfferForm({ oferta }: { oferta?: AgencyOffer }) {
  return (
    <ActionForm
      action={salvarOferta.bind(null, oferta?.id ?? null)}
      submitLabel={oferta ? "Salvar oferta" : "Criar oferta"}
      className="space-y-5"
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <Field label="Nome">
          <input name="name" required defaultValue={oferta?.name} className={fieldClasses} />
        </Field>
        <Field label="Situação">
          <select
            name="status"
            defaultValue={oferta?.status ?? "DRAFT"}
            className={fieldClasses}
          >
            {(["DRAFT", "ACTIVE", "PAUSED"] as const).map((s) => (
              <option key={s} value={s}>
                {ROTULO_OFERTA[s]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Implantação ou valor único (R$)">
          <input
            name="setup"
            inputMode="decimal"
            defaultValue={centavosParaInput(oferta?.setupCents)}
            className={fieldClasses}
          />
        </Field>
        <Field label="Mensalidade (R$)">
          <input
            name="monthly"
            inputMode="decimal"
            defaultValue={centavosParaInput(oferta?.monthlyCents)}
            className={fieldClasses}
          />
        </Field>
      </div>
      <label className="flex items-start gap-2.5 text-sm">
        <input
          type="checkbox"
          name="sellsAlone"
          defaultChecked={oferta?.sellsAlone ?? false}
          className="mt-0.5 size-4 accent-[var(--brand)]"
        />
        <span>
          O agente pode fechar sozinho
          <span className="block text-xs text-subtle">
            Desmarcado, ele qualifica e chama você para fechar.
          </span>
        </span>
      </label>
      <Field label="Para quem serve">
        <textarea name="audience" rows={2} defaultValue={oferta?.audience ?? ""} className={area} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="O que inclui">
          <textarea name="includes" rows={4} defaultValue={oferta?.includes ?? ""} className={area} />
        </Field>
        <Field label="O que não inclui">
          <textarea name="excludes" rows={4} defaultValue={oferta?.excludes ?? ""} className={area} />
        </Field>
        <Field label="Prazo de entrega">
          <input
            name="deliveryTime"
            defaultValue={oferta?.deliveryTime ?? ""}
            className={fieldClasses}
          />
        </Field>
        <Field label="O que o cliente envia">
          <input
            name="clientSends"
            defaultValue={oferta?.clientSends ?? ""}
            className={fieldClasses}
          />
        </Field>
      </div>
      <Field label="Regra de cancelamento">
        <textarea
          name="cancellation"
          rows={2}
          defaultValue={oferta?.cancellation ?? ""}
          className={area}
        />
      </Field>
    </ActionForm>
  );
}
