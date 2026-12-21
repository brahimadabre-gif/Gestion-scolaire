import { db } from "@/lib/db";
import { fail, handle, logAction, ok } from "@/lib/api-helpers";
import { requireAdmin } from "@/lib/auth";

// DELETE /api/admin/dev-temporaire/:id — révoque le compte (le logiciel connecté se déconnecte à sa prochaine vérification en ligne).
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireAdmin(req);
    const { id } = await ctx.params;
    const c = await db.gsppDevTemporaire.findUnique({ where: { id } });
    if (!c) return fail("Compte introuvable.", 404);
    if (!c.revoqueLe) await db.gsppDevTemporaire.update({ where: { id }, data: { revoqueLe: new Date() } });
    await logAction("DEV_TEMP_REVOQUE", admin.id, c.username);
    return ok({ revoque: true });
  });
}
