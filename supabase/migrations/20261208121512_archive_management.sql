create function public.create_archive_module(
  p_actor_id uuid, p_actor_email text,
  p_system text, p_year text, p_semester text, p_name text
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare v_id uuid;
begin
  insert into public.archive_modules (system, academic_year, semester, name)
  values (p_system, p_year, p_semester, p_name) returning id into v_id;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id, metadata)
  values (p_actor_id, p_actor_email, 'module.create', 'module', v_id::text,
    jsonb_build_object('system', p_system, 'year', p_year, 'semester', p_semester, 'moduleName', p_name));
  return v_id;
end;
$$;

create function public.delete_archive_module(
  p_actor_id uuid, p_actor_email text, p_module_id uuid
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_module public.archive_modules%rowtype;
  v_submission public.submissions%rowtype;
  v_exam_count integer;
begin
  select * into v_module from public.archive_modules where id = p_module_id for update;
  if not found then raise exception 'MODULE_NOT_FOUND'; end if;
  select count(*) into v_exam_count from public.archive_exams where module_id = p_module_id;
  for v_submission in
    select * from public.submissions
    where module_id = p_module_id and status in ('pending', 'approved') for update
  loop
    if v_submission.contributor_user_id is not null then
      update public.contributor_profiles set
        approved_count = greatest(0, approved_count - case when v_submission.status = 'approved' then 1 else 0 end),
        rejected_count = rejected_count + 1,
        updated_at = now()
      where user_id = v_submission.contributor_user_id;
    end if;
    update public.submissions set
      status = 'rejected',
      rejection_reason = 'Parent module was deleted by an administrator.',
      reviewed_by_user_id = p_actor_id,
      reviewed_at = now(),
      updated_at = now()
    where id = v_submission.id;
  end loop;
  delete from public.archive_modules where id = p_module_id;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id, metadata)
  values (p_actor_id, p_actor_email, 'module.delete', 'module', p_module_id::text,
    jsonb_build_object('system', v_module.system, 'year', v_module.academic_year,
      'semester', v_module.semester, 'moduleName', v_module.name, 'examsRemoved', v_exam_count));
  return p_module_id;
end;
$$;

create function public.create_archive_exam(
  p_actor_id uuid, p_actor_email text, p_module_id uuid,
  p_exam_year text, p_university text, p_drive_id text
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare v_id uuid;
begin
  insert into public.archive_exams (module_id, exam_year, university, drive_id)
  values (p_module_id, p_exam_year, p_university, p_drive_id) returning id into v_id;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id, metadata)
  values (p_actor_id, p_actor_email, 'exam.create', 'exam', v_id::text,
    jsonb_build_object('moduleId', p_module_id, 'driveId', p_drive_id));
  return v_id;
end;
$$;

create function public.delete_archive_exam(
  p_actor_id uuid, p_actor_email text, p_exam_id uuid
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_exam public.archive_exams%rowtype;
  v_submission public.submissions%rowtype;
begin
  select * into v_exam from public.archive_exams where id = p_exam_id for update;
  if not found then raise exception 'EXAM_NOT_FOUND'; end if;
  select * into v_submission from public.submissions
  where module_id = v_exam.module_id and drive_id = v_exam.drive_id and status = 'approved'
  for update;
  if found then
    update public.submissions set
      status = 'rejected',
      rejection_reason = 'Exam unlinked/removed from archive by administrator.',
      reviewed_by_user_id = p_actor_id,
      reviewed_at = now(),
      updated_at = now()
    where id = v_submission.id;
    if v_submission.contributor_user_id is not null then
      update public.contributor_profiles set
        approved_count = greatest(0, approved_count - 1),
        rejected_count = rejected_count + 1,
        updated_at = now()
      where user_id = v_submission.contributor_user_id;
    end if;
  end if;
  delete from public.archive_exams where id = p_exam_id;
  insert into public.audit_events (actor_user_id, actor_email, action, target_type, target_id, metadata)
  values (p_actor_id, p_actor_email, 'exam.delete', 'exam', p_exam_id::text,
    jsonb_build_object('moduleId', v_exam.module_id, 'driveId', v_exam.drive_id));
  return p_exam_id;
end;
$$;

revoke all on function public.create_archive_module(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.delete_archive_module(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.create_archive_exam(uuid, text, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.delete_archive_exam(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.create_archive_module(uuid, text, text, text, text, text) to service_role;
grant execute on function public.delete_archive_module(uuid, text, uuid) to service_role;
grant execute on function public.create_archive_exam(uuid, text, uuid, text, text, text) to service_role;
grant execute on function public.delete_archive_exam(uuid, text, uuid) to service_role;
