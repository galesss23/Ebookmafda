import { db } from './index.ts';
import { activityLogs } from './schema.ts';
import type { AuthenticatedUser } from '../middleware/auth.ts';

export async function recordActivity(
  actor: AuthenticatedUser | { id?: number | null; fullName: string; roleName: string },
  action: string,
  entityType: string,
  entityId?: string | number | null,
  details?: string
) {
  try {
    await db.insert(activityLogs).values({
      userId: actor.id ?? null,
      userName: actor.fullName,
      userRole: actor.roleName,
      action,
      entityType,
      entityId: entityId !== undefined && entityId !== null ? String(entityId) : '',
      details: details ?? '',
    });
  } catch (err) {
    console.error('Failed to record activity log:', err);
  }
}
