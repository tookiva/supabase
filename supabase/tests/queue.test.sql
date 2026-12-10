begin;

select '1..9';
insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001"}';

select case when public.admin_create('turnogo-test', 'Negocio de prueba') = 'turnogo-test'
  then 'ok 1 - owner creates a business' else 'not ok 1 - owner creates a business' end;

set local role anon;
select set_config('test.first_token', public.queue_take('turnogo-test', 'Cliente de prueba')::text, true) as first_token \gset
select set_config('test.second_token', public.queue_take('turnogo-test')::text, true) as second_token \gset
select case when public.queue_get('turnogo-test', current_setting('test.second_token')::uuid)->'ticket'
  @> '{"number":2,"ahead":1,"eta_seconds":600,"status":"waiting"}'
  then 'ok 2 - ordered unique numbers and live ETA' else 'not ok 2 - ordered unique numbers and live ETA' end;

select case when public.queue_get('turnogo-test') @> '{"ticket":null,"waiting":2}'
  and not has_schema_privilege('private', 'USAGE')
  and not has_function_privilege('public.admin_action(text,text,uuid,integer)', 'EXECUTE')
  and not has_table_privilege('public.queue_events', 'UPDATE')
  then 'ok 3 - anonymous clients cannot read private data or mutate as admin'
  else 'not ok 3 - anonymous clients cannot read private data or mutate as admin' end;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000002","is_anonymous":true}';
do $$
begin
  begin
    perform public.admin_action('turnogo-test', 'next');
    raise exception 'unexpected permission';
  exception when raise_exception then
    if sqlerrm <> 'No tienes permiso para gestionar esta fila.' then raise; end if;
  end;
end;
$$;
select case when public.admin_queue('turnogo-test') is null
  then 'ok 4 - unrelated users cannot read or manage the business'
  else 'not ok 4 - unrelated users cannot read or manage the business' end;

select set_config('test.demo_slug', public.demo_open(), true) as demo_slug \gset
select case when public.admin_queue(current_setting('test.demo_slug')) @> '{"is_demo":true,"name":"Barbería Santiago"}'
  and jsonb_array_length(public.admin_queue(current_setting('test.demo_slug'))->'tickets') = 5
  then 'ok 5 - anonymous Auth provisions exactly five demo customers'
  else 'not ok 5 - anonymous Auth provisions exactly five demo customers' end;

select set_config('test.demo_reset', coalesce(public.demo_reset(current_setting('test.demo_slug'))::text, ''), true) as demo_reset \gset
select case when public.admin_queue(current_setting('test.demo_slug'))->'tickets'->0->>'number' = '6'
  and current_setting('test.demo_slug') = public.demo_open()
  then 'ok 6 - reset restores the demo without reusing numbers'
  else 'not ok 6 - reset restores the demo without reusing numbers' end;

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001"}';
select set_config('test.next', coalesce(public.admin_action('turnogo-test', 'next')::text, ''), true) as next \gset
select case when public.queue_get('turnogo-test', current_setting('test.first_token')::uuid)
    @> '{"serving":1,"waiting":1,"ticket":{"status":"serving"}}'
  and (select revision from public.queue_events where slug = 'turnogo-test') = 3
  then 'ok 7 - calling updates the public snapshot and Realtime revision'
  else 'not ok 7 - calling updates the public snapshot and Realtime revision' end;

select set_config('test.finish', coalesce(public.admin_action('turnogo-test', 'finish',
  (public.admin_queue('turnogo-test')->'tickets'->0->>'id')::uuid)::text, ''), true) as finish \gset
select case when public.admin_queue('turnogo-test') @> '{"stats":{"served":1}}'
  then 'ok 8 - finished services update stats' else 'not ok 8 - finished services update stats' end;

set local role anon;
select set_config('test.cancel', coalesce(public.queue_cancel('turnogo-test', current_setting('test.second_token')::uuid)::text, ''), true) as cancel \gset
select case when public.queue_get('turnogo-test', current_setting('test.second_token')::uuid)
  @> '{"serving":null,"waiting":0,"ticket":{"status":"cancelled"}}'
  then 'ok 9 - token holder can cancel a turn' else 'not ok 9 - token holder can cancel a turn' end;

rollback;
