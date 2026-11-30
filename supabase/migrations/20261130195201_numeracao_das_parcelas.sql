-- =====================================================================
-- A numeração das parcelas sem contar as excluídas (#446)
--   Antes, a parcela nova ganhava o maior número do contrato mais um, contando as excluídas: num contrato de 4 parcelas em que uma
--   parcela 1 foi lançada e excluída, as 4 geradas depois apareciam como 2/5 a 5/5.
--   Agora as parcelas que valem são numeradas 1, 2, 3… pela ordem do vencimento (no mesmo dia, pela ordem de antes), e as excluídas
--   ficam com os números seguintes, fora do caminho. A conta é refeita sempre que uma parcela nasce, é excluída, volta ou muda de
--   vencimento; a parcela que volta pelo "Desfazer" retoma o lugar pelo vencimento, sem repetir número. É a mesma conta de
--   numerarParcelas em app/src/regras/parcelas.ts.
--   Os recebimentos ligam pela parcela (parcela_id), não pelo número: continuam ligados à mesma parcela. O que já foi escrito com o
--   número antigo (o histórico, a descrição no caixa) fica como estava.
--   Só acrescenta (uma função, dois gatilhos e a nova versão do histórico, com a mesma assinatura): a versão anterior do site continua
--   funcionando, porque ela só lê o número. No fim, os contratos que já existem são renumerados.
-- =====================================================================

-- A numeração de um contrato. Em duas passadas, porque o número não se repete no contrato: primeiro as que mudam saem para além do
-- maior número, depois vão para o lugar certo. Só as que mudam são gravadas.
create function privado.numerar_parcelas(p_contrato uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ordem uuid[]; v_maior integer;
begin
  perform pg_advisory_xact_lock(hashtext('contrato_parcelas:' || p_contrato));
  select array_agg(id order by excluido_em is not null, case when excluido_em is null then vencimento end, numero, id), max(numero)
    into v_ordem, v_maior
    from public.contrato_parcelas where contrato_id = p_contrato;
  if v_ordem is null then return; end if;
  update public.contrato_parcelas set numero = numero + v_maior
    where contrato_id = p_contrato and numero <> array_position(v_ordem, id);
  update public.contrato_parcelas set numero = array_position(v_ordem, id)
    where contrato_id = p_contrato and numero > v_maior;
end $$;
revoke execute on function privado.numerar_parcelas(uuid) from public, anon, authenticated;

create function privado.renumerar_parcelas() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.numerar_parcelas(new.contrato_id);
  return null;
end $$;
-- O nome começa por "arrumar" para rodar antes do histórico (os gatilhos de mesmo momento rodam pela ordem do nome): assim o histórico
-- já vê o número certo da parcela que nasceu ou voltou.
create trigger arrumar_numeros_nova after insert on public.contrato_parcelas
  for each row execute function privado.renumerar_parcelas();
create trigger arrumar_numeros after update of excluido_em, vencimento on public.contrato_parcelas
  for each row when (old.excluido_em is distinct from new.excluido_em or old.vencimento is distinct from new.vencimento)
  execute function privado.renumerar_parcelas();

-- O histórico diz o número como a pessoa o via: o de antes ao excluir e ao mudar; o novo para a parcela que nasceu ou voltou.
create or replace function privado.historico_parcela() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a jsonb := '{}';
  v_nome text := 'Parcela ' || case when tg_op = 'INSERT' or (old.excluido_em is not null and new.excluido_em is null)
    then coalesce((select numero from public.contrato_parcelas where id = new.id), new.numero) else old.numero end;
begin
  if tg_op = 'INSERT' then
    a := jsonb_build_object(v_nome, jsonb_build_object('de', null, 'para', privado.em_reais(new.valor) || ', vence em ' || to_char(new.vencimento, 'DD/MM/YYYY')));
  else
    if new.valor is distinct from old.valor then
      a := a || jsonb_build_object(v_nome || ': valor', jsonb_build_object('de', privado.em_reais(old.valor), 'para', privado.em_reais(new.valor)));
    end if;
    if new.vencimento is distinct from old.vencimento then
      a := a || jsonb_build_object(v_nome || ': vencimento', jsonb_build_object('de', to_char(old.vencimento, 'DD/MM/YYYY'), 'para', to_char(new.vencimento, 'DD/MM/YYYY')));
    end if;
    if new.excluido_em is distinct from old.excluido_em then
      a := a || jsonb_build_object(v_nome, jsonb_build_object('de', null, 'para', case when new.excluido_em is null then 'Devolvida' else 'Excluída' end));
    end if;
    if new.recebimento_id is distinct from old.recebimento_id then
      a := a || jsonb_build_object(v_nome, jsonb_build_object('de', null, 'para', case when new.recebimento_id is null then 'Recebimento estornado'
        else 'Recebida em ' || to_char(new.recebida_em, 'DD/MM/YYYY') || ': ' || privado.em_reais(new.recebido) end));
    elsif new.recebimento_id is null then
      if new.recebida_em is distinct from old.recebida_em then
        a := a || jsonb_build_object(v_nome || ': data recebida', jsonb_build_object('de', to_char(old.recebida_em, 'DD/MM/YYYY'), 'para', to_char(new.recebida_em, 'DD/MM/YYYY')));
      end if;
      if new.recebido is distinct from old.recebido then
        a := a || jsonb_build_object(v_nome || ': valor recebido', jsonb_build_object('de', privado.em_reais(old.recebido), 'para', privado.em_reais(new.recebido)));
      end if;
    end if;
  end if;
  if a <> '{}' then
    insert into public.contrato_parcelas_historico (escritorio_id, contrato_id, alteracoes, feito_por) values (new.escritorio_id, new.contrato_id, a, auth.uid());
  end if;
  return null;
end $$;

-- Os contratos que já existem passam a mostrar a numeração certa.
select privado.numerar_parcelas(contrato_id) from (select distinct contrato_id from public.contrato_parcelas) x;
