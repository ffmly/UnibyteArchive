import type { User } from '@supabase/supabase-js';
import { createAdminSupabase } from './admin';
import { createServerSupabase } from './server';

export type SupabaseStaffRole = 'owner' | 'admin' | 'reviewer' | 'operations';

function ownerIds() {
  return (process.env.SUPABASE_OWNER_USER_IDS || '').split(',').map((id) => id.trim()).filter(Boolean);
}

export async function getSupabaseUser(): Promise<User | null> {
  const client = await createServerSupabase();
  const { data, error } = await client.auth.getUser();
  return error ? null : data.user;
}

export async function requireSupabaseStaff(allowedRoles?: SupabaseStaffRole[]) {
  const user = await getSupabaseUser();
  if (!user || !user.email_confirmed_at) return null;
  let role: SupabaseStaffRole;
  if (ownerIds().includes(user.id)) {
    role = 'owner';
  } else {
    const { data, error } = await createAdminSupabase()
      .from('staff_accounts')
      .select('role,active')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error || !data?.active || !['admin', 'reviewer', 'operations'].includes(data.role)) return null;
    role = data.role as SupabaseStaffRole;
  }
  if (allowedRoles && !allowedRoles.includes(role)) return null;
  return { user, role };
}

export async function requireSupabaseOwner() {
  return requireSupabaseStaff(['owner']);
}
