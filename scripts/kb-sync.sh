#!/usr/bin/env bash
# ── KB Auto-Sync ─────────────────────────────────────────────────────────────
# Scans docs/html/ for new .html files not yet in public/kb/ or kbArticles.js,
# copies them to public/kb/, and appends entries to kbArticles.js.
# Run via cron every 3 hours.
# ──────────────────────────────────────────────────────────────────────────────

set -euo pipefail

PROJECT="/home/jmallari/workspace"
DOCS_DIR="$PROJECT/docs/html"
KB_DIR="$PROJECT/public/kb"
ARTICLES_FILE="$PROJECT/src/data/kbArticles.js"
LOG_FILE="$PROJECT/scripts/kb-sync.log"

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" >> "$LOG_FILE"; }

# Ensure dirs exist
mkdir -p "$KB_DIR"

ADDED=0

for html_file in "$DOCS_DIR"/*.html; do
  [ -f "$html_file" ] || continue

  filename="$(basename "$html_file")"
  article_id="${filename%.html}"

  # Skip if already registered in kbArticles.js
  if grep -qF "'$filename'" "$ARTICLES_FILE" 2>/dev/null; then
    continue
  fi

  # Copy to public/kb/
  cp "$html_file" "$KB_DIR/$filename"

  # Extract <title> from the HTML file
  title="$(grep -oP '(?<=<title>).*?(?=</title>)' "$html_file" | head -1 | sed "s/'/\\\\'/g")"
  [ -z "$title" ] && title="$article_id"

  # Strip trailing suffixes like " — Site Name" or " - Site Name"
  short_title="$(echo "$title" | sed 's/ *[—–-] *[^—–-]*$//')"
  [ -z "$short_title" ] && short_title="$title"

  # Extract first <p> or <header p> text as excerpt (first 200 chars)
  excerpt="$(grep -oP '(?<=<p>|<p ).*?(?=</p>)' "$html_file" | head -1 | sed 's/<[^>]*>//g; s/&amp;/\&/g; s/&lt;/</g; s/&gt;/>/g; s/&quot;/"/g' | cut -c1-200 | sed "s/'/\\\\'/g")"
  [ -z "$excerpt" ] && excerpt="Documentation for $short_title."

  # Estimate read time: ~200 words/min, rough word count from stripped HTML
  word_count="$(sed 's/<[^>]*>//g' "$html_file" | wc -w)"
  read_time=$(( (word_count + 199) / 200 ))
  [ "$read_time" -lt 2 ] && read_time=2

  # Auto-categorize based on keywords in filename and title
  combined="$(echo "$article_id $title" | tr '[:upper:]' '[:lower:]')"
  category="setup"
  if echo "$combined" | grep -qE 'sip|voip|kamailio|freeswitch|fusionpbx|trunk|extension|webrtc|dialer|softphone|hardphone|telephon|provisioning'; then
    category="telecom"
  elif echo "$combined" | grep -qE 'ui|design|dashboard|landing|theme|css|layout|page'; then
    category="ui"
  elif echo "$combined" | grep -qE 'security|auth|access|user.?manage|login|password|credential|role'; then
    category="security"
  fi

  # Generate tags from title words (skip short/common words)
  tags="$(echo "$short_title" | tr -cs '[:alnum:]' '\n' | awk 'length>=3 && !/^(and|the|for|with|from|into|that|this|are|was|has|have)$/' | head -5 | sed "s/.*/'&'/" | paste -sd, -)"
  [ -z "$tags" ] && tags="'Documentation'"

  today="$(date '+%Y-%m-%d')"

  # Build the new article entry
  entry="  {
    id:          '$article_id',
    title:       '$short_title',
    excerpt:     '$excerpt',
    category:    '$category',
    file:        '$filename',
    author:      'Jim Mallari',
    date:        '$today',
    readTime:    $read_time,
    tags:        [$tags],
    featured:    false,
  },"

  # Insert before the closing ] of KB_ARTICLES array
  # Find the last line with just "]" and insert before it
  sed -i "/^]$/i\\
$entry" "$ARTICLES_FILE"

  log "ADDED: $filename (category=$category, readTime=${read_time}m)"
  ADDED=$((ADDED + 1))
done

if [ "$ADDED" -eq 0 ]; then
  log "No new articles found."
else
  log "Synced $ADDED new article(s) to KB."
fi
