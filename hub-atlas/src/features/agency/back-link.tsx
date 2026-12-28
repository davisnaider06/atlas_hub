import Link from "next/link";
import { IconChevronLeft } from "@/components/ui/icons";

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-text"
    >
      <IconChevronLeft className="size-4" />
      {children}
    </Link>
  );
}
