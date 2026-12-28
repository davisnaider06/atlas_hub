import { Card } from "@/components/ui/card";
import { Field, fieldClasses } from "@/components/ui/field";
import { criarAgente } from "@/features/agency/actions";
import { BackLink } from "@/features/agency/back-link";
import { ActionForm } from "@/features/agency/form";
import { exigirSocio } from "@/features/agency/guard";
import { AREAS, ROTULO_AREA } from "@/features/agency/labels";

export default async function NewAgentPage() {
  await exigirSocio();
  return (
    <div className="max-w-2xl space-y-5">
      <BackLink href="/dashboard/agency/team">Voltar para o time</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">Novo agente</h1>
      <Card className="p-5">
        <ActionForm action={criarAgente} submitLabel="Criar e especificar">
          <Field label="Nome" hint="Vira o identificador dele na API. Ex: gestor-de-anuncios">
            <input name="name" required className={fieldClasses} />
          </Field>
          <Field label="Função">
            <input
              name="role"
              required
              placeholder="O que ele resolve, em uma frase"
              className={fieldClasses}
            />
          </Field>
          <Field label="Área">
            <select name="area" defaultValue="MARKETING" className={fieldClasses}>
              {AREAS.map((a) => (
                <option key={a} value={a}>
                  {ROTULO_AREA[a]}
                </option>
              ))}
            </select>
          </Field>
        </ActionForm>
      </Card>
    </div>
  );
}
