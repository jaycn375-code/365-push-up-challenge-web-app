-- 365 PUSH-UP CHALLENGE 2027
-- Grundsatz: Clients haben keinerlei Tabellenrechte. Lesen und Schreiben läuft ausschließlich über
-- die Funktionen unten; sie prüfen Anmeldung, Freischaltung und Rolle selbst.
-- Fehler sind stabile Codes (z. B. 'not_admin'), die der Client in deutsche Texte übersetzt.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated; -- nur für die Funktionen in den Storage-Policies

-- ───────────────────────────── Zeit ─────────────────────────────

-- Einzige Zeitquelle. Tests ersetzen genau diese Funktion.
create function private.now() returns timestamptz language sql stable set search_path = ''
as $$ select pg_catalog.now() $$;

create function private.today() returns date language sql stable set search_path = ''
as $$ select (private.now() at time zone 'Europe/Berlin')::date $$;

create function private.start_date() returns date language sql immutable set search_path = ''
as $$ select date '2027-01-01' $$;

create function private.end_date() returns date language sql immutable set search_path = ''
as $$ select date '2027-12-31' $$;

create function private.day_number(p_day date) returns int language sql immutable set search_path = ''
as $$ select p_day - private.start_date() + 1 $$;

-- ───────────────────────────── Tabellen ─────────────────────────────

create table public.settings (
  id boolean primary key default true check (id),
  penalty_cents int default 200 check (penalty_cents between 1 and 100000), -- pro Fehltag; null = nichts buchen
  week_penalty_cents int default 1000 check (week_penalty_cents between 1 and 100000), -- zusätzlich je 7 Fehltage am Stück; null = aus
  video_retention_days int default 14 check (video_retention_days between 1 and 3650),
  admin_claimed boolean not null default false -- erster Admin wurde vergeben
);
insert into public.settings default values;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (display_name = btrim(display_name) and char_length(display_name) between 2 and 40),
  role text not null default 'participant' check (role in ('participant', 'admin')),
  approved boolean not null default false,
  starts_on date,
  created_at timestamptz not null default private.now(),
  check (not approved or starts_on is not null)
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null check (day between date '2027-01-01' and date '2027-12-31'),
  status text not null default 'uploading'
    check (status in ('uploading', 'submitted', 'in_review', 'accepted', 'rejected')),
  -- Reservierter Pfad eines laufenden Uploads. Nach einer Ablehnung bleibt der Status 'rejected',
  -- bis der neue Upload wirklich abgeschlossen ist.
  upload_path text unique,
  upload_started_at timestamptz,
  -- Abgeschlossener Nachweis
  path text unique,
  object_version text, -- Stand des Objekts beim Einreichen; deckt nachträglichen Austausch auf
  size_bytes bigint,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  review_note text check (char_length(review_note) <= 500),
  penalty_due boolean not null default false, -- Ablehnung mit Strafe, solange noch kein Betrag feststeht
  video_deleted_at timestamptz,
  created_at timestamptz not null default private.now(),
  unique (user_id, day),
  check ((status = 'uploading') = (path is null)),
  check (status = 'uploading' or submitted_at is not null),
  check ((upload_path is null) = (upload_started_at is null))
);
create index submissions_status_idx on public.submissions (status, submitted_at);
create index submissions_reviewed_by_idx on public.submissions (reviewed_by);

create table public.penalties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null check (day between date '2027-01-01' and date '2027-12-31'),
  amount_cents int not null check (amount_cents > 0),
  -- 'day' = einzelner Fehltag, 'week' = Zuschlag, gebucht am siebten Fehltag in Folge
  kind text not null default 'day' check (kind in ('day', 'week')),
  reason text not null check (reason in ('missing_video', 'rejected_video', 'missed_week')),
  status text not null default 'open' check (status in ('open', 'paid', 'waived')),
  created_at timestamptz not null default private.now(),
  settled_at timestamptz,
  settled_by uuid references public.profiles (id) on delete set null,
  unique (user_id, day, kind),
  check ((kind = 'week') = (reason = 'missed_week')),
  check ((status = 'open') = (settled_at is null))
);
create index penalties_settled_by_idx on public.penalties (settled_by);

-- RLS ohne Policies = niemand kommt direkt heran, zusätzlich zu den entzogenen Rechten.
alter table public.settings enable row level security;
alter table public.profiles enable row level security;
alter table public.submissions enable row level security;
alter table public.penalties enable row level security;
revoke all on public.settings, public.profiles, public.submissions, public.penalties from public, anon, authenticated;

-- ───────────────────────────── Rechteprüfung ─────────────────────────────

create function private.is_approved() returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = (select auth.uid()) and approved) $$;

create function private.is_admin() returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = (select auth.uid()) and approved and role = 'admin') $$;

create function private.require_user() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid) then raise exception 'not_logged_in'; end if;
  return v_uid;
end $$;

create function private.require_approved() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := private.require_user();
begin
  if not private.is_approved() then raise exception 'not_approved'; end if;
  return v_uid;
end $$;

create function private.require_admin() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := private.require_user();
begin
  if not private.is_admin() then raise exception 'not_admin'; end if;
  return v_uid;
end $$;

-- ───────────────────────────── Registrierung ─────────────────────────────

create function private.clean_name(p_name text) returns text language sql immutable set search_path = ''
as $$ select btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', ' ', 'g'), '\s+', ' ', 'g')) $$;

-- Legt das Profil an. Der erste Nutzer mit bestätigter E-Mail-Adresse wird einmalig Admin; ist die
-- Bestätigung abgeschaltet, gilt die Adresse sofort als bestätigt. So kann eine vertippte Adresse
-- die Admin-Rolle nicht blockieren.
create function private.handle_auth_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if tg_op = 'INSERT' then
    v_name := btrim(left(private.clean_name(new.raw_user_meta_data ->> 'display_name'), 40));
    if char_length(v_name) < 2 then v_name := 'Teilnehmer'; end if;
    insert into public.profiles (id, display_name) values (new.id, v_name);
  end if;
  if new.email_confirmed_at is not null then
    -- Das bedingte Update sperrt die Zeile: Von gleichzeitigen Registrierungen gewinnt genau eine.
    update public.settings set admin_claimed = true where not admin_claimed;
    if found then
      update public.profiles
      set role = 'admin', approved = true, starts_on = greatest(private.start_date(), private.today())
      where id = new.id;
    end if;
  end if;
  return new;
end $$;

create trigger challenge_user_created after insert on auth.users
  for each row execute function private.handle_auth_user();
create trigger challenge_user_confirmed after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.handle_auth_user();

-- ───────────────────────────── Strafbuchungen ─────────────────────────────

-- Ein Upload darf am selben Tag jederzeit und sonst bis 2 Stunden nach Beginn abgeschlossen werden.
create function private.upload_open(p_day date, p_started timestamptz) returns boolean language sql stable set search_path = ''
as $$ select p_started is not null and (p_day = private.today() or private.now() <= p_started + interval '2 hours') $$;

-- Idempotent. Bucht nur vergangene Tage ab dem persönlichen Start und nur bei festgelegtem Betrag.
create function private.book_missing_penalties() returns int language plpgsql security definer set search_path = '' as $$
declare v_cents int; v_week int; v_count int; r record;
begin
  select penalty_cents, week_penalty_cents into v_cents, v_week from public.settings;
  if v_cents is null or private.today() <= private.start_date() then return 0; end if;

  insert into public.penalties (user_id, day, amount_cents, reason)
  select p.id, d.day::date, v_cents, case when s.penalty_due then 'rejected_video' else 'missing_video' end
  from public.profiles p
  cross join lateral generate_series(
    greatest(p.starts_on, private.start_date())::timestamp,
    least(private.today() - 1, private.end_date())::timestamp, interval '1 day') as d(day)
  left join public.submissions s on s.user_id = p.id and s.day = d.day::date
  where p.approved
    and (s.id is null
      or (s.status = 'uploading' and not private.upload_open(s.day, s.upload_started_at))
      or (s.status = 'rejected' and s.penalty_due))
  on conflict (user_id, day, kind) do nothing;
  get diagnostics v_count = row_count;

  -- Wochenzuschlag: jeder siebte Tag einer lückenlosen Reihe ohne Video. Erlassene Tage unterbrechen
  -- die Reihe. Liegt schon ein Zuschlag in der Nähe, zählt kein Tag doppelt.
  if v_week is not null then
    for r in
      select x.user_id, x.day from (
        select g.user_id, g.day, row_number() over (partition by g.user_id, g.grp order by g.day) as pos from (
          select p.user_id, p.day, p.day - (row_number() over (partition by p.user_id order by p.day))::int as grp
          from public.penalties p
          where p.kind = 'day' and p.reason = 'missing_video' and p.status <> 'waived') g) x
      where x.pos % 7 = 0 order by x.user_id, x.day
    loop
      insert into public.penalties (user_id, day, kind, amount_cents, reason)
      select r.user_id, r.day, 'week', v_week, 'missed_week'
      where not exists (select 1 from public.penalties w
        where w.user_id = r.user_id and w.kind = 'week' and abs(w.day - r.day) < 7)
      on conflict (user_id, day, kind) do nothing;
      if found then v_count := v_count + 1; end if;
    end loop;
  end if;
  return v_count;
end $$;

-- ───────────────────────────── Öffentlich ─────────────────────────────

create function public.get_clock() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'now', private.now(), 'today', t,
    'phase', case when t < s then 'before' when t > e then 'finished' else 'active' end,
    'day_number', least(greatest(private.day_number(t), 0), 365),
    'target', case when t between s and e then private.day_number(t) else 0 end,
    'start_date', s, 'end_date', e)
  from (select private.today() t, private.start_date() s, private.end_date() e) x
$$;

create function public.get_public_stats() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'participants', (select count(*) from public.profiles where approved),
    'pushups', coalesce(sum(private.day_number(day)), 0),
    'accepted_days', count(*),
    'penalty_cents', (select penalty_cents from public.settings),
    'week_penalty_cents', (select week_penalty_cents from public.settings))
  from public.submissions where status = 'accepted'
$$;

-- ───────────────────────────── Teilnehmer ─────────────────────────────

create function private.profile_json(p public.profiles) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'display_name', p.display_name, 'role', p.role,
    'approved', p.approved, 'starts_on', p.starts_on, 'created_at', p.created_at)
$$;

create function public.get_profile() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := private.require_user();
begin
  return (select private.profile_json(p) from public.profiles p where p.id = v_uid);
end $$;

create function public.update_display_name(p_name text) returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_user(); v_name text := private.clean_name(p_name);
begin
  if char_length(v_name) not between 2 and 40 then raise exception 'invalid_name'; end if;
  update public.profiles set display_name = v_name where id = v_uid;
end $$;

create function public.get_settings() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_approved();
  return (select jsonb_build_object('penalty_cents', penalty_cents, 'week_penalty_cents', week_penalty_cents, 'video_retention_days', video_retention_days)
    from public.settings);
end $$;

create function public.get_calendar() returns table (
  day date, day_number int, target int, status text, submission_id uuid, submitted_at timestamptz,
  reviewed_at timestamptz, review_note text, has_video boolean, penalty_cents int, penalty_status text
) language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_approved(); v_today date := private.today(); v_from date;
begin
  perform private.book_missing_penalties();
  select p.starts_on into v_from from public.profiles p where p.id = v_uid;
  return query
  select c.d, private.day_number(c.d), private.day_number(c.d),
    case
      when s.status in ('submitted', 'in_review', 'accepted') then s.status
      when pe.status in ('open', 'paid') then 'penalty'
      when s.status = 'rejected' then 'rejected'
      when c.d > v_today or c.d < v_from then 'not_started'
      else 'open'
    end,
    s.id, s.submitted_at, s.reviewed_at, s.review_note,
    s.id is not null and s.video_deleted_at is null,
    pe.amount_cents, pe.status
  from (select private.start_date() + n as d from generate_series(0, 364) n) c
  left join public.submissions s on s.user_id = v_uid and s.day = c.d and s.status <> 'uploading'
  left join public.penalties pe on pe.user_id = v_uid and pe.day = c.d and pe.kind = 'day'
  order by c.d;
end $$;

-- Serie eingereichter Tage bis heute. Ein heute noch offener Tag unterbricht sie nicht.
create function private.streak(p_user uuid) returns int language plpgsql stable security definer set search_path = '' as $$
declare v_ref date := least(private.today(), private.end_date()); v_status text;
begin
  select s.status into v_status from public.submissions s where s.user_id = p_user and s.day = v_ref;
  if v_status = 'rejected' or exists (
    select 1 from public.penalties where user_id = p_user and day = v_ref and status <> 'waived'
      and coalesce(v_status, 'uploading') = 'uploading')
  then return 0; end if;
  if coalesce(v_status, 'uploading') = 'uploading' then v_ref := v_ref - 1; end if;
  return (select count(*) from (
    select s.day, row_number() over (order by s.day desc) as rn from public.submissions s
    where s.user_id = p_user and s.day <= v_ref and s.status in ('submitted', 'in_review', 'accepted')) x
    where x.day = v_ref - (x.rn::int - 1));
end $$;

create function public.get_team() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_approved();
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.pushups desc, t.submitted_days desc, t.display_name, t.id), '[]')
    from (
      select p.id, p.display_name,
        count(*) filter (where s.status = 'accepted') as accepted_days,
        count(*) filter (where s.status in ('submitted', 'in_review', 'accepted')) as submitted_days,
        coalesce(sum(private.day_number(s.day)) filter (where s.status = 'accepted'), 0) as pushups,
        private.streak(p.id) as streak,
        coalesce(bool_or(s.day = private.today() and s.status in ('submitted', 'in_review', 'accepted')), false) as today_done
      from public.profiles p left join public.submissions s on s.user_id = p.id
      where p.approved group by p.id) t);
end $$;

create function public.get_pool() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_approved();
begin
  perform private.book_missing_penalties();
  return (select jsonb_build_object(
      'total_cents', coalesce(sum(amount_cents), 0),
      'open_cents', coalesce(sum(amount_cents) filter (where status = 'open'), 0),
      'paid_cents', coalesce(sum(amount_cents) filter (where status = 'paid'), 0),
      'my_total_cents', coalesce(sum(amount_cents) filter (where user_id = v_uid), 0),
      'my_open_cents', coalesce(sum(amount_cents) filter (where user_id = v_uid and status = 'open'), 0),
      'my_paid_cents', coalesce(sum(amount_cents) filter (where user_id = v_uid and status = 'paid'), 0))
    from public.penalties where status <> 'waived');
end $$;

-- Listen kommen als ein JSON-Wert zurück, damit das Zeilenlimit der API nichts abschneidet.
create function public.get_penalties(p_scope text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_approved();
begin
  if p_scope is distinct from 'mine' then perform private.require_admin(); end if;
  perform private.book_missing_penalties();
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', pe.id, 'user_id', pe.user_id, 'display_name', p.display_name, 'day', pe.day,
      'day_number', private.day_number(pe.day), 'amount_cents', pe.amount_cents, 'reason', pe.reason,
      'status', pe.status, 'created_at', pe.created_at, 'settled_at', pe.settled_at)
      order by pe.day desc, p.display_name, pe.kind, pe.id), '[]')
    from public.penalties pe join public.profiles p on p.id = pe.user_id
    where p_scope is distinct from 'mine' or pe.user_id = v_uid);
end $$;

-- Reserviert den heutigen Tag. Tag und Pfad bestimmt allein der Server.
create function public.begin_submission(p_mime text, p_size bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_approved(); v_today date := private.today(); v_ext text;
  v_row public.submissions;
begin
  if v_today < private.start_date() then raise exception 'challenge_not_started'; end if;
  if v_today > private.end_date() then raise exception 'challenge_finished'; end if;
  v_ext := case p_mime when 'video/mp4' then 'mp4' when 'video/webm' then 'webm' when 'video/quicktime' then 'mov'
    when 'video/3gpp' then '3gp' when 'video/3gpp2' then '3g2' when 'video/x-matroska' then 'mkv' when 'video/x-m4v' then 'm4v' end;
  if v_ext is null then raise exception 'unsupported_type'; end if;
  if p_size is null or p_size <= 0 then raise exception 'empty_file'; end if;
  if p_size > 52428800 then raise exception 'too_large'; end if;

  insert into public.submissions (user_id, day) values (v_uid, v_today) on conflict (user_id, day) do nothing;
  select * into v_row from public.submissions where user_id = v_uid and day = v_today for update;
  if v_row.status not in ('uploading', 'rejected') then raise exception 'already_submitted'; end if;

  update public.submissions
  set upload_path = v_uid || '/' || v_today || '/' || gen_random_uuid() || '.' || v_ext, upload_started_at = private.now()
  where id = v_row.id returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'path', v_row.upload_path);
end $$;

create function public.complete_submission(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_approved(); v_row public.submissions; v_version text; v_size bigint;
begin
  select * into v_row from public.submissions where id = p_id and user_id = v_uid for update;
  if not found then raise exception 'not_found'; end if;
  if v_row.upload_path is null then
    if v_row.status = 'submitted' then return; end if; -- Wiederholung nach verlorener Antwort
    raise exception 'upload_incomplete';
  end if;
  if not private.upload_open(v_row.day, v_row.upload_started_at) then raise exception 'upload_expired'; end if;

  select o.version, (o.metadata ->> 'size')::bigint into v_version, v_size
  from storage.objects o
  where o.bucket_id = 'proofs' and o.name = v_row.upload_path and o.owner_id = v_uid::text;
  if not found or coalesce(v_size, 0) <= 0 then raise exception 'upload_incomplete'; end if;

  update public.submissions
  set status = 'submitted', path = upload_path, object_version = v_version, size_bytes = v_size,
    upload_path = null, upload_started_at = null, submitted_at = private.now(),
    reviewed_at = null, reviewed_by = null, review_note = null, penalty_due = false, video_deleted_at = null
  where id = v_row.id;
end $$;

-- true, wenn unter dem Pfad inzwischen ein anderes Objekt liegt als beim Einreichen
create function private.video_changed(p_path text, p_version text) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from storage.objects where bucket_id = 'proofs' and name = p_path and version is distinct from p_version) $$;

create function public.get_video_path(p_id uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := private.require_approved(); v_row public.submissions;
begin
  select * into v_row from public.submissions
  where id = p_id and status <> 'uploading' and (user_id = v_uid or private.is_admin());
  if not found then raise exception 'not_found'; end if;
  if v_row.video_deleted_at is not null then raise exception 'video_deleted'; end if;
  if private.video_changed(v_row.path, v_row.object_version) then raise exception 'video_changed'; end if;
  return v_row.path;
end $$;

-- ───────────────────────────── Admin ─────────────────────────────

create function public.admin_list_submissions(p_filter text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_filter is null or p_filter not in ('pending', 'reviewed') then raise exception 'invalid_input'; end if;
  return (select coalesce(jsonb_agg(x.item order by x.rn), '[]') from (
    select row_number() over (order by case when p_filter = 'pending' then s.submitted_at end,
        case when p_filter = 'reviewed' then s.reviewed_at end desc, s.id) as rn,
      jsonb_build_object('id', s.id, 'user_id', s.user_id, 'display_name', p.display_name, 'day', s.day,
        'day_number', private.day_number(s.day), 'target', private.day_number(s.day), 'status', s.status,
        'submitted_at', s.submitted_at, 'reviewed_at', s.reviewed_at, 'review_note', s.review_note,
        'size_bytes', s.size_bytes, 'has_video', s.video_deleted_at is null) as item
    from public.submissions s join public.profiles p on p.id = s.user_id
    where s.status = any (case p_filter when 'pending' then array['submitted', 'in_review'] else array['accepted', 'rejected'] end)
    order by rn limit case p_filter when 'reviewed' then 500 end) x);
end $$;

create function public.admin_start_review(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  perform private.require_admin();
  select status into v_status from public.submissions where id = p_id for update;
  if not found or v_status = 'uploading' then raise exception 'not_found'; end if;
  if v_status in ('accepted', 'rejected') then raise exception 'already_reviewed'; end if;
  update public.submissions set status = 'in_review' where id = p_id;
end $$;

-- Auch Korrekturen bereits geprüfter Tage sind möglich.
create function public.admin_review(p_id uuid, p_decision text, p_note text, p_book_penalty boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_admin(); v_row public.submissions; v_cents int; v_note text := nullif(btrim(p_note), '');
begin
  if p_decision is null or p_decision not in ('accepted', 'rejected') then raise exception 'invalid_input'; end if;
  if char_length(v_note) > 500 then raise exception 'note_too_long'; end if;
  select * into v_row from public.submissions where id = p_id for update;
  if not found or v_row.status = 'uploading' then raise exception 'not_found'; end if;

  if p_decision = 'accepted' then
    if private.video_changed(v_row.path, v_row.object_version) then raise exception 'video_changed'; end if;
    update public.penalties set status = 'waived', settled_at = private.now(), settled_by = v_admin
    where user_id = v_row.user_id and day = v_row.day and kind = 'day' and status = 'open';
  elsif p_book_penalty then
    select penalty_cents into v_cents from public.settings;
    if v_cents is not null then
      insert into public.penalties (user_id, day, amount_cents, reason)
      values (v_row.user_id, v_row.day, v_cents, 'rejected_video')
      on conflict (user_id, day, kind) do update
        set status = 'open', reason = excluded.reason, settled_at = null, settled_by = null
        where penalties.status = 'waived';
    end if;
  end if;

  update public.submissions
  set status = p_decision, reviewed_at = private.now(), reviewed_by = v_admin, review_note = v_note,
    penalty_due = p_decision = 'rejected' and coalesce(p_book_penalty, false),
    upload_path = case when p_decision = 'rejected' then upload_path end,
    upload_started_at = case when p_decision = 'rejected' then upload_started_at end
  where id = p_id;
end $$;

create function public.admin_set_penalty_status(p_id uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_admin();
begin
  if p_status is null or p_status not in ('open', 'paid', 'waived') then raise exception 'invalid_input'; end if;
  update public.penalties
  set status = p_status, settled_at = case when p_status <> 'open' then private.now() end,
    settled_by = case when p_status <> 'open' then v_admin end
  where id = p_id;
  if not found then raise exception 'not_found'; end if;
end $$;

create function public.admin_list_profiles() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(private.profile_json(p) order by p.approved, p.created_at, p.id), '[]') from public.profiles p);
end $$;

create function public.admin_update_profile(p_id uuid, p_approved boolean default null, p_role text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.profiles;
begin
  -- Sperre zuerst, Rechteprüfung danach: Zwei Admins können sich nicht gleichzeitig gegenseitig entfernen.
  perform 1 from public.settings for update;
  perform private.require_admin();
  if p_role is not null and p_role not in ('participant', 'admin') then raise exception 'invalid_input'; end if;
  select * into v_row from public.profiles where id = p_id for update;
  if not found then raise exception 'not_found'; end if;

  if v_row.role = 'admin' and v_row.approved and (p_role = 'participant' or p_approved = false)
    and not exists (select 1 from public.profiles where role = 'admin' and approved and id <> p_id)
  then raise exception 'last_admin'; end if;

  -- Vor einer Sperrung noch buchen, was bis dahin versäumt wurde.
  if v_row.approved and p_approved = false then perform private.book_missing_penalties(); end if;

  update public.profiles
  set role = coalesce(p_role, role), approved = coalesce(p_approved, approved),
    starts_on = case when p_approved and not approved then greatest(private.start_date(), private.today()) else starts_on end
  where id = p_id;
end $$;

-- Nur übergebene Schlüssel werden geändert; null ist ein gültiger Wert.
create function public.admin_update_settings(p_patch jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'invalid_input'; end if;
  begin
    update public.settings set
      penalty_cents = case when p_patch ? 'penalty_cents' then (p_patch ->> 'penalty_cents')::int else penalty_cents end,
      week_penalty_cents = case when p_patch ? 'week_penalty_cents' then (p_patch ->> 'week_penalty_cents')::int else week_penalty_cents end,
      video_retention_days = case when p_patch ? 'video_retention_days' then (p_patch ->> 'video_retention_days')::int else video_retention_days end
    where id;
  exception when check_violation or invalid_text_representation or numeric_value_out_of_range then
    raise exception 'invalid_settings';
  end;
  perform private.book_missing_penalties();
end $$;

-- Geprüfte Videos nach Ablauf der Frist sowie Reste ersetzter oder abgebrochener Uploads.
create function public.admin_list_expired_videos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_cutoff timestamptz;
begin
  perform private.require_admin();
  select private.now() - make_interval(days => video_retention_days) into v_cutoff from public.settings;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', coalesce(s.id, o.id), 'path', o.name,
      'size_bytes', (o.metadata ->> 'size')::bigint) order by o.created_at, o.id), '[]')
    from storage.objects o
    left join public.submissions s on s.path = o.name
    left join public.submissions u on u.upload_path = o.name
    where o.bucket_id = 'proofs' and case
      when s.id is not null then s.status in ('accepted', 'rejected') and s.reviewed_at < v_cutoff
      else o.created_at < v_cutoff and (u.id is null or not private.upload_open(u.day, u.upload_started_at)) end);
end $$;

-- Vermerkt nur Videos als gelöscht, deren Objekt wirklich weg ist.
create function public.admin_mark_videos_deleted(p_ids uuid[]) returns int language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  perform private.require_admin();
  update public.submissions s set video_deleted_at = private.now()
  where s.id = any (p_ids) and s.status in ('accepted', 'rejected') and s.video_deleted_at is null
    and not exists (select 1 from storage.objects o where o.bucket_id = 'proofs' and o.name = s.path);
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ───────────────────────────── Storage ─────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('proofs', 'proofs', false, 52428800, array['video/mp4', 'video/webm', 'video/quicktime',
  'video/3gpp', 'video/3gpp2', 'video/x-matroska', 'video/x-m4v'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create function private.can_upload_proof(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_approved() and exists (select 1 from public.submissions s
    where s.upload_path = p_name and s.user_id = (select auth.uid()) and private.upload_open(s.day, s.upload_started_at))
$$;

create function private.can_read_proof(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin() or (private.is_approved() and exists (select 1 from public.submissions s
    where s.user_id = (select auth.uid()) and (s.path = p_name or s.upload_path = p_name)))
$$;

create policy "proofs: nur eigener reservierter Pfad" on storage.objects for insert to authenticated
  with check (bucket_id = 'proofs' and private.can_upload_proof(name));
create policy "proofs: eigene oder Admin" on storage.objects for select to authenticated
  using (bucket_id = 'proofs' and private.can_read_proof(name));
create policy "proofs: Löschen nur Admin" on storage.objects for delete to authenticated
  using (bucket_id = 'proofs' and private.is_admin());

-- ───────────────────────────── Ausführungsrechte ─────────────────────────────

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_admin(), private.can_upload_proof(text), private.can_read_proof(text) to authenticated;

revoke all on function
  public.get_clock(), public.get_public_stats(), public.get_profile(), public.update_display_name(text),
  public.get_settings(), public.get_calendar(), public.get_team(), public.get_pool(), public.get_penalties(text),
  public.begin_submission(text, bigint), public.complete_submission(uuid), public.get_video_path(uuid),
  public.admin_list_submissions(text), public.admin_start_review(uuid), public.admin_review(uuid, text, text, boolean),
  public.admin_set_penalty_status(uuid, text), public.admin_list_profiles(), public.admin_update_profile(uuid, boolean, text),
  public.admin_update_settings(jsonb), public.admin_list_expired_videos(), public.admin_mark_videos_deleted(uuid[])
from public, anon, authenticated;

grant execute on function public.get_clock(), public.get_public_stats() to anon, authenticated;
grant execute on function
  public.get_profile(), public.update_display_name(text),
  public.get_settings(), public.get_calendar(), public.get_team(), public.get_pool(), public.get_penalties(text),
  public.begin_submission(text, bigint), public.complete_submission(uuid), public.get_video_path(uuid),
  public.admin_list_submissions(text), public.admin_start_review(uuid), public.admin_review(uuid, text, text, boolean),
  public.admin_set_penalty_status(uuid, text), public.admin_list_profiles(), public.admin_update_profile(uuid, boolean, text),
  public.admin_update_settings(jsonb), public.admin_list_expired_videos(), public.admin_mark_videos_deleted(uuid[])
to authenticated;

-- ───────────────────────────── Stündliche Buchung ─────────────────────────────

-- Ohne pg_cron wird weiterhin beim Öffnen von Kalender und Strafkasse gebucht.
do $$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('book-missing-penalties', '7 * * * *', 'select private.book_missing_penalties()');
exception when others then
  raise notice 'pg_cron nicht verfügbar (%), Buchung erfolgt nur beim Lesen.', sqlerrm;
end $$;
