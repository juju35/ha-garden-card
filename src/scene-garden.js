// ---------------------------------------------------------------------------
// The picture of the header: the sprinkler and its plants
// ---------------------------------------------------------------------------
import { dotSvg, glowSvg, mixHex, pathSvg, rectSvg, seq, shadowSvg } from "./scene-kit.js";

// A tomato plant on its stake, upright or wilted; `i` staggers the plants' sway.
const tomato = (k, x, i, thirsty) => {
  const [leaf, vein] = thirsty ? [k("#b59a3a", "#8a7a3a"), k("#8a7327", "#6a5d2a")] : [k("#4aa851", "#3f8f5c"), k("#2f7d38", "#2b6b45")];
  const fruit = thirsty ? ["#c98a3a", "#b5763a"] : ["#ef3b36", "#ff9a3d"];
  const fruits = [[-5, 70], [5, 63], [-4, 56]].map(([dx, y], j) => dotSvg(x + dx, y, 3, fruit[(i + j) % 3 ? 0 : 1]) + dotSvg(x + dx - 1, y - 1, 0.8, "#fff", 'opacity=".7"')).join("");
  const bush = pathSvg(`M${x} 80q-13 -4 -11 -14q-3 -10 4 -15q0 -8 7 -9q7 1 7 9q7 5 4 15q2 10 -11 14Z`, leaf) + pathSvg(`M${x} 78V50M${x} 70l-7 -5M${x} 66l7 -5M${x} 58l-5 -4`, "none", vein, 1.2);
  return `${rectSvg(x - 0.8, 36, 1.6, 44, k("#b98a5e", "#8b7a60"), 0.6)}<g class="gc-plant p${i % 3}">${bush}${fruits}</g>`;
};

// The pop-up sprinkler, large, on its spike.
const sprinklerSvg = (k) => {
  const m = k("#39424e", "#8a93a3");
  return (
    shadowSvg(322, 20, k) + pathSvg("M340 79q16 4 30 0t86 1", "none", k("#2f9e5a", "#3f8f63"), 3) + rectSvg(317, 52, 10, 28, m, 2) +
      rectSvg(319, 54, 2, 24, mixHex(m, "#ffffff", 0.3), 1) + rectSvg(305, 46, 34, 9, m, 4) +
    rectSvg(308, 47.4, 28, 2, mixHex(m, "#ffffff", 0.35), 1) + rectSvg(301, 43, 8, 8, "#ff8f00", 2) + rectSvg(335, 43, 8, 8, "#ff8f00", 2) +
      dotSvg(305, 47, 1.6, "#7a3f00") + dotSvg(339, 47, 1.6, "#7a3f00") + rectSvg(314, 62, 16, 4, "#ff8f00", 1.5) + rectSvg(304, 77, 36, 4, m, 2)
  );
};

// The header: the sprinkler between its tomato plants, for an activity: "watering" (its jets reach them), "rain" (a cloud
// does the work), "thirsty" (a burning sun, wilted plants, a cracked soil and a missing drop) or null, at rest (`fine`: ticked).
export const sprinklerScene = (k, { activity, fine }) => {
  const thirsty = activity === "thirsty";
  const soil = (x, w) => pathSvg(`M${x} 80h${w}q-4 -5 -12 -5h${24 - w}q-8 0 -12 5Z`, k("#8a5a34", "#4d3524")) + (thirsty ? pathSvg(`M${x + w * 0.3} 80l4 -3l3 3M${x + w * 0.7} 80l3 -4l4 4`, "none", k("#5f3b1f", "#2f2016"), 1.2) : "");
  const plants = [256, 278, 368, 390, 412].map((x, i) => tomato(k, x, i, thirsty)).join("");
  const beds = soil(240, 54) + soil(352, 78);
  if (activity === "watering") {
    const water = k("#1493e6", "#5bb8ff");
    const jets = [[96, 50, 3], [66, 62, 3], [36, 64, 3.2]].flatMap(([dx, h, w]) => [-1, 1].map((side) => `<path class="gc-spray" d="M${322 + side * 14} 45Q${322 + side * dx * 0.6} ${45 - h} ${322 + side * dx} 74" fill="none" stroke="${water}" stroke-width="${w}" stroke-linecap="round"/>`)).join("");
    return glowSvg(322, 38, 130, water, 0.3, 80) + plants + beds + sprinklerSvg(k) + jets;
  }
  if (activity === "rain") {
    const grey = k("#7b8794", "#5f6c80");
    const cloud = [[288, 14, 14], [310, 7, 17], [336, 8, 16], [358, 15, 12]].map(([x, y, r]) => dotSvg(x, y, r, grey)).join("") +
      rectSvg(276, 12, 92, 16, grey, 8) + pathSvg("M296 4a14 14 0 0 1 12 -9M326 2a12 12 0 0 1 10 -7", "none", "#ffffff", 2, 'opacity=".3"');
    const drops = seq(18).map((i) => `<path class="gc-drop d${i % 4}" d="M${244 + i * 10.2} ${36 + ((i * 7) % 3) * 9}l-4 10" stroke="${k("#1e88e5", "#5bb0f5")}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`).join("");
    return `${plants + beds + sprinklerSvg(k) + drops}<g class="gc-cloud">${cloud}</g>`;
  }
  if (thirsty) {
    const rays = seq(8).map((i) => pathSvg("M360 1V-4", "none", "#ff9d2e", 2.6, `transform="rotate(${i * 45} 360 15)"`)).join("");
    const drop = pathSvg("M322 4q12 15 12 23a12 12 0 0 1 -24 0q0 -8 12 -23Z", "none", "#e53935", 2.8, 'stroke-dasharray="4 4"');
    return `<g class="gc-glow">${glowSvg(300, 20, 130, "#ff7a1a", 0.7, 70)}</g>${k(`<g class="gc-rays">${rays}</g>${dotSvg(360, 15, 9, "#ff8a1a")}`, "")}${plants}${beds}${sprinklerSvg(k)}<g class="gc-drip">${drop}</g>`;
  }
  const tick = fine ? dotSvg(322, 26, 13, "#2e9e44") + pathSvg("M316 26.500l4.500 4.500l8.500 -9", "none", "#fff", 3.2) : "";
  return plants + beds + sprinklerSvg(k) + tick;
};
