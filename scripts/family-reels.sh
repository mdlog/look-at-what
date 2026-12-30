#!/bin/sh
# Downloads the Clark family reels (public domain, Internet Archive) and prepares one short clip from each.
# Usage: sh scripts/family-reels.sh [id ...]   Without ids, prepares every clip that is not ready yet.
set -u
mkdir -p data/reels
while IFS='|' read -r id reel start seconds year title; do
  case "$id" in ''|\#*) continue ;; esac
  if [ $# -gt 0 ]; then case " $* " in *" $id "*) ;; *) continue ;; esac
  elif [ -f "public/clips/$id/clip.json" ]; then continue; fi
  item="castaoca_000$reel"; film="data/reels/$reel.mp4"
  if [ ! -f "$film" ]; then
    name=$(curl -sSfL -m 30 "https://archive.org/metadata/$item" | python3 -c 'import sys,json,urllib.parse as u
f=[x for x in json.load(sys.stdin)["files"] if x["name"].lower().endswith(".mp4")]
print(u.quote(min(f,key=lambda x:int(x.get("size",0)))["name"]))') || continue
    curl -sSfL -m 400 --retry 3 -C - -o "$film.part" "https://archive.org/download/$item/$name" && mv "$film.part" "$film" || continue
  fi
  node src/prepare.ts "$film" "$id" "$start" "$seconds" "$year" "https://archive.org/details/$item" "$title" </dev/null || echo "$id: failed"
done <<'LIST'
basket|138|14|50|1949|Easter Sunday at Perris
zoo|136|135|52|about 1950|R.B. at the Zoo
elephant|136|27|50|about 1950|The Animals at the Zoo
kiddyland|127|160|62|about 1950|R.B. and Pam at Kiddyland
engine|132|22|60|1950|R.B. and Pam with Fire Engine and Frickie
picnic|130|128|62|1950|Pam and R.B. at Home
birthday|131|36|56|1950|R.B. and Pam's Birthday Party
school|149|160|64|1953|R.B. at School with Sister Georgina
hats|150|82|58|1953|Easter, R.B. and Pam
mountains|147|88|56|1954|Kids in Snow
snow|144|14|58|1957|R.B., Pam, Danny and Pauline Play in the Snow
LIST
