-- =====================================================================
-- O filtro "Geral" das Tarefas traz também as tarefas avulsas antigas, sem demanda (#448, decisão do dono de 30/11)
--   Desde a demanda contínua (#313, 20261123003418_demanda_continua.sql), a tarefa nova sem demanda entra na contínua do grupo de
--   quem a cria ou na Geral. As avulsas de antes ficaram sem demanda nenhuma (demanda_id nulo e demanda_ids vazio) e não apareciam
--   em filtro nenhum de grupo. Agora a opção "Geral" (p_geral) traz, além das tarefas da contínua Geral, essas tarefas sem demanda.
--   A função continua rodando como quem chama: o filtro só escolhe entre as tarefas que a pessoa já vê. Quem vê o quê não muda.
--
-- Só acrescenta: public.tarefas_do_filtro_de_grupo com a mesma assinatura (create or replace) e o mesmo resultado sem a Geral.
-- public.tarefas_dos_grupos (da versão anterior do site) a chama com p_geral = false e segue igual.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.tarefas_do_filtro_de_grupo(p_grupos uuid[], p_geral boolean)
 RETURNS SETOF tarefas
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with d as (select privado.demandas_do_filtro(p_grupos, p_geral) as ids)
  select t.* from public.tarefas t, d
  where t.grupos && p_grupos
     or t.demanda_id = any (d.ids)
     or t.demanda_ids && d.ids
     -- A Geral: também as avulsas antigas, sem demanda nenhuma (#448)
     or (coalesce(p_geral, false) and t.demanda_id is null and cardinality(t.demanda_ids) = 0)
$function$;
