create function public.clear_leaderboard(p_actor_id uuid, p_actor_email text)
returns integer
language plpgsql security invoker set search_path = ''
as $$
declare v_count integer;
begin
  update public.contributor_profiles set approved_count = 0, updated_at = now();
  get diagnostics v_count = row_count;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, metadata)
  values (p_actor_id, p_actor_email, 'leaderboard.clear', 'leaderboard', jsonb_build_object('affected', v_count));
  return v_count;
end;
$$;

create function public.recalculate_leaderboard(p_actor_id uuid, p_actor_email text)
returns integer
language plpgsql security invoker set search_path = ''
as $$
declare v_count integer;
begin
  update public.contributor_profiles profile set
    approved_count = (
      select count(*)::integer from public.archive_exams exam
      where exam.contributor_user_id = profile.user_id
    ),
    updated_at = now();
  get diagnostics v_count = row_count;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, metadata)
  values (p_actor_id, p_actor_email, 'leaderboard.recalculate', 'leaderboard', jsonb_build_object('affected', v_count));
  return v_count;
end;
$$;

create function public.reset_contributor_score(p_actor_id uuid, p_actor_email text, p_user_id uuid)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
begin
  update public.contributor_profiles set approved_count = 0, updated_at = now() where user_id = p_user_id;
  if not found then raise exception 'CONTRIBUTOR_NOT_FOUND'; end if;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id)
  values (p_actor_id, p_actor_email, 'leaderboard.reset_user', 'contributor', p_user_id::text);
  return p_user_id;
end;
$$;

revoke all on function public.clear_leaderboard(uuid, text) from public, anon, authenticated;
revoke all on function public.recalculate_leaderboard(uuid, text) from public, anon, authenticated;
revoke all on function public.reset_contributor_score(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.clear_leaderboard(uuid, text) to service_role;
grant execute on function public.recalculate_leaderboard(uuid, text) to service_role;
grant execute on function public.reset_contributor_score(uuid, text, uuid) to service_role;
