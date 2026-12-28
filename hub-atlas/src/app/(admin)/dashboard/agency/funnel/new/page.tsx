import { Card } from "@/components/ui/card";
import { novoLead } from "@/features/agency/actions";
import { BackLink } from "@/features/agency/back-link";
import { ActionForm } from "@/features/agency/form";
import { exigirSocio } from "@/features/agency/guard";
import { LeadFields } from "@/features/agency/lead-fields";

export default async function NewLeadPage() {
  await exigirSocio();
  return (
    <div className="max-w-3xl space-y-5">
      <BackLink href="/dashboard/agency/funnel">Voltar para o funil</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">Novo lead</h1>
      <Card className="p-5">
        <ActionForm action={novoLead} submitLabel="Colocar no funil">
          <LeadFields />
        </ActionForm>
      </Card>
    </div>
  );
}
