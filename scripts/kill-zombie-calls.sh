#!/bin/bash
# Kill zombie calls older than 2 hours (7200 seconds)
MAX_AGE=7200
NOW=$(date +%s)

fs_cli -x "show calls" 2>/dev/null | tail -n +2 | grep -v "^$" | grep -v "total\." | while IFS=, read -r uuid direction created epoch rest; do
  [ -z "$epoch" ] && continue
  age=$((NOW - epoch))
  if [ "$age" -gt "$MAX_AGE" ]; then
    fs_cli -x "uuid_kill $uuid" 2>/dev/null
    echo "$(date '+%Y-%m-%d %H:%M:%S') Killed zombie call $uuid (age: ${age}s)" >> /home/jmallari/workspace/scripts/zombie-calls.log
  fi
done
