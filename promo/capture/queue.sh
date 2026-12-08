#!/bin/bash
# one capture browser at a time (each needs ~3 GB); every job logs to rev/fin/queue.log
cd /tmp/claude-0/s/002681150233/scratchpad/cap
OUT=/home/user/skills/promo/taxi/assets/seq; L=/tmp/claude-0/s/002681150233/scratchpad/rev/fin
run() { echo "[queue] $(date +%T) start $*" >> $L/queue.log; timeout 1500 "$@" >> $L/queue.log 2>&1; echo "[queue] $(date +%T) end rc=$? $*" >> $L/queue.log; }
for job in "$@"; do
  case $job in
    crash) rm -rf $OUT/redcam $OUT/crash $OUT/crash2; run node sc_final.mjs crash $OUT ;;
    storm) rm -rf $OUT/storm; run node sc_final.mjs storm $OUT ;;
    night) rm -rf $OUT/night; run node sc_final.mjs night $OUT ;;
    *) rm -rf $OUT/${job##*:}; run node cap_cine.mjs $OUT rec $job ;;
  esac
done
echo "[queue] all done" >> $L/queue.log
