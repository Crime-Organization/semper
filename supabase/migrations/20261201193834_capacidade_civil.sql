-- =====================================================================
-- Capacidade civil da pessoa física (#444)
--   Código Civil, com o Estatuto da Pessoa com Deficiência (Lei 13.146/2015).
--   A capacidade escolhida no cadastro fica em pessoas.capacidade; a menoridade
--   sai da data de nascimento (app/src/regras/capacidade.ts), e "emancipado"
--   tira o menor de 16 a 18 anos da incapacidade.
--   Quem acompanha o incapaz é uma pessoa cadastrada, ligada por vínculo:
--   o representante (o tipo "Representante legal de", que já existe), o
--   assistente, o curador e os apoiadores (tipos novos, abaixo).
--   Só acrescenta: a versão anterior do site continua funcionando (não lê nem
--   grava as colunas novas, e os tipos novos são vínculos como os outros).
-- =====================================================================

alter table public.pessoas
  add column capacidade text check (capacidade in
    ('plena', 'menor_16', 'menor_16_18', 'curatela', 'ebrio', 'impedido', 'prodigo', 'apoio')),
  add column emancipado boolean not null default false;

comment on column public.pessoas.capacidade is 'Capacidade civil escolhida no cadastro (nulo: não informada). A menoridade sai da data de nascimento.';
comment on column public.pessoas.emancipado is 'Menor de 16 a 18 anos emancipado: tem capacidade plena.';

grant update (capacidade, emancipado) on public.pessoas to authenticated;

-- Tipos padrão de vínculo de quem acompanha o incapaz (valem para todos os escritórios).
insert into public.vinculo_tipos (escritorio_id, nome, inverso, ordem) values
  (null, 'Assistente de', 'Assistido(a) por', 62),
  (null, 'Curador(a) de', 'Curatelado(a) por', 64),
  (null, 'Apoiador(a) de', 'Apoiado(a) por', 66);
