create or replace function public.delete_contribution(
  p_actor_id uuid,
  p_actor_email text,
  p_submission_id uuid
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_submission public.submissions%rowtype;
begin
  select * into v_submission from public.submissions where id = p_submission_id for update;
  if not found then raise exception 'SUBMISSION_NOT_FOUND'; end if;

  if v_submission.status = 'approved' then
    delete from public.archive_exams
    where module_id = v_submission.module_id and drive_id = v_submission.drive_id;
  end if;

  delete from public.submissions where id = p_submission_id;
  if v_submission.contributor_user_id is not null then
    update public.contributor_profiles set
      submitted_count = greatest(0, submitted_count - 1),
      approved_count = greatest(0, approved_count - case when v_submission.status = 'approved' then 1 else 0 end),
      rejected_count = greatest(0, rejected_count - case when v_submission.status = 'rejected' then 1 else 0 end),
      updated_at = now()
    where user_id = v_submission.contributor_user_id;
    -- Keep last_submitted_at as an anti-spam cooldown even when a submission is deleted.
  end if;

  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id, metadata)
  values (p_actor_id, p_actor_email, 'submission.delete', 'submission', p_submission_id::text,
    jsonb_build_object('previousStatus', v_submission.status));
  return p_submission_id;
end;
$$;

revoke all on function public.delete_contribution(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.delete_contribution(uuid, text, uuid) to service_role;
