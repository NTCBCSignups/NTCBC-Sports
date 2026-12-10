-- Share the existing per-session signup lock with edits. A locking SELECT
-- on sessions in the invoker RPC would require the participant to pass the
-- sessions UPDATE policy, even though signing up must not require edit access.
create function public.lock_signup_session_edit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext(old.id::text));
  return new;
end;
$$;

create trigger lock_signup_session_edit
before update of status, signup_open, signup_close, player_cap on public.sessions
for each row execute function public.lock_signup_session_edit();

create or replace function public.atomic_signup(
  p_session_id uuid,
  p_user_id uuid,
  p_existing_signup_id uuid default null
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_session record;
  v_checked_at timestamptz;
  v_status text;
begin
  perform pg_advisory_xact_lock(hashtext(p_session_id::text));

  select status, signup_open, signup_close, player_cap into v_session
  from public.sessions where id = p_session_id;
  if not found then
    raise exception 'Session not found: %', p_session_id;
  end if;
  if v_session.status = 'cancelled' then
    raise exception 'Session is cancelled';
  end if;

  -- now() can be older than a window that expired while waiting for the lock.
  v_checked_at := clock_timestamp();
  if (v_checked_at between v_session.signup_open and v_session.signup_close) is not true then
    raise exception 'Sign-ups closed';
  end if;

  v_status := 'confirmed';
  if v_session.player_cap is not null and
    (select count(*) from public.signups
     where session_id = p_session_id and status = 'confirmed') >= v_session.player_cap then
    v_status := 'waitlisted';
  end if;

  if p_existing_signup_id is null then
    insert into public.signups (session_id, user_id, status)
    values (p_session_id, p_user_id, v_status);
  else
    update public.signups set status = v_status, created_at = v_checked_at
    where id = p_existing_signup_id and session_id = p_session_id and user_id = p_user_id
      and status in ('cancelled', 'declined');
    if not found then
      -- A concurrent reactivation may have already claimed the last spot.
      select status into v_status from public.signups
      where id = p_existing_signup_id and session_id = p_session_id and user_id = p_user_id
        and status in ('confirmed', 'waitlisted');
      if not found then
        raise exception 'Signup not found for this session and user';
      end if;
    end if;
  end if;
  return v_status;
end;
$$;
