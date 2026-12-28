import { Card, CardHeading } from "@/components/ui/card";
import { Field, fieldClasses } from "@/components/ui/field";
import { pausarTudo, salvarAjustes } from "@/features/agency/actions";
import { ActionButton, ActionForm } from "@/features/agency/form";
import { exigirSocio } from "@/features/agency/guard";
import { whatsappConfigurado } from "@/features/agency/notify";
import { getSettings } from "@/features/agency/settings";

export default async function AgencySettingsPage() {
  await exigirSocio();
  const ajustes = await getSettings();

  return (
    <div className="max-w-3xl space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">Ajustes</h1>

      <Card className="p-5">
        <CardHeading title="Desligar tudo" />
        <p className="mb-4 mt-2 max-w-[65ch] text-sm text-muted">
          {ajustes.allPaused
            ? "O time está pausado. Ao religar, cada agente volta à situação em que estava."
            : "Ninguém pega tarefa, mexe no funil nem registra venda. Quem já está no meio de uma tarefa consegue entregar."}
        </p>
        <ActionButton
          action={pausarTudo.bind(null, !ajustes.allPaused)}
          variant={ajustes.allPaused ? "primary" : "danger"}
          confirmar={ajustes.allPaused ? undefined : "Pausar o time inteiro agora?"}
        >
          {ajustes.allPaused ? "Religar o time" : "Pausar o time inteiro"}
        </ActionButton>
      </Card>

      <Card className="p-5">
        <CardHeading title="Avisos e vendas" />
        <div className="mt-4">
          <ActionForm action={salvarAjustes} submitLabel="Salvar">
            <Field
              label="Seu WhatsApp"
              hint={
                whatsappConfigurado()
                  ? "Recebe na hora: cliente que pede uma pessoa e agente que parou. Aprovação fica só na fila."
                  : "O envio ainda não está ligado no servidor. Até lá, os avisos aparecem só na fila."
              }
            >
              <input
                name="ownerWhatsapp"
                inputMode="tel"
                placeholder="(12) 99999-0000"
                defaultValue={ajustes.ownerWhatsapp ?? ""}
                className={fieldClasses}
              />
            </Field>
            <Field
              label="Vendas que passam por você antes de cobrar"
              hint="As primeiras vendas dos agentes esperam o seu ok. Com 0, eles fecham sozinhos desde o início."
            >
              <input
                name="reviewFirstSales"
                type="number"
                min={0}
                required
                defaultValue={ajustes.reviewFirstSales}
                className={fieldClasses}
              />
            </Field>
          </ActionForm>
        </div>
      </Card>
    </div>
  );
}
