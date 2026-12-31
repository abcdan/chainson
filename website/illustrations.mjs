// The same line work appears in the index and the interactive examples.
function plate(id, drawing) {
  return `<svg class="plate" viewBox="0 0 420 300" aria-hidden="true" fill="#fffdf5" stroke="#1b1b18" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4">
    <defs>
      <pattern id="${id}-dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" stroke="none" fill="#1b1b18"/></pattern>
      <pattern id="${id}-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M0 0V5" stroke-width="1.6"/></pattern>
    </defs>${drawing}</svg>`;
}
const ink = '#1b1b18',
  orange = '#ff5725';
function pine(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M0 0v-15" stroke-width="4"/><path d="M0-57l-14 27h6l-12 21H20L8-30h6z" fill="#d9d9cf"/>
    <path d="M0-57v48H20L8-30h6z" fill="${ink}"/></g>`;
}
const map = plate(
  'map',
  `
  <path d="M10 183L206 84l202 99-192 112Z" fill="url(#map-dots)" stroke="none"/>
  <path d="M24 161L211 66l185 95v20L211 276 24 181Z" fill="${ink}"/>
  <path d="M24 161l187 94v21L24 181Z"/><path d="M24 161l187 94v21L24 181Z" fill="url(#map-hatch)"/>
  <path d="M24 161L211 66l185 95-185 94Z" fill="#eeeede"/>
  <path d="M57 144l58 29-20 11 22 11 60-29 33 17-64 33 65 34-1 5L24 161Z" fill="#d2d6d1" stroke="none"/>
  <path d="M25 161l186 94 185-94M61 159l12 6m14 7 11 5m53 15 11-6M111 194l17-8" fill="none"/>
  <path d="M134 117l52-86 46 86-47 20Z" fill="#d3d4ca"/>
  <path d="M185 31l-2 105 49-19Z" fill="url(#map-hatch)"/>
  <path d="M162 71l24-40 23 43-17-10-9 13-9-13Z"/>
  <path d="M189 127l41-62 45 63-45 18Z" fill="#e1e2d7"/>
  <path d="M230 65v81l45-18Z" fill="${ink}"/>
  <path d="M211 94l19-29 21 29-15-6-7 11-5-12Z"/>
  <path d="M141 157l21-10 80 38 25-12-34-17 63-32" fill="none" stroke-width="3" stroke-dasharray="4 7"/>
  <path d="M247 116l55-28 44 22v20l-56 29-43-23z" fill="${ink}"/>
  <path d="M247 116l43 22v21l-43-23z" fill="url(#map-hatch)" stroke="#fffdf5"/>
  <path d="M247 116l55-28 44 22-56 28Z"/>
  <path d="M83 146v-27l26-13 22 10v27l-27 13Z"/><path d="M104 156v-22l27-18v27Z" fill="${ink}"/>
  <path d="M73 122l19-27 29-14 19 29-32 16-16-26-15 24Z" fill="${orange}"/>
  <path d="M88 141v-13l9 5v15Z" fill="${ink}"/>
  ${pine(193, 219, 0.75)}${pine(220, 230, 0.95)}${pine(317, 175, 0.75)}${pine(346, 157, 0.9)}
  <g class="pin"><ellipse cx="0" cy="0" rx="8" ry="4" fill="${ink}"/>
    <path d="M0 0v-65" stroke-width="4"/>
    <path d="M0-64c16-13 26 6 46-5l-7 16 7 11c-21 10-28-9-46 4Z" fill="${orange}"/></g>
  <path d="M84 55h15m-7-8v16m162-34h10m-5-5v10" fill="none"/> `,
);
const terminal = plate(
  'terminal',
  `
  <path d="M23 212L221 134l177 65-208 98Z" stroke="none" fill="url(#terminal-dots)"/>
  <path d="M99 175v25l155 54 100-44v-25Z" fill="${ink}"/>
  <path d="M99 175v24l155 55v-25Z" fill="url(#terminal-hatch)" stroke="#fffdf5"/>
  <path d="M100 58L208 16l150 46q9 3 9 10v107l-109 52-158-56Z" fill="#e3e1d8"/>
  <path d="M258 106l108-43v116l-108 52z" fill="url(#terminal-hatch)"/>
  <path d="M258 106l108-43M116 51l153 49M270 100v124"/>
  <path d="M99 55q-10-3-10 8v111q0 7 7 9l154 55q9 3 9-6V112q0-9-7-11Z" fill="#fffdf5"/>
  <g transform="matrix(1 .345 0 1 101 73)">
    <rect width="146" height="94" rx="6" class="glass"/>
    <path d="M14 19l9 6-9 6m17-6h36M15 46h96M15 56h68M15 66h82" fill="none" stroke-width="4" class="phosphor"/>
    <rect x="105" y="61" width="8" height="9" stroke="none" fill="${orange}"/>
    <path d="M76 111h60" stroke-width="6"/><rect x="6" y="104" width="11" height="10" fill="${orange}"/>
  </g>
  <path d="M28 211l62-27 158 57v13l-63 30-157-59Z" fill="${ink}"/>
  <path d="M28 211l62-27 158 57-63 30Z" fill="#fffdf5"/>
  ${[0, 1, 2].map((r) => Array.from({ length: 9 }, (_, c) => `<path transform="translate(${91 + c * 16 - r * 14} ${191 + c * 5.87 + r * 6.25})" d="M0 0l11 4-8 4-11-4Z" fill="${c === 8 && r === 1 ? orange : ink}" stroke-width="1"/>`).join('')).join('')}
  <path d="M85 81L54 69m28 36-36 5m40 16-26 13" fill="none" stroke-width="3"/>`,
);
const folders = plate(
  'folders',
  `
  <path d="M12 188l181-89 216 92-188 104Z" fill="url(#folders-dots)" stroke="none"/>
  <path d="M59 139l162-83 149 64-163 94Z" fill="${ink}"/>
  <path d="M206 205l164-85v75l-164 85Z" fill="url(#folders-hatch)"/>
  ${[0, 1, 2]
    .map(
      (i) => `<g transform="translate(${187 - i * 54} ${31 + i * 30})">
    <g class="sheet sheet-${i}">
    <path d="M0 99V9q0-9 8-5l39 17 10 16 89 39v87Z" fill="${i === 1 ? '#e4e3d6' : orange}"/>
    <path d="M7 105V32l129 56v78Z"/>
    <path d="M19 54l66 29M19 66l90 40M19 79l82 36M19 92l53 23" stroke-width="3"/>
    <path d="M114 94l12 5v12l-12-5Z" fill="${ink}"/>
    </g></g>`,
    )
    .join('')}
  <path d="M59 139l147 66v75L59 214Z" fill="#ebe9df"/>
  <path d="M59 139l147 66v9L59 148Zm147 66 164-85v10l-164 85Z" fill="${ink}"/>
  <g transform="matrix(1 .45 0 1 98 181)"><rect width="70" height="26" rx="2"/>
    ${[0, 1, 2].map((i) => `<rect class="swatch swatch-${i}" x="${8 + i * 19}" y="7" width="15" height="12"/>`).join('')}
  </g>
  <path d="M55 93l-11-12m27 3-3-18m-23 42-19-3" stroke-width="3"/>`,
);
export const illustrations = { checkpoint: map, prefs: terminal, import: folders };
