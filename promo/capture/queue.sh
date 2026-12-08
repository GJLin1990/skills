#!/bin/bash
# one capture browser at a time (each needs ~3 GB); every job logs to rev/fin/queue.log
cd $SCRATCH/cap
OUT=/home/user/skills/promo/taxi/assets/seq; L=$SCRATCH/rev/fin
run() { echo "[queue] $(date +%T) start $*" >> $L/queue.log; timeout 3000 "$@" >> $L/queue.log 2>&1; echo "[queue] $(date +%T) end rc=$? $*" >> $L/queue.log; }
for job in "$@"; do
  case $job in
    crash) rm -rf $OUT/redcam $OUT/crash $OUT/crash2; run node sc_final.mjs crash $OUT ;;
    storm|night|drive) rm -rf $OUT/$job; run node sc_final.mjs $job $OUT ;;
    red) rm -rf $OUT/red $OUT/red_choice $OUT/red_reply; run node sc_final.mjs red $OUT ;;
    mod) rm -rf $OUT/mod $OUT/modrun; run node sc_final.mjs mod $OUT ;;
    cars) run node cap_mod.mjs $SCRATCH/carraw iso ;;
    *) rm -rf $OUT/${job##*:}; run node cap_cine.mjs $OUT rec $job ;;
  esac
done
echo "[queue] all done" >> $L/queue.log
