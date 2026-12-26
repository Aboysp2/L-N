name: Update Labarkouh News

on:
  schedule:
    # يعمل كل 30 دقيقة (قد تتأخر الجدولة قليلًا أحيانًا حسب ضغط خوادم GitHub)
    - cron: "*/30 * * * *"
  workflow_dispatch:

permissions:
  contents: write

concurrency:
  group: fetch-news
  cancel-in-progress: true

jobs:
  update-news:
    runs-on: ubuntu-latest
    timeout-minutes: 10

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "22"

      - name: Fetch feeds and extract og:image
        run: node scripts/fetch-news.mjs

      - name: Commit updated news.json
        run: |
          if [ ! -f news.json ]; then
            echo "news.json not found"
            exit 0
          fi
          if [ -n "$(git ls-files news.json)" ] && git diff --quiet news.json; then
            echo "No changes in news.json"
            exit 0
          fi
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add news.json
          git diff --cached --quiet && exit 0
          git commit -m "chore: update news.json"
          git pull --rebase origin "${GITHUB_REF_NAME}"
          git push
