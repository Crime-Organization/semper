-- A numeração das parcelas não conta as excluídas (#446). Roda num banco local: supabase db start && supabase test db
-- Padrão dos testes (Dado / Quando / Então): veja app/TESTES.md. Tudo fica numa transação desfeita no fim.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Dado um escritório com o financeiro ligado, uma advogada responsável e um contrato assinado de 4 parcelas, ainda sem parcelas.
insert into public.escritorios (id, nome, slug, modulos) values ('e0000000-0000-0000-0000-000000000001', 'Escritório de teste', 'teste-numeracao', '{"contratos": true, "financeiro": true}');
insert into public.convites (escritorio_id, email, nome, papel, codigo_hash, link_criado_em) values
  ('e0000000-0000-0000-0000-000000000001', 'ana@exemplo.test', 'Ana', 'usuario', privado.resumo_codigo('c1'), now());
insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('a0000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'ana@exemplo.test', '{"convite":"c1"}', now(), now());
insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', now(), now());
insert into public.pessoas (id, escritorio_id, tipo, nome, documento) values
  ('b0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'pf', 'Ana', '52998224725'),
  ('b0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'pf', 'Cliente', '11144477735');
update public.perfis set pessoa_id = 'b0000000-0000-0000-0000-000000000001' where id = 'a0000000-0000-0000-0000-000000000001';
insert into public.contratos (id, escritorio_id, cliente_id, responsavel_id, servico, categoria, percentual_escritorio, valor, parcelas, assinado_em, primeiro_pagamento) values
  ('c0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Serviço', 'pro_labore', 30, 4000, 4, date '2026-11-01', date '2027-01-10'),
  ('c0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Serviço', 'pro_labore', 30, 3000, 3, date '2026-11-01', date '2027-01-10');
create function pg_temp.entrar(p_quem int) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'a0000000-0000-0000-0000-00000000000' || p_quem, 'role', 'authenticated', 'aal', 'aal1', 'session_id', '50000000-0000-0000-0000-00000000000' || p_quem)::text, true)
$$;
grant execute on function pg_temp.entrar(int) to authenticated;
create function pg_temp.numeros(p_contrato uuid) returns text language sql as $$
  select string_agg(numero || ':' || to_char(vencimento, 'MM') || case when excluido_em is null then '' else 'x' end, ',' order by numero)
  from public.contrato_parcelas where contrato_id = p_contrato
$$;
grant execute on function pg_temp.numeros(uuid) to authenticated;

-- Dado um contrato numerado do jeito antigo: a parcela 1 excluída e as quatro seguintes com 2 a 5 (como o banco fazia).
insert into public.contrato_parcelas (id, contrato_id, vencimento, valor, criado_por) values
  ('f0000000-0000-0000-0000-000000000010', 'c0000000-0000-0000-0000-000000000002', date '2026-12-10', 1000, 'a0000000-0000-0000-0000-000000000001');
update public.contrato_parcelas set excluido_em = now() where id = 'f0000000-0000-0000-0000-000000000010';
insert into public.contrato_parcelas (id, contrato_id, vencimento, valor, criado_por, recebida_em, recebido) values
  ('f0000000-0000-0000-0000-000000000011', 'c0000000-0000-0000-0000-000000000002', date '2027-01-10', 1000, 'a0000000-0000-0000-0000-000000000001', date '2027-01-10', 1000);
insert into public.contrato_parcelas (id, contrato_id, vencimento, valor, criado_por) values
  ('f0000000-0000-0000-0000-000000000012', 'c0000000-0000-0000-0000-000000000002', date '2027-02-10', 1000, 'a0000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000013', 'c0000000-0000-0000-0000-000000000002', date '2027-03-10', 1000, 'a0000000-0000-0000-0000-000000000001');
-- Os números antigos, de propósito: a excluída em 1 e as outras de 2 a 4.
update public.contrato_parcelas set numero = numero + 100 where contrato_id = 'c0000000-0000-0000-0000-000000000002';
update public.contrato_parcelas set numero = case id when 'f0000000-0000-0000-0000-000000000010' then 1 when 'f0000000-0000-0000-0000-000000000011' then 2
  when 'f0000000-0000-0000-0000-000000000012' then 3 else 4 end where contrato_id = 'c0000000-0000-0000-0000-000000000002';

-- Quando a correção roda nesse contrato, então ele mostra 1 a 3, e a parcela importada como paga continua a mesma, com o recebido.
select lives_ok($$ select privado.numerar_parcelas('c0000000-0000-0000-0000-000000000002') $$, 'A correção roda no contrato antigo');
select is(pg_temp.numeros('c0000000-0000-0000-0000-000000000002'), '1:01,2:02,3:03,4:12x', 'As que valem são 1 a 3, e a excluída fica depois');
select is((select (numero, recebida_em, recebido)::text from public.contrato_parcelas where id = 'f0000000-0000-0000-0000-000000000011'), '(1,2027-01-10,1000)',
  'A parcela paga continua a mesma, com o que foi recebido');

select pg_temp.entrar(1);
set local role authenticated;

-- Quando a responsável lança uma parcela 1 e a exclui, e depois gera as 4 parcelas, então elas são 1 a 4, sem contar a excluída.
select lives_ok($$ insert into public.contrato_parcelas (contrato_id, vencimento, valor, criado_por)
  values ('c0000000-0000-0000-0000-000000000001', date '2026-12-10', 1000, 'a0000000-0000-0000-0000-000000000001') $$, 'Lança a parcela à mão');
select lives_ok($$ update public.contrato_parcelas set excluido_em = now() where contrato_id = 'c0000000-0000-0000-0000-000000000001' $$, 'Exclui a parcela');
select is(public.contrato_gerar_parcelas('c0000000-0000-0000-0000-000000000001'), 4, 'Gera as 4 parcelas');
select is(pg_temp.numeros('c0000000-0000-0000-0000-000000000001'), '1:01,2:02,3:03,4:04,5:12x', 'As geradas são 1 a 4, e a excluída fica depois');

-- Quando exclui a parcela 2 e ela volta pelo Desfazer, então retoma o lugar, sem repetir número.
select lives_ok($$ update public.contrato_parcelas set excluido_em = now() where contrato_id = 'c0000000-0000-0000-0000-000000000001' and numero = 2 $$, 'Exclui a parcela 2');
select is(pg_temp.numeros('c0000000-0000-0000-0000-000000000001'), '1:01,2:03,3:04,4:02x,5:12x', 'Sem a 2, as outras são 1 a 3');
select ok((select alteracoes ? 'Parcela 2' from public.contrato_parcelas_historico where alteracoes -> 'Parcela 2' ->> 'para' = 'Excluída'), 'O histórico diz o número que ela tinha');
select lives_ok($$ update public.contrato_parcelas set excluido_em = null where contrato_id = 'c0000000-0000-0000-0000-000000000001' and vencimento = date '2027-02-10' $$, 'Devolve a parcela');
select is(pg_temp.numeros('c0000000-0000-0000-0000-000000000001'), '1:01,2:02,3:03,4:04,5:12x', 'Ela volta a ser a 2');

-- Quando quem está logado tenta renumerar direto, então o banco recusa: só os gatilhos renumeram.
select throws_ok($$ select privado.numerar_parcelas('c0000000-0000-0000-0000-000000000001') $$, '42501', null, 'A função interna não é aberta');

select * from finish();
rollback;
