import { Unauthorized } from "@/components/system";
import { AdminNav } from "@/components/admin/admin-nav";
import { canEnterAdmin } from "@/components/admin/logic";
import { getCtx } from "@/lib/server/ctx";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const ctx = await getCtx();
  if (!canEnterAdmin(ctx.role)) {
    return <div className="mx-auto max-w-6xl px-4 py-10"><Unauthorized as="h1" role={["moderator", "admin"]} /></div>;
  }
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 md:flex-row">
      <AdminNav role={ctx.role} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
