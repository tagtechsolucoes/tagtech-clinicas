import { schema, type TenantTx } from '@tagtech/db';
import { hasPermission } from '@tagtech/domain';
import { eq } from 'drizzle-orm';
import type { TenantContext } from '../auth/auth.guard';

// Ninguém tem este id: profissional restrito sem cadastro ligado não vê nenhuma consulta.
const NENHUM = '00000000-0000-0000-0000-000000000000';

/**
 * Profissional com "Vê só a própria agenda": o id do cadastro dele (as listas filtram por
 * ele). Para todo o resto, null: vê a clínica inteira.
 */
export async function agendaPropria(tx: TenantTx, ctx: TenantContext): Promise<string | null> {
  const m = ctx.membership;
  if (!hasPermission(m.role, m.permissions, 'ownAgenda')) return null;
  const [p] = await tx
    .select({ id: schema.professionals.id })
    .from(schema.professionals)
    .where(eq(schema.professionals.membershipId, m.membershipId));
  return p?.id ?? NENHUM;
}
