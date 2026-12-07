# gbocriativo.github.io

Repositório do site e do app da gbocriativo (Gabriel dos Santos Martins). Leia antes de mexer.

## O que tem aqui
- `index.html`: página de vendas da mentoria (cópia da versão no claude.ai; quando mudar uma, mudar a outra). Contador GoatCounter (código `gbocriativo`, sem cookies) com eventos `diagnostico-concluido`, `whatsapp-apos-diagnostico`, `whatsapp-contato`.
- `og-image.png`, `favicon*`, `apple-touch-icon.png`, `icon-512.png`: identidade do site (monograma gb branco em fundo azul #3B82F6). O app usa a versão escura em `app/icons/` (gb azul em fundo #0E0E0C, gerada por script com Playwright; inclui `maskable-512.png` para Android).
- `app/`: app (PWA) — Fases 1, 2 e 3 (dez/2026). Abas: Hoje, Prospecção, Clientes, Financeiro e, no menu "Mais" do celular (lateral no PC), Edição, Resultados e Semana. Abertura animada (`#splash` no index.html, toca 1 vez por sessão, respeita reduzir movimento). A partir de 900 px de largura vira layout de computador (menu lateral, cards em 2 colunas, janelas centralizadas); cards com classe `full` ocupam a largura toda. Bloqueio com digital opcional (Ajustes): WebAuthn com o autenticador do aparelho, só local (credencial em localStorage `gbo-lock-<uid>`, último uso em `gbo-last`); trava ao abrir e após 5 min fora; saída "Entrar de novo com Google". É trava de tela, não autenticação no servidor. `index.html` (casca e CSS), `app.js` (toda a lógica), `sw.js` (offline + push), `vendor/supabase.js` (supabase-js 2 UMD, cópia local para funcionar offline). Fora do Google (`robots.txt` bloqueia `/app/`, `noindex`).
- Ao publicar mudança no app: subir o número em `app.js?v=N` (index.html) e em `CACHE` (sw.js). O GitHub Pages guarda arquivos por até 10 min; o service worker busca com `cache: "no-cache"`.
- `supabase/functions/asana/index.ts`: cópia da Edge Function `asana` (verify_jwt false, valida o JWT e exige `app_secrets.asana_owner` = uid). Usa o segredo `ASANA_TOKEN` (Personal Access Token do Gabriel, configurado por ele em Edge Functions › Secrets). Ops: `status`, `hoje` (tarefas abertas até amanhã: minhas + projetos de `clientes.asana_projeto` e `config.asana_estudos`), `projeto`, `concluir`. Cliente novo: preencher `clientes.asana_projeto` com o gid do projeto dele no Asana.
- `supabase/functions/push/index.ts`: cópia da Edge Function `push` (o que está publicado no Supabase é a fonte; mantenha os dois iguais).

## Backend (Supabase, projeto `gbocriativo-app`, ref `rcpxruzawehdwrvzbpwi`, região sa-east-1)
- Tabelas em `public`: `config`, `clientes`, `pagamentos`, `prospects`, `checklist`, `sessoes`, `videos`, `kpis`, `evolucao`, `estudos`, `push_subs`, `app_secrets`.
- `videos`: fila de edição (recebido/editando/ajuste/entregue), prazo de 48 h úteis calculado de `recebido`; limite semanal em `config.limite_videos`. `kpis`: números semanais por cliente (único por cliente+semana). `evolucao`: linha de base e meses dos mentorados. `estudos`: 1 linha por dono com `plano` (cursos, extras, semanas), `cursos` (status) e `semanas` (feitas).
- A rotina fica em `config.rotina` (jsonb: cats, base por dia da semana 0–6, modos ferias/aulas) e o modo em `config.modo_rotina`. Os textos da rotina e do plano de estudos ficam no banco, não no código (o repositório é público e eles citam clientes).
- `sessoes`: status agendada/feita/falta/remarcada/cancelada; feita e falta contam no ciclo (sessões com início >= `clientes.inicio`). `avisado` marca o push de 1 h antes.
- Planos no app (`calcPlano` em app.js): Mensal R$ 660 (4 sessões, +R$ 600 com edição); Trimestral R$ 450/600/600 ou R$ 1.535 à vista (12 sessões, +R$ 540/mês com edição); Avulsa R$ 200; Gestão com valor livre. Cadastro e renovação geram as parcelas. Mudou preço na oferta? Atualizar aqui e na página de vendas.
- RLS em todas; políticas "dono le/cria/altera/apaga" com `(select auth.uid()) = owner`. `app_secrets` sem acesso pela API (só service_role).
- O projeto NÃO concede acesso automático a tabelas novas: toda tabela nova precisa de `grant` explícito para `authenticated` e `service_role`, RLS e políticas.
- Colunas em snake_case. Etapas de prospecção: indicado, aquecendo, abordado (DM enviada), conversando, proposta, fechou, nao.
- Edge Function `push` (verify_jwt false, autentica sozinha): `GET ?op=vapid`, `POST {op:"test"|"preview"}` com JWT do usuário, `POST {op:"daily"}` com header `x-cron-secret` (valor em `app_secrets.cron_secret`). Chaves VAPID geradas na primeira chamada e guardadas em `app_secrets`.
- pg_cron `resumo-da-manha`: `45 10 * * *` (UTC) = 7h45 em Brasília. pg_cron `aviso-sessao`: a cada 5 min, só chama a função (op `sessoes`) quando existe sessão agendada nos próximos 65 min.
- Auth: Site URL `https://gbocriativo.github.io/app/`, redirect `https://gbocriativo.github.io/app/**`. Login com Google (cliente OAuth no Google Cloud, projeto `gbocriativo-app`, em modo "Testando" com só o Gabriel como usuário de teste) e link por e-mail. Novos cadastros desligados (dez/2026): só existe 1 usuário.
- Dados do painel migrados em 06/12/2026 (clientes, pagamentos, prospects com `legacy_id` = id do painel). A tarefa agendada "Prospecção diária gbocriativo (app)" (8h59) insere os indicados em `prospects` (legacy_id `iAAAAMMDD-N`) e também no painel.

## Regras de produto
- Dados reais só no Supabase; nada de dados de clientes no código (repositório público).
- Painel no claude.ai continua em paralelo por enquanto (dá para aposentar depois da Fase 3). Fases: 1) Hoje + Prospecção + notificações; 2) Clientes, Mentorias, Financeiro completos + avisos de parcela, sessão (1 h antes) e renovação; 3) Edição, Resultados, Semana (rotina + estudos) — feita em 06/12/2026; o Gabriel mudou de ideia e levou rotina e estudos para o app. Asana pela chave (decisão de 06/12/2026): tarefas em Hoje, na ficha do cliente e em Semana, com botão Concluir. Ainda não entra no resumo das 7h45.
- Visual: fundo escuro #0E0E0C, painéis #181815, azul #3B82F6, laranja #F08C0E. Textos em português do Brasil.
- Commits com o usuário `gbocriativo` e e-mail noreply do GitHub.
- Supabase (combinado em 06/12/2026): o Claude faz a manutenção sem pedir permissão (consultas, correções, índices, tabelas novas, deploy da função). Pede antes só no que é crítico: apagar dados ou tabelas, mudar login/segurança (RLS, auth, chaves), algo com custo ou que não dá para desfazer.
