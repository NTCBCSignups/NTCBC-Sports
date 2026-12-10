-- Version the whole row so edits from any writer (including facilitator
-- assignment, cancellations, and external imports) invalidate older forms.
alter table public.sessions
  add column revision integer not null default 1 check (revision > 0);

create function public.bump_session_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;

create trigger bump_session_revision
before update on public.sessions
for each row execute function public.bump_session_revision();
