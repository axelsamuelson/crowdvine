import { B2BModeProvider } from "@/lib/context/b2b-mode-context";

export const dynamic = "force-dynamic";

export default function DirtyWineLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <B2BModeProvider isB2B>{children}</B2BModeProvider>;
}
