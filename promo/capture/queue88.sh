#!/bin/bash
# capture jobs against the v0.88 build (GAME=game88.html), one browser at a time
cd /tmp/claude-0/s/002681150233/scratchpad/cap
export GAME=${GAME:-game89.html}
OUT=/home/user/skills/promo/taxi/assets/seq; L=/tmp/claude-0/s/002681150233/scratchpad/rev/fin
run() { echo "[queue] $(date +%T) start $*" >> $L/queue.log; timeout 4200 "$@" >> $L/queue.log 2>&1; echo "[queue] $(date +%T) end rc=$? $*" >> $L/queue.log; }
for job in "$@"; do
  case $job in
    wait:*) while pgrep -f "${job#wait:}" > /dev/null; do sleep 3; done ;;
    cars88) mkdir -p /tmp/claude-0/s/002681150233/scratchpad/carraw88; CARS="black_star_cavis:a navy_wave_robin:a yellow_none_dog:a" run node cap_mod.mjs /tmp/claude-0/s/002681150233/scratchpad/carraw88 iso ;;
    modrun) rm -rf $OUT/modrun; run node sc_final.mjs modrun $OUT ;;
    mod) rm -rf $OUT/_new; run node sc_final.mjs mod $OUT/_new; if [ -f $OUT/_new/mod/log.json ]; then rm -rf $OUT/mod; mv $OUT/_new/mod $OUT/mod; fi; rm -rf $OUT/_new ;;
  esac
done
echo "[queue] $(date +%T) line done: $*" >> $L/queue.log
