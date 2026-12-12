# ENEM WORLD — *Estude. Jogue. Evolua.*

Simulados do ENEM dentro de um mundo virtual 2D social: você cria um personagem, anda pela escola, entra nas salas
(Matemática, Humanas, Linguagens, Laboratório, Biblioteca, Arena…), interage com objetos e NPCs e responde questões
para ganhar XP, moedas e conquistas. Sem dependências em tempo de execução, sem bundler, sem imagens: todo o
pixel-art é desenhado proceduralmente em canvas.

> Identidade própria (logo, paleta, tipografia, sprites). Nada de Habbo: personagens, mapas e UI são originais.

## Como rodar

```bash
node scripts/serve.mjs        # http://localhost:5173  (PORT=... para mudar)
npm test                      # 13 testes de regras de negócio (node:test)
npm run check                 # verificação de sintaxe de todos os módulos
npm run seed                  # gera supabase/seed.sql a partir de src/data/questions.js
```

Sem configuração, roda em **modo local** (dados no `localStorage`, jogadores "demo" no ranking).
Com Supabase configurado, vira **modo online** (Auth + Postgres); a interface é a mesma.

## Controles
WASD/setas · clique para andar · **E** interage · celular: joystick + botão de ação · menu ☰ (Destinos, Atividades,
Som, Configurações). Na prova: A–E/1–5 escolhem, ←/→ navegam, M marca, Enter responde/avança.

## Estrutura

```
index.html
src/
  config.js            regras ajustáveis (XP, tempos, Supabase)
  main.js · router.js  rotas por hash, lazy loading das páginas
  store.js             estado observável (usuário, perfil, configurações)
  pages/               home, auth, create, world, quiz, profile, ranking, bank
  components/          dom, ui (modal/toast), avatar-view, joystick, dialog (NPC), quiz-setup, settings, backdrop
  game/                engine (loop, câmera, render), entities, input, collision, pathfinding, tiles, objects,
                       avatar-renderer, actions (sistema reutilizável de ações dos objetos)
  data/                questions, areas, levels, achievements, avatar-parts, npcs, world-map
  services/            backend (interface) → local-backend | supabase-backend; session, progress,
                       quiz-session, quiz-flow, sfx, presence (stub p/ multiplayer)
  utils/               format, rng, progression, stats, question-filter
  styles/              base.css, game.css, pages.css
supabase/schema.sql    tabelas, RLS, RPCs; supabase/seed.sql (gerado)
scripts/               serve, check-syntax, generate-seed
tests/core.test.mjs
dev/                   prévias de sprites e mundo (ferramentas de desenvolvimento)
```

## Decisões de arquitetura
- **Dois backends, um contrato.** `LocalBackend` e `SupabaseBackend` expõem os mesmos métodos; a UI nunca sabe qual usa.
- **Correção no servidor.** No modo Supabase o navegador nunca recebe o gabarito (`question_keys` sem acesso); XP é
  calculado por funções `security definer` (`record_answer`, `record_simulado`). Colunas de pontuação não são graváveis pelo cliente.
- **Honestidade das questões.** Campo `tipo` = `oficial` | `treino`; a UI sempre mostra "Questão oficial · ano" ou
  "Questão criada para treinamento". As 32 questões embutidas são de treino (fallback offline); as **oficiais vêm da API do ENEM** (seção abaixo) e exigem ano e fonte (constraint no banco).
- **Ações de objetos** são dados + um registro (`registerAction`): novo objeto interativo = uma linha em `world-map.js`.
- **Multiplayer-ready.** `presence.js` define a interface; o motor já aceita `upsertRemote/removeRemote`.
- **Sem compras com dinheiro real.** Moedas só se ganham estudando.

## Regras de recompensa
**Errar: 2 XP + 1 moeda. Acertar: 25 XP + 5 moedas.** Simulado concluído com ≥ 5 respostas novas no dia: +50 XP/+25.
Uma recompensa por questão por dia (anti-farm). Nível deriva só do XP (0/100/300/700/1500/3000/6000/10000).

## Questões oficiais do ENEM (API)
O jogo usa por padrão **questões reais do ENEM**, sorteadas aleatoriamente da API pública [enem.dev](https://enem.dev)
(dados do Inep). Em cada treino/simulado, `src/services/enem-api.js` sorteia uma prova (ano) e uma janela de questões
(da área pedida, ou das 4 áreas no modo ENEM), descarta as inutilizáveis (anuladas, sem gabarito, alternativas só com
imagem) e guarda até 240 no navegador (`question-store.js`) para uso offline. Cada questão vem rotulada
"Questão oficial · ano" com a fonte. Se a API estiver fora do ar, o jogo avisa e usa as questões de treino.
- Configuração: `ENEM_API` em `src/config.js` (`enabled`, `baseUrl`, `pageSize`, `cacheMax`).
- **Modo Supabase:** o navegador não recebe gabarito, então as questões oficiais precisam estar no banco. Jeito fácil (sem Node):
  rode `supabase/03-import-oficiais.sql`, torne sua conta administradora
  (`update public.profiles set role = 'admin' where lower(username) = lower('SEU_USUARIO');`), recarregue o jogo e use
  **Menu → Importar questões oficiais**. Alternativa por linha de comando: `npm run import:enem -- --years 2023,2022` (gera `supabase/seed-enem.sql`).
  Sem questões oficiais no banco, o jogo usa as 32 de treino do `seed.sql` e avisa.
- A API não informa dificuldade nem assunto: ficam "Não classificada" e a matéria é a disciplina (ex.: "Ciências da Natureza").
  Questões comentadas (explicação) não existem na fonte; o jogo mostra só o gabarito oficial.

## Sala de Redação
Nova sala no mapa (ala leste do pátio, com o Prof. Caio) e página `/essay`:
- **Tema:** 11 temas de redações anteriores do ENEM (2014–2024, confira no portal do Inep) + 4 de treino, rotulados; sorteio ou escolha.
- **Escrever ou enviar arquivo:** `.docx` (leitor ZIP próprio, sem dependências), `.pdf` (pdf.js carregado sob demanda do cdnjs; PDF escaneado/imagem não tem texto) e `.txt`. Rascunho salvo automaticamente.
- **Correção gramatical:** [LanguageTool](https://languagetool.org) (API pública, `pt-BR`, ~20 req/min). Configuração em `GRAMMAR_API` (`src/config.js`);
  dá para apontar para uma instância própria. O texto é enviado a esse serviço — o aviso aparece na tela.
- **Resultado:** texto marcado, sugestões com botão "aplicar", estimativa da **Competência 1** (0–200, pela densidade de erros) e
  indicadores de estrutura (linhas, parágrafos, conectivos, proposta de intervenção). **Não é a nota oficial**: as outras
  4 competências exigem avaliação humana, e a tela avisa isso.
- **Recompensa:** +40 XP/+10 moedas, 1×/dia, com 120+ palavras; conquista "Pena Afiada". No Supabase: tabela `essays` e RPC `record_essay`.

## Ligando o Supabase
1. Crie um projeto; no SQL Editor rode `supabase/schema.sql` e depois `supabase/seed.sql` (`npm run seed` para regerar).
2. Em *Authentication → URL Configuration*, adicione a URL do site (usada na recuperação de senha).
3. Preencha `SUPABASE.url` e `SUPABASE.anonKey` em `src/config.js` (a anon key é pública; a proteção é a RLS).
4. Para virar admin: `update profiles set role='admin' where username='seu_nome';` (depois rode `supabase/07-admin.sql` para ativar o painel — veja "Painel administrativo").

## Login do ENEM Master (`index.html`) — Supabase "Enem-master"
Tela de login clean (tema claro/escuro, logos em `assets/`): **Entrar com usuário e senha**, **Criar conta** (uma etapa: nome, username e senha, sem e-mail),
**Continuar com Google**. Não há recuperação de senha por e-mail. O app só abre com sessão; a landing continua pública.
- Código: markup no próprio `index.html` (`#view-login`), `auth/login.css`, `auth/login.js`; SDK local em `assets/vendor/supabase.js`.
- Projeto: URL e chave *publishable* ficam no topo de `auth/login.js` (a chave é pública; quem protege os dados é a RLS).
- **Passo a passo no Supabase** (uma vez):
  1. *SQL Editor* → cole e rode `supabase/01-login.sql` (cria `profiles`, gatilho de novo usuário, funções `username_available`/`email_for_username` e RLS). Pode rodar de novo sem problema; é compatível com `schema.sql`.
  2. *Authentication → URL Configuration*: coloque a URL do site em **Site URL** e em **Redirect URLs** (e `http://localhost:5173` para testar).
  3. *Authentication → Sign In / Providers → Google*: ative e preencha Client ID/Secret (Google Cloud Console → credenciais OAuth; lá, em "URIs de redirecionamento autorizados", use `https://tklnuxmyirzsybladkoc.supabase.co/auth/v1/callback`).
  4. *Authentication → Sign In / Providers → Email*: **desligue "Confirm email"** — o cadastro não usa e-mail real (cada conta recebe um e-mail interno `usuario@enemmaster.app`, que nunca recebe mensagens), então não há limite de envio.
- Login por usuário: a função `email_for_username` devolve o e-mail da conta (o Supabase autentica por e-mail). Contas Google ganham um usuário gerado a partir do e-mail.
- **ENEM World (jogo):** o botão "Jogar com ENEM World" da landing leva ao login e, depois de entrar, abre `enem-word.html` com a mesma conta (o jogo usa a mesma sessão do Supabase). Para o jogo usar o banco, rode no SQL Editor, nesta ordem, `supabase/01-login.sql` → `supabase/schema.sql` → `supabase/seed.sql`. Enquanto o `schema.sql` não for rodado, o jogo cai sozinho para o modo local (com login próprio).
- O progresso do simulado (XP, histórico) ainda fica no `localStorage` do navegador; passar isso para o banco é a próxima etapa.

## Acessibilidade e desempenho
Skip link, região ARIA live, modais com foco preso, alternativas textuais ao canvas (Destinos/Atividades),
opção "reduzir movimento" (+ `prefers-reduced-motion`), som opcional. Páginas carregadas sob demanda,
fundo do mapa pré-renderizado, sprites em cache.

## Relatório da etapa (MVP)
**Feito:** home animada; cadastro/login/recuperação; criador de personagem em tempo real; mundo com 9 áreas, colisão,
pathfinding, click-to-move, NPCs, objetos interativos; treino, simulado e modo ENEM com cronômetro, gabarito e tela de
resultado; XP/níveis/moedas/sequência; conquistas; perfil com radar por área e recomendação "ESTUDAR AGORA"; ranking
semanal/mensal/geral; banco de questões com filtros; backend duplo e schema SQL completo.

**Falta / próximas etapas:** quarto personalizável (tabelas prontas), mais itens na loja, desafio diário, importador
de questões, mais conquistas, multiplayer/chat (Supabase Realtime via `presence.js`), banco com questões oficiais
(com fonte e ano verificados), mais sprites de roupa, testes E2E automatizados, imagens nas questões (Storage).

**Limitações conhecidas:** modo local não é seguro contra trapaça (o gabarito está no bundle) — use Supabase em produção;
`schema.sql` foi escrito mas ainda **não foi executado contra um Postgres real** nesta sessão (sem rede).

## Jogadores online (multiplayer)
Quem tem conta vê os outros jogadores cadastrados andando no mundo, em tempo real, e pode conversar, adicionar amigos, bloquear e denunciar.
Só funciona no modo Supabase (no modo local os botões 👥/💬 nem aparecem).

**Instalar (uma vez):** no SQL Editor do Supabase rode, nesta ordem, `supabase/01-login.sql` → `supabase/schema.sql` → `supabase/02-online.sql` → `supabase/05-mundos.sql` → `supabase/04-loja.sql`
(todos podem ser rodados de novo sem problema). Depois, em *Realtime → Settings*, desligue o acesso público se a opção existir
(o jogo usa canais **privados**, protegidos por políticas em `realtime.messages`). Teste abrindo duas contas em dois navegadores.

**Como funciona**
- **Mundos privados:** não existe mais um mapa único com todo mundo. Cada jogador cria **um** mundo e convida **até 3 amigos** (4 jogadores no total).
  Só quem é dono ou convidado aceito entra; o servidor só conversa com quem está no mesmo mundo, então a carga é pequena e previsível.
- A cada 3 s o jogo chama `world_heartbeat` (diz onde você está **e em qual mundo** — o servidor confere se você é membro) e `world_peers`
  (quem está no seu mundo e onde). **É isso que faz os jogadores aparecerem** — funciona mesmo que o Realtime esteja mal configurado; só o movimento fica em passos de 3 s.
- O Realtime (Broadcast, ~5×/s só enquanto anda) apenas **suaviza** o movimento. Veja o estado em *Jogadores → Mais → Diagnóstico*.
- Nome, avatar e XP vêm do banco, nunca do que o outro cliente anuncia, e o servidor já esconde invisíveis e bloqueados (nos dois sentidos).
- Tabelas: `player_status`, `friendships`, `blocks`, `world_messages` (apagado em 24 h), `player_reports`, `chat_blocked_words`.
- Privacidade: os outros só veem usuário, avatar, XP e estatísticas gerais (`public_profiles`). Nome real, moedas e e-mail nunca saem.
- Chat: 160 caracteres, sem links/contatos, filtro de palavras (edite `chat_blocked_words`), 1 mensagem/1,5 s, silêncio automático
  de 1 h com 3 denúncias de pessoas diferentes em 24 h. Modo invisível disponível em *Jogadores → Mais*.
- Ajustes: `ONLINE` em `src/config.js` (frequência de envio, limites) e `_shard_capacity()` / `_online_window()` no SQL.

**Moderação (SQL Editor):** as consultas prontas (denúncias abertas, silenciar, marcar revisada) estão no fim de `02-online.sql`.

**Limitações conhecidas**
- A posição é informada pelo próprio navegador: um cliente adulterado pode mentir sobre a própria posição ou mexer em avatares alheios
  na tela de quem está no mesmo mundo. Para um jogo competitivo seria preciso um servidor autoritativo.
- Cada movimento é enviado a todos do mesmo mundo: confira os limites de mensagens por segundo do seu plano do Supabase
  antes de lotar os mundos (reduza a capacidade do shard se necessário).
- O chat aberto a menores exige moderação ativa; revise as denúncias com frequência.

## Lojinha
Sala nova no mapa (sul da Redação, entrada pelo **Hall da Fama**): a vendedora **Dona Lia**, prateleiras, balcão e manequins.
Toque no balcão, nas prateleiras ou converse com a Dona Lia para abrir a vitrine; também há **Menu → Ir à Lojinha**.
Hoje a loja vende 8 **acessórios** para o personagem (laço, óculos escuros, gravata borboleta, orelhas de gatinho, auréola,
capelo, capa de herói e coroa), de 40 a 300 moedas. Itens comprados aparecem em *Meu personagem → Acessórios* (🛍️).

**Instalar no Supabase:** rode `supabase/schema.sql` atualizado (muda as recompensas) e depois `supabase/04-loja.sql` (idempotente).
O navegador nunca altera moedas nem inventário: a compra é a função `buy_item` (preço e saldo do banco, linha do perfil travada
contra compras simultâneas, registro em `shop_purchases`) e um gatilho impede vestir item que a conta não comprou.

**Criar um item novo:** 1) desenhe a peça em `game/avatar-renderer.js` e registre o id em `PREMIUM_ACCESSORIES` (`data/avatar-parts.js`);
2) adicione-o em `data/shop-items.js`; 3) `npm run gen:loja` e rode `supabase/04-loja.sql` de novo. Um teste falha se o SQL e o
catálogo do jogo divergirem. Para tirar um item da vitrine: `update shop_items set ativo = false where id = '...';`.

**Economia:** errar = 1 moeda, acertar = 5, simulado completo = +25 (`REWARDS` em `src/config.js` e `_apply_answer` em `schema.sql`,
sempre juntos). Um teste confere que os dois batem.

## Mundos privados (lobby)
Ao tocar em **Entrar no mundo** abre o **lobby**: criar o seu mundo (uma vez só, com nome), convidar amigos, aceitar convites e entrar em mundos de amigos.
Também dá para **explorar sozinho** (sem conectar ao banco). Dentro do mapa: **Menu → Trocar de mundo** e **Menu → Gerenciar meu mundo** (dono).
Só **amigos** podem ser convidados: adicione amigos pelo usuário (lobby → 👥 Amigos).

**Instalar:** rode `supabase/05-mundos.sql` (depois do `02-online.sql`; idempotente) e publique o projeto novo. Quem estava no mapa público volta ao lobby.
**Regras no servidor:** 1 mundo por conta · convites só para amigos · máx. 3 convidados (aceitos + pendentes) · máx. 4 jogadores (gatilho com trava) ·
`world_heartbeat` só aceita mundos de que a pessoa é membro · chat e Realtime só do mundo atual · o dono remove convidados ou exclui o mundo (todos saem na hora).
O `02-online.sql` **não** recria a entrada sem convite: rodá-lo de novo não desfaz os mundos privados. Para moderar: `delete from worlds where id = '...';`.

### Convites de mundo (avisos e regras)
- **Aviso na hora:** quando alguém convida você, aparece uma notificação no topo de **qualquer tela** do jogo (com som e vibração leve), pelo Supabase Realtime
  (`world_invites`, política que só deixa cada pessoa ver os convites feitos **para ela**). Plano B: confere a cada 60 s e quando a aba volta a ficar visível.
  Ao abrir o jogo com convites pendentes aparece um único aviso resumido. No mapa, o **Menu** mostra "✉️ Convites de mundo (N)".
- **Quem está dentro de um mundo não aceita outro convite:** o servidor recusa (erro `WD002`) enquanto a pessoa estiver em qualquer mundo, inclusive fazendo prova/redação.
  A tela explica e oferece **"Sair do mundo atual"**; depois é só aceitar. Recusar convites é sempre permitido.
- **Interface:** "cadeiras" grandes (toque numa vaga livre para convidar), janela própria de convidar com botões grandes e bolinhas de vagas,
  "Opções" (renomear/excluir) e o convite recebido em formato de ingresso com as 4 vagas. Testado de 360 px a computador.


## Ajustes da etapa 6 (`supabase/06-ajustes.sql`)
- **Um mundo de amigo por pessoa** (além do próprio): trava no banco (gatilho + `respond_world_invite`, erro `WD003`); o convite mostra "Sair do outro mundo".
- **Chat de 1 minuto:** a política de leitura só mostra mensagens com menos de 1 minuto e elas são apagadas do banco (pg_cron a cada 30 s + limpeza a cada mensagem enviada).
- **Importação automática das questões oficiais:** `auto_import_enem()` (extensões `http` + `pg_cron`) roda a cada 5 min, 2 páginas por vez, lembra onde parou (`import_state`), confere 1x/dia se saiu prova nova (testa 2024 em diante) e registra por que descartou questões. Acompanhe com `select * from import_state order by year desc;`.
- Alternativas que na API são só imagem agora são importadas (`![](https://…)`) e desenhadas no jogo.


## Painel administrativo

1. Rode `supabase/07-admin.sql` no SQL Editor (depois dos outros arquivos).
2. Garanta que sua conta é admin: `update public.profiles set role = 'admin' where lower(username) = lower('SEU_USUARIO');`
3. Entre pelo login normal: contas admin abrem o painel por cima do index (não existe `admin.html`). Também há o atalho "Painel administrativo" no menu do app e do jogo.

O painel mostra visão geral (online agora, contas, mundos, atividade diária), usuários (busca, filtros, detalhe, CSV),
online em tempo quase real, mundos, moderação (denúncias e chat), questões, economia e auditoria.
Ações: tornar/remover admin, silenciar, expulsar do jogo, excluir mundo, apagar mensagem, resolver denúncia — todas registradas em `admin_audit`.
Segurança: a página não lê tabelas; só chama funções `admin_*` que recusam quem não é admin no próprio banco.
Limite: o progresso do ENEM Master que fica só no navegador (localStorage) não aparece, pois não está no banco.

## Suporte (botão nos dois apps + aba no painel)
1. Rode `supabase/08-suporte.sql` no SQL Editor (depois do `07-admin.sql`; cole o arquivo **inteiro**). Pode rodar de novo sem problema.
2. **Usuário** (ENEM Master: Perfil → Suporte, ou menu lateral; ENEM World: Tela inicial → Suporte, ou ☰ → Suporte): escolhe uma **mensagem pronta** e envia. Não há campo de texto nem chat aberto. Depois da resposta só pode mandar outra mensagem pronta ("Ainda estou com o problema", "Deu certo, obrigado!" — esta encerra o chamado).
3. **Administrador** (Painel → Suporte): vê os chamados, lê a conversa, responde com texto livre (até 1000 caracteres, com respostas rápidas), encerra ou reabre. Toda resposta/encerramento entra na Auditoria.
4. Limites no servidor: 5 chamados abertos por pessoa, sem repetir o mesmo assunto aberto, 20 s entre chamados, no máximo 3 mensagens seguidas sem resposta do suporte.
5. Para editar as mensagens prontas, veja o comentário no topo do `08-suporte.sql` (tabela `support_templates`).

