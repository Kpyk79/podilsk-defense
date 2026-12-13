// Line icons (24 px grid, drawn with currentColor) for buttons and panels: crisp at any size, unlike emoji.
const svg = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d.split('|').map((p) => `<path d="${p}"/>`).join('')}</svg>`;
const CLOUD = 'M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z';
const CLOUD_TOP = 'M20 16.6A4.5 4.5 0 0 0 17.5 8h-1.8A7 7 0 1 0 4 14.9';

export const ICON = {
  clear: svg('M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8Z|M12 2v2|M12 20v2|M4.9 4.9l1.4 1.4|M17.7 17.7l1.4 1.4|M2 12h2|M20 12h2|M4.9 19.1l1.4-1.4|M17.7 6.3l1.4-1.4'),
  night: svg('M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'),
  clouds: svg(CLOUD),
  fog: svg('M4 9h16|M3 13h18|M5 17h14|M8 21h8|M7 5h10'),
  rain: svg(`${CLOUD_TOP}|M16 14v6|M8 14v6|M12 16v6`),
  snow: svg(`${CLOUD_TOP}|M8 15h.01|M8 19h.01|M12 17h.01|M12 21h.01|M16 15h.01|M16 19h.01`),
  storm: svg(`${CLOUD_TOP}|M13 11l-3 5h4l-3 5`),
  wind: svg('M12.8 19.6A2 2 0 1 0 14 16H2|M17.5 8a2.5 2.5 0 1 1 2 4H2|M9.8 4.4A2 2 0 1 1 11 8H2'),
  eye: svg('M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z|M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6Z'),
  play: svg('M7 4v16l13-8Z'),
  ff: svg('M13 19l9-7-9-7v14Z|M2 19l9-7-9-7v14Z'),
  save: svg('M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z|M17 21v-8H7v8|M7 3v5h8'),
  map: svg('M9 3 3 6v15l6-3 6 3 6-3V3l-6 3-6-3Z|M9 3v15|M15 6v15'),
  target: svg('M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20Z|M12 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12Z|M12 10a2 2 0 1 0 0 4a2 2 0 1 0 0-4Z'),
  rocket: svg('M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1Z|M12 15l-3-3a22 22 0 0 1 2-4A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2Z|M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0|M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5'),
  alert: svg('M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z|M12 9v4|M12 17h.01'),
  wrench: svg('M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9Z'),
  menu: svg('M4 6h16|M4 12h16|M4 18h16'),
  x: svg('M18 6 6 18|M6 6l12 12'),
  up: svg('M12 19V5|M5 12l7-7 7 7'),
  move: svg('M12 2v20|M2 12h20|M9 5l3-3 3 3|M9 19l3 3 3-3|M5 9l-3 3 3 3|M19 9l3 3-3 3'),
  star: svg('m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9Z'),
  sound: svg('M11 5 6 9H2v6h4l5 4V5Z|M15.5 8.5a5 5 0 0 1 0 7|M19 5a10 10 0 0 1 0 14'),
  bulb: svg('M9 18h6|M10 22h4|M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2Z'),
  monitor: svg('M3 4h18v12H3Z|M8 20h8|M12 16v4'),
  mute: svg('M11 5 6 9H2v6h4l5 4V5Z|M22 9l-6 6|M16 9l6 6'),
  cart: svg('M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6|M9 21h.01|M18 21h.01'),
  gun: svg('M3 21h14|M5 21l2-5h6l2 5|M9 16l4-4|M11 14l8-8|M14 15l7-7'),
  drone: svg('M9 9h6v6H9Z|M9 9 6 6|M15 9l3-3|M9 15l-3 3|M15 15l3 3|M3 6h6|M15 6h6|M3 18h6|M15 18h6'),
  radio: svg('M12 13v8|M8 21h8|M12 10a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3Z|M8.5 8a5 5 0 0 0 0 7|M15.5 8a5 5 0 0 1 0 7|M5.6 5a9 9 0 0 0 0 13|M18.4 5a9 9 0 0 1 0 13'),
};
