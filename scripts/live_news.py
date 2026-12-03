#!/usr/bin/env python3
"""Robô de notícias ao vivo.

Fica rodando dentro de um job do GitHub Actions (até ~5h40) e, a cada minuto,
lê os feeds rápidos (FinancialJuice, InvestingLive e os marcados com "breaking"
ou "fast" em feeds.json). Os outros feeds são relidos a cada 5 minutos.

Quando aparece notícia nova, grava um único arquivo live.json num branch
separado, "ao-vivo", sempre com um commit só (o histórico do main não cresce
e o GitHub Pages não precisa recompilar o site). As páginas leem esse arquivo
pela API do GitHub, que responde sem o cache de 5 a 10 minutos do Pages.

Variáveis de ambiente:
  LIVE_MINUTES  quanto tempo o laço fica rodando (padrão 340)
  LIVE_DRY=1    só testa: lê os feeds uma vez e grava live.json na pasta atual
"""
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_news as fn  # noqa: E402

BRANCH = "ao-vivo"
FAST_EVERY = 60          # segundos entre leituras dos feeds rápidos
SLOW_EVERY = 300         # segundos entre leituras de todos os outros feeds
WEEKEND_FAST_EVERY = 180  # fim de semana: mercado fechado, menos pressa


def is_fast(feed):
    return bool(feed.get("fast") or feed.get("breaking"))


def weekend(now):
    # Forex fecha sexta 22h UTC e abre domingo 21h UTC.
    wd, h = now.weekday(), now.hour
    return (wd == 4 and h >= 22) or wd == 5 or (wd == 6 and h < 21)


def git(*args, inp=None):
    return subprocess.run(["git", *args], input=inp, capture_output=True, text=True, check=True).stdout.strip()


def publish(payload):
    """Troca o conteúdo do branch ao-vivo por um commit novo, sem histórico."""
    blob = git("hash-object", "-w", "--stdin", inp=payload)
    tree = git("mktree", inp=f"100644 blob {blob}\tlive.json\n")
    commit = git("-c", "user.name=tgn-bot", "-c", "user.email=actions@users.noreply.github.com",
                 "commit-tree", tree, "-m", "Notícias ao vivo")
    for tent in range(3):
        try:
            git("push", "-f", "-q", "origin", f"{commit}:refs/heads/{BRANCH}")
            return True
        except subprocess.CalledProcessError as e:
            print(f"push falhou ({tent + 1}/3): {e.stderr.strip()[:200]}", file=sys.stderr)
            time.sleep(5 * (tent + 1))
    return False


def main():
    dry = os.environ.get("LIVE_DRY") == "1"
    minutes = float(os.environ.get("LIVE_MINUTES", "340"))
    end = time.time() + minutes * 60
    fast = [f for f in fn.FEEDS if is_fast(f)]
    slow = [f for f in fn.FEEDS if not is_fast(f)]
    cache = {}            # nome do feed -> últimos itens lidos (se um feed falhar, fica o anterior)
    status = {}
    last_fast = last_slow = 0
    last_sig = None
    pushes = 0
    while True:
        now = time.time()
        wait_fast = WEEKEND_FAST_EVERY if weekend(datetime.now(timezone.utc)) else FAST_EVERY
        todo = []
        if now - last_fast >= wait_fast:
            todo += fast
            last_fast = now
        if now - last_slow >= SLOW_EVERY:
            todo += slow
            last_slow = now
        for feed in todo:
            items, st = fn.collect([feed])
            status[feed["name"]] = st[0]
            if items:
                cache[feed["name"]] = items
        all_items = [it for f in fn.FEEDS for it in cache.get(f["name"], [])]
        if all_items:
            data, brk = fn.build(all_items, [status[f["name"]] for f in fn.FEEDS if f["name"] in status])
            sig = [(it["link"], it["title"]) for it in data["items"][:120]]
            if sig != last_sig:
                payload = json.dumps({"updated": data["updated"], "news": data, "breaking": brk},
                                     ensure_ascii=False, separators=(",", ":"))
                if dry:
                    Path("live.json").write_text(payload, encoding="utf-8")
                    print(f"live.json: {len(data['items'])} notícias, {len(brk['items'])} no Breaking")
                    return
                if publish(payload):
                    last_sig = sig
                    pushes += 1
                    print(f"{data['updated'][11:19]} publicado ({len(data['items'])} notícias, topo: {data['items'][0]['title'][:70]})")
        if time.time() > end:
            break
        time.sleep(15)
    print(f"Fim do turno: {pushes} atualizações publicadas.")


if __name__ == "__main__":
    main()
