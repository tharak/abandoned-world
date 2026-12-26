// Small drawn busts for the radio. Flat shapes, one light side.
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const wrap = (inner, bg = '#4a302c') => `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="${bg}"/>${inner}</svg>`;

// skin, hair shape, one distinguishing thing each, and the tools of their trade
const FACES = {
  okafor: { kit: '<path d="M22 53h3v11h-3zM27 53h3v11h-3z" fill="#5fe39c"/>', skin: '#7a4b34', shade: '#5c3525', tag: 0xffc46b, hair: '<path d="M20 25q0-13 12-13t12 13l-2-4q-10-5-20 0z" fill="#1f1517"/>', more: '<path d="M37 27l5 9" stroke="#a96f54" stroke-width="1.4"/>' },
  brandt: { suit: ['#8a5640', '#6b4233'], kit: '<path d="M10 49l34 15h-9L8 53z" fill="#3a2620"/><g fill="#d9c08a"><circle cx="17" cy="54" r="3.600"/><circle cx="26" cy="57.500" r="3.600"/><circle cx="35" cy="61" r="3.600"/></g>', skin: '#d9a184', shade: '#b67d62', tag: 0xff7d5c, hair: '<path d="M19 27q-1-16 13-16t13 16q-3-9-13-9t-13 9z" fill="#a4532c"/>', more: '<path d="M22 36q2 13 10 13t10-13q-2 5-10 5t-10-5z" fill="#a4532c"/>' },
  yun: { kit: '<path d="M58 48q-14 3-20 16h-8q8-19 26-21z" fill="#a37a36"/><path d="M52 45l3 5M46 48l4 5M41 53l5 4M37 58l6 3" stroke="#ffd98a" stroke-width="1.500"/>', skin: '#e3b98f', shade: '#c0936c', tag: 0x7fe0c3, hair: '<path d="M18 34q-2-23 14-23t14 23l-3-11q-9 1-16-4-4 5-6 5z" fill="#241a22"/>', more: '<path d="M21 29h9v5h-9zM34 29h9v5h-9zM30 31h4" fill="none" stroke="#2b2027" stroke-width="1.6"/>' },
  vale: { suit: ['#4a3d63', '#352c46'], kit: '<path d="M4 53l17-7 3 5-19 8zM60 53l-17-7-3 5 19 8z" fill="#5b4a7c"/><path d="M5 58l19-8M59 58l-19-8" stroke="#b9a5ff" stroke-width="1.400"/><path d="M14 27q0-17 18-17t18 17l-6-3q-12-5-24 0z" fill="#352c46"/><path d="M14 27l6-3q12-5 24 0l6 3" stroke="#b9a5ff" stroke-width="1.400" fill="none"/><path d="M32 15q-9-2-10-12 5 7 10 7t10-7q-1 10-10 12z" fill="#d8ac55"/>', skin: '#b57d58', shade: '#8f5d3f', tag: 0xb9a5ff, hair: '<path d="M20 26q-1-14 12-14t12 14q-1-6-5-8l-9-1q-9 1-10 9z" fill="#d8c7a8"/><path d="M41 14q9 5 6 20l-3-3z" fill="#d8c7a8"/>', more: '' },
};

const marine = (f) => wrap(`
  <path d="M6 64q2-16 17-18h18q15 2 17 18z" fill="${f.suit?.[0] ?? '#b9ad98'}"/><path d="M32 46h9q15 2 17 18H32z" fill="${f.suit?.[1] ?? '#8d8272'}"/>
  <path d="M24 50h16v14H24z" fill="#4b484f"/><path d="M14 52h6v12h-6z" fill="${hex(f.tag)}"/><rect x="44" y="47" width="9" height="7" fill="#3a3036"/><circle cx="48.500" cy="50.500" r="2.600" fill="#fff0d0"/>
  <path d="M27 40h10v9H27z" fill="${f.shade}"/><path d="M21 25q0-11 11-11t11 11v6q0 13-11 13T21 31z" fill="${f.skin}"/><path d="M32 14q11 0 11 11v6q0 13-11 13z" fill="${f.shade}" opacity=".55"/>
  <path d="M25.500 28.500h4M34.500 28.500h4" stroke="#1f1517" stroke-width="2.200" stroke-linecap="round"/><path d="M29 38.500q3 1.200 6 0" stroke="#4d2a22" stroke-width="1.500" fill="none"/>${f.more}${f.hair}${f.kit}`);

const OTHERS = {
  wren: wrap(`<path d="M4 64q3-15 19-18h18q16 3 19 18z" fill="#3f4f5c"/><path d="M26 46l6 9 6-9v18H26z" fill="#f0e5d3"/><path d="M10 54h9v3h-9zM10 59h9v2h-9z" fill="#ffd9a0"/>
    <path d="M27 39h10v10H27z" fill="#a8765c"/><path d="M21 26q0-11 11-11t11 11v5q0 13-11 13T21 31z" fill="#c9957a"/><path d="M32 15q11 0 11 11v5q0 13-11 13z" fill="#a8765c" opacity=".6"/>
    <path d="M15 22q2-13 17-13t17 13l-2 3H17z" fill="#2f3c47"/><path d="M17 23h30v4H17z" fill="#1d262e"/><circle cx="32" cy="17" r="3" fill="#ffd9a0"/><path d="M25.500 31h4M34.500 31h4" stroke="#1f1517" stroke-width="2.200" stroke-linecap="round"/><path d="M28 39h8" stroke="#6b3e33" stroke-width="1.500"/>`, '#2b3640'),
  sorley: wrap(`<path d="M6 64q2-14 17-17h18q15 3 17 17z" fill="#6f7a4f"/><path d="M25 47h14l-3 17h-8z" fill="#e8dcc6"/><path d="M27 40h10v10H27z" fill="#b98a72"/>
    <path d="M16 40q-3-29 16-29t16 29q-2 6-5 6l1-18q-12 1-17-7-4 7-7 7l1 18q-3 0-5-6z" fill="#8f8b88"/><path d="M22 27q8-1 10-6 4 6 11 6v5q0 12-11 12T22 32z" fill="#ddb298"/>
    <circle cx="27" cy="31" r="4" fill="none" stroke="#33262a" stroke-width="1.600"/><circle cx="37.500" cy="31" r="4" fill="none" stroke="#33262a" stroke-width="1.600"/><path d="M29 39.500q3 1.500 6 0" stroke="#8a4c40" stroke-width="1.500" fill="none"/>`, '#3d4530'),
  gleaner: wrap(`<path d="M6 64V44l8-8h36l8 8v20z" fill="#3d3949"/><path d="M12 64V48l6-6h28l6 6v16z" fill="#8c8399"/><ellipse cx="32" cy="31" rx="21" ry="25" fill="#5b4680"/><ellipse cx="32" cy="31" rx="21" ry="25" fill="none" stroke="#94733f" stroke-width="2.500"/>
    <path d="M22 26q-1-14 10-14t10 14q0 5-4 9l-2 9q-4 5-8 0l-2-9q-4-4-4-9z" fill="#8b7f86"/><path d="M32 12q11 0 10 14 0 5-4 9l-2 9q-2 2.500-4 2.500z" fill="#6b6069"/><path d="M27 17h10M26.500 20h11" stroke="#5a5059" stroke-width="1"/><ellipse cx="28" cy="29" rx="2.800" ry="2.200" fill="#1c1824"/><ellipse cx="36" cy="29" rx="2.800" ry="2.200" fill="#1c1824"/><circle cx="28.300" cy="29" r="1" fill="#e3c8ff"/><circle cx="36.300" cy="29" r="1" fill="#e3c8ff"/><path d="M29.500 41h5" stroke="#4a4049" stroke-width="1.300"/>
    <path d="M22 24Q10 20 12 8M42 24q12-4 10-16" stroke="#86606b" stroke-width="2.500" fill="none"/><path d="M20 15q5-7 11-8" stroke="#fff" stroke-width="2" fill="none" opacity=".7"/><path d="M8 52h6M50 52h6M27 58h10" stroke="#c79bff" stroke-width="2.500"/>`, '#2a1f38'),
};

export const portrait = (id) => (FACES[id] ? marine(FACES[id]) : OTHERS[id] ?? wrap(''));
