"""Extrai do yesbot, por SSH, uma linha por post publicado — com lead em janela D+7 e D+14.

Escreve TSV em stdout. Nao escreve nada no banco: e leitura pura.

Uso:
    python3 scripts/lead_report/extract.py > docs/plans/evidence/lead-report-$(date +%F).tsv

Depende de `fb_story_id` estar preenchido (backfill: yesbot/scripts/resolve-story-ids.ts).
Sem ela nao ha juncao possivel — `fb_post_id` guarda o video_id do reel, e o log de
comentario guarda `<page_fb_id>_<story_id>`. Medido em 2026-08-22: 0 casamentos sem a coluna.
"""
import base64
import subprocess
import sys

HOST = 'root@82.197.65.46'

# `code` = os DOIS primeiros tokens do nome sem extensao: `c_e1zo6k2hbtyp5x0.mp4` -> `c_e1zo6k2hbtyp5x0`
# e `c_abc_hash.mp4` -> `c_abc`. Espelha matchFileByCode (prefixo + fronteira). Nome que nao
# comeca com `c_` devolve string vazia — o post entra no relatorio assim mesmo, so sem ligacao
# com o PocketBase (492 dos 1.147 publicados estao nessa situacao, medido em 22/08).
#
# REPLACE no TO_BASE64 e obrigatorio: o MySQL quebra a linha a cada 76 chars e isso destroi o TSV.
SQL = r"""
SELECT CASE WHEN i.file_name LIKE 'c\_%'
            THEN SUBSTRING_INDEX(SUBSTRING_INDEX(i.file_name, '.', 1), '_', 2)
            ELSE '' END                                             AS code,
       p.page_name,
       COALESCE(i.published_at, i.publish_started_at, i.scheduled_time) AS published_at,
       i.group_cta,
       REPLACE(REPLACE(TO_BASE64(COALESCE(i.caption, '')), '\n', ''), '\r', '') AS caption_b64,
       (SELECT COUNT(*) FROM yb_comment_automation_logs l
         WHERE l.post_id = i.fb_story_id)                           AS comentarios,
       (SELECT COUNT(DISTINCT l.commenter_id) FROM yb_comment_automation_logs l
         WHERE l.post_id = i.fb_story_id)                           AS comentaristas,
       (SELECT COUNT(DISTINCT l.commenter_id) FROM yb_comment_automation_logs l
          JOIN yb_subscribers s ON s.subscribe_id = l.commenter_id AND s.source = 'comment'
         WHERE l.post_id = i.fb_story_id
           AND l.created_at < COALESCE(i.published_at, i.publish_started_at, i.scheduled_time)
                              + INTERVAL 7 DAY)                     AS leads_d7,
       (SELECT COUNT(DISTINCT l.commenter_id) FROM yb_comment_automation_logs l
          JOIN yb_subscribers s ON s.subscribe_id = l.commenter_id AND s.source = 'comment'
         WHERE l.post_id = i.fb_story_id
           AND l.created_at < COALESCE(i.published_at, i.publish_started_at, i.scheduled_time)
                              + INTERVAL 14 DAY)                    AS leads_d14
  FROM yb_autopost_items i
  JOIN yb_pages p ON p.id = i.page_id
 WHERE i.status = 'published' AND i.fb_story_id IS NOT NULL
 ORDER BY published_at
"""

COLUNAS = [
    'code', 'page', 'published_at', 'group_cta', 'comentarios', 'comentaristas',
    'leads_d7', 'leads_d14', 'hook_len', 'caption_len', 'cta', 'caption',
]


def _remoto(sql: str) -> list[list[str]]:
    cmd = (
        'cd /var/www/yesbot && set -a && . ./.env && set +a && '
        'mysql -h"$DATABASE_HOST" -u"$DATABASE_USER" -p"$DATABASE_PASSWORD" "$DATABASE_NAME" '
        '-N -B -e ' + _shell_quote(sql)
    )
    out = subprocess.run(['ssh', HOST, cmd], capture_output=True, text=True)
    linhas = [l for l in out.stdout.splitlines() if l.strip() and 'Warning' not in l]
    if not linhas and out.returncode != 0:
        sys.exit(f'consulta falhou: {out.stderr.strip()[:400]}')
    return [l.split('\t') for l in linhas]


def _shell_quote(s: str) -> str:
    return "'" + s.replace("'", "'\\''") + "'"


def partes_da_legenda(caption: str) -> tuple[int, int, str]:
    """Devolve (tamanho do hook, tamanho da legenda, CTA).

    hook = primeira linha util. cta = ultima linha util.

    "Util" exclui dois tipos de linha que NAO sao texto: a linha so de hashtags e a linha de
    pontuacao solta (`.` sozinho, o truque de empurrar as hashtags para baixo do "Ver mais").
    Sem essa segunda exclusao, 647 das 1.147 linhas do relatorio saiam com cta='.'.
    """
    uteis = []
    for linha in caption.splitlines():
        t = linha.strip()
        if not t:
            continue
        if t.startswith('#'):
            continue
        # so pontuacao/simbolo: separador visual, nao conteudo.
        if not any(c.isalnum() for c in t):
            continue
        uteis.append(t)
    if not uteis:
        return 0, len(caption), ''
    return len(uteis[0]), len(caption), uteis[-1]


def main() -> None:
    print('\t'.join(COLUNAS))
    for r in _remoto(SQL):
        if len(r) < 9:
            continue
        code, page, published_at, group_cta, cap_b64, coments, comentaristas, d7, d14 = r[:9]
        try:
            caption = base64.b64decode(cap_b64 or '').decode('utf-8', 'replace')
        except Exception:
            caption = ''
        hook_len, caption_len, cta = partes_da_legenda(caption)
        campos = [
            code, page, published_at, group_cta, coments, comentaristas, d7, d14,
            str(hook_len), str(caption_len),
            cta.replace('\t', ' '),
            caption.replace('\t', ' ').replace('\n', '\\n'),
        ]
        print('\t'.join(campos))


if __name__ == '__main__':
    main()
