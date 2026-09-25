# deploy/

Ferramentas de operação do prompt-factory que não fazem parte do app (o app e o `Dockerfile` ficam
na raiz). **Viva** = em uso ou pronta para reusar. **Arquivada** = one-off já executado, guardado
em `_archive/` como histórico e pelos JSON de backup de dado que vão junto.

| Pasta | Para que serve | Estado |
|---|---|---|
| `pocketbase/pb_migrations/` | Schema do PB. Aplicar nos dois bancos (ver `pocketbase/README.md`) | viva |
| `pocketbase/checks/` | Checks de saúde do PB (health, SSE, write-restart-read, login do `/_/`, schema, backup) | viva |
| `pocketbase/README.md`, `docker-compose.example.yml` | Runbook e compose de referência do PB | viva (o corpo do README é o bootstrap de 2026-05, no druska) |
| `backup/` | Backup/off-site/drill de restore do PB e `RUNBOOK.md` | viva (em revisão no TODO-DEPLOY-01 §5) |
| `roles/` | `rules.js` (API rules por papel), `apply-rules.js`, `smoke-test.js`, `RUNBOOK.md` de funcionários | viva |
| `realtime/` | `smoke-test.js` do realtime (sync entre dispositivos, isolamento por papel) | viva |
| `_archive/refresh/` | Refresh semanal do style-guide (REF-01). **Quebrado e aposentado**; nunca afetou a prod | arquivada |
| `_archive/migration/` | Migração localStorage → PB, limpeza de legado, regen do pool, destilação do style-guide (2026-06) | arquivada |
| `_archive/catalog-generation/` | Geração em lote de looks/cenários e classificação de `dress_code` (2026-06) | arquivada |
| `_archive/catalog-triage/` | Triagem dos looks/cenários inativos (2026-06) | arquivada |
| `_archive/competitor-import/` | Import dos `competitor_refs` (`competitor-data.json` é o dado-fonte) | arquivada |
| `_archive/personas-seed/` | Seed das 11 personas próprias (B-01, 2026-05-30) | arquivada |
| `_archive/personas-cleanup/` | Backup das personas do Weuker apagadas em prod | arquivada |
| `_archive/cleanup/` | Backups de limpezas de dado (prompts, looks PT, aparência das personas, Ethan Sterling, idioma das falas) | arquivada |
| `_archive/realtime/` | `translate-outfits.mjs`: tradução PT→EN de `outfit_description` | arquivada |
| `_archive/roles/` | Correção pontual de legendas (2026-06-02) e o backup dela | arquivada |

**Regras:**

- Todo script Node que fala com o PB **exige `PB_URL` explícito** e aborta sem ele. O único PB vivo
  é a prod (`https://prompt-factory-pb.readclarito.com`); não existe default seguro.
- Script arquivado não é para rodar de novo sem reler: vários escrevem em dado real.
- Docs antigos (`.planning/`, `docs/plans/archive/`) citam os caminhos de antes da mudança para
  `_archive/` (2026-09-25). É histórico, não foi reescrito.
