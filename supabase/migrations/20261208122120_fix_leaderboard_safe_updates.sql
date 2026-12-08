create or replace function public.clear_leaderboard(p_actor_id uuid, p_actor_email text)
returns integer
language plpgsql security invoker set search_path = ''
as $$
declare v_count integer;
begin
  update public.contributor_profiles set approved_count = 0, updated_at = now()
  where user_id is not null;
  get diagnostics v_count = row_count;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, metadata)
  values (p_actor_id, p_actor_email, 'leaderboard.clear', 'leaderboard', jsonb_build_object('affected', v_count));
  return v_count;
end;
$$;

create or replace function public.recalculate_leaderboard(p_actor_id uuid, p_actor_email text)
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
    updated_at = now()
  where profile.user_id is not null;
  get diagnostics v_count = row_count;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, metadata)
  values (p_actor_id, p_actor_email, 'leaderboard.recalculate', 'leaderboard', jsonb_build_object('affected', v_count));
  return v_count;
end;
$$;
