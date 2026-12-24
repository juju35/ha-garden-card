// ---------------------------------------------------------------------------
// What the header is drawn with: shapes, lights, the wall and the floor.
// A scene is 256 × 90 (x 200 to 456), standing on the floor at y 80.
// ---------------------------------------------------------------------------
// Ids of the gradients and masks: counted again for each scene, so that the same scene always gives the same markup
// (a card lives in its own shadow root, where its ids cannot clash with another's). `prefix` tells its drawings apart.
let idPrefix = "";
let idCount = 0;
export const countIds = (prefix) => {
  idPrefix = prefix;
  idCount = 0;
};
export const nextId = () => `sc-${idPrefix}${++idCount}`;
export const seq = (a, b, step = 1) => {
  const [from, to] = b === undefined ? [0, a] : [a, b];
  return Array.from({ length: Math.max(0, Math.ceil((to - from) / step)) }, (_, i) => from + i * step);
};

// The day or night colours of a scene: called with the two values, it gives the one to use. `t`, `t2` and `hi` are quiet
// tones of the wall, for what must stay behind the subject.
export const scenePalette = ([day, dark, ground, darkGround], night) => {
  const k = (d, n) => (night ? n : d);
  k.n = night;
  k.wall = night ? dark : day;
  k.floor = night ? darkGround : ground;
  k.t = night ? mixHex(k.wall, "#ffffff", 0.075) : mixHex(k.wall, "#40526a", 0.115);
  k.t2 = night ? mixHex(k.wall, "#ffffff", 0.13) : mixHex(k.wall, "#40526a", 0.2);
  k.hi = night ? mixHex(k.wall, "#ffffff", 0.04) : mixHex(k.wall, "#ffffff", 0.55);
  return k;
};
export const mixHex = (a, b, t) => {
  const at = (c, i) => Number.parseInt(c.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * t).toString(16).padStart(2, "0")).join("")}`;
};

// Shapes, as markup.
export const rectSvg = (x, y, w, h, f, rx = 0, e = "") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"${rx ? ` rx="${rx}"` : ""} ${e}/>`;

// A shape filled with one colour fading from `o1` to `o2`: light spilling on the floor, a beam.
export const fadeSvg = (d, c, o1, o2, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => {
  const i = nextId();
  return `<linearGradient id="${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${c}" stop-opacity="${o1}"/><stop offset="1" stop-color="${c}" stop-opacity="${o2}"/></linearGradient><path d="${d}" fill="url(#${i})"/>`;
};
export const dotSvg = (x, y, r, f, e = "") =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
export const pathSvg = (d, f = "none", s = null, w = 2, e = "") =>
  `<path d="${d}" fill="${f}"${s ? ` stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"` : ""} ${e}/>`;

// Fades a drawing in from x `a` to x `b_`.
export const fadedIn = (g, a = 202, b_ = 262) => {
  const i = nextId();
  return `<linearGradient id="${i}l" gradientUnits="userSpaceOnUse" x1="${a}" y1="0" x2="${b_}" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="${i}" maskUnits="userSpaceOnUse" x="150" y="-20" width="320" height="120"><rect x="150" y="-20" width="320" height="120" fill="url(#${i}l)"/></mask><g mask="url(#${i})">${g}</g>`;
};

// The contact shadow of something standing on the floor.
export const shadowSvg = (x, w, k) =>
  `<ellipse cx="${x}" cy="81.5" rx="${w}" ry="2.6" fill="#000" opacity="${k(0.16, 0.4)}"/>`;

// A halo around (x, y), in the colour of a light.
export const glowSvg = (x, y, r, c, o = 0.6, ry = null) => {
  const i = nextId();
  return `<radialGradient id="${i}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset=".45" stop-color="${c}" stop-opacity="${o * 0.45}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry || r}" fill="url(#${i})"/>`;
};
export const band = (y, h, c) =>
  rectSvg(-1200, y, 1656, h, c);
export const tiled = (w, h, inner, x, y, ww, hh, e = "") => {
  const i = nextId();
  return `<pattern id="${i}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${inner}</pattern><rect x="${x}" y="${y}" width="${ww}" height="${hh}" fill="url(#${i})" ${e}/>`;
};
export const cloudSvg = (x, y, z, k, o = 1) => {
  const c = k("#ffffff", "#3b4c6c");
  const d = k("#c3dcef", "#2a3a57");
  return `<g transform="translate(${x} ${y}) scale(${z})" opacity="${o}">` + [[-17, 0, 7.5], [-8, -7, 9.5], [5, -10, 12], [17, -3, 9], [25, 2, 5.6]].map(([a, b_, r]) => dotSvg(a, b_, r, c)).join("") +
    rectSvg(-25, -2, 56, 9.6, c, 4.8) + pathSvg("M-7 3a7 7 0 0 1 9 -5M9 4a8 8 0 0 1 9 -6", "none", d, 1.5) + pathSvg("M-15 -6a9 9 0 0 1 9 -7M-1 -17a11 11 0 0 1 9 -2.4", "none", "#ffffff", 1.5, `opacity="${k(0.9, 0.2)}"`) +
    "</g>";
};
export const treeSvg = (x, y, z, k, kind = 0) => {
  const [a, b_, t] = [k("#86bd78", "#2a5a45"), k("#a3d093", "#356a52"), k("#a5815c", "#4b3d33")];
  if (kind) {
    return `<g transform="translate(${x} ${y}) scale(${z})">` + rectSvg(-1.5, -7, 3, 7, t) + [[20, 10, a], [27, 8, b_], [33, 5.6, a]].map(([h, w, c]) => pathSvg(`M0 ${-h}L${w} ${-h + 13}H${-w}Z`, c)).join("") +
      "</g>";
  }
  return `<g transform="translate(${x} ${y}) scale(${z})">` + rectSvg(-1.6, -12, 3.2, 12, t) + dotSvg(-6, -15, 7, a) +
    dotSvg(6, -15, 7, a) + dotSvg(0, -22, 9, a) + dotSvg(-3, -24, 5, b_) + dotSvg(4, -17, 3.4, b_) + "</g>";
};
export const tuftSvg = (x, y, c, z = 1) =>
  pathSvg(`M${x} ${y}q${-1 * z} ${-4 * z} ${-3 * z} ${-5 * z}M${x} ${y}v${-6.5 * z}M${x} ${y}q${1 * z} ${-4 * z} ${3 * z} ${-5 * z}`, "none", c, 1.1);

// Wall and floor, by day and by night.
export const WALLS = {
  main: ["#dbeefb", "#16233d", "#67b946", "#2c5a3f"],
};

// The sky and the hills of any width: the scene stands on its right edge (x 456), the stars repeat to the left.
export const wallSvg = (k) => {
  const w = k.wall;
  const stars = [[26, 10, 0.8, 0.8], [52, 22, 0.6, 0.6], [82, 7, 0.9, 0.9], [116, 18, 0.6, 0.6], [192, 9, 0.8, 0.8], [224, 24, 0.7, 0.7], [258, 12, 0.9, 0.9], [4, 30, 0.6, 0.5], [150, 8, 0.6, 0.4]];
  const night = k.n ? tiled(290, 80, stars.map(([x, y, r, a]) => dotSvg(x, y, r, "#fff", `opacity="${a}"`)).join(""), -1200, 0, 1656, 40) : "";
  const hills =
    pathSvg("M180 80Q230 50 292 60T402 54T470 58V80Z", mixHex(w, k("#7fbf6d", "#2b5e46"), k(0.4, 0.5))) + pathSvg("M180 80Q250 64 316 70T470 66V80Z", mixHex(w, k("#69b25a", "#2f6a4c"), k(0.6, 0.62)));
  const trees = [[214, 68, 0.62, 1], [226, 70, 0.8, 0], [424, 64, 0.75, 0], [440, 68, 0.7, 1], [450, 68, 0.9, 1]].map(([x, y, z, kind]) => `<g opacity="${k(0.75, 0.8)}">${treeSvg(x, y, z, k, kind)}</g>`).join("");
  return band(0, 80.5, w) + fadeSvg("M-1200 0H456V80H-1200Z", k("#8fc9f2", "#0c1730"), 0.75, 0) + night + cloudSvg(232, 17, 0.5, k, 0.9) +
    cloudSvg(424, 20, 0.62, k, 0.85) + `<g class="hills">${fadedIn(hills + trees, 176, 250)}</g>`;
};

// The 10 px of lawn under it.
export const floorSvg = (k) => {
  const c = k.floor;
  const tufts = [[206, 0.9], [236, 0.7], [284, 0.8], [398, 0.9], [420, 0.7], [446, 1]].map(([x, z]) => tuftSvg(x, 82, mixHex(c, k("#2f7d22", "#6fbf83"), 0.45), z)).join("");
  const flowers = [[222, 84, "#fff"], [262, 86, "#ffe27a"], [412, 85, "#ff9fb5"], [436, 87, "#fff"]].map(([x, y, q]) => dotSvg(x, y, 1.2, q, `opacity="${k(1, 0.6)}"`)).join("");
  return band(80, 10, c) + tiled(40, 90, pathSvg("M10 80h20l-6 10h-20Z", mixHex(c, "#ffffff", 0.12)), -1200, 80, 1656, 10) +
    tufts + band(80, 1.2, mixHex(c, "#ffffff", k(0.25, 0.12))) + flowers;
};
