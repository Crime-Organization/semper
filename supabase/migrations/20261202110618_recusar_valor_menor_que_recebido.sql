-- =====================================================================
-- Recusar refazer as parcelas quando o valor fica menor que o já recebido (#451)
--   Antes, com o valor do contrato (menos os descontos) abaixo do que já foi recebido, o refazer tirava as parcelas em aberto e não
--   lançava nenhuma, o que quase sempre era um valor digitado errado. Agora o banco recusa e diz quanto já foi recebido; nada muda.
--   Valor igual ao recebido continua como antes: as em aberto saem e nenhuma nasce.
--   A mesma regra está em parcelasRefeitas (app/src/regras/parcelas.ts), com a mesma mensagem (erroDoValorMenor).
--   Só acrescenta: troca o corpo da função, com a mesma assinatura e as mesmas permissões. A versão anterior do site continua funcionando
--   (ela já mostra o erro do banco no aviso).
-- =====================================================================

create or replace function public.contrato_refazer_parcelas(p_contrato uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.contratos := privado.contrato_para_refazer(p_contrato);
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_recebidas integer; v_recebido bigint; v_abertas uuid[]; v_primeira_aberta date;
  v_falta bigint; v_faltam integer; v_entrada bigint; v_primeiro date; v_novas uuid[] := '{}';
begin
  select count(*), coalesce(sum(coalesce(recebido, valor)), 0) into v_recebidas, v_recebido
    from public.contrato_parcelas where contrato_id = p_contrato and excluido_em is null and (recebimento_id is not null or recebida_em is not null);
  select coalesce(array_agg(id order by vencimento, numero), '{}'), min(vencimento) into v_abertas, v_primeira_aberta
    from public.contrato_parcelas where contrato_id = p_contrato and excluido_em is null and recebimento_id is null and recebida_em is null;
  v_falta := round(coalesce(k.valor, 0) * 100) - round(coalesce(k.descontos, 0) * 100) - v_recebido;
  v_faltam := greatest(greatest(coalesce(k.parcelas, 1), 1) - v_recebidas, 1);
  v_entrada := case when v_recebidas = 0 then least(round(coalesce(k.entrada, 0) * 100), greatest(v_falta, 0)) else 0 end;
  v_primeiro := case when v_recebidas > 0 and v_primeira_aberta is not null then v_primeira_aberta
    else (coalesce(k.primeiro_pagamento, k.assinado_em, v_hoje) + make_interval(months => v_recebidas))::date end;
  if v_primeiro not between date '2000-01-01' and date '2100-12-31' then raise exception 'Confira a data do primeiro pagamento.'; end if;
  if v_falta < 0 then
    raise exception 'O valor do contrato ficou menor que o já recebido (%). Confira o valor.', privado.em_reais(v_recebido);
  end if;

  update public.contrato_parcelas set excluido_em = now() where id = any(v_abertas);
  if v_falta > 0 then v_novas := privado.lancar_parcelas(k, v_falta, v_entrada, v_faltam, v_primeiro); end if;
  insert into privado.contratos_com_parcelas (contrato_id) values (p_contrato) on conflict do nothing;
  insert into public.contrato_parcelas_historico (escritorio_id, contrato_id, alteracoes, feito_por)
  values (k.escritorio_id, k.id, jsonb_build_object('Parcelas', jsonb_build_object(
    'de', cardinality(v_abertas) || ' em aberto',
    'para', 'refeitas: ' || cardinality(v_novas) || ' somando ' || privado.em_reais(greatest(v_falta, 0)))), auth.uid());
  return jsonb_build_object('excluidas', to_jsonb(v_abertas), 'novas', to_jsonb(v_novas));
end $$;
revoke execute on function public.contrato_refazer_parcelas(uuid) from public, anon;
grant execute on function public.contrato_refazer_parcelas(uuid) to authenticated;
