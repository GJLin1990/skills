// 標題 LOGO：ZOO＋M。兩個 O 是長了耳朵的輪子（柴犬耳、黑熊耳），輪框是肉球。
const paw = (c) => `<g fill="${c}" stroke="none"><ellipse cx="0" cy="7.5" rx="11" ry="9"/><ellipse cx="-12.5" cy="-3.5" rx="4.6" ry="6" transform="rotate(-24 -12.5 -3.5)"/><ellipse cx="-4.6" cy="-11" rx="4.7" ry="6.4" transform="rotate(-8 -4.6 -11)"/><ellipse cx="4.6" cy="-11" rx="4.7" ry="6.4" transform="rotate(8 4.6 -11)"/><ellipse cx="12.5" cy="-3.5" rx="4.6" ry="6" transform="rotate(24 12.5 -3.5)"/></g>`;
const wheel = (x, hub, pawC, n) => `<g transform="translate(${x} 104)"><circle r="37" class="lg-tyre"/><g class="lg-hub h${n}"><circle r="27" fill="${hub}"/>${paw(pawC)}</g></g>`;
const Z = 'M34 46H138V76L82 134H140V164H26V134L84 76H34Z';
const M = 'M450 164V46H484L516 100L548 46H582V164H548V104L526 142H506L484 104V164Z';
const O = (x) => `M${x - 62} 104a62 62 0 1 0 124 0a62 62 0 1 0 -124 0Z`;
const X1 = 226;
const X2 = 374;
const ear = (x, r) => `M${x - r} 44a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const EAR1 = `M${X1 - 60} 74 ${X1 - 55} 12 ${X1 - 10} 42ZM${X1 + 60} 74 ${X1 + 55} 12 ${X1 + 10} 42Z`;
const EAR2 = ear(X2 - 43, 23) + ear(X2 + 43, 23);
const all = `<path d="${EAR1}"/><path d="${EAR2}"/><path d="${Z}"/><path d="${O(X1)}"/><path d="${O(X2)}"/><path d="${M}"/>`;

export const LOGO = `<svg class="logo" viewBox="8 -6 596 200" role="img" aria-label="ZOOM">
  <g class="lg-drop" transform="translate(0 11)">${all}</g>
  <g class="lg-line">${all}</g>
  <g stroke-linejoin="round" stroke-width="9">
    <path d="${EAR1}" fill="#f2953c" stroke="#f2953c"/><path d="M${X1 - 46} 54 ${X1 - 44} 30 ${X1 - 26} 43ZM${X1 + 46} 54 ${X1 + 44} 30 ${X1 + 26} 43Z" fill="#ffe3c4" stroke="#ffe3c4" stroke-width="4"/>
    <path d="${EAR2}" fill="#4a3428" stroke="none"/><path d="${ear(X2 - 43, 12)}${ear(X2 + 43, 12)}" fill="#c98f5e" stroke="none"/>
    <path d="${Z}" class="lg-a"/><path d="${O(X1)}" class="lg-a"/><path d="${O(X2)}" class="lg-a"/><path d="${M}" class="lg-b"/>
  </g>
  ${wheel(X1, '#ef4b34', '#fff6e6', 1)}${wheel(X2, '#2fa9c9', '#fff6e6', 2)}
</svg>`;
