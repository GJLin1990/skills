#!/bin/bash
# a line of capture jobs, one browser at a time (each needs 3-4 GB; two lines at once is the limit)
cd $(dirname "$0")
OUT=${OUT:-../taxi/assets/seq}; L=${L:-.}
run() { echo "[queue] $(date +%T) start $*" >> $L/queue.log; timeout 3000 "$@" >> $L/queue.log 2>&1; echo "[queue] $(date +%T) end rc=$? $*" >> $L/queue.log; }
for job in "$@"; do
  case $job in
    wait:*) while pgrep -f "${job#wait:}" > /dev/null; do sleep 3; done ;;
    crash) rm -rf $OUT/redcam $OUT/crash $OUT/crash2; run node sc_final.mjs crash $OUT ;;
    storm|night|drive|modrun|redcam) rm -rf $OUT/$job; run node sc_final.mjs $job $OUT ;;
    red) rm -rf $OUT/red $OUT/red_choice $OUT/red_reply; run node sc_final.mjs red $OUT ;;
    mod) rm -rf $OUT/_new; run node sc_final.mjs mod $OUT/_new; if [ -f $OUT/_new/mod/log.json ]; then rm -rf $OUT/mod; mv $OUT/_new/mod $OUT/mod; fi; rm -rf $OUT/_new ;;
    cars) CARS="navy_none_taxi:b yellow_none_taxi:a cream_wave_boat:a red_flame_heart:a black_star_cavis:a navy_wave_robin:a yellow_none_dog:a black_totem_taxi:a cream_star_heart:a" run node cap_mod.mjs ${CARRAW:-./carraw} iso ;;
    *) rm -rf $OUT/$(echo $job | cut -d: -f4); run node cap_cine.mjs $OUT rec $job ;;
  esac
done
echo "[queue] $(date +%T) line done: $*" >> $L/queue.log
