import { notFound } from "next/navigation";
import { getCurrentUser } from "@/features/auth/current-user";
import { can } from "@/features/auth/permissions";

/** Toda página do módulo chama isto: o layout não reexecuta ao navegar entre abas. */
export async function exigirSocio() {
  const eu = await getCurrentUser();
  if (!can(eu?.role, "agency.manage")) notFound();
}
