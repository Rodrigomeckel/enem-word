-- ENEM Master — ETAPA 3: importar questões OFICIAIS do ENEM pelo próprio jogo (sem Node, sem linha de comando)
-- Como usar: SQL Editor → cole este arquivo inteiro → Run (pode rodar de novo sem problema).
-- Depois, torne SUA conta administradora (troque SEU_USUARIO pelo seu nome de usuário no jogo):
--     update public.profiles set role = 'admin' where lower(username) = lower('SEU_USUARIO');
-- Entre no jogo (recarregue), abra o Menu e toque em "Importar questões oficiais".
--
-- Por que existe: no modo Supabase o gabarito fica no servidor (tabela question_keys, invisível ao navegador),
-- então as questões oficiais precisam estar no banco. Esta função só aceita chamadas de administradores e
-- valida cada questão antes de gravar (área, 5 alternativas, gabarito A–E, ano, link de imagem https).

create or replace function public.admin_import_questions(p_items jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare
  it jsonb;
  v_id bigint;
  n integer := 0;
  v_ano integer;
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Apenas administradores podem importar questões.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'Lote inválido.'; end if;
  if jsonb_array_length(p_items) > 100 then raise exception 'Lote grande demais (máx. 100 questões por vez).'; end if;

  for it in select value from jsonb_array_elements(p_items) loop
    v_ano := case when (it->>'ano') ~ '^[0-9]{4}$' then (it->>'ano')::int end;
    -- descarta (sem erro) o que não for uma questão utilizável
    if v_ano is null or v_ano not between 1990 and 2100 then continue; end if;
    if coalesce(it->>'external_id', '') !~ '^enem-[0-9]{4}-[0-9]{1,3}(-[a-z]+)?$' then continue; end if;
    if coalesce(it->>'area', '') not in ('Linguagens','Humanas','Natureza','Matemática') then continue; end if;
    if coalesce(it->>'resposta', '') not in ('A','B','C','D','E') then continue; end if;
    if coalesce(btrim(it->>'enunciado'), '') = '' or coalesce(btrim(it->>'materia'), '') = '' then continue; end if;
    if jsonb_typeof(it->'alternativas') <> 'array' or jsonb_array_length(it->'alternativas') <> 5 then continue; end if;
    if exists (select 1 from jsonb_array_elements_text(it->'alternativas') a where btrim(a) = '') then continue; end if;

    insert into public.questions (external_id, area, materia, assunto, ano, dificuldade, tipo, fonte, enunciado, imagem_url, alternativas, ativa)
    values (
      it->>'external_id', it->>'area', left(it->>'materia', 80), left(nullif(it->>'assunto', ''), 120), v_ano,
      'Não classificada', 'oficial',
      coalesce(nullif(left(it->>'fonte', 200), ''), 'ENEM ' || v_ano || ' — Inep (via enem.dev)'),
      it->>'enunciado',
      case when (it->>'imagem_url') ~* '^https://' then left(it->>'imagem_url', 500) end,
      it->'alternativas', true)
    on conflict (external_id) do nothing
    returning id into v_id;

    if v_id is not null then
      insert into public.question_keys (question_id, resposta, explicacao) values (v_id, it->>'resposta', '');
      n := n + 1;
      v_id := null;
    end if;
  end loop;
  return n;
end $$;

-- quantas questões oficiais já estão no banco (para o painel de importação)
create or replace function public.official_question_count() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.questions where tipo = 'oficial' and ativa
$$;

-- quantas oficiais há por ano (o painel mostra o que já foi importado)
create or replace function public.official_questions_by_year() returns table (ano integer, total integer)
language sql stable security definer set search_path = public as $$
  select q.ano, count(*)::int from public.questions q where q.tipo = 'oficial' and q.ativa and q.ano is not null group by q.ano order by q.ano desc
$$;

revoke all on function public.admin_import_questions(jsonb) from public, anon;
revoke all on function public.official_questions_by_year() from public, anon;
revoke all on function public.official_question_count() from public, anon;
grant execute on function public.admin_import_questions(jsonb) to authenticated;
grant execute on function public.official_question_count() to authenticated;
grant execute on function public.official_questions_by_year() to authenticated;
