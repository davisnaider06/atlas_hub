import { Field, fieldClasses } from "@/components/ui/field";
import type { AgencyLead } from "@/generated/prisma/client";

const area = `${fieldClasses} resize-y`;

export function LeadFields({ lead }: { lead?: AgencyLead }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Empresa">
          <input name="company" defaultValue={lead?.company ?? ""} className={fieldClasses} />
        </Field>
        <Field label="Pessoa">
          <input name="person" defaultValue={lead?.person ?? ""} className={fieldClasses} />
        </Field>
        <Field label="WhatsApp">
          <input
            name="phone"
            inputMode="tel"
            placeholder="(12) 99999-0000"
            defaultValue={lead?.phone ?? ""}
            className={fieldClasses}
          />
        </Field>
        <Field label="Instagram">
          <input
            name="instagram"
            placeholder="@perfil"
            defaultValue={lead?.instagram ?? ""}
            className={fieldClasses}
          />
        </Field>
        <Field label="E-mail">
          <input
            name="email"
            type="email"
            defaultValue={lead?.email ?? ""}
            className={fieldClasses}
          />
        </Field>
        <Field label="De onde veio o contato">
          <input
            name="source"
            placeholder="Ex: indicação, site da empresa"
            defaultValue={lead?.source ?? ""}
            className={fieldClasses}
          />
        </Field>
      </div>
      <Field label="Dor">
        <textarea name="pain" rows={2} defaultValue={lead?.pain ?? ""} className={area} />
      </Field>
      <Field label="Resumo da conversa">
        <textarea name="summary" rows={3} defaultValue={lead?.summary ?? ""} className={area} />
      </Field>
      <Field label="Mensagem de abordagem" hint="Quem envia é você, pelo botão do WhatsApp.">
        <textarea
          name="outreach"
          rows={3}
          defaultValue={lead?.outreach ?? ""}
          className={area}
        />
      </Field>
      <label className="flex items-center gap-2.5 text-sm">
        <input
          type="checkbox"
          name="consent"
          defaultChecked={lead?.consent ?? false}
          className="size-4 accent-[var(--brand)]"
        />
        A pessoa autorizou receber mensagem
      </label>
    </>
  );
}
