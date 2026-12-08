-- Only the Next.js server's secret-key client may execute these operations.
-- They keep archive data, contributor counts and audit events in one transaction.
create function public.submit_contribution(
  p_user_id uuid,
  p_email text,
  p_name text,
  p_module_id uuid,
  p_exam_year text,
  p_university text,
  p_drive_id text
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_module public.archive_modules%rowtype;
  v_last timestamptz;
  v_submission_id uuid;
begin
  select * into v_module from public.archive_modules where id = p_module_id;
  if not found then raise exception 'MODULE_NOT_FOUND'; end if;
  if p_name is null or length(trim(p_name)) = 0 or p_drive_id is null or length(p_drive_id) < 10 then
    raise exception 'INVALID_SUBMISSION';
  end if;

  insert into public.contributor_profiles (user_id, display_name)
  values (p_user_id, p_name)
  on conflict (user_id) do nothing;
  select last_submitted_at into v_last
  from public.contributor_profiles where user_id = p_user_id for update;
  if v_last is not null and v_last > now() - interval '30 seconds' then
    raise exception 'RATE_LIMITED';
  end if;

  insert into public.submissions (
    contributor_user_id, contributor_name, contributor_email, module_id,
    system, academic_year, semester, module_name, exam_year, university, drive_id
  ) values (
    p_user_id, p_name, p_email, p_module_id,
    v_module.system, v_module.academic_year, v_module.semester, v_module.name,
    p_exam_year, p_university, p_drive_id
  ) returning id into v_submission_id;

  update public.contributor_profiles set
    display_name = p_name,
    submitted_count = submitted_count + 1,
    last_submitted_at = now(),
    updated_at = now()
  where user_id = p_user_id;

  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id, metadata)
  values (p_user_id, p_email, 'submission.create', 'submission', v_submission_id::text,
    jsonb_build_object('moduleId', p_module_id, 'driveId', p_drive_id));
  return v_submission_id;
end;
$$;

create function public.review_contribution(
  p_reviewer_id uuid,
  p_reviewer_email text,
  p_submission_id uuid,
  p_decision text,
  p_rejection_reason text default null
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_submission public.submissions%rowtype;
begin
  if p_decision not in ('approved', 'rejected') then raise exception 'INVALID_DECISION'; end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_rejection_reason, ''))) < 5 then
    raise exception 'REJECTION_REASON_REQUIRED';
  end if;
  select * into v_submission from public.submissions where id = p_submission_id for update;
  if not found then raise exception 'SUBMISSION_NOT_FOUND'; end if;
  if v_submission.status <> 'pending' then raise exception 'ALREADY_REVIEWED'; end if;

  if p_decision = 'approved' then
    if v_submission.module_id is null then raise exception 'MODULE_NOT_FOUND'; end if;
    insert into public.archive_exams (
      module_id, exam_year, university, drive_id, contributor_user_id, contributor_name
    ) values (
      v_submission.module_id, v_submission.exam_year, v_submission.university,
      v_submission.drive_id, v_submission.contributor_user_id, v_submission.contributor_name
    );
  end if;

  update public.submissions set
    status = p_decision,
    rejection_reason = case when p_decision = 'rejected' then trim(p_rejection_reason) else null end,
    reviewed_by_user_id = p_reviewer_id,
    reviewed_at = now(),
    updated_at = now()
  where id = p_submission_id;

  if v_submission.contributor_user_id is not null then
    update public.contributor_profiles set
      approved_count = approved_count + case when p_decision = 'approved' then 1 else 0 end,
      rejected_count = rejected_count + case when p_decision = 'rejected' then 1 else 0 end,
      updated_at = now()
    where user_id = v_submission.contributor_user_id;
  end if;

  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id, metadata)
  values (p_reviewer_id, p_reviewer_email, 'submission.review', 'submission', p_submission_id::text,
    jsonb_build_object('decision', p_decision, 'rejectionReason', p_rejection_reason));
  return p_submission_id;
end;
$$;

create function public.delete_contribution(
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
    if v_submission.contributor_user_id is not null then
      update public.contributor_profiles set
        approved_count = greatest(0, approved_count - 1), updated_at = now()
      where user_id = v_submission.contributor_user_id;
    end if;
  end if;
  delete from public.submissions where id = p_submission_id;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id, metadata)
  values (p_actor_id, p_actor_email, 'submission.delete', 'submission', p_submission_id::text,
    jsonb_build_object('previousStatus', v_submission.status));
  return p_submission_id;
end;
$$;

revoke all on function public.submit_contribution(uuid, text, text, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.review_contribution(uuid, text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.delete_contribution(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.submit_contribution(uuid, text, text, uuid, text, text, text) to service_role;
grant execute on function public.review_contribution(uuid, text, uuid, text, text) to service_role;
grant execute on function public.delete_contribution(uuid, text, uuid) to service_role;
