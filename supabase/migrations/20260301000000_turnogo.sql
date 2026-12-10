create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 2 and 80),
  avg_service_minutes integer not null default 10 check (avg_service_minutes between 1 and 120),
  next_number integer not null default 1,
  is_demo boolean not null default false
);
create unique index if not exists businesses_owner_mode on private.businesses(owner_id, is_demo);

create table if not exists private.tickets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references private.businesses(id) on delete cascade,
  number integer not null,
  name text check (char_length(name) between 1 and 60),
  status text not null default 'waiting' check (status in ('waiting', 'serving', 'done', 'skipped', 'cancelled')),
  cancel_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default clock_timestamp(),
  started_at timestamptz,
  ended_at timestamptz,
  unique (business_id, number)
);
create index if not exists tickets_active on private.tickets(business_id, number) where status in ('waiting', 'serving');
create unique index if not exists tickets_one_serving on private.tickets(business_id) where status = 'serving';
create index if not exists tickets_finished on private.tickets(business_id, ended_at) where status = 'done';

-- The Realtime payload contains no customer information or credentials.
create table if not exists public.queue_events (
  slug text primary key references private.businesses(slug) on delete cascade,
  revision bigint not null default 0
);
alter table private.businesses enable row level security;
alter table private.tickets enable row level security;
alter table public.queue_events enable row level security;
revoke all on public.queue_events from public, anon, authenticated;
grant select on public.queue_events to anon, authenticated;
drop policy if exists queue_events_public_read on public.queue_events;
create policy queue_events_public_read on public.queue_events for select to anon, authenticated using (true);
do $$
begin
  if not exists (
    select from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'queue_events'
  ) then
    alter publication supabase_realtime add table public.queue_events;
  end if;
end;
$$;

create or replace function private.make_event_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.queue_events(slug) values (new.slug);
  return new;
end;
$$;
create or replace trigger make_event_row after insert on private.businesses
for each row execute function private.make_event_row();

create or replace function private.bump_queue(p_slug text) returns void
language sql set search_path = '' as $$
  update public.queue_events set revision = revision + 1 where slug = p_slug;
$$;

create or replace function public.queue_get(p_slug text, p_token uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', b.name, 'slug', b.slug, 'is_demo', b.is_demo, 'avg_minutes', b.avg_service_minutes,
    'serving', s.number, 'waiting', count(w.id),
    'ticket', case when t.id is not null then jsonb_build_object(
      'id', t.id, 'number', t.number, 'status', t.status,
      'ahead', case when t.status = 'waiting' then count(w.id) filter (where w.number < t.number) else 0 end,
      'eta_seconds', case when t.status = 'waiting' then
        count(w.id) filter (where w.number < t.number) * b.avg_service_minutes * 60
        + case when s.id is not null then greatest(0, ceil(b.avg_service_minutes * 60
            - extract(epoch from statement_timestamp() - s.started_at))) else 0 end
        else 0 end
    ) end
  )
  from private.businesses b
  left join private.tickets s on s.business_id = b.id and s.status = 'serving'
  left join private.tickets t on t.business_id = b.id and t.cancel_token = p_token
  left join private.tickets w on w.business_id = b.id and w.status = 'waiting'
  where b.slug = p_slug
  group by b.id, s.id, t.id;
$$;

create or replace function public.queue_take(p_slug text, p_name text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
  v_number integer;
  v_token uuid;
begin
  update private.businesses set next_number = next_number + 1 where slug = p_slug
  returning id, next_number - 1 into v_business, v_number;
  if not found then raise exception 'La fila no existe.'; end if;

  insert into private.tickets(business_id, number, name)
  values (v_business, v_number, nullif(btrim(p_name), ''))
  returning cancel_token into v_token;
  perform private.bump_queue(p_slug);
  return v_token;
end;
$$;

create or replace function public.queue_cancel(p_slug text, p_token uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
begin
  select id into v_business from private.businesses where slug = p_slug for update;
  update private.tickets set status = 'cancelled', ended_at = clock_timestamp()
  where business_id = v_business and cancel_token = p_token and status in ('waiting', 'serving');
  if not found then raise exception 'El turno ya no está disponible para cancelar.'; end if;
  perform private.bump_queue(p_slug);
end;
$$;

create or replace function public.admin_businesses() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name, 'is_demo', is_demo)), '[]'::jsonb)
  from private.businesses where owner_id = auth.uid();
$$;

create or replace function public.admin_create(p_slug text, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then
    raise exception 'Inicia sesión con una cuenta para crear un negocio.';
  end if;
  if char_length(p_slug) not between 3 and 48 or p_slug like 'demo-%' then
    raise exception 'El enlace del negocio no es válido.';
  end if;
  insert into private.businesses(owner_id, slug, name) values (auth.uid(), p_slug, btrim(p_name));
  return p_slug;
exception when unique_violation then
  raise exception 'Ese enlace ya está en uso o tu cuenta ya tiene un negocio.';
end;
$$;

create or replace function public.admin_queue(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', b.name, 'slug', b.slug, 'is_demo', b.is_demo, 'avg_minutes', b.avg_service_minutes,
    'tickets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'number', t.number, 'name', t.name, 'status', t.status, 'created_at', t.created_at
      ) order by t.number)
      from private.tickets t where t.business_id = b.id and t.status in ('waiting', 'serving')
    ), '[]'::jsonb),
    'stats', (
      select jsonb_build_object(
        'served', count(*),
        'wait_seconds', coalesce(round(avg(extract(epoch from t.started_at - t.created_at))), 0),
        'service_seconds', coalesce(round(avg(extract(epoch from t.ended_at - t.started_at))), 0)
      )
      from private.tickets t
      where t.business_id = b.id and t.status = 'done'
        and t.ended_at >= (date_trunc('day', statement_timestamp() at time zone 'America/Santiago') at time zone 'America/Santiago')
    )
  )
  from private.businesses b where b.slug = p_slug and b.owner_id = auth.uid();
$$;

create or replace function public.admin_action(p_slug text, p_action text, p_ticket uuid default null, p_minutes integer default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
begin
  select id into v_business from private.businesses where slug = p_slug and owner_id = auth.uid() for update;
  if not found then raise exception 'No tienes permiso para gestionar esta fila.'; end if;

  case p_action
    when 'next' then
      if exists (select from private.tickets where business_id = v_business and status = 'serving') then
        raise exception 'Finaliza o salta la atención actual antes de llamar a otra persona.';
      end if;
      update private.tickets set status = 'serving', started_at = clock_timestamp()
      where id = (
        select id from private.tickets where business_id = v_business and status = 'waiting' order by number limit 1
      );
    when 'finish' then
      update private.tickets set status = 'done', ended_at = clock_timestamp()
      where id = p_ticket and business_id = v_business and status = 'serving';
    when 'skip' then
      update private.tickets set status = 'skipped', ended_at = clock_timestamp()
      where id = p_ticket and business_id = v_business and status in ('waiting', 'serving');
    when 'cancel' then
      update private.tickets set status = 'cancelled', ended_at = clock_timestamp()
      where id = p_ticket and business_id = v_business and status in ('waiting', 'serving');
    when 'configure' then
      if p_minutes is null or p_minutes not between 1 and 120 then
        raise exception 'Ingresa un tiempo entre 1 y 120 minutos.';
      end if;
      update private.businesses set avg_service_minutes = p_minutes where id = v_business;
    else raise exception 'Acción desconocida.';
  end case;
  if not found then raise exception 'Ese turno ya no está disponible.'; end if;
  perform private.bump_queue(p_slug);
end;
$$;

create or replace function private.fill_demo(p_business uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_first integer;
begin
  delete from private.tickets where business_id = p_business;
  update private.businesses set avg_service_minutes = 10, next_number = next_number + 5
  where id = p_business returning next_number - 5 into v_first;
  insert into private.tickets(business_id, number, name)
  select p_business, v_first + i::integer - 1, name
  from unnest(array['Martina Rojas', 'Tomás Silva', 'Valentina Soto', 'Diego Pérez', 'Camila Reyes'])
    with ordinality as sample(name, i);
end;
$$;

create or replace function public.demo_open() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_slug text;
  v_business uuid;
begin
  if v_owner is null then raise exception 'No se pudo iniciar la sesión de demostración.'; end if;
  insert into private.businesses(owner_id, slug, name, is_demo)
  values (v_owner, 'demo-' || gen_random_uuid(), 'Barbería Santiago', true)
  on conflict (owner_id, is_demo) do nothing
  returning id, slug into v_business, v_slug;
  if found then
    perform private.fill_demo(v_business);
    perform private.bump_queue(v_slug);
  else
    select slug into v_slug from private.businesses where owner_id = v_owner and is_demo;
  end if;
  return v_slug;
end;
$$;

create or replace function public.demo_reset(p_slug text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_business uuid;
begin
  select id into v_business from private.businesses
  where slug = p_slug and owner_id = auth.uid() and is_demo for update;
  if not found then raise exception 'No tienes permiso para reiniciar esta demostración.'; end if;
  perform private.fill_demo(v_business);
  perform private.bump_queue(p_slug);
end;
$$;

revoke execute on function public.queue_get(text, uuid), public.queue_take(text, text),
  public.queue_cancel(text, uuid), public.admin_businesses(), public.admin_create(text, text),
  public.admin_queue(text), public.admin_action(text, text, uuid, integer),
  public.demo_open(), public.demo_reset(text) from public, anon, authenticated;
grant execute on function public.queue_get(text, uuid), public.queue_take(text, text),
  public.queue_cancel(text, uuid) to anon, authenticated;
grant execute on function public.admin_businesses(), public.admin_create(text, text), public.admin_queue(text),
  public.admin_action(text, text, uuid, integer), public.demo_open(), public.demo_reset(text) to authenticated;
