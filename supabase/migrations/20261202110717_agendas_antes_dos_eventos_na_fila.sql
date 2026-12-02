-- =====================================================================
-- Na fila do Google, criar as agendas antes dos eventos (#452)
--   Ao ligar as agendas, todos os itens em aberto entram na fila de uma vez, antes do pedido que cria e compartilha as agendas
--   (assunto 'agendas'). Como a fila andava pela ordem do pedido, a execução gastava o limite com eventos que ainda não tinham
--   agenda para ir, e as agendas demoravam várias rodadas para nascer. Agora o pedido das agendas vem primeiro; o resto segue a
--   ordem de antes (menos tentativas primeiro, depois o mais antigo).
--   Só acrescenta: troca só o "order by" da função, com a mesma assinatura e as mesmas permissões (o "create or replace" as mantém).
-- =====================================================================

-- Os pedidos a fazer agora (de um escritório, ou de todos), já reservados para esta execução por 10 minutos (mais que o
-- tempo máximo de uma função do servidor) e com mais uma tentativa contada. Só de escritórios com as agendas ligadas e
-- autorizadas, sem problema de autorização. O pedido das agendas vem primeiro (os eventos precisam delas); depois, quem tem
-- menos tentativas. Vem com a conta ligada agora.
create or replace function public.agendas_google_pendentes(p_escritorio uuid, p_limite integer)
returns table (id uuid, escritorio_id uuid, assunto text, item_id uuid, versao integer, tentativas integer, conta_email text)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with devidos as (
    select f.id from public.agendas_google_fila f
    join privado.ligacoes l on l.escritorio_id = f.escritorio_id and l.perfil_id is null and l.provedor = 'google'
    where l.agendas_ativas and l.agendas_problema is null and privado.agenda_autorizada(l.escopos)
      and f.proxima_em <= now() and (f.em_andamento_ate is null or f.em_andamento_ate < now())
      and (p_escritorio is null or f.escritorio_id = p_escritorio)
    order by f.assunto <> 'agendas', f.tentativas, f.pedido_em
    limit greatest(coalesce(p_limite, 0), 0)
    for update of f skip locked
  ), reservados as (
    update public.agendas_google_fila f set em_andamento_ate = now() + interval '10 minutes', tentativas = f.tentativas + 1
    from devidos d where f.id = d.id
    returning f.id, f.escritorio_id, f.assunto, f.item_id, f.versao, f.tentativas
  )
  select r.id, r.escritorio_id, r.assunto, r.item_id, r.versao, r.tentativas, l.conta_email
  from reservados r
  join privado.ligacoes l on l.escritorio_id = r.escritorio_id and l.perfil_id is null and l.provedor = 'google';
end $$;
