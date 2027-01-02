// 廢墟怪獸拍地板：時間一到，整條街一起震。所有的車同一瞬間被震得左右晃、車尾甩出去，第一名和最後一名一樣多。
// 只看比賽時間，所以每台裝置算出來的時刻都一樣，不用連線傳。
// 晃的是車頭的方向，行進方向還是聽方向盤的；推的那一下一定往路中間，不會把人推去撞欄杆。
import { clamp } from './world.js';

const dice = (n) => { const x = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };

export class Slam {
  constructor(sim) {
    Object.assign(this, { sim, plan: sim.map.slam });
    this.reset();
  }

  reset() {
    this.n = 0; // 下一次是第幾次
    this.hits = 0; // 真的拍了幾次
    this.last = -99;
    this.next = this.when(0);
  }

  /** 第 n 次拍在第幾秒：大約固定的間隔，前後差一點點，才不會像節拍器 */
  when(n) {
    const { first, every, vary } = this.plan;
    return first + every * n + vary * dice(n);
  }

  step() {
    const { sim } = this;
    const T = sim.raceT;
    if (T < this.next) return;
    const late = T - this.next > 0.6; // 連線時時鐘往前跳：跳過去的就不補
    this.last = this.next;
    this.n++;
    while (this.when(this.n) < T) this.n++;
    this.next = this.when(this.n);
    if (late) return;
    this.hits++;
    sim.emit({ type: 'slam', n: this.n - 1 });
    const L = sim.track.length;
    sim.list.forEach((c, i) => {
      if (c.gone || c.remote) return;
      const u = c.s / L;
      const off = (c.near.off ?? 0) / (c.near.w ?? 7);
      const e = Math.abs(off) > 0.3 ? -Math.sign(off) : (this.n + i) % 2 ? 1 : -1;
      const calm = this.plan.calm.some(([a, b]) => u > a && u < b); // 正要飛過斷軌：只晃，不推
      c.rock(e, calm ? 0 : clamp(0.7 + 0.3 * Math.abs(off), 0, 1));
    });
  }
}
