-- Na fila do Google, as agendas nascem antes dos eventos (#452). Roda num banco local: supabase db start && supabase test db
-- Padrão dos testes (Dado / Quando / Então): veja app/TESTES.md. Tudo fica numa transação desfeita no fim.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

-- Dado um escritório com as agendas ligadas e autorizadas na conta Google.
insert into public.escritorios (id, nome, slug) values ('e0000000-0000-0000-0000-000000000001', 'Escritório de teste', 'teste-ordem-da-fila');
insert into privado.ligacoes (escritorio_id, provedor, conta_email, escopos, segredo_id, agendas_ativas)
values ('e0000000-0000-0000-0000-000000000001', 'google', 'contato@exemplo.test',
        '{https://www.googleapis.com/auth/calendar.app.created,https://www.googleapis.com/auth/calendar.acls}',
        vault.create_secret('token-1', 'teste-ordem-da-fila'), true);

-- E, na fila, 50 eventos pedidos antes e só depois o pedido que cria e compartilha as agendas (como ao ligar as agendas).
create function pg_temp.eventos_antes() returns integer language sql as $$ select 50 $$;
insert into public.agendas_google_fila (escritorio_id, assunto, item_id, pedido_em)
select 'e0000000-0000-0000-0000-000000000001', 'compromisso', gen_random_uuid(), now() - make_interval(mins => pg_temp.eventos_antes() + 1 - n)
from generate_series(1, pg_temp.eventos_antes()) n;
insert into public.agendas_google_fila (escritorio_id, assunto, item_id, pedido_em) values ('e0000000-0000-0000-0000-000000000001', 'agendas', null, now());

-- Quando a função do servidor pega 40 pedidos (menos que os da fila).
create function pg_temp.limite() returns integer language sql as $$ select 40 $$;
create temp table pegos as select * from public.agendas_google_pendentes(null, pg_temp.limite());

-- Então vem o pedido das agendas, e os outros são os eventos mais antigos.
select is((select count(*)::int from pegos), pg_temp.limite(), 'vêm tantos pedidos quanto o limite');
select is((select count(*)::int from pegos where assunto = 'agendas'), 1, 'e o pedido das agendas está entre eles, mesmo sendo o mais novo');
select is((select max(f.pedido_em) from pegos p join public.agendas_google_fila f on f.id = p.id where p.assunto <> 'agendas'),
  (select pedido_em from public.agendas_google_fila where assunto <> 'agendas' order by pedido_em offset pg_temp.limite() - 2 limit 1),
  'e os eventos que vêm são os mais antigos');

select * from finish();
rollback;
