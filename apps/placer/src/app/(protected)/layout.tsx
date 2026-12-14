import { ProtectedAppLayout } from "@jf/app-shell/protected-layout";

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedAppLayout appId="placer" background={null}>
      {children}
    </ProtectedAppLayout>
  );
}
