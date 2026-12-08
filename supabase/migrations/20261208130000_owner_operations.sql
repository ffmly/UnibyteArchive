create function public.upsert_staff_account(
  p_actor_id uuid, p_actor_email text, p_user_id uuid, p_email text,
  p_name text, p_role text, p_active boolean, p_created boolean
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.staff_accounts (user_id, email, name, role, active, created_by_user_id)
  values (p_user_id, p_email, p_name, p_role, p_active, p_actor_id)
  on conflict (user_id) do update set
    name = excluded.name, email = excluded.email, role = excluded.role,
    active = excluded.active, updated_at = now();
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id, metadata)
  values (p_actor_id, p_actor_email, case when p_created then 'staff.create' else 'staff.grant' end,
    'staff', p_user_id::text, jsonb_build_object('email', p_email, 'role', p_role, 'active', p_active));
end; $$;

create function public.change_staff_account(
  p_actor_id uuid, p_actor_email text, p_user_id uuid, p_role text, p_active boolean
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  update public.staff_accounts set role = p_role, active = p_active, updated_at = now()
  where user_id = p_user_id;
  if not found then raise exception 'STAFF_NOT_FOUND'; end if;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id, metadata)
  values (p_actor_id, p_actor_email, case when p_active then 'staff.update' else 'staff.disable' end,
    'staff', p_user_id::text, jsonb_build_object('role', p_role, 'active', p_active));
end; $$;

create function public.create_owner_plan(
  p_actor_id uuid, p_actor_email text, p_title text, p_description text,
  p_assignee_id uuid, p_starts_at timestamptz, p_ends_at timestamptz
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.owner_plans (title, description, assignee_user_id, starts_at, ends_at, created_by_user_id)
  values (p_title, p_description, p_assignee_id, p_starts_at, p_ends_at, p_actor_id)
  returning id into v_id;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id, metadata)
  values (p_actor_id, p_actor_email, 'plan.create', 'plan', v_id::text,
    jsonb_build_object('title', p_title, 'assigneeUid', p_assignee_id));
  return v_id;
end; $$;

create function public.change_owner_plan_status(
  p_actor_id uuid, p_actor_email text, p_plan_id uuid, p_status text
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  update public.owner_plans set status = p_status, updated_at = now() where id = p_plan_id;
  if not found then raise exception 'PLAN_NOT_FOUND'; end if;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id, metadata)
  values (p_actor_id, p_actor_email, 'plan.status', 'plan', p_plan_id::text,
    jsonb_build_object('status', p_status));
end; $$;

create function public.increment_page_view(p_pathname text)
returns void language sql security invoker set search_path = '' as $$
  insert into public.page_views (pathname, view_count) values (p_pathname, 1)
  on conflict (pathname) do update set view_count = public.page_views.view_count + 1, updated_at = now();
$$;

revoke all on function public.upsert_staff_account(uuid,text,uuid,text,text,text,boolean,boolean) from public, anon, authenticated;
revoke all on function public.change_staff_account(uuid,text,uuid,text,boolean) from public, anon, authenticated;
revoke all on function public.create_owner_plan(uuid,text,text,text,uuid,timestamptz,timestamptz) from public, anon, authenticated;
revoke all on function public.change_owner_plan_status(uuid,text,uuid,text) from public, anon, authenticated;
revoke all on function public.increment_page_view(text) from public, anon, authenticated;
grant execute on function public.upsert_staff_account(uuid,text,uuid,text,text,text,boolean,boolean) to service_role;
grant execute on function public.change_staff_account(uuid,text,uuid,text,boolean) to service_role;
grant execute on function public.create_owner_plan(uuid,text,text,text,uuid,timestamptz,timestamptz) to service_role;
grant execute on function public.change_owner_plan_status(uuid,text,uuid,text) to service_role;
grant execute on function public.increment_page_view(text) to service_role;
