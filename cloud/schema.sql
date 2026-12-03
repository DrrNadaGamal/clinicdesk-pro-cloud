-- ClinicDesk Pro cloud: tables live in the public schema with a cdp_ prefix.
-- Row level security is ON with no policies: the browser's anon key can read nothing.
-- Only the server function (service role key) touches these tables.
create table if not exists cdp_clinics (
  id text primary key, name text not null, rev bigint not null default 0, created_at bigint not null
);
create table if not exists cdp_users (
  id text primary key, clinic_id text not null references cdp_clinics(id) on delete cascade,
  email text not null unique, name text not null, role text not null, salt text not null, hash text not null, created_at bigint not null
);
create table if not exists cdp_sessions (
  token text primary key, user_id text not null references cdp_users(id) on delete cascade, created_at bigint not null, expires_at bigint not null
);
create table if not exists cdp_records (
  clinic_id text not null references cdp_clinics(id) on delete cascade, store text not null, rec_id text not null,
  data jsonb not null, updated_at bigint not null, rev bigint not null, device text, deleted boolean not null default false,
  primary key (clinic_id, store, rec_id)
);
create index if not exists cdp_records_rev on cdp_records (clinic_id, rev);
create index if not exists cdp_records_appt on cdp_records (clinic_id, store, (data->>'date'));
alter table cdp_clinics enable row level security;
alter table cdp_users enable row level security;
alter table cdp_sessions enable row level security;
alter table cdp_records enable row level security;
revoke all on cdp_clinics, cdp_users, cdp_sessions, cdp_records from anon, authenticated;

create or replace function cdp_next_rev(p_clinic text) returns bigint language sql as $$
  update cdp_clinics set rev = rev + 1 where id = p_clinic returning rev;
$$;

-- Apply a batch of changes from one device. Newer updated_at wins; ties keep the stored copy.
create or replace function cdp_push(p_clinic text, p_device text, p_changes jsonb) returns int language plpgsql as $$
declare ch jsonb; ex bigint; n int := 0; r bigint; ua bigint;
begin
  perform pg_advisory_xact_lock(hashtext('cdp:' || p_clinic));
  for ch in select * from jsonb_array_elements(p_changes) loop
    ua := coalesce((ch->>'updatedAt')::bigint, 0);
    select updated_at into ex from cdp_records where clinic_id = p_clinic and store = ch->>'store' and rec_id = ch->>'id';
    if found and ex >= ua then continue; end if;
    r := cdp_next_rev(p_clinic);
    insert into cdp_records (clinic_id, store, rec_id, data, updated_at, rev, device, deleted)
    values (p_clinic, ch->>'store', ch->>'id', coalesce(ch->'data', 'null'::jsonb), ua, r, p_device, coalesce((ch->>'deleted')::boolean, false))
    on conflict (clinic_id, store, rec_id) do update
      set data = excluded.data, updated_at = excluded.updated_at, rev = excluded.rev, device = excluded.device, deleted = excluded.deleted;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Patient self check-in: one queue number per doctor per day, handed out under a lock so two phones never share a number.
create or replace function cdp_checkin(p_clinic text, p_id text, p_now bigint) returns jsonb language plpgsql as $$
declare rec cdp_records; qn int; d jsonb; r bigint;
begin
  select * into rec from cdp_records where clinic_id = p_clinic and store = 'appointments' and rec_id = p_id and not deleted;
  if not found then return null; end if;
  perform pg_advisory_xact_lock(hashtext('cdpq:' || p_clinic || (rec.data->>'doctorId') || (rec.data->>'date')));
  select * into rec from cdp_records where clinic_id = p_clinic and store = 'appointments' and rec_id = p_id;
  if rec.data->>'status' = 'checked_in' or rec.data->>'status' = 'in_progress' then return rec.data; end if;
  if rec.data->>'status' <> 'scheduled' then return null; end if;
  qn := coalesce((rec.data->>'queueNo')::int, 0);
  if qn = 0 then
    select coalesce(max((data->>'queueNo')::int), 0) + 1 into qn from cdp_records
      where clinic_id = p_clinic and store = 'appointments' and not deleted
        and data->>'doctorId' = rec.data->>'doctorId' and data->>'date' = rec.data->>'date' and (data->>'queueNo') is not null;
  end if;
  d := rec.data || jsonb_build_object('queueNo', qn, 'status', 'checked_in', 'checkedAt', coalesce(rec.data->'checkedAt', to_jsonb(p_now)), 'arrival', 'self', 'updatedAt', p_now);
  r := cdp_next_rev(p_clinic);
  update cdp_records set data = d, updated_at = p_now, rev = r, device = 'public' where clinic_id = p_clinic and store = 'appointments' and rec_id = p_id;
  r := cdp_next_rev(p_clinic);
  insert into cdp_records (clinic_id, store, rec_id, data, updated_at, rev, device, deleted)
  values (p_clinic, 'activity', 'act-ci-' || p_id || '-' || p_now, jsonb_build_object('id', 'act-ci-' || p_id || '-' || p_now, 'ts', p_now, 'user', 'Patient (self check-in)', 'role', 'public', 'action', 'self check-in', 'entity', 'appointment', 'label', (rec.data->>'ref'), 'updatedAt', p_now), p_now, r, 'public', false)
  on conflict do nothing;
  return d;
end $$;

-- Public online booking request: refuses a slot that is already taken, numbers turns under a lock.
create or replace function cdp_book(p_clinic text, p_appt jsonb, p_now bigint) returns jsonb language plpgsql as $$
declare doc jsonb; taken int; booked int; mx int; a jsonb; r bigint; id text := p_appt->>'id';
begin
  perform pg_advisory_xact_lock(hashtext('cdpb:' || p_clinic || (p_appt->>'doctorId') || (p_appt->>'date')));
  select data into doc from cdp_records where clinic_id = p_clinic and store = 'doctors' and rec_id = p_appt->>'doctorId' and not deleted;
  if doc is null then return jsonb_build_object('error', 'no_doctor'); end if;
  select count(*) into booked from cdp_records where clinic_id = p_clinic and store = 'appointments' and not deleted
    and data->>'doctorId' = p_appt->>'doctorId' and data->>'date' = p_appt->>'date' and coalesce(data->>'status', '') not in ('cancelled', 'declined');
  a := p_appt;
  if doc->>'bookingMode' = 'turn' then
    mx := nullif(doc->>'maxPerDay', '')::int;
    if mx is not null and booked >= mx then return jsonb_build_object('error', 'full'); end if;
    a := a || jsonb_build_object('turnNo', booked + 1);
  else
    select count(*) into taken from cdp_records where clinic_id = p_clinic and store = 'appointments' and not deleted
      and data->>'doctorId' = p_appt->>'doctorId' and data->>'date' = p_appt->>'date' and data->>'time' = p_appt->>'time'
      and coalesce(data->>'status', '') not in ('cancelled', 'declined');
    if taken > 0 then return jsonb_build_object('error', 'taken'); end if;
  end if;
  a := a || jsonb_build_object('status', 'pending', 'source', 'online', 'patientId', null, 'createdAt', p_now, 'updatedAt', p_now);
  r := cdp_next_rev(p_clinic);
  insert into cdp_records (clinic_id, store, rec_id, data, updated_at, rev, device, deleted)
  values (p_clinic, 'appointments', id, a, p_now, r, 'public', false);
  return jsonb_build_object('appt', a);
end $$;
revoke all on function cdp_next_rev(text), cdp_push(text, text, jsonb), cdp_checkin(text, text, bigint), cdp_book(text, jsonb, bigint) from public, anon, authenticated;
