// ---------------------------------------------------------------------------
// Drawn picture
// ---------------------------------------------------------------------------
// The garden is a drawing (lawn, pop-up sprinkler, potted plant, sky), animated by what is going on (`activity`):
// watering (the sprinkler sprays water arcs, drops fall and the grass sways), rain (a cloud rains over the garden,
// watering is not needed), thirsty (a plant lacks water: it wilts under a burning sun), none (at rest).

// Animations, shared by every picture. Pictures are <img>, so CSS animations run but no script does.
export const ANIM_CSS = `
  .spray { stroke-dasharray: 3 5; animation: spray .6s linear infinite; }
  .mist { animation: mist 1.2s ease-in-out infinite; }
  .fall { animation: fall 1.1s linear infinite; }
  .wave { transform-box: fill-box; transform-origin: 50% 100%; animation: wave 1.4s ease-in-out infinite alternate; }
  .wilt { transform-box: fill-box; transform-origin: 50% 100%; animation: wilt 3s ease-in-out infinite; }
  .rays { transform-box: fill-box; transform-origin: center; animation: rays 6s linear infinite; }
  .glow { animation: glow 1.6s ease-in-out infinite; }
  .drift { animation: drift 3s ease-in-out infinite alternate; }
  .d1 { animation-delay: -.22s; } .d2 { animation-delay: -.44s; } .d3 { animation-delay: -.66s; } .d4 { animation-delay: -.88s; }
  @keyframes spray { to { stroke-dashoffset: -16; } }
  @keyframes mist { 0%, 100% { opacity: .25; } 50% { opacity: .7; } }
  @keyframes fall { from { transform: translateY(-10px); opacity: 0; } 20% { opacity: .95; } to { transform: translateY(30px); opacity: 0; } }
  @keyframes wave { from { transform: skewX(-8deg); } to { transform: skewX(8deg); } }
  @keyframes wilt { 0%, 100% { transform: rotate(0); } 50% { transform: rotate(9deg) scaleY(.94); } }
  @keyframes rays { to { transform: rotate(360deg); } }
  @keyframes glow { 0%, 100% { opacity: .35; } 50% { opacity: .9; } }
  @keyframes drift { from { transform: translateX(-5px); } to { transform: translateX(5px); } }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }`;

export const svgDoc = (w, h, body, anim = false) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${anim ? `<style>${ANIM_CSS}</style>` : ""}${body}</svg>`;
export const svgUri = (svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

// Lawn (width w from x, its top at y), its blades swaying in the water or the rain.
export const lawn = (x, y, w, moving, night = false) => {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="12" rx="4" fill="${night ? "#3d7f33" : "#5aa83d"}"/>`;
  for (let i = 0; i < w / 9; i++) {
    const bx = x + 4 + i * 9;
    s += `<path class="${moving ? `wave d${i % 4}` : ""}" d="M${bx} ${y + 2} q1.5 -6 3 -9 q0 5 2 9" fill="${night ? "#58a043" : "#79c257"}"/>`;
  }
  return s;
};

// Potted plant (pot centred on cx, standing on y): green and upright, or pale and wilting when thirsty.
export const plantPot = (cx, y, thirsty) => {
  const leaf = thirsty ? "#a4b54a" : "#4caf50";
  const leaf2 = thirsty ? "#8a9a3c" : "#2e8b3e";
  let s = `<path d="M${cx - 15} ${y - 26} H${cx + 15} L${cx + 11} ${y} H${cx - 11} Z" fill="#c8693c"/><rect x="${cx - 17}" y="${y - 30}" width="34" height="6" rx="2" fill="#b35a30"/>`;
  s += `<g class="${thirsty ? "wilt" : ""}"><path d="M${cx} ${y - 30} V${y - 58}" stroke="${leaf2}" stroke-width="2.5" stroke-linecap="round"/>`;
  s += `<path d="M${cx} ${y - 40} q-16 -2 -18 -14 q14 -1 18 14 Z" fill="${leaf}"/><path d="M${cx} ${y - 46} q16 -2 18 -14 q-14 -1 -18 14 Z" fill="${leaf2}"/>`;
  s += `<path d="M${cx} ${y - 56} q-9 -3 -9 -12 q9 2 9 12 Z" fill="${leaf}"/><path d="M${cx} ${y - 56} q9 -3 9 -12 q-9 2 -9 12 Z" fill="${leaf2}"/></g>`;
  return s;
};

// Pop-up sprinkler (x: its centre, y: the lawn), spraying two water arcs and drops while it waters.
export const sprinkler = (x, y, on) => {
  let s = `<rect x="${x - 3}" y="${y - (on ? 16 : 6)}" width="6" height="${on ? 16 : 6}" rx="1.5" fill="#6b7178"/><rect x="${x - 6}" y="${y - (on ? 21 : 10)}" width="12" height="6" rx="2" fill="#3d4248"/>`;
  if (on) {
    const top = y - 21;
    s += `<circle class="mist" cx="${x}" cy="${top - 18}" r="22" fill="#4aa3ea" opacity=".3"/>`;
    s += `<path class="spray" d="M${x} ${top} Q${x - 22} ${top - 38} ${x - 44} ${y - 2}" fill="none" stroke="#4aa3ea" stroke-width="2.6" stroke-linecap="round"/>`;
    s += `<path class="spray d2" d="M${x} ${top} Q${x + 22} ${top - 38} ${x + 44} ${y - 2}" fill="none" stroke="#4aa3ea" stroke-width="2.6" stroke-linecap="round"/>`;
    s += `<path class="spray d1" d="M${x} ${top} Q${x - 10} ${top - 30} ${x - 22} ${y - 4}" fill="none" stroke="#7cc0f2" stroke-width="2" stroke-linecap="round"/>`;
    s += `<path class="spray d3" d="M${x} ${top} Q${x + 10} ${top - 30} ${x + 22} ${y - 4}" fill="none" stroke="#7cc0f2" stroke-width="2" stroke-linecap="round"/>`;
    s += [-36, -18, 18, 36].map((dx, i) => `<circle class="fall d${i}" cx="${x + dx}" cy="${top - 14}" r="1.8" fill="#4aa3ea" opacity="0"/>`).join("");
  }
  return s;
};

export const sun = (cx, cy, hot) =>
  `<g class="${hot ? "rays" : ""}">${[0, 45, 90, 135, 180, 225, 270, 315]
    .map((a) => {
      const r = (a * Math.PI) / 180;
      return `<line x1="${(cx + 13 * Math.cos(r)).toFixed(1)}" y1="${(cy + 13 * Math.sin(r)).toFixed(1)}" x2="${(cx + 18 * Math.cos(r)).toFixed(1)}" y2="${(cy + 18 * Math.sin(r)).toFixed(1)}" stroke="#f4b400" stroke-width="2.4" stroke-linecap="round"/>`;
    })
    .join("")}</g>${hot ? `<circle class="glow" cx="${cx}" cy="${cy}" r="15" fill="#ff9800" opacity=".35"/>` : ""}<circle cx="${cx}" cy="${cy}" r="9" fill="${hot ? "#ff9800" : "#f4b400"}"/>`;

export const cloud = (x, y, dark) =>
  `<g class="drift"><path d="M${x} ${y} a12 12 0 0 1 12 -12 a16 16 0 0 1 30 -4 a11 11 0 0 1 16 10 a9 9 0 0 1 -2 18 H${x + 6} a9 9 0 0 1 -6 -12 Z" fill="${dark ? "#8a98a8" : "#c3ccd6"}"/></g>`;

// The garden (160 × 120) for an activity: "watering", "rain", "thirsty" or null. At night (the illustrated
// header's night theme) the sun is left out (the header's sky has the moon) and the lawn is darker.
export const gardenSvg = (activity = null, night = false) => {
  let s = "";
  if (activity === "rain") {
    s += cloud(30, 30, true);
    s += cloud(86, 22, false);
    s += [26, 44, 62, 80, 98, 116, 134]
      .map((x, i) => `<line class="fall d${i % 5}" x1="${x}" y1="40" x2="${x - 3}" y2="50" stroke="#4aa3ea" stroke-width="2" stroke-linecap="round" opacity="0"/>`)
      .join("");
  } else if (!night) s += sun(136, 22, activity === "thirsty");
  s += lawn(4, 104, 152, activity === "watering" || activity === "rain", night);
  s += sprinkler(52, 106, activity === "watering");
  s += plantPot(122, 106, activity === "thirsty");
  if (activity === "thirsty") s += `<path d="M104 112 l4 3 l-2 3 M128 113 l3 2" stroke="#3f6b2b" stroke-width="1.2" fill="none" opacity=".7"/>`;
  return svgUri(svgDoc(160, 120, s, !!activity));
};

// ---------------------------------------------------------------------------
// The illustrated header: a 90 px banner, the title on the sky at its left, the kitchen garden at its right (hills, a wooden
// shed, tomato plants, the sprinkler) and a 10 px lawn strip edge to edge at the bottom.
// Day or night: forced by `illustration_theme`, else Home Assistant's dark theme alone (a light theme keeps the day picture after sunset).
// ---------------------------------------------------------------------------

export const GC_STARS = [[212, 10, 0.6], [224, 28, 0.5], [251, 8, 0.9], [279, 24, 0.6], [305, 7, 0.7], [338, 30, 0.6], [362, 34, 0.5], [386, 8, 0.8], [420, 34, 0.6]];

// The sun or the moon, and a cloud: flat, without ids, so that two cards on a page never share one.
const skyCloud = (x, y, s, night, grey = false) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><g fill="${grey ? (night ? "#46566d" : "#8b9aab") : night ? "#53678a" : "#fff"}"><circle cx="-17" cy="0" r="7.5"/><circle cx="-8" cy="-7" r="9.5"/><circle cx="5" cy="-10" r="12"/><circle cx="17" cy="-3" r="9"/><circle cx="25" cy="2" r="5.6"/><rect x="-25" y="-2" width="56" height="9.6" rx="4.8"/></g>` +
  `<path d="M-22 5q3 2.6 6 2.6h42q3 0 4.4 -2.8M-7 3a7 7 0 0 1 9 -5M9 4a8 8 0 0 1 9 -6" fill="none" stroke="${grey ? (night ? "#2c394e" : "#66778b") : night ? "#33456a" : "#b7cfe6"}" stroke-width="1.5" stroke-linecap="round" opacity=".8"/></g>`;
// The sun or the moon at (x, y).
const skyOrb = (x, y, night) =>
  night
    ? `<circle cx="${x}" cy="${y}" r="13" fill="#dfe8ff" opacity=".16"/><circle cx="${x}" cy="${y}" r="6" fill="#f1ecd2"/><circle cx="${x - 2}" cy="${y - 1.5}" r="1.4" fill="#d6cfae"/><circle cx="${x + 2}" cy="${y + 1.6}" r="1.7" fill="#d6cfae"/>`
    : `<circle cx="${x}" cy="${y}" r="14" fill="#ffd257" opacity=".28"/><circle cx="${x}" cy="${y}" r="7.5" fill="#ffb91f"/><circle cx="${x - 2}" cy="${y - 2}" r="3.4" fill="#ffd96a" opacity=".8"/>`;

// The scene, 230 × 80 (x 200 to 430), for an activity: "watering" (the sprinkler sprays, the plants sway), "rain" (dark
// clouds, drops), "thirsty" (a burning sun, wilted plants, a water sign) or null (at rest). No id: nothing to keep apart
// between cards on one page.
export const gcSceneSvg = (night, activity = null) => {
  const k = (day, dark) => (night ? dark : day);
  const rain = activity === "rain";
  const thirsty = activity === "thirsty";
  const watering = activity === "watering";
  const stars = night && !rain ? GC_STARS.map(([x, y, r], i) => `<circle class="gc-star${i % 3 ? "" : " tw"}" cx="${x}" cy="${y}" r="${r}"/>`).join("") : "";
  const cloud = (x, y, z, slow = false) => `<g class="gc-cloud${slow ? " gc-slow" : ""}">${skyCloud(x, y, z, night, rain)}</g>`;
  const rays = Array.from({ length: 8 }, (_, i) => `<path d="M376 5V1" transform="rotate(${i * 45} 376 19)"/>`).join("");
  const sky = rain
    ? cloud(254, 18, 1.1) + cloud(334, 17, 1.2, true) + cloud(394, 20, 1.3)
    : `${thirsty && !night ? `<circle class="gc-glow" cx="376" cy="19" r="21" fill="#ff7a1a"/><g class="gc-rays" stroke="#ff9d2e" stroke-width="2.4" stroke-linecap="round">${rays}</g><circle cx="376" cy="19" r="9.5" fill="#ff8a1f"/>` : skyOrb(376, 18, night)}${cloud(256, 18, 0.75)}${cloud(336, 14, 0.5, true)}`;
  const leaf = thirsty ? k("#b59a3a", "#8a7a3a") : k("#3f9a3c", "#3a8a55");
  const plant = (_, i) => {
    const x = 330 + i * 13;
    const unripe = (3 - (i % 3)) % 3;
    const fruits = [[-4, 68], [4, 63], [-3, 58]].map(([dx, y], j) => `<circle cx="${x + dx}" cy="${y}" r="2.3" fill="${j === unripe ? "#ffa63d" : "#ef4b3a"}"/>`).join("");
    return `<path d="M${x} 76V48" stroke="${k("#b89a6a", "#8b7a60")}" stroke-width="1.2" stroke-linecap="round"/><g class="gc-plant p${i % 3}"><path d="M${x} 75V52M${x} 70q-6 -1 -7 -6M${x} 66q6 -1 7 -6M${x} 60q-5 -1 -6 -5M${x} 57q5 -1 6 -5" stroke="${leaf}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${fruits}</g>`;
  };
  const drops = rain
    ? `<g stroke="${k("#3f8fd0", "#8fb8e6")}" stroke-width="1.4" stroke-linecap="round">${Array.from({ length: 22 }, (_, i) => `<path class="gc-drop d${i % 4}" d="M${222 + ((i * 37) % 206)} ${34 + ((i * 17) % 30)}l-2.5 7"/>`).join("")}</g>`
    : "";
  // At rest the sprinkler is down in the lawn.
  const top = watering ? 70 : 76;
  const sprinkler = `<path d="M408 80V${top}M404 ${top}h8" stroke="${k("#4a5563", "#8b98a8")}" stroke-width="2.6" fill="none" stroke-linecap="round"/>${
    watering
      ? `<g stroke="${k("#2f9fe8", "#8fd0ff")}" stroke-width="2" stroke-linecap="round" fill="none"><path class="gc-spray" d="M408 68Q396 40 376 52"/><path class="gc-spray" d="M408 68Q400 34 388 40"/><path class="gc-spray" d="M408 68Q414 40 428 46"/><path class="gc-spray" d="M408 68Q412 52 426 62"/></g>`
      : ""
  }`;
  return `<svg class="gc-scene ${activity ?? "rest"}" viewBox="200 0 230 80" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" focusable="false">${stars}${sky}
    <path d="M0 74Q70 62 140 68T268 56T372 58T430 52V90H0Z" fill="${k("#b2daa4", "#214250")}"/>
    <path d="M0 82Q110 74 200 76T330 70T430 73V90H0Z" fill="${k("#85c366", "#1e4536")}"/>
    <g transform="translate(214 80) scale(1.2)" fill="${k("#73b22f", "#2b5539")}"><circle cx="-6" cy="-3.5" r="4.5"/><circle cx="0" cy="-6" r="5.5"/><circle cx="6.5" cy="-4" r="5"/><rect x="-10.5" y="-4" width="22" height="4" rx="2"/></g>
    <g transform="translate(234 80) scale(1.2)" fill="${k("#73b22f", "#2b5539")}"><circle cx="-6" cy="-3.5" r="4.5"/><circle cx="0" cy="-6" r="5.5"/><circle cx="6.5" cy="-4" r="5"/><rect x="-10.5" y="-4" width="22" height="4" rx="2"/></g>
    <g transform="translate(254 80) scale(1.2)" fill="${k("#73b22f", "#2b5539")}"><circle cx="-6" cy="-3.5" r="4.5"/><circle cx="0" cy="-6" r="5.5"/><circle cx="6.5" cy="-4" r="5"/><rect x="-10.5" y="-4" width="22" height="4" rx="2"/></g>
    <rect x="266" y="44" width="40" height="36" fill="${k("#b97944", "#6b442a")}"/>
    <path d="M274 44v36M282 44v36M290 44v36M298 44v36" stroke="${k("#8a5428", "#432a1a")}" stroke-width="0.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M260 46L286 26L312 46Z" fill="${k("#4f9b78", "#3b6b55")}"/>
    <path d="M286 26L312 46H305L283 29Z" fill="${k("#3b7f60", "#2c5443")}"/>
    <rect x="279" y="55" width="14" height="25" fill="${k("#6fa3c7", "#4b6b84")}" rx="1"/>
    <rect x="296" y="53" width="7" height="8" fill="${k("#bfe2f7", "#ffd86b")}" rx="0.6" stroke="#fff" stroke-width="1.4"/>
    <path d="M299.5 53V61M296 57H303" stroke="#fff" stroke-width="0.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="290" cy="68" r="1" fill="#ffe27a"/>
    <path d="M314 80V56M311 62h6" stroke="${k("#9a7650", "#8b98a8")}" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M311 56v-5M314 56v-5M317 56v-5M311 56h6" stroke="#8b98a8" stroke-width="1.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M322 80h66v-5q-33 -5 -66 0Z" fill="${k("#7a5236", "#3b2a20")}"/>
    ${Array.from({ length: 5 }, plant).join("")}
    ${sprinkler}${drops}
    ${thirsty ? `<g transform="translate(320 30)"><path d="M-13 -9H13a3 3 0 0 1 3 3V6a3 3 0 0 1 -3 3H3l-3 5l-3 -5H-13a3 3 0 0 1 -3 -3V-6a3 3 0 0 1 3 -3Z" fill="#fff" stroke="#e8890c" stroke-width="1.2"/><g transform="translate(-6 0) scale(1.25)"><path d="M0 -4q4.5 5.5 0 8q-4.5 -2.5 0 -8" fill="#3fa7ff"/></g><text x="6" y="4.5" text-anchor="middle" font-size="11" font-weight="700" fill="#d9640c">!</text></g>` : ""}</svg>`;
};

// The picture fades in right of the header's text, whatever its length and the card's width: --sf0 and --sf1 are where
// the fade starts and ends in the picture. `limit`: the share of the picture the text may cover at most.
export const fitScene = (root, text, limit) => {
  const banner = root?.querySelector?.(".banner");
  const box = banner?.querySelector?.(".gc-scene")?.getBoundingClientRect?.();
  if (!box?.width || !banner.style?.setProperty) return;
  let end = 0;
  for (const n of banner.querySelectorAll(text)) {
    const range = document.createRange();
    range.selectNodeContents(n);
    end = Math.max(end, Math.min(n.getBoundingClientRect().right, range.getBoundingClientRect().right));
  }
  const from = Math.round(Math.min(Math.max(end - box.left - 4, 0), box.width * limit));
  banner.style.setProperty("--sf0", `${from}px`);
  banner.style.setProperty("--sf1", `${from + Math.round(box.width * 0.15)}px`);
};

export const gcIsNight = (hass, config) => {
  const theme = config.illustration_theme;
  if (theme === "night") return true;
  if (theme === "day") return false;
  return !!hass?.themes?.darkMode;
};
