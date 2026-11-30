-- =====================================================================
-- Refazer as parcelas em aberto quando o valor do contrato muda (#447)
--   As parcelas nascem uma vez só, na assinatura. Quando o valor, a entrada, a quantidade de parcelas, os descontos ou o primeiro
--   pagamento mudam num contrato já assinado, o responsável ou um administrador pode refazê-las: as a receber saem (exclusão suave,
--   como excluir à mão) e nascem as novas. As recebidas e as importadas como pagas nunca mudam.
--   A conta é a de parcelasRefeitas em app/src/regras/parcelas.ts: o valor menos os descontos menos o já recebido (ou importado como
--   pago), dividido pelas parcelas que faltam (as do contrato menos as já recebidas). Sem nada recebido, a entrada vale e as parcelas
--   começam no primeiro pagamento (ou na assinatura, ou hoje), como na assinatura. Com algo recebido, não há entrada, e as novas começam
--   no vencimento da primeira em aberto; sem nenhuma em aberto, no primeiro pagamento, contando um mês por parcela já recebida. O
--   centavo que sobra da divisão vai na última.
--   O "Desfazer" devolve as que saíram e exclui as novas (contrato_desfazer_refazer), com as mesmas regras de acesso.
--   O aviso de Honorários sem parcelas passa a dizer o motivo certo (contrato_parcelas_motivo_do_vazio).
--   Só acrescenta (funções novas): a versão anterior do site continua funcionando, sem a pergunta.
-- =====================================================================

-- As parcelas de um total, como em privado.gerar_parcelas: a entrada é a primeira, o resto se divide nas seguintes, e o que sobra da
-- divisão vai na última. Devolve os ids das novas, na ordem.
create function privado.lancar_parcelas(k public.contratos, p_total bigint, p_entrada bigint, p_n integer, p_primeiro date) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_resto bigint := p_total - p_entrada;
  v_partes bigint; v_base bigint; v_quantas integer := 0; v_ids uuid[] := '{}'; v_id uuid;
begin
  v_partes := least(case when p_entrada > 0 then case when v_resto > 0 then greatest(p_n - 1, 1) else 0 end else p_n end, v_resto);
  v_base := case when v_partes > 0 then v_resto / v_partes else 0 end;
  if p_entrada > 0 then
    insert into public.contrato_parcelas (contrato_id, vencimento, valor, criado_por)
    values (k.id, p_primeiro, p_entrada, coalesce(auth.uid(), k.criado_por)) returning id into v_id;
    v_ids := v_ids || v_id;
    v_quantas := 1;
  end if;
  for i in 1 .. v_partes loop
    insert into public.contrato_parcelas (contrato_id, vencimento, valor, criado_por)
    values (k.id, (p_primeiro + make_interval(months => v_quantas))::date, case when i = v_partes then v_resto - v_base * (v_partes - 1) else v_base end,
            coalesce(auth.uid(), k.criado_por)) returning id into v_id;
    v_ids := v_ids || v_id;
    v_quantas := v_quantas + 1;
  end loop;
  return v_ids;
end $$;
revoke execute on function privado.lancar_parcelas(public.contratos, bigint, bigint, integer, date) from public, anon, authenticated;

-- Quem pode refazer ou desfazer: o responsável ou um administrador, no contrato já assinado que gera parcelas sozinho.
create function privado.contrato_para_refazer(p_contrato uuid) returns public.contratos
language plpgsql security definer set search_path = '' as $$
declare k public.contratos;
begin
  if not privado.cuido_do_contrato(p_contrato) then
    raise exception 'Só o responsável pelo contrato ou um administrador refaz as parcelas.' using errcode = '42501';
  end if;
  select * into k from public.contratos where id = p_contrato for update;
  if not privado.contrato_ja_assinado(k) then raise exception 'Este contrato ainda não foi assinado. As parcelas nascem na coluna de assinado.'; end if;
  if k.categoria in ('quota_litis', 'sucumbencia', 'pro_bono') then raise exception 'Este contrato não gera parcelas sozinho: lance cada uma à mão.'; end if;
  perform pg_advisory_xact_lock(hashtext('contrato_parcelas:' || p_contrato));
  return k;
end $$;
revoke execute on function privado.contrato_para_refazer(uuid) from public, anon, authenticated;

create function public.contrato_refazer_parcelas(p_contrato uuid) returns jsonb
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

-- O "Desfazer": as novas saem e as que saíram voltam. Só parcelas deste contrato, e nenhuma nova que já foi recebida.
create function public.contrato_desfazer_refazer(p_contrato uuid, p_excluidas uuid[], p_novas uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.contratos := privado.contrato_para_refazer(p_contrato);
begin
  if exists (select 1 from public.contrato_parcelas where (id = any(p_excluidas) or id = any(p_novas)) and contrato_id <> p_contrato) then
    raise exception 'Estas parcelas não são deste contrato.';
  end if;
  if exists (select 1 from public.contrato_parcelas where id = any(p_novas) and excluido_em is null and (recebimento_id is not null or recebida_em is not null)) then
    raise exception 'Uma das parcelas novas já foi recebida. Estorne o recebimento antes de desfazer.';
  end if;
  update public.contrato_parcelas set excluido_em = now() where id = any(p_novas) and excluido_em is null;
  update public.contrato_parcelas set excluido_em = null where id = any(p_excluidas) and excluido_em is not null;
  insert into public.contrato_parcelas_historico (escritorio_id, contrato_id, alteracoes, feito_por)
  values (k.escritorio_id, k.id, jsonb_build_object('Parcelas', jsonb_build_object('de', null, 'para', 'refazer desfeito: voltaram as de antes')), auth.uid());
end $$;
revoke execute on function public.contrato_desfazer_refazer(uuid, uuid[], uuid[]) from public, anon;
grant execute on function public.contrato_desfazer_refazer(uuid, uuid[], uuid[]) to authenticated;

-- Por que o contrato assinado está sem parcelas: as que havia foram excluídas; ele chegou à assinatura com o financeiro ligado, mas
-- sem valor (a marca de privado.contratos_com_parcelas nasceu na mesma hora da mudança de coluna, no histórico do contrato); ou foi
-- assinado antes de o financeiro existir (a marca nasceu ao ligar o módulo). Para quem não cuida do contrato, nada.
create function public.contrato_parcelas_motivo_do_vazio(p_contrato uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not privado.cuido_do_contrato(p_contrato) then null
    when exists (select 1 from public.contrato_parcelas where contrato_id = p_contrato) then 'excluidas'
    when exists (select 1 from privado.contratos_com_parcelas c
                 join public.contrato_historico h on h.contrato_id = c.contrato_id and h.em = c.em and h.alteracoes ? 'etapa'
                 where c.contrato_id = p_contrato) then 'sem_valor'
    else 'antes_do_financeiro'
  end
$$;
revoke execute on function public.contrato_parcelas_motivo_do_vazio(uuid) from public, anon;
grant execute on function public.contrato_parcelas_motivo_do_vazio(uuid) to authenticated;
