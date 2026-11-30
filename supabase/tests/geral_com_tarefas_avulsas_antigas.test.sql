-- O filtro "Geral" das Tarefas traz também as tarefas avulsas antigas, sem demanda (#448). Roda num banco local: supabase db start && supabase test db
-- Padrão dos testes (Dado / Quando / Então): veja app/TESTES.md. Tudo fica numa transação desfeita no fim.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Dado um escritório com Ana (master) e Bia e Eva (usuárias comuns), e o Davi, master de outro escritório.
insert into public.escritorios (id, nome, slug, modulos) values
  ('e0000000-0000-0000-0000-000000000001', 'Escritório de teste', 'teste-geral-antigas', '{"pessoas": true, "tarefas": true, "demandas": true}'),
  ('e0000000-0000-0000-0000-000000000002', 'Outro escritório', 'teste-geral-antigas-2', '{"pessoas": true, "tarefas": true, "demandas": true}');
insert into public.convites (escritorio_id, email, nome, papel, codigo_hash, link_criado_em) values
  ('e0000000-0000-0000-0000-000000000001', 'ana@exemplo.test', 'Ana', 'master', privado.resumo_codigo('c1'), now()),
  ('e0000000-0000-0000-0000-000000000001', 'bia@exemplo.test', 'Bia', 'usuario', privado.resumo_codigo('c2'), now()),
  ('e0000000-0000-0000-0000-000000000002', 'davi@exemplo.test', 'Davi', 'master', privado.resumo_codigo('c3'), now()),
  ('e0000000-0000-0000-0000-000000000001', 'eva@exemplo.test', 'Eva', 'usuario', privado.resumo_codigo('c4'), now());
insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('a0000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'ana@exemplo.test', '{"convite":"c1"}', now(), now()),
  ('a0000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'bia@exemplo.test', '{"convite":"c2"}', now(), now()),
  ('a0000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'davi@exemplo.test', '{"convite":"c3"}', now(), now()),
  ('a0000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'eva@exemplo.test', '{"convite":"c4"}', now(), now());
insert into auth.sessions (id, user_id, created_at, updated_at) select ('50000000-0000-0000-0000-00000000000' || n)::uuid, ('a0000000-0000-0000-0000-00000000000' || n)::uuid, now(), now()
  from generate_series(1, 4) as n;

create function pg_temp.entrar(p_quem int) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'a0000000-0000-0000-0000-00000000000' || p_quem, 'role', 'authenticated', 'aal', 'aal1',
    'session_id', '50000000-0000-0000-0000-00000000000' || p_quem)::text, true)
$$;
create function pg_temp.id(p_quem int) returns uuid language sql as $$ select ('a0000000-0000-0000-0000-00000000000' || p_quem)::uuid $$;
grant execute on function pg_temp.id(int) to authenticated;
create temp table grupos_do_teste (letra text primary key, id uuid);
grant select, insert on grupos_do_teste to authenticated;
create function pg_temp.g(p text) returns uuid language sql as $$ select id from grupos_do_teste where letra = p $$;
grant execute on function pg_temp.g(text) to authenticated;
-- Os títulos das tarefas que o filtro traz para quem está logado, em ordem.
create function pg_temp.filtro(p_grupos uuid[], p_geral boolean) returns text[] language sql as $$
  select coalesce(array_agg(titulo order by titulo), '{}') from public.tarefas_do_filtro_de_grupo(p_grupos, p_geral)
$$;
grant execute on function pg_temp.filtro(uuid[], boolean) to authenticated;

-- E o Núcleo A, com a Bia.
select pg_temp.entrar(1); set local role authenticated;
insert into grupos_do_teste values ('A', public.grupo_criar('Núcleo A'));
select public.grupo_incluir_integrante(pg_temp.g('A'), pg_temp.id(2));

-- E as tarefas avulsas antigas, de antes da demanda contínua (#313): sem demanda nenhuma. Gravadas sem ninguém logado, como estavam
-- no banco, para o gatilho "continua" não as levar a uma contínua. A da Ana; a da Bia, com o Núcleo A marcado; e a do Davi.
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.tarefas (escritorio_id, titulo, responsavel_id, criado_por) values
  ('e0000000-0000-0000-0000-000000000001', 'Antiga da Ana', pg_temp.id(1), pg_temp.id(1)),
  ('e0000000-0000-0000-0000-000000000002', 'Antiga do Davi', pg_temp.id(3), pg_temp.id(3));
insert into public.tarefas (escritorio_id, titulo, responsavel_id, grupos, criado_por) values
  ('e0000000-0000-0000-0000-000000000001', 'Antiga da Bia no A', pg_temp.id(2), array[pg_temp.g('A')], pg_temp.id(2));
select is((select count(*) from public.tarefas where titulo like 'Antiga%' and demanda_id is null and cardinality(demanda_ids) = 0), 3::bigint,
  'As tarefas antigas ficaram sem demanda');

-- E as novas: a Eva (sem grupo) cria uma avulsa, que vai para a contínua Geral; a Ana, uma numa demanda de verdade.
set local role authenticated;
select pg_temp.entrar(4);
insert into public.tarefas (titulo, responsavel_id, criado_por) values ('Nova da Eva na Geral', auth.uid(), auth.uid());
select pg_temp.entrar(1);
insert into public.demandas (id, titulo, responsavel_id, criado_por) values ('d0000000-0000-0000-0000-000000000001', 'Inventário', auth.uid(), auth.uid());
insert into public.tarefas (titulo, responsavel_id, demanda_ids, criado_por) values
  ('Da demanda Inventário', auth.uid(), '{d0000000-0000-0000-0000-000000000001}', auth.uid());

-- ---------- a Geral traz as avulsas antigas ----------
-- Quando a administradora escolhe a Geral, então vê as da contínua Geral e as antigas sem demanda, e não a da demanda de verdade
select is(pg_temp.filtro('{}', true), array['Antiga da Ana', 'Antiga da Bia no A', 'Nova da Eva na Geral'],
  'A Geral traz a contínua Geral e as tarefas avulsas antigas, sem demanda');

-- ---------- quem vê o quê não muda ----------
-- Quando a Eva escolhe a Geral, então vê só a dela (as antigas da Ana e da Bia ela não vê)
select pg_temp.entrar(4);
select is(pg_temp.filtro('{}', true), array['Nova da Eva na Geral'], 'Na Geral, cada pessoa vê só as tarefas antigas que já via');
-- Quando a Bia escolhe a Geral, então vê a antiga dela
select pg_temp.entrar(2);
select is(pg_temp.filtro('{}', true), array['Antiga da Bia no A'], 'A dona da tarefa antiga a vê na Geral');

-- ---------- os grupos não mudam ----------
-- Quando a Bia filtra pelo Núcleo A, então vem a antiga com o grupo marcado (como antes), mas não as outras antigas
select is(pg_temp.filtro(array[pg_temp.g('A')], false), array['Antiga da Bia no A'], 'O filtro de um grupo não traz as avulsas antigas sem o grupo');
select pg_temp.entrar(1);
select is(pg_temp.filtro(array[pg_temp.g('A')], false), array['Antiga da Bia no A'], 'Para a administradora, o grupo também não traz as antigas sem ele');
-- E a função da versão anterior do site continua igual (sem a Geral)
select is((select coalesce(array_agg(titulo order by titulo), '{}') from public.tarefas_dos_grupos(array[pg_temp.g('A')])), array['Antiga da Bia no A'],
  'A função da versão anterior continua trazendo só o grupo');
-- Sem grupo e sem a Geral, nada
select is(pg_temp.filtro('{}', false), '{}'::text[], 'Sem grupo e sem a Geral, o filtro não traz as antigas');

-- ---------- escritório isolado ----------
-- Quando o Davi, de outro escritório, escolhe a Geral, então vê só a antiga dele
select pg_temp.entrar(3);
select is(pg_temp.filtro('{}', true), array['Antiga do Davi'], 'Outro escritório vê pela Geral só as antigas dele');

select * from finish();
rollback;
