# Google Flow — Documentação de Referência

**Fonte:** Google Flow Help Center (support.google.com/flow), capturado 2026-06-03.
**Por que importa:** o app prompt-factory gera prompts que o Alex cola no **modo Agente do Flow** para renderizar Reels com Veo 3.1. O formato/estratégia do prompt deve casar com como o Flow funciona.

## Contexto de uso do Alex (declarado)
- Vai usar o **modo Agente** do Flow.
- Vai **colar um prompt exportado do app**: o texto "Aja como meu assistente de produção..." + 5 prompts de uma vez.
- **Ideia em avaliação:** criar **um projeto Flow por página** e cadastrar o **personagem (Character)** nele, para que o prompt apenas **referencie o personagem** (em vez de redescrever a aparência toda vez) → mais consistência.

---

## 1. Criação de vídeos (answer/16353334)
- **Modo Agente:** toggle no prompt box; descreve cenas em detalhe; aceita **múltiplas variações de uma vez**; pode arrastar mídia como "ingredients" antes de gerar.
- **Prompt box padrão:** descreve a cena, escolhe modelo, escolhe "Video", configura aspect ratio/quantidade/duração, gera.
- **Start & End Frames:** anima imagens descrevendo a ação entre dois frames.
- **Ingredients (referências visuais):** arrasta imagens de personagem/objeto, ou digita `@` para buscar assets do projeto. "Para melhores resultados, forneça referências de sujeito/produto em fundo liso ou segmentado."
- **Character References:** digita `@` + nome do personagem (ou `@me` para o próprio avatar) **dentro do prompt** para manter consistência entre clipes.
- **Voice References:** modelo Omni Flash; vozes preset ou customizadas. **Limite:** voz só em gerações que usam ingredients.

## 2. Modo Agente (answer/17093911)
- Colaborador criativo para brainstorm, refinar prompts e guiar geração por conversa. **Só web/PC.**
- Faz: desenvolve conceitos em prompts acionáveis; gera vídeo/imagem; edita mídia; **cria várias variações ao mesmo tempo**; organiza assets (renomear/agrupar/arquivar); aceita mídia arrastada como contexto.
- **Ativar:** botão **Agent** no prompt box; painel lateral expansível.
- **Sessões:** salvam automático por projeto; abrir/criar/renomear/excluir. Excluir sessão limpa o chat mas a mídia gerada permanece.
- **Agent Instructions:** dá pra adicionar **diretrizes customizadas + imagens de referência** para melhorar consistência ("Add instruction").
- **Settings:** confirmação antes de gerar (Always/Never), aspect ratio/quantidade default de imagens, orientação/modelo default de vídeo.
- Geração de mídia consome **créditos**; queries não. Há **cota diária** de queries. Mídia salva automático no projeto aberto.

## 3. Editar vídeos & Scenebuilder (answer/16935718)
- Originais preservados; History rastreia versões e prompts usados.
- **Editar via Agente:** arrasta vídeos no prompt box + texto descrevendo mudanças.
- **Extend:** só vídeos gerados pelo Veo; adiciona footage ao fim. Clipes estendidos não usam insert/remove/camera edit.
- **Refinement (Omni Flash):** upload até 60s/1GB (.mov/.mp4/.avi/.wmv); >30s precisa cortar; seleciona segmento de até 10s; até 3 turnos conversacionais.
- **Scenebuilder:** arranja clipes em sequência, reordena, trim, preview, download.

## 4. Avatar pessoal (answer/17102997)
- Cria "likeness" visual/áudio do próprio usuário. **Indisponível em EEA, UK, Suíça.**
- Começa no PC, finaliza no celular (QR code).
- Uso: digita `@me` no prompt + descreve como o avatar aparece.
- Dados do avatar **não podem ser compartilhados** via Tools ou links públicos.

## 5. Tools / mini-apps (answer/17104535)
- Cria ferramentas reutilizáveis por linguagem natural; compartilháveis; presets do Google. Só web/PC.
- Mídia gerada por Tool consome créditos e salva no projeto aberto.

## 6. Projetos, Assets, Characters, Collections (answer/16935308) ⭐
- **Projetos:** "+ New project"; renomear; deletar.
- **Assets por tipo:** All media, Images, Videos, **Characters**, **Scenes**, Uploads. Busca + filtros.
- **Characters (CRÍTICO para o plano do Alex):**
  - Cria descrevendo o personagem em detalhe no prompt box; faz upload ou gera **1-2 imagens** de aparência; gera; **dá nome**, escolhe/cria **voz**, opcionalmente adiciona info; Done.
  - **"O rosto, a ROUPA e a voz do seu personagem permanecem estritamente consistentes entre múltiplas gerações sem precisar reenviar as mesmas imagens toda vez."**
  - Editar/deletar via Project → Characters.
- **Collections:** pastas para organizar assets; aninháveis; drag-and-drop.
- **Download/Share:** hover → More → Download (GIF em 270p). Share com "Include inputs". Todos os vídeos têm **SynthID watermark** invisível.

## 7. Modelos & features (answer/16352836)
- Veo models, Gemini Omni Flash, Imagen 4, Gemini. **Conferir modelo ativo + custo de créditos antes de gerar.**
- **Veo 3.1 — Lite & Fast:** text-to-video nas 2 proporções, durações 4s/6s/8s (Fast add 10s). Frames-to-video (first frame) e ingredients/references só a 8s.
- **Veo 3.1 — Quality:** igual ao Lite; first+last frame "em breve". Video-to-video e extend indisponíveis.
- **Gemini Omni Flash (todos):** clipes de 10s, edita vídeos upload/gerados, cria vozes custom. Algumas features só em certos países.
- **Imagem:** Nano Banana 2 (default free), Nano Banana Pro (Ultra), Imagen 4.

---

## Implicações cruas para o app (a discutir com agentes)
1. **Characters do Flow travam ROUPA + rosto + voz.** Isso conflita diretamente com a estratégia do app de **variar roupa por cenário**. Tensão central a resolver.
2. Se a persona vira um Character (`@nome`), o **bloco de aparência "handsome" no prompt pode ficar redundante** — o Flow já mantém a consistência facial. Muda o papel dos campos de persona.
3. **1 projeto por página** = assets/sessões isolados por persona → casa com o catálogo "1 persona por archetype".
4. O Veo 3.1 (Fast) gera a **8s** com ingredients — bate com o uso atual (Reels 8s 9:16).
5. O prompt exportado é consumido pelo **Agente** (conversa), não pela prompt box pura — o Agente tolera linguagem mais solta, mas instrução visual ainda renderiza melhor em inglês.
