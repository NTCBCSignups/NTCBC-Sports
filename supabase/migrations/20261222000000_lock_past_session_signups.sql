-- Participants cannot change their response to a session that has taken place.
-- The server actions already refuse; this closes the same door for requests
-- made straight to the API with the participant's own token.
--
-- Sport admins and global admins can still correct records under these
-- policies. A session's facilitator corrects them through a server action that
-- writes with the service role, which bypasses row policies.

-- "Past" as the app defines it (isPastSessionDate in lib/timezone.ts): the
-- session date is before today in the league timezone. Security definer, so
-- the answer does not depend on which sessions the caller may read.
create function public.session_is_past(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sessions s
    where s.id = p_session_id
      and s.date < (now() at time zone 'America/Toronto')::date
  );
$$;

revoke all on function public.session_is_past(uuid) from public, anon;
grant execute on function public.session_is_past(uuid) to authenticated;

-- Insert: own signup, for a session that has not taken place.
drop policy if exists "signups_insert" on public.signups;
create policy "signups_insert"
  on public.signups for insert
  with check (
    auth.uid() = user_id
    and not public.session_is_past(session_id)
  );

-- Update: own signup until the session has taken place, or a sport admin.
drop policy if exists "signups_update" on public.signups;
create policy "signups_update"
  on public.signups for update
  using (
    (auth.uid() = user_id and not public.session_is_past(session_id))
    or public.is_admin(auth.uid())
    or exists (
      select 1 from public.sessions s
      where s.id = session_id
      and public.is_sport_admin(auth.uid(), s.sport)
    )
  );

-- Delete: the same rule as update.
drop policy if exists "signups_delete" on public.signups;
create policy "signups_delete"
  on public.signups for delete
  using (
    (auth.uid() = user_id and not public.session_is_past(session_id))
    or public.is_admin(auth.uid())
    or exists (
      select 1 from public.sessions s
      where s.id = session_id
      and public.is_sport_admin(auth.uid(), s.sport)
    )
  );
