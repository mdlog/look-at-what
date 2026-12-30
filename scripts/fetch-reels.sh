#!/bin/sh
# Downloads all Clark family reels used in the demo, several at a time.
mkdir -p data/reels
for n in 127 130 131 132 136 138 144 147 149 150; do
  [ -f "data/reels/$n.mp4" ] || (
    item="castaoca_000$n"
    name=$(curl -sSfL -m 30 "https://archive.org/metadata/$item" | python3 -c 'import sys,json,urllib.parse as u
f=[x for x in json.load(sys.stdin)["files"] if x["name"].lower().endswith(".mp4")]
print(u.quote(min(f,key=lambda x:int(x.get("size",0)))["name"]))') &&
    curl -sSfL -m 500 --retry 3 -o "data/reels/$n.dl" "https://archive.org/download/$item/$name" && mv "data/reels/$n.dl" "data/reels/$n.mp4"
  ) &
done
wait
