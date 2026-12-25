// One small set of drawn icons, one stroke weight.
const P = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v1.6M12 19.4V21M3 12h1.6M19.4 12H21M5.6 5.6l1.2 1.2M17.2 17.2l1.2 1.2M5.6 18.4l1.2-1.2M17.2 6.8l1.2-1.2"/>',
  moon: '<path d="M19.5 14.2A7.8 7.8 0 0 1 9.8 4.5a7.8 7.8 0 1 0 9.7 9.7Z"/>',
  right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  down: '<path d="m7 10 5 5 5-5"/>',
  menu: '<path d="M4 8.5h16M4 15.5h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  walk: '<circle cx="13" cy="4.6" r="1.7"/><path d="m9.4 20.6 2-5.6-2.2-2.4.9-4.4 2.6-.7 2 3 2.9 1.2M10 8.2 7.4 9.8l-.7 3M13.1 13.8l1.9 2.6.9 4.2"/>',
  ship: '<path d="M3.4 14.2h17.2l-2 4.6H6.2l-2.8-4.6ZM6.8 14.2v-2.9h10.4v2.9M8.6 11.3V7M11.2 11.3V7M13.8 11.3V7M16.4 11.3V7"/>',
  model: '<path d="M12 3.400 20 8v8l-8 4.600L4 16V8l8-4.600ZM4 8l8 4.600L20 8M12 12.600v8"/>',
  eye: '<path d="M3 12s3.300-6 9-6 9 6 9 6-3.300 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.600"/>',
  full: '<path d="M8.500 4H4v4.500M15.500 4H20v4.500M8.500 20H4v-4.500M15.500 20H20v-4.500"/>',
};
export const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
