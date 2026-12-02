-- Refazer as parcelas em aberto quando o valor do contrato muda (#447). Roda num banco local: supabase db start && supabase test db
-- Padrão dos testes (Dado / Quando / Então): veja app/TESTES.md. Tudo fica numa transação desfeita no fim.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Dado um escritório com o financeiro ligado, a responsável Ana, o advogado Beto (que não cuida do contrato), uma administradora e
-- outro escritório com o seu administrador.
insert into public.escritorios (id, nome, slug, modulos) values
  ('e0000000-0000-0000-0000-000000000001', 'Escritório de teste', 'teste-refazer', '{"contratos": true, "financeiro": true}'),
  ('e0000000-0000-0000-0000-000000000002', 'Outro escritório', 'teste-refazer-outro', '{"contratos": true, "financeiro": true}');
insert into public.convites (escritorio_id, email, nome, papel, codigo_hash, link_criado_em) values
  ('e0000000-0000-0000-0000-000000000001', 'admin@exemplo.test', 'Admin', 'master', privado.resumo_codigo('c0'), now()),
  ('e0000000-0000-0000-0000-000000000001', 'ana@exemplo.test', 'Ana', 'usuario', privado.resumo_codigo('c1'), now()),
  ('e0000000-0000-0000-0000-000000000001', 'beto@exemplo.test', 'Beto', 'usuario', privado.resumo_codigo('c2'), now()),
  ('e0000000-0000-0000-0000-000000000002', 'outro@exemplo.test', 'Outro', 'master', privado.resumo_codigo('c3'), now());
insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('a0000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@exemplo.test', '{"convite":"c0"}', now(), now()),
  ('a0000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'ana@exemplo.test', '{"convite":"c1"}', now(), now()),
  ('a0000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'beto@exemplo.test', '{"convite":"c2"}', now(), now()),
  ('a0000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'outro@exemplo.test', '{"convite":"c3"}', now(), now());
insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('50000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', now(), now()),
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', now(), now()),
  ('50000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', now(), now()),
  ('50000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000003', now(), now());
insert into public.pessoas (id, escritorio_id, tipo, nome, documento) values
  ('b0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'pf', 'Ana', '52998224725'),
  ('b0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'pf', 'Cliente', '11144477735');
update public.perfis set pessoa_id = 'b0000000-0000-0000-0000-000000000001' where id = 'a0000000-0000-0000-0000-000000000001';
-- Dois contratos assinados de 3 parcelas: um sem valor (por isso sem parcelas) e um de 900,00 com a parcela 1 importada como paga; e um
-- de quota litis, que não gera parcelas sozinho.
insert into public.contratos (id, escritorio_id, cliente_id, responsavel_id, servico, categoria, percentual_escritorio, valor, parcelas, assinado_em, primeiro_pagamento) values
  ('c0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Serviço', 'pro_labore', 30, null, 3, date '2026-11-01', date '2027-01-10'),
  ('c0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Serviço', 'pro_labore', 30, 900, 3, date '2026-11-01', date '2027-01-10'),
  ('c0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Serviço', 'quota_litis', 30, 900, 3, date '2026-11-01', date '2027-01-10');
insert into public.contrato_parcelas (id, contrato_id, vencimento, valor, criado_por, recebida_em, recebido) values
  ('f0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', date '2027-01-10', 30000, 'a0000000-0000-0000-0000-000000000001', date '2027-01-10', 30000);
insert into public.contrato_parcelas (id, contrato_id, vencimento, valor, criado_por) values
  ('f0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', date '2027-02-15', 30000, 'a0000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000002', date '2027-03-15', 30000, 'a0000000-0000-0000-0000-000000000001');
create function pg_temp.entrar(p_quem int) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'a0000000-0000-0000-0000-00000000000' || p_quem, 'role', 'authenticated', 'aal', 'aal1', 'session_id', '50000000-0000-0000-0000-00000000000' || p_quem)::text, true)
$$;
grant execute on function pg_temp.entrar(int) to authenticated;
create function pg_temp.parcelas(p_contrato uuid) returns text language sql as $$
  select string_agg(numero || ':' || vencimento || ':' || valor || case when recebida_em is null then '' else ':paga' end, ',' order by numero)
  from public.contrato_parcelas where contrato_id = p_contrato and excluido_em is null
$$;
grant execute on function pg_temp.parcelas(uuid) to authenticated;
create temp table refeitas (contrato uuid, r jsonb);
grant all on refeitas to authenticated;

-- Quando alguém de outro escritório ou quem não cuida do contrato tenta refazer ou desfazer, então o banco recusa.
select pg_temp.entrar(3);
set local role authenticated;
select throws_ok($$ select public.contrato_refazer_parcelas('c0000000-0000-0000-0000-000000000002') $$, '42501', null, 'Outro escritório não refaz');
select throws_ok($$ select public.contrato_desfazer_refazer('c0000000-0000-0000-0000-000000000002', '{}', '{}') $$, '42501', null, 'Outro escritório não desfaz');
select is(public.contrato_parcelas_motivo_do_vazio('c0000000-0000-0000-0000-000000000001'), null, 'Outro escritório não sabe o motivo');
reset role;
select pg_temp.entrar(2);
set local role authenticated;
select throws_ok($$ select public.contrato_refazer_parcelas('c0000000-0000-0000-0000-000000000002') $$, '42501', null, 'Quem não cuida do contrato não refaz');
select throws_ok($$ select public.contrato_desfazer_refazer('c0000000-0000-0000-0000-000000000002', '{}', '{}') $$, '42501', null, 'Quem não cuida do contrato não desfaz');
reset role;

-- Dado o contrato sem valor e sem parcelas, quando a responsável põe o valor e refaz, então as parcelas nascem com o valor novo.
select pg_temp.entrar(1);
set local role authenticated;
select is(public.contrato_parcelas_motivo_do_vazio('c0000000-0000-0000-0000-000000000001'), 'antes_do_financeiro', 'Sem a marca da assinatura, o motivo é o financeiro');
update public.contratos set valor = 1000 where id = 'c0000000-0000-0000-0000-000000000001';
insert into refeitas select 'c0000000-0000-0000-0000-000000000001', public.contrato_refazer_parcelas('c0000000-0000-0000-0000-000000000001');
select is(pg_temp.parcelas('c0000000-0000-0000-0000-000000000001'), '1:2027-01-10:33333,2:2027-02-10:33333,3:2027-03-10:33334', 'Nascem as 3 parcelas do valor novo');

-- Dado a parcela 1 paga e as outras em aberto, quando o valor sobe para 1.200,00 e a responsável refaz, então a 1 fica e as outras dividem o
-- que falta, a partir do vencimento da primeira em aberto.
update public.contratos set valor = 1200 where id = 'c0000000-0000-0000-0000-000000000002';
insert into refeitas select 'c0000000-0000-0000-0000-000000000002', public.contrato_refazer_parcelas('c0000000-0000-0000-0000-000000000002');
select is(pg_temp.parcelas('c0000000-0000-0000-0000-000000000002'), '1:2027-01-10:30000:paga,2:2027-02-15:45000,3:2027-03-15:45000', 'A paga fica, e as outras são refeitas');
select is((select jsonb_array_length(r -> 'excluidas') || '/' || jsonb_array_length(r -> 'novas') from refeitas where contrato = 'c0000000-0000-0000-0000-000000000002'), '2/2',
  'Devolve as que saíram e as novas, para o Desfazer');
select is((select count(*)::int from public.contrato_parcelas where contrato_id = 'c0000000-0000-0000-0000-000000000002' and excluido_em is not null), 2, 'As antigas ficam excluídas, não apagadas');
select ok((select bool_or(alteracoes -> 'Parcelas' ->> 'para' like 'refeitas: 2 somando R$ 900,00') from public.contrato_parcelas_historico where contrato_id = 'c0000000-0000-0000-0000-000000000002'),
  'O refazer fica no histórico das parcelas');

-- Quando quem não cuida do contrato tenta desfazer com os ids certos, então o banco recusa.
reset role;
select pg_temp.entrar(2);
set local role authenticated;
select throws_ok($$ select public.contrato_desfazer_refazer('c0000000-0000-0000-0000-000000000002', array(select jsonb_array_elements_text(r -> 'excluidas'))::uuid[],
  array(select jsonb_array_elements_text(r -> 'novas'))::uuid[]) from refeitas where contrato = 'c0000000-0000-0000-0000-000000000002' $$, '42501', null, 'Quem não cuida do contrato não desfaz');
reset role;

-- Quando a responsável clica em Desfazer, então as parcelas antigas voltam e as novas saem.
select pg_temp.entrar(1);
set local role authenticated;
select lives_ok($$ select public.contrato_desfazer_refazer('c0000000-0000-0000-0000-000000000002', array(select jsonb_array_elements_text(r -> 'excluidas'))::uuid[],
  array(select jsonb_array_elements_text(r -> 'novas'))::uuid[]) from refeitas where contrato = 'c0000000-0000-0000-0000-000000000002' $$, 'A responsável desfaz');
select is(pg_temp.parcelas('c0000000-0000-0000-0000-000000000002'), '1:2027-01-10:30000:paga,2:2027-02-15:30000,3:2027-03-15:30000', 'As antigas voltam, com os mesmos números');

-- Quando tenta desfazer com parcelas de outro contrato, então o banco recusa.
select throws_ok($$ select public.contrato_desfazer_refazer('c0000000-0000-0000-0000-000000000002', '{}', array(select jsonb_array_elements_text(r -> 'novas'))::uuid[])
  from refeitas where contrato = 'c0000000-0000-0000-0000-000000000001' $$, null, 'Estas parcelas não são deste contrato.', 'Só parcelas do próprio contrato');

-- Quando o valor baixa a menos do que já foi pago, então o banco recusa, diz quanto já foi recebido, e nada muda (#451).
update public.contratos set valor = 200 where id = 'c0000000-0000-0000-0000-000000000002';
select throws_ok($$ select public.contrato_refazer_parcelas('c0000000-0000-0000-0000-000000000002') $$, null,
  'O valor do contrato ficou menor que o já recebido (R$ 300,00). Confira o valor.', 'Valor menor que o recebido é recusado');
select is(pg_temp.parcelas('c0000000-0000-0000-0000-000000000002'), '1:2027-01-10:30000:paga,2:2027-02-15:30000,3:2027-03-15:30000', 'Recusado, as parcelas ficam como estavam');

-- Quando o valor baixa até o que já foi pago, então as em aberto saem e nenhuma nasce.
update public.contratos set valor = 300 where id = 'c0000000-0000-0000-0000-000000000002';
select is((select jsonb_array_length(public.contrato_refazer_parcelas('c0000000-0000-0000-0000-000000000002') -> 'novas')), 0, 'Nada falta receber: nenhuma nova');
select is(pg_temp.parcelas('c0000000-0000-0000-0000-000000000002'), '1:2027-01-10:30000:paga', 'Só a paga fica');

-- Quando o contrato não gera parcelas sozinho, então o banco recusa refazer.
select throws_ok($$ select public.contrato_refazer_parcelas('c0000000-0000-0000-0000-000000000003') $$, null, 'Este contrato não gera parcelas sozinho: lance cada uma à mão.',
  'Quota litis não refaz');

-- O administrador também refaz.
reset role;
select pg_temp.entrar(0);
set local role authenticated;
update public.contratos set valor = 600 where id = 'c0000000-0000-0000-0000-000000000002';
select is((select jsonb_array_length(public.contrato_refazer_parcelas('c0000000-0000-0000-0000-000000000002') -> 'novas')), 2, 'O administrador refaz');
select is(pg_temp.parcelas('c0000000-0000-0000-0000-000000000002'), '1:2027-01-10:30000:paga,2:2027-02-10:15000,3:2027-03-10:15000',
  'Sem parcela em aberto, começam no primeiro pagamento, um mês adiante por parcela paga');

-- Dado um contrato cujas parcelas foram todas excluídas, quando a seção pergunta o motivo, então é a exclusão.
update public.contrato_parcelas set excluido_em = now() where contrato_id = 'c0000000-0000-0000-0000-000000000001';
select is(public.contrato_parcelas_motivo_do_vazio('c0000000-0000-0000-0000-000000000001'), 'excluidas', 'As que havia foram excluídas');

-- Dado um contrato sem valor que chega à coluna de assinado com o financeiro ligado, quando a seção pergunta o motivo, então é o valor.
reset role;
insert into public.contratos (id, escritorio_id, cliente_id, responsavel_id, servico, categoria, percentual_escritorio, valor, parcelas) values
  ('c0000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Serviço', 'pro_labore', 30, null, 3);
update public.contratos set etapa_id = (select id from public.quadro_colunas where escritorio_id = 'e0000000-0000-0000-0000-000000000001' and modulo = 'contratos' and marco = 'assinado') where id = 'c0000000-0000-0000-0000-000000000004';
select pg_temp.entrar(1);
set local role authenticated;
select is(public.contrato_parcelas_motivo_do_vazio('c0000000-0000-0000-0000-000000000004'), 'sem_valor', 'Assinado sem valor');

select * from finish();
rollback;
