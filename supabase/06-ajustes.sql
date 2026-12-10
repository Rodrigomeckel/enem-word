-- ENEM WORLD — ETAPA 6: AJUSTES
--   A) cada jogador entra em no máximo UM mundo de amigo (além do próprio);
--   B) o chat de cada mundo só guarda as mensagens por 1 minuto (depois somem do banco sozinhas);
--   C) importação AUTOMÁTICA das questões oficiais do ENEM (sem o administrador precisar apertar o botão).
-- Como usar: SQL Editor → cole este arquivo inteiro → Run (pode rodar de novo sem problema).
-- Ordem: 01-login → schema → 02-online → 03-import-oficiais → 05-mundos → 06-ajustes (este).
--
-- Para a parte C funcionar, o Supabase precisa das extensões "pg_cron" e "http"
-- (Database → Extensions → procure e ative as duas, ou deixe este arquivo ativar). Se alguma não puder ser ativada,
-- o Run avisa com NOTICE e o resto continua funcionando; o botão "Importar questões oficiais" continua valendo.

-- ═════════════════════════════════════════════════════════════════════════════
-- A) UM MUNDO DE AMIGO POR JOGADOR
-- ═════════════════════════════════════════════════════════════════════════════

-- limpa quem já estava em mais de um mundo de amigo: fica só o mais antigo
delete from public.world_members wm
using (
  select world_id, user_id,
         row_number() over (partition by user_id order by joined_at, world_id) as rn
  from public.world_members where role = 'guest'
) x
where wm.world_id = x.world_id and wm.user_id = x.user_id and wm.role = 'guest' and x.rn > 1;

-- trava no banco (vale mesmo que alguém tente burlar o navegador ou aceite dois convites ao mesmo tempo)
create or replace function public._guest_limit_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'guest' then
    perform 1 from public.profiles where id = new.user_id for update;   -- serializa dois aceites simultâneos da mesma pessoa
    if exists (select 1 from public.world_members where user_id = new.user_id and role = 'guest' and world_id <> new.world_id) then
      raise exception 'Você já participa do mundo de outro amigo. Saia dele para entrar em outro.' using errcode = 'WD003';
    end if;
  end if;
  return new;
end $$;
revoke all on function public._guest_limit_guard() from public, anon, authenticated;
drop trigger if exists world_members_guest_limit on public.world_members;
create trigger world_members_guest_limit before insert on public.world_members
  for each row execute function public._guest_limit_guard();

-- aceitar convite: agora recusa com WD003 se a pessoa já é convidada de outro mundo
create or replace function public.respond_world_invite(p_id bigint, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); inv public.world_invites; w public.worlds;
begin
  if uid is null then raise exception 'Você precisa entrar para continuar.'; end if;
  select * into inv from public.world_invites where id = p_id and invited_user = uid;
  if not found then raise exception 'Convite não encontrado.'; end if;
  if not p_accept then
    delete from public.world_invites where id = inv.id;
    return jsonb_build_object('accepted', false);
  end if;
  -- só um mundo de amigo por pessoa (erro WD003: o jogo oferece "Sair do outro mundo")
  if exists (select 1 from public.world_members where user_id = uid and role = 'guest') then
    raise exception 'Você já participa do mundo de outro amigo. Saia dele para aceitar este convite.' using errcode = 'WD003';
  end if;
  -- quem está dentro de um mundo precisa sair dele antes de aceitar outro convite (erro WD002)
  if exists (select 1 from public.player_status ps
             where ps.user_id = uid and ps.last_seen > now() - public._online_window() and ps.shard ~ '^w-') then
    raise exception 'Você está dentro de um mundo agora. Saia dele para aceitar este convite.' using errcode = 'WD002';
  end if;
  select * into w from public.worlds where id = inv.world_id for update;
  if not found then
    delete from public.world_invites where id = inv.id;
    raise exception 'Este mundo não existe mais.';
  end if;
  if public._is_blocked(uid, w.owner_id) then
    delete from public.world_invites where id = inv.id;
    raise exception 'Convite indisponível.';
  end if;
  insert into public.world_members (world_id, user_id, role) values (w.id, uid, 'guest');   -- os gatilhos recusam se estiver cheio ou se já tiver outro mundo
  delete from public.world_invites where id = inv.id;
  return jsonb_build_object('accepted', true, 'world_id', w.id, 'nome', w.nome);
end $$;
revoke all on function public.respond_world_invite(bigint, boolean) from public, anon;
grant execute on function public.respond_world_invite(bigint, boolean) to authenticated;

-- ═════════════════════════════════════════════════════════════════════════════
-- B) CHAT: MENSAGENS DURAM 1 MINUTO
-- ═════════════════════════════════════════════════════════════════════════════

create index if not exists world_messages_created_idx on public.world_messages (created_at);

-- ninguém lê mensagem com mais de 1 minuto (some da leitura na hora, mesmo antes de ser apagada de vez)
drop policy if exists "chat: leitura" on public.world_messages;
create policy "chat: leitura" on public.world_messages for select to authenticated
  using (
    created_at > now() - interval '1 minute'
    and exists (select 1 from public.player_status me where me.user_id = auth.uid() and me.shard = world_messages.shard)
    and not exists (
      select 1 from public.blocks b
      where (b.blocker = auth.uid() and b.blocked = world_messages.user_id)
         or (b.blocker = world_messages.user_id and b.blocked = auth.uid())
    )
  );

-- apaga de verdade
create or replace function public.purge_world_data() returns void
language sql security definer set search_path = public as $$
  delete from public.world_messages where created_at < now() - interval '1 minute';
  delete from public.player_status where last_seen < now() - interval '30 days';
$$;
revoke all on function public.purge_world_data() from public, anon, authenticated;

-- a cada mensagem enviada, as vencidas também são apagadas (garante a limpeza mesmo sem pg_cron)
create or replace function public._purge_old_messages() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.world_messages where created_at < now() - interval '1 minute';
  return null;
end $$;
revoke all on function public._purge_old_messages() from public, anon, authenticated;
drop trigger if exists world_messages_purge on public.world_messages;
create trigger world_messages_purge after insert on public.world_messages
  for each statement execute function public._purge_old_messages();

-- limpeza agendada (a cada 30 s; se a versão do pg_cron não aceitar segundos, a cada minuto)
do $$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  begin perform cron.unschedule('enem-limpa-chat'); exception when others then null; end;
  begin
    perform cron.schedule('enem-limpa-chat', '30 seconds', 'select public.purge_world_data()');
  exception when others then
    perform cron.schedule('enem-limpa-chat', '* * * * *', 'select public.purge_world_data()');
  end;
exception when others then
  raise notice 'pg_cron indisponível (%). O chat continua some-em-1-minuto pela política de leitura e pela limpeza a cada mensagem enviada.', sqlerrm;
end $$;

-- ═════════════════════════════════════════════════════════════════════════════
-- C) IMPORTAÇÃO AUTOMÁTICA DAS QUESTÕES OFICIAIS (enem.dev → banco), feita pelo próprio banco
-- ═════════════════════════════════════════════════════════════════════════════

do $$
begin
  create extension if not exists http with schema extensions;
exception when others then
  raise notice 'Extensão http indisponível (%). Ative em Database → Extensions para a importação automática funcionar.', sqlerrm;
end $$;

-- andamento por prova (ano + idioma estrangeiro): de onde continuar, quantas achou/salvou, por que descartou
create table if not exists public.import_state (
  year integer not null,
  lang text not null default '',
  next_offset integer not null default 0,
  total integer,
  done boolean not null default false,
  found integer not null default 0,
  saved integer not null default 0,
  rejected jsonb not null default '{}'::jsonb,
  attempts integer not null default 0,
  last_error text,
  updated_at timestamptz not null default now(),
  primary key (year, lang)
);
create table if not exists public.import_meta (k text primary key, v timestamptz not null);
alter table public.import_state enable row level security;
alter table public.import_meta enable row level security;
revoke all on public.import_state, public.import_meta from anon, authenticated;

-- grava um lote de questões já normalizadas (usado pelo botão do admin e pela importação automática)
create or replace function public._import_questions_core(p_items jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare
  it jsonb; v_id bigint; n integer := 0; v_ano integer;
begin
  for it in select value from jsonb_array_elements(p_items) loop
    v_ano := case when (it->>'ano') ~ '^[0-9]{4}$' then (it->>'ano')::int end;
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
revoke all on function public._import_questions_core(jsonb) from public, anon, authenticated;

-- o botão "Importar questões oficiais" do administrador continua existindo e usa o mesmo núcleo
create or replace function public.admin_import_questions(p_items jsonb) returns integer
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Apenas administradores podem importar questões.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'Lote inválido.'; end if;
  if jsonb_array_length(p_items) > 100 then raise exception 'Lote grande demais (máx. 100 questões por vez).'; end if;
  return public._import_questions_core(p_items);
end $$;
revoke all on function public.admin_import_questions(jsonb) from public, anon;
grant execute on function public.admin_import_questions(jsonb) to authenticated;

-- limpeza de texto (igual ao clean() do enem-api.js)
create or replace function public._enem_clean(p text) returns text
language sql immutable as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''), E'\\r', '', 'g'), E'[ \\t]+\\n', E'\n', 'g'), E'\\n{3,}', E'\n\n', 'g'))
$$;

-- converte uma questão da API para o formato do jogo (igual ao normalizeQuestion do enem-api.js).
-- Devolve {"reject": "motivo"} quando a questão não é utilizável.
create or replace function public._enem_normalize(p_raw jsonb, p_year integer default null) returns jsonb
language plpgsql immutable set search_path = public as $$
declare
  v_year integer; v_area text; v_materia text; v_lang text; v_idx integer;
  alts jsonb; a jsonb; letters text[] := array['A','B','C','D','E']; l text;
  txts jsonb := '[]'::jsonb; t text; f text; resp text;
  v_ctx text; v_intro text; v_texto text; imgs text[] := '{}'; m text[]; u text; fl jsonb;
  img_re constant text := '!\[[^\]]*\]\((https?://[^)\s]+)\)';
begin
  if p_raw is null or jsonb_typeof(p_raw) <> 'object' then return jsonb_build_object('reject', 'invalida'); end if;
  v_year := case when (p_raw->>'year') ~ '^[0-9]{4}$' then (p_raw->>'year')::int else p_year end;
  if v_year is null then return jsonb_build_object('reject', 'sem_ano'); end if;

  case lower(coalesce(p_raw->>'discipline', ''))
    when 'linguagens' then v_area := 'Linguagens'; v_materia := 'Linguagens';
    when 'ciencias-humanas' then v_area := 'Humanas'; v_materia := 'Ciências Humanas';
    when 'ciencias-natureza' then v_area := 'Natureza'; v_materia := 'Ciências da Natureza';
    when 'matematica' then v_area := 'Matemática'; v_materia := 'Matemática';
    else return jsonb_build_object('reject', 'disciplina_desconhecida');
  end case;

  v_idx := case when (p_raw->>'index') ~ '^[0-9]{1,3}$' then (p_raw->>'index')::int end;
  if v_idx is null then return jsonb_build_object('reject', 'sem_numero'); end if;
  v_lang := nullif(lower(coalesce(p_raw->>'language', '')), '');
  if v_lang is not null and v_lang !~ '^[a-z]+$' then v_lang := null; end if;
  if v_lang = 'ingles' then v_materia := 'Inglês'; elsif v_lang = 'espanhol' then v_materia := 'Espanhol'; end if;

  alts := p_raw->'alternatives';
  if jsonb_typeof(alts) <> 'array' or jsonb_array_length(alts) <> 5 then return jsonb_build_object('reject', 'alternativas_invalidas'); end if;
  foreach l in array letters loop
    select e into a from jsonb_array_elements(alts) e where upper(coalesce(e->>'letter', '')) = l limit 1;
    if a is null then return jsonb_build_object('reject', 'alternativas_invalidas'); end if;
    t := public._enem_clean(a->>'text');
    if t = '' then
      f := a->>'file';                       -- alternativa só com imagem: guarda como ![](url) e o jogo desenha a figura
      if f ~* '^https://' then t := '![](' || f || ')'; else return jsonb_build_object('reject', 'alternativa_vazia'); end if;
    end if;
    txts := txts || to_jsonb(t);
    a := null;
  end loop;

  resp := upper(coalesce(p_raw->>'correctAlternative', ''));
  if resp <> all (letters) then
    select upper(e->>'letter') into resp from jsonb_array_elements(alts) e where e->>'isCorrect' = 'true' limit 1;
  end if;
  if resp is null or not (resp = any (letters)) then return jsonb_build_object('reject', 'sem_gabarito'); end if;

  v_ctx := coalesce(p_raw->>'context', ''); v_intro := coalesce(p_raw->>'alternativesIntroduction', '');
  for m in select regexp_matches(v_ctx, img_re, 'g') loop imgs := imgs || m[1]; end loop;
  for m in select regexp_matches(v_intro, img_re, 'g') loop imgs := imgs || m[1]; end loop;
  v_ctx := public._enem_clean(regexp_replace(v_ctx, img_re, '', 'g'));
  v_intro := public._enem_clean(regexp_replace(v_intro, img_re, '', 'g'));
  v_texto := concat_ws(E'\n\n', nullif(v_ctx, ''), nullif(v_intro, ''));
  if v_texto = '' then return jsonb_build_object('reject', 'sem_texto'); end if;

  if jsonb_typeof(p_raw->'files') = 'array' then
    for fl in select value from jsonb_array_elements(p_raw->'files') loop
      u := case when jsonb_typeof(fl) = 'string' then fl #>> '{}' else fl->>'url' end;
      if u ~* '^https://' then imgs := imgs || u; end if;
    end loop;
  end if;
  select (array_agg(x order by ord))[1] into u from (select x, min(ord) as ord from unnest(imgs) with ordinality as z(x, ord) where x ~* '^https://' group by x) q;

  return jsonb_build_object(
    'external_id', 'enem-' || v_year || '-' || v_idx || coalesce('-' || v_lang, ''),
    'area', v_area, 'materia', v_materia,
    'assunto', coalesce(left(nullif(p_raw->>'title', ''), 120), 'Questão ' || v_idx),
    'ano', v_year,
    'fonte', 'ENEM ' || v_year || ', questão ' || v_idx || ' — Inep (via enem.dev)',
    'enunciado', v_texto, 'imagem_url', u, 'alternativas', txts, 'resposta', resp);
end $$;

-- GET na API do ENEM (síncrono, com limite de tempo)
create or replace function public._enem_get(p_path text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r record; v_body jsonb;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '25');
  perform extensions.http_set_curlopt('CURLOPT_CONNECTTIMEOUT', '10');
  select * into r from extensions.http_get('https://api.enem.dev/v1' || p_path);
  begin v_body := r.content::jsonb; exception when others then v_body := null; end;
  return jsonb_build_object('status', r.status, 'body', v_body);
exception when others then
  return jsonb_build_object('status', 0, 'error', sqlerrm);
end $$;
revoke all on function public._enem_get(text) from public, anon, authenticated;

-- Importa algumas páginas por vez (50 questões cada) e lembra onde parou. O agendador chama a cada 5 minutos:
-- em poucas horas todas as provas estão no banco; depois disso, 1x por dia confere se saiu prova nova (ex.: 2024).
create or replace function public.auto_import_enem(p_pages integer default 2) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_last timestamptz; res jsonb; exams jsonb; e jsonb; l jsonb; v_lang text; y integer;
  st public.import_state; pg jsonb; qs jsonb; raw jsonb; norm jsonb; items jsonb; v_saved integer; rej jsonb; rk text;
  n integer := 0; v_cur integer := extract(year from now())::int; v_total integer; v_end boolean; v_lang_url text;
begin
  -- 1) descobre as provas (no máximo 1x por dia) e também testa anos recentes que a lista da API ainda não mostra
  select v into v_last from public.import_meta where k = 'discovery';
  if v_last is null or v_last < now() - interval '1 day' then
    res := public._enem_get('/exams');
    exams := case when jsonb_typeof(res->'body') = 'array' then res->'body' else res->'body'->'exams' end;
    if (res->>'status')::int = 200 and jsonb_typeof(exams) = 'array' then
      for e in select value from jsonb_array_elements(exams) loop
        continue when coalesce(e->>'year', '') !~ '^[0-9]{4}$';
        y := (e->>'year')::int;
        if jsonb_typeof(e->'languages') = 'array' and jsonb_array_length(e->'languages') > 0 then
          for l in select value from jsonb_array_elements(e->'languages') loop
            v_lang := case when jsonb_typeof(l) = 'object' then l->>'value' else l #>> '{}' end;
            insert into public.import_state (year, lang) values (y, coalesce(v_lang, '')) on conflict do nothing;
          end loop;
        else
          insert into public.import_state (year, lang) values (y, '') on conflict do nothing;
        end if;
      end loop;
      for y in 2024 .. v_cur loop
        if not exists (select 1 from public.import_state where year = y) then
          pg := public._enem_get(format('/exams/%s/questions?limit=1&offset=0', y));
          if (pg->>'status')::int = 200 and jsonb_typeof(pg->'body'->'questions') = 'array' and jsonb_array_length(pg->'body'->'questions') > 0 then
            insert into public.import_state (year, lang) values (y, ''), (y, 'ingles'), (y, 'espanhol') on conflict do nothing;
          end if;
        end if;
      end loop;
      insert into public.import_meta (k, v) values ('discovery', now())
        on conflict (k) do update set v = excluded.v;
    end if;
  end if;

  -- 2) importa as próximas páginas pendentes
  while n < greatest(p_pages, 1) loop
    select * into st from public.import_state where not done order by attempts, year desc, lang limit 1 for update skip locked;
    exit when not found;
    n := n + 1;
    v_lang_url := case when st.lang <> '' then '&language=' || st.lang else '' end;
    pg := public._enem_get(format('/exams/%s/questions?limit=50&offset=%s%s', st.year, st.next_offset, v_lang_url));
    qs := pg->'body'->'questions';
    if (pg->>'status')::int <> 200 or jsonb_typeof(qs) <> 'array' then
      update public.import_state
         set attempts = import_state.attempts + 1, last_error = left(coalesce(pg->>'error', 'HTTP ' || coalesce(pg->>'status', '?')), 200),
             done = (import_state.attempts + 1 >= 5), updated_at = now()
       where year = st.year and lang = st.lang;
      continue;
    end if;

    items := '[]'::jsonb; rej := coalesce(st.rejected, '{}'::jsonb);
    for raw in select value from jsonb_array_elements(qs) loop
      norm := public._enem_normalize(raw, st.year);
      if norm ? 'reject' then
        rk := norm->>'reject';
        rej := jsonb_set(rej, array[rk], to_jsonb(coalesce((rej->>rk)::int, 0) + 1));
      else
        items := items || jsonb_build_array(norm);
      end if;
    end loop;
    v_saved := public._import_questions_core(items);

    v_total := case when (pg->'body'->'metadata'->>'total') ~ '^[0-9]+$' then (pg->'body'->'metadata'->>'total')::int end;
    v_end := jsonb_array_length(qs) = 0 or (v_total is not null and st.next_offset + 50 >= v_total);
    update public.import_state
       set next_offset = st.next_offset + 50, total = coalesce(v_total, import_state.total),
           found = import_state.found + jsonb_array_length(items), saved = import_state.saved + v_saved, rejected = rej,
           done = v_end, attempts = 0, last_error = null, updated_at = now()
     where year = st.year and lang = st.lang;
  end loop;
  return jsonb_build_object('paginas', n, 'pendentes', (select count(*) from public.import_state where not done));
end $$;
revoke all on function public.auto_import_enem(integer) from public, anon, authenticated;

-- agenda: a cada 5 minutos (quando não há nada pendente, a chamada termina em milissegundos)
do $$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  begin perform cron.unschedule('enem-auto-import'); exception when others then null; end;
  perform cron.schedule('enem-auto-import', '*/5 * * * *', 'select public.auto_import_enem(2)');
exception when others then
  raise notice 'pg_cron indisponível (%). Sem ele a importação automática não roda; use o botão "Importar questões oficiais".', sqlerrm;
end $$;

-- o administrador pode ver o andamento (e quantas questões foram descartadas, e por quê)
create or replace function public.admin_import_progress() returns table (
  ano integer, idioma text, encontradas integer, salvas integer, total_api integer, concluida boolean, descartadas jsonb, ultimo_erro text)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Apenas administradores.';
  end if;
  return query select s.year, s.lang, s.found, s.saved, s.total, s.done, s.rejected, s.last_error
               from public.import_state s order by s.year desc, s.lang;
end $$;
revoke all on function public.admin_import_progress() from public, anon;
grant execute on function public.admin_import_progress() to authenticated;

-- ───────── para a equipe (rode manualmente quando quiser) ─────────
-- Andamento da importação automática:   select year, lang, found, saved, total, done, rejected, last_error from import_state order by year desc, lang;
-- Rodar agora (sem esperar 5 min):      select public.auto_import_enem(2);     -- repita até "pendentes" = 0
-- Recomeçar uma prova do zero:          update import_state set next_offset = 0, done = false, attempts = 0 where year = 2015;
-- Ver os agendamentos:                  select jobname, schedule, active from cron.job;
-- Histórico das execuções:              select jobname, status, return_message, start_time from cron.job_run_details order by start_time desc limit 20;
-- Mundos com gente demais / conferir o limite de 1 mundo de amigo:
--   select user_id, count(*) from world_members where role = 'guest' group by user_id having count(*) > 1;   -- deve vir vazio
