import { IS_MAC } from '../platform';
import type { ToolId } from '../drawings/model';
import { t } from '../i18n';

/** Our own line icons (the drawing tools), drawn to sit with Remix Icon's line style. */
const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

/**
 * An icon from Remix Icon 4.6.0 (remixicon.com, Apache License 2.0: see LICENSES/RemixIcon.txt),
 * the set the app's look is built on. Only the paths are kept, filled with the text color.
 */
const remix = (paths: string[]) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">${paths.map((d) => `<path d="${d}"/>`).join('')}</svg>`;

export const ICONS = {
  cursor: remix(["M15.3873 13.4975L17.9403 20.5117L13.2418 22.2218L10.6889 15.2076L6.79004 17.6529L8.4086 1.63318L19.9457 12.8646L15.3873 13.4975ZM15.3768 19.3163L12.6618 11.8568L15.6212 11.4459L9.98201 5.9561L9.19088 13.7863L11.7221 12.1988L14.4371 19.6583L15.3768 19.3163Z"]),
  trend: svg('<path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.6"/><circle cx="20" cy="5" r="1.6"/>'),
  ray: svg('<path d="M4 19L21 4"/><circle cx="4" cy="19" r="1.6"/><circle cx="12" cy="12" r="1.6"/>'),
  extended: svg('<path d="M2 21L22 3"/><circle cx="8" cy="15.6" r="1.6"/><circle cx="16" cy="8.4" r="1.6"/>'),
  arrow: svg('<path d="M4 20L18 6"/><path d="M11 5h8v8"/>'),
  hline: svg('<path d="M3 12h18"/><circle cx="12" cy="12" r="1.6"/>'),
  hray: svg('<path d="M7 12h14"/><circle cx="5.4" cy="12" r="1.6"/>'),
  cross: svg('<path d="M3 12h18M12 3v18"/><circle cx="12" cy="12" r="1.6"/>'),
  channel: svg('<path d="M3 15L16 4M8 20L21 9"/><path d="M5.5 17.5l13-11" stroke-dasharray="2 2.2"/>'),
  pricerange: svg('<path d="M4 4h16M4 20h16M12 7v10M9 9.5L12 6.5l3 3M9 14.5l3 3 3-3"/>'),
  daterange: svg('<path d="M4 4v16M20 4v16M7 12h10M9.5 9L6.5 12l3 3M14.5 9l3 3-3 3"/>'),
  // Rows of volume growing from the range's left edge, the longest (the point of control) in the middle.
  vprofile: svg('<path d="M4 3v18M20 3v18" stroke-dasharray="2 2"/><path d="M4 6h5M4 9.5h9M4 13h13M4 16.5h8M4 20h4"/>'),
  // A path of three legs with an arrowhead at its end (our own).
  path: svg('<path d="M3 19l5-8 4 4 7-10"/><path d="M14.6 5.3 19 5l-.4 4.4"/>'),
  // A box with both arrows across it: price up, time right.
  dprange: svg('<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="2 2"/><path d="M12 17V7m-2.5 2.5L12 7l2.5 2.5M7 12h10m-2.5-2.5L17 12l-2.5 2.5"/>'),
  // Rows of volume from the anchor, and an arrow on to the latest bar.
  avprofile: svg('<path d="M4 3v18"/><circle cx="4" cy="12" r="1.6"/><path d="M7 6h5M7 9.5h9M7 13h6M7 16.5h3"/><path d="M14 20h6m-2-2 2 2-2 2"/>'),
  // The average from its anchor, with a dashed band above and below.
  avwap: svg('<circle cx="4" cy="15" r="1.6"/><path d="M5.6 14.4c3.4-1.4 5-4.4 8-4.4 2.4 0 3.6 1.4 6.4 0"/><path d="M8 9.5c2.4-1.6 4-4 6.4-4 2 0 3.2 1 5.6 0M8 19c2.4-1.2 4-3.6 6.4-3.6 2 0 3.2 1 5.6 0" stroke-dasharray="1.6 2.2"/>'),
  // A marker pen and its broad see-through stroke.
  highlighter: svg('<path d="M14.5 3.5l5 5-7.5 7.5H7v-5z"/><path d="M7 11l5 5"/><path d="M3 20.5h11" stroke-width="3.4" stroke-opacity=".45"/>'),
  // Arrows standing on a candle (our own).
  arrowup: svg('<path d="M12 3.5l6.5 7H15v9H9v-9H5.5z"/>'),
  arrowdown: svg('<path d="M12 20.5l6.5-7H15v-9H9v9H5.5z"/>'),
  // A note pinned to the chart: a page with a folded corner.
  note: svg('<path d="M5 4h14v10.5L13.5 20H5z"/><path d="M13.5 20v-5.5H19"/><path d="M8.5 8.5h7M8.5 11.5h4"/>'),
  // A speech bubble pointing down left.
  callout: svg('<path d="M4 4.5h16v10.5H11l-5 4.5v-4.5H4z"/><path d="M8 8.5h8M8 11.5h5"/>'),
  // A tag pointing left, at a price.
  pricelabel: svg('<path d="M2.5 12l5-6.5h13.5v13H7.5z"/><path d="M11 10h7M11 14h5"/>'),
  // Group 2 (our own): the median from its start, the prongs through B and C, and B–C.
  pitchfork: svg('<path d="M3 17.3L21 8.3"/><path d="M8 8l13-6.5M13 19l8-4"/><path d="M8 8l5 11"/>'),
  // The middle line and the dashed lines two deviations above and below.
  regression: svg('<path d="M3 15L21 7"/><path d="M3 20L21 12M3 10L21 2" stroke-dasharray="2 2.2"/>'),
  // Parallel lines at widening gaps.
  fibchannel: svg('<path d="M3 21l18-7.2M3 17l18-7.2M3 14.5l18-7.2M3 10l18-7.2"/>'),
  // Vertical lines at the Fibonacci numbers' spacing.
  fibtime: svg('<path d="M3 4v16M5.5 4v16M8.5 4v16M13.5 4v16M21 4v16"/>'),
  // The move (dashed), then the time lines measured from it.
  fibtimeext: svg('<path d="M2.5 18l3.5-8 3 5" stroke-dasharray="2 2"/><path d="M12 4v16M15 4v16M17.5 4v16M21 4v16"/>'),
  circle: svg('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="1.2"/>'),
  ellipse: svg('<ellipse cx="12" cy="12" rx="9.5" ry="6.5"/>'),
  triangle: svg('<path d="M4 19.5L12 5l8 14.5z"/>'),
  rotrect: svg('<path d="M3.5 14L13 4.5l7.5 7.5-9.5 9.5z"/>'),
  // Five waves up, three down.
  elliottimpulse: svg('<path d="M2 20l4-7 3 3 5-11 3 5 5-6"/>'),
  elliottcorrection: svg('<path d="M3 4l6 10 4-5 8 11"/>'),
  // The legs, with the dashed lines their ratios are written on.
  xabcd: svg('<path d="M2 18L7 5l5 9 4-6 6 12"/><path d="M2 18l10-4 10 6" stroke-dasharray="2 2"/>'),
  abcd: svg('<path d="M3 5l6 12 5-7 7 11"/><path d="M3 5l11 5M9 17l12 4" stroke-dasharray="2 2"/>'),
  brush: svg('<path d="M20.5 3.5 11 13"/><path d="M11 13c-1.9-1.4-4.7-.6-5.4 1.6-.5 1.7-1.2 3.3-3.1 4.2 2.6 1.6 6.4 1.4 8.2-.6 1.2-1.4 1.3-3.6.3-5.2z"/>'),
  more: '<svg viewBox="0 0 6 10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 1.5L4.5 5l-3 3.5"/></svg>',
  chevronDown: '<svg viewBox="0 0 10 6" width="10" height="6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.2L5 4.8l3.5-3.6"/></svg>',
  vline: svg('<path d="M12 3v18"/><circle cx="12" cy="12" r="1.6"/>'),
  rect: svg('<rect x="4" y="6" width="16" height="12" rx="1"/>'),
  fib: svg('<path d="M3 5h18M3 9.5h18M3 13h18M3 19h18"/><path d="M5 19L19 5" stroke-dasharray="2 2"/>'),
  // The move and its pullback (dashed) on the left, the levels measured from it on the right.
  fibext: svg('<path d="M13 4h8M13 8.5h8M13 13h8M13 19h8"/><path d="M3 19L7 7l4 8" stroke-dasharray="2 2"/>'),
  long: svg('<rect x="5" y="4" width="14" height="8" fill="currentColor" fill-opacity=".25"/><rect x="5" y="12" width="14" height="6"/><path d="M12 10V6m-2 2l2-2 2 2"/>'),
  short: svg('<rect x="5" y="6" width="14" height="6"/><rect x="5" y="12" width="14" height="8" fill="currentColor" fill-opacity=".25"/><path d="M12 14v4m-2-2l2 2 2-2"/>'),
  text: remix(["M13 6V21H11V6H5V4H19V6H13Z"]),
  add: remix(["M11 11V5H13V11H19V13H13V19H11V13H5V11H11Z"]),
  trades: remix(["M4.41085 14.5258L7.81249 11.1241L10.6409 13.9526L13.7978 10.7957L12.0049 9.00281H17.0049V14.0028L15.212 12.2099L10.6409 16.781L7.81249 13.9526L5.33834 16.4267C6.77158 18.5822 9.22233 20.0028 12.0049 20.0028C16.4232 20.0028 20.0049 16.4211 20.0049 12.0028C20.0049 7.58453 16.4232 4.00281 12.0049 4.00281C7.5866 4.00281 4.00488 7.58453 4.00488 12.0028C4.00488 12.8844 4.14747 13.7326 4.41085 14.5258ZM2.87288 16.084L2.86275 16.0739L2.86662 16.07C2.31276 14.8274 2.00488 13.4511 2.00488 12.0028C2.00488 6.47996 6.48204 2.00281 12.0049 2.00281C17.5277 2.00281 22.0049 6.47996 22.0049 12.0028C22.0049 17.5257 17.5277 22.0028 12.0049 22.0028C7.93574 22.0028 4.43426 19.5724 2.87288 16.084Z"]),
  measure: svg('<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>'),
  magnet: svg('<path d="M6 4v8a6 6 0 0012 0V4"/><path d="M6 8h4M14 8h4"/>'),
  trash: remix(["M17 6H22V8H20V21C20 21.5523 19.5523 22 19 22H5C4.44772 22 4 21.5523 4 21V8H2V6H7V3C7 2.44772 7.44772 2 8 2H16C16.5523 2 17 2.44772 17 3V6ZM18 8H6V20H18V8ZM9 11H11V17H9V11ZM13 11H15V17H13V11ZM9 4V6H15V4H9Z"]),
  trashAll: remix(["M17 6H22V8H20V21C20 21.5523 19.5523 22 19 22H5C4.44772 22 4 21.5523 4 21V8H2V6H7V3C7 2.44772 7.44772 2 8 2H16C16.5523 2 17 2.44772 17 3V6ZM18 8H6V20H18V8ZM9 11H11V17H9V11ZM13 11H15V17H13V11ZM9 4V6H15V4H9Z"]),
  undo: remix(["M5.82843 6.99955L8.36396 9.53509L6.94975 10.9493L2 5.99955L6.94975 1.0498L8.36396 2.46402L5.82843 4.99955H13C17.4183 4.99955 21 8.58127 21 12.9996C21 17.4178 17.4183 20.9996 13 20.9996H4V18.9996H13C16.3137 18.9996 19 16.3133 19 12.9996C19 9.68584 16.3137 6.99955 13 6.99955H5.82843Z"]),
  redo: remix(["M18.1716 6.99955H11C7.68629 6.99955 5 9.68584 5 12.9996C5 16.3133 7.68629 18.9996 11 18.9996H20V20.9996H11C6.58172 20.9996 3 17.4178 3 12.9996C3 8.58127 6.58172 4.99955 11 4.99955H18.1716L15.636 2.46402L17.0503 1.0498L22 5.99955L17.0503 10.9493L15.636 9.53509L18.1716 6.99955Z"]),
  info: remix(["M12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22ZM12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4C7.58172 4 4 7.58172 4 12C4 16.4183 7.58172 20 12 20ZM11 7H13V9H11V7ZM11 11H13V17H11V11Z"]),
  settings: remix(["M3.33946 17.0002C2.90721 16.2515 2.58277 15.4702 2.36133 14.6741C3.3338 14.1779 3.99972 13.1668 3.99972 12.0002C3.99972 10.8345 3.3348 9.824 2.36353 9.32741C2.81025 7.71651 3.65857 6.21627 4.86474 4.99001C5.7807 5.58416 6.98935 5.65534 7.99972 5.072C9.01009 4.48866 9.55277 3.40635 9.4962 2.31604C11.1613 1.8846 12.8847 1.90004 14.5031 2.31862C14.4475 3.40806 14.9901 4.48912 15.9997 5.072C17.0101 5.65532 18.2187 5.58416 19.1346 4.99007C19.7133 5.57986 20.2277 6.25151 20.66 7.00021C21.0922 7.7489 21.4167 8.53025 21.6381 9.32628C20.6656 9.82247 19.9997 10.8336 19.9997 12.0002C19.9997 13.166 20.6646 14.1764 21.6359 14.673C21.1892 16.2839 20.3409 17.7841 19.1347 19.0104C18.2187 18.4163 17.0101 18.3451 15.9997 18.9284C14.9893 19.5117 14.4467 20.5941 14.5032 21.6844C12.8382 22.1158 11.1148 22.1004 9.49633 21.6818C9.55191 20.5923 9.00929 19.5113 7.99972 18.9284C6.98938 18.3451 5.78079 18.4162 4.86484 19.0103C4.28617 18.4205 3.77172 17.7489 3.33946 17.0002ZM8.99972 17.1964C10.0911 17.8265 10.8749 18.8227 11.2503 19.9659C11.7486 20.0133 12.2502 20.014 12.7486 19.9675C13.1238 18.8237 13.9078 17.8268 14.9997 17.1964C16.0916 16.5659 17.347 16.3855 18.5252 16.6324C18.8146 16.224 19.0648 15.7892 19.2729 15.334C18.4706 14.4373 17.9997 13.2604 17.9997 12.0002C17.9997 10.74 18.4706 9.5632 19.2729 8.6665C19.1688 8.4405 19.0538 8.21822 18.9279 8.00021C18.802 7.78219 18.667 7.57148 18.5233 7.36842C17.3457 7.61476 16.0911 7.43414 14.9997 6.80405C13.9083 6.17395 13.1246 5.17768 12.7491 4.03455C12.2509 3.98714 11.7492 3.98646 11.2509 4.03292C10.8756 5.17671 10.0916 6.17364 8.99972 6.80405C7.9078 7.43447 6.65245 7.61494 5.47428 7.36803C5.18485 7.77641 4.93463 8.21117 4.72656 8.66637C5.52881 9.56311 5.99972 10.74 5.99972 12.0002C5.99972 13.2604 5.52883 14.4372 4.72656 15.3339C4.83067 15.5599 4.94564 15.7822 5.07152 16.0002C5.19739 16.2182 5.3324 16.4289 5.47612 16.632C6.65377 16.3857 7.90838 16.5663 8.99972 17.1964ZM11.9997 15.0002C10.3429 15.0002 8.99972 13.6571 8.99972 12.0002C8.99972 10.3434 10.3429 9.00021 11.9997 9.00021C13.6566 9.00021 14.9997 10.3434 14.9997 12.0002C14.9997 13.6571 13.6566 15.0002 11.9997 15.0002ZM11.9997 13.0002C12.552 13.0002 12.9997 12.5525 12.9997 12.0002C12.9997 11.4479 12.552 11.0002 11.9997 11.0002C11.4474 11.0002 10.9997 11.4479 10.9997 12.0002C10.9997 12.5525 11.4474 13.0002 11.9997 13.0002Z"]),
  bell: remix(["M20 17H22V19H2V17H4V10C4 5.58172 7.58172 2 12 2C16.4183 2 20 5.58172 20 10V17ZM18 17V10C18 6.68629 15.3137 4 12 4C8.68629 4 6 6.68629 6 10V17H18ZM9 21H15V23H9V21Z"]),
  lock: remix(["M19 10H20C20.5523 10 21 10.4477 21 11V21C21 21.5523 20.5523 22 20 22H4C3.44772 22 3 21.5523 3 21V11C3 10.4477 3.44772 10 4 10H5V9C5 5.13401 8.13401 2 12 2C15.866 2 19 5.13401 19 9V10ZM5 12V20H19V12H5ZM11 14H13V18H11V14ZM17 10V9C17 6.23858 14.7614 4 12 4C9.23858 4 7 6.23858 7 9V10H17Z"]),
  unlock: remix(["M7 10H20C20.5523 10 21 10.4477 21 11V21C21 21.5523 20.5523 22 20 22H4C3.44772 22 3 21.5523 3 21V11C3 10.4477 3.44772 10 4 10H5V9C5 5.13401 8.13401 2 12 2C14.7405 2 17.1131 3.5748 18.2624 5.86882L16.4731 6.76344C15.6522 5.12486 13.9575 4 12 4C9.23858 4 7 6.23858 7 9V10ZM5 12V20H19V12H5ZM10 15H14V17H10V15Z"]),
  eye: remix(["M12.0003 3C17.3924 3 21.8784 6.87976 22.8189 12C21.8784 17.1202 17.3924 21 12.0003 21C6.60812 21 2.12215 17.1202 1.18164 12C2.12215 6.87976 6.60812 3 12.0003 3ZM12.0003 19C16.2359 19 19.8603 16.052 20.7777 12C19.8603 7.94803 16.2359 5 12.0003 5C7.7646 5 4.14022 7.94803 3.22278 12C4.14022 16.052 7.7646 19 12.0003 19ZM12.0003 16.5C9.51498 16.5 7.50026 14.4853 7.50026 12C7.50026 9.51472 9.51498 7.5 12.0003 7.5C14.4855 7.5 16.5003 9.51472 16.5003 12C16.5003 14.4853 14.4855 16.5 12.0003 16.5ZM12.0003 14.5C13.381 14.5 14.5003 13.3807 14.5003 12C14.5003 10.6193 13.381 9.5 12.0003 9.5C10.6196 9.5 9.50026 10.6193 9.50026 12C9.50026 13.3807 10.6196 14.5 12.0003 14.5Z"]),
  eyeOff: remix(["M17.8827 19.2968C16.1814 20.3755 14.1638 21.0002 12.0003 21.0002C6.60812 21.0002 2.12215 17.1204 1.18164 12.0002C1.61832 9.62282 2.81932 7.5129 4.52047 5.93457L1.39366 2.80777L2.80788 1.39355L22.6069 21.1925L21.1927 22.6068L17.8827 19.2968ZM5.9356 7.3497C4.60673 8.56015 3.6378 10.1672 3.22278 12.0002C4.14022 16.0521 7.7646 19.0002 12.0003 19.0002C13.5997 19.0002 15.112 18.5798 16.4243 17.8384L14.396 15.8101C13.7023 16.2472 12.8808 16.5002 12.0003 16.5002C9.51498 16.5002 7.50026 14.4854 7.50026 12.0002C7.50026 11.1196 7.75317 10.2981 8.19031 9.60442L5.9356 7.3497ZM12.9139 14.328L9.67246 11.0866C9.5613 11.3696 9.50026 11.6777 9.50026 12.0002C9.50026 13.3809 10.6196 14.5002 12.0003 14.5002C12.3227 14.5002 12.6309 14.4391 12.9139 14.328ZM20.8068 16.5925L19.376 15.1617C20.0319 14.2268 20.5154 13.1586 20.7777 12.0002C19.8603 7.94818 16.2359 5.00016 12.0003 5.00016C11.1544 5.00016 10.3329 5.11773 9.55249 5.33818L7.97446 3.76015C9.22127 3.26959 10.5793 3.00016 12.0003 3.00016C17.3924 3.00016 21.8784 6.87992 22.8189 12.0002C22.5067 13.6998 21.8038 15.2628 20.8068 16.5925ZM11.7229 7.50857C11.8146 7.50299 11.9071 7.50016 12.0003 7.50016C14.4855 7.50016 16.5003 9.51488 16.5003 12.0002C16.5003 12.0933 16.4974 12.1858 16.4919 12.2775L11.7229 7.50857Z"]),
  indicators: remix(["M5 3V19H21V21H3V3H5ZM20.2929 6.29289L21.7071 7.70711L16 13.4142L13 10.415L8.70711 14.7071L7.29289 13.2929L13 7.58579L16 10.585L20.2929 6.29289Z"]),
  layers: remix(["M20.0833 15.1999L21.2854 15.9212C21.5221 16.0633 21.5989 16.3704 21.4569 16.6072C21.4146 16.6776 21.3557 16.7365 21.2854 16.7787L12.5144 22.0412C12.1977 22.2313 11.8021 22.2313 11.4854 22.0412L2.71451 16.7787C2.47772 16.6366 2.40093 16.3295 2.54301 16.0927C2.58523 16.0223 2.64413 15.9634 2.71451 15.9212L3.9166 15.1999L11.9999 20.0499L20.0833 15.1999ZM20.0833 10.4999L21.2854 11.2212C21.5221 11.3633 21.5989 11.6704 21.4569 11.9072C21.4146 11.9776 21.3557 12.0365 21.2854 12.0787L11.9999 17.6499L2.71451 12.0787C2.47772 11.9366 2.40093 11.6295 2.54301 11.3927C2.58523 11.3223 2.64413 11.2634 2.71451 11.2212L3.9166 10.4999L11.9999 15.3499L20.0833 10.4999ZM12.5144 1.30864L21.2854 6.5712C21.5221 6.71327 21.5989 7.0204 21.4569 7.25719C21.4146 7.32757 21.3557 7.38647 21.2854 7.42869L11.9999 12.9999L2.71451 7.42869C2.47772 7.28662 2.40093 6.97949 2.54301 6.7427C2.58523 6.67232 2.64413 6.61343 2.71451 6.5712L11.4854 1.30864C11.8021 1.11864 12.1977 1.11864 12.5144 1.30864ZM11.9999 3.33233L5.88723 6.99995L11.9999 10.6676L18.1126 6.99995L11.9999 3.33233Z"]),
  list: remix(["M8 4H21V6H8V4ZM4.5 6.5C3.67157 6.5 3 5.82843 3 5C3 4.17157 3.67157 3.5 4.5 3.5C5.32843 3.5 6 4.17157 6 5C6 5.82843 5.32843 6.5 4.5 6.5ZM4.5 13.5C3.67157 13.5 3 12.8284 3 12C3 11.1716 3.67157 10.5 4.5 10.5C5.32843 10.5 6 11.1716 6 12C6 12.8284 5.32843 13.5 4.5 13.5ZM4.5 20.4C3.67157 20.4 3 19.7284 3 18.9C3 18.0716 3.67157 17.4 4.5 17.4C5.32843 17.4 6 18.0716 6 18.9C6 19.7284 5.32843 20.4 4.5 20.4ZM8 11H21V13H8V11ZM8 18H21V20H8V18Z"]),
  fullscreen: remix(["M8 3V5H4V9H2V3H8ZM2 21V15H4V19H8V21H2ZM22 21H16V19H20V15H22V21ZM22 9H20V5H16V3H22V9Z"]),
  exitFullscreen: remix(["M18 7H22V9H16V3H18V7ZM8 9H2V7H6V3H8V9ZM18 17V21H16V15H22V17H18ZM8 15V21H6V17H2V15H8Z"]),
  replay: remix(["M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12H4C4 16.4183 7.58172 20 12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4C9.25022 4 6.82447 5.38734 5.38451 7.50024L8 7.5V9.5H2V3.5H4L3.99989 5.99918C5.82434 3.57075 8.72873 2 12 2ZM13 7L12.9998 11.585L16.2426 14.8284L14.8284 16.2426L10.9998 12.413L11 7H13Z"]),
  replaySelect: svg('<path d="M12 3v18" stroke-dasharray="2 2.5"/><path d="M8 8l-3 4 3 4M16 8l3 4-3 4"/>'),
  play: remix(["M19.376 12.4161L8.77735 19.4818C8.54759 19.635 8.23715 19.5729 8.08397 19.3432C8.02922 19.261 8 19.1645 8 19.0658V4.93433C8 4.65818 8.22386 4.43433 8.5 4.43433C8.59871 4.43433 8.69522 4.46355 8.77735 4.5183L19.376 11.584C19.6057 11.7372 19.6678 12.0477 19.5146 12.2774C19.478 12.3323 19.4309 12.3795 19.376 12.4161Z"]),
  pause: remix(["M6 5H8V19H6V5ZM16 5H18V19H16V5Z"]),
  stepForward: remix(["M16 12.6667L5.77735 19.4818C5.54759 19.6349 5.23715 19.5729 5.08397 19.3431C5.02922 19.261 5 19.1645 5 19.0657V4.93426C5 4.65812 5.22386 4.43426 5.5 4.43426C5.59871 4.43426 5.69522 4.46348 5.77735 4.51823L16 11.3333V5C16 4.44772 16.4477 4 17 4C17.5523 4 18 4.44772 18 5V19C18 19.5523 17.5523 20 17 20C16.4477 20 16 19.5523 16 19V12.6667Z"]),
  close: remix(["M11.9997 10.5865L16.9495 5.63672L18.3637 7.05093L13.4139 12.0007L18.3637 16.9504L16.9495 18.3646L11.9997 13.4149L7.04996 18.3646L5.63574 16.9504L10.5855 12.0007L5.63574 7.05093L7.04996 5.63672L11.9997 10.5865Z"]),
  // A check mark for on/off items in menus, and an empty space of the same size for off (our own).
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  blank: svg(''),
  // Split layouts (our own): one chart, two side by side, two stacked, four.
  layout1: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/>'),
  layout2v: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 4.5v15"/>'),
  layout2h: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 12h17"/>'),
  layout4: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 4.5v15M3.5 12h17"/>'),
  // Chart types (our own): candles, Heikin Ashi (a calmer, stepping run), bars, a line, an area.
  chartCandles: svg('<path d="M8 3.5v3.5M8 15v5.5M16 5.5v3M16 16v3"/><rect x="5.5" y="7" width="5" height="8" rx="1"/><rect x="13.5" y="8.5" width="5" height="7.5" rx="1"/>'),
  chartHeikinAshi: svg('<path d="M5.5 13v-1.5M5.5 19v1M12 9V7.5M12 15.5v1.5M18.5 5V3.5M18.5 11.5V13"/><rect x="3.5" y="11.5" width="4" height="7.5" rx=".9"/><rect x="10" y="7.5" width="4" height="8" rx=".9"/><rect x="16.5" y="5" width="4" height="6.5" rx=".9"/>'),
  chartBars: svg('<path d="M8 4v16M5 8h3M8 16h3M16 6v13M13 14h3M16 9h3"/>'),
  chartLine: svg('<path d="M3 17l5-6 4 3.5 5-8 4 4.5"/>'),
  chartArea: svg('<path d="M3 17l5-6 4 3.5 5-8 4 4.5V20H3z" fill="currentColor" fill-opacity=".22" stroke="none"/><path d="M3 17l5-6 4 3.5 5-8 4 4.5"/>'),
  camera: remix(["M9.82843 5L7.82843 7H4V19H20V7H16.1716L14.1716 5H9.82843ZM9 3H15L17 5H21C21.5523 5 22 5.44772 22 6V20C22 20.5523 21.5523 21 21 21H3C2.44772 21 2 20.5523 2 20V6C2 5.44772 2.44772 5 3 5H7L9 3ZM12 18C8.96243 18 6.5 15.5376 6.5 12.5C6.5 9.46243 8.96243 7 12 7C15.0376 7 17.5 9.46243 17.5 12.5C17.5 15.5376 15.0376 18 12 18ZM12 16C13.933 16 15.5 14.433 15.5 12.5C15.5 10.567 13.933 9 12 9C10.067 9 8.5 10.567 8.5 12.5C8.5 14.433 10.067 16 12 16Z"]),
  source: remix(["M5 12.5C5 12.8134 5.46101 13.3584 6.53047 13.8931C7.91405 14.5849 9.87677 15 12 15C14.1232 15 16.0859 14.5849 17.4695 13.8931C18.539 13.3584 19 12.8134 19 12.5V10.3287C17.35 11.3482 14.8273 12 12 12C9.17273 12 6.64996 11.3482 5 10.3287V12.5ZM19 15.3287C17.35 16.3482 14.8273 17 12 17C9.17273 17 6.64996 16.3482 5 15.3287V17.5C5 17.8134 5.46101 18.3584 6.53047 18.8931C7.91405 19.5849 9.87677 20 12 20C14.1232 20 16.0859 19.5849 17.4695 18.8931C18.539 18.3584 19 17.8134 19 17.5V15.3287ZM3 17.5V7.5C3 5.01472 7.02944 3 12 3C16.9706 3 21 5.01472 21 7.5V17.5C21 19.9853 16.9706 22 12 22C7.02944 22 3 19.9853 3 17.5ZM12 10C14.1232 10 16.0859 9.58492 17.4695 8.89313C18.539 8.3584 19 7.81342 19 7.5C19 7.18658 18.539 6.6416 17.4695 6.10687C16.0859 5.41508 14.1232 5 12 5C9.87677 5 7.91405 5.41508 6.53047 6.10687C5.46101 6.6416 5 7.18658 5 7.5C5 7.81342 5.46101 8.3584 6.53047 8.89313C7.91405 9.58492 9.87677 10 12 10Z"]),
  toLatest: remix(["M19.1642 12L12.9571 5.79291L11.5429 7.20712L16.3358 12L11.5429 16.7929L12.9571 18.2071L19.1642 12ZM13.5143 12L7.30722 5.79291L5.89301 7.20712L10.6859 12L5.89301 16.7929L7.30722 18.2071L13.5143 12Z"]),
};

export interface ToolDef {
  id: ToolId;
  title: string;
  /** Alt/Option + this key selects the tool (KeyboardEvent.code). */
  key?: string;
  keyLabel?: string;
}

/** Every tool, with its name and Alt/Option shortcut. */
export const TOOLS: readonly ToolDef[] = [
  { id: 'cursor', title: t('drawings.toolCursor'), keyLabel: 'Esc' },
  { id: 'trend', title: t('drawings.toolTrend'), key: 'KeyT' },
  { id: 'ray', title: t('drawings.toolRay') },
  { id: 'extended', title: t('drawings.toolExtended') },
  { id: 'arrow', title: t('drawings.toolArrow') },
  { id: 'path', title: t('drawings.toolPath'), key: 'KeyP' },
  { id: 'hline', title: t('drawings.toolHline'), key: 'KeyH' },
  { id: 'hray', title: t('drawings.toolHray'), key: 'KeyJ' },
  { id: 'vline', title: t('drawings.toolVline'), key: 'KeyV' },
  { id: 'cross', title: t('drawings.toolCross'), key: 'KeyC' },
  { id: 'fib', title: t('drawings.toolFib'), key: 'KeyF' },
  { id: 'fibext', title: t('drawings.toolFibext') },
  { id: 'fibchannel', title: t('drawings.toolFibchannel') },
  { id: 'fibtime', title: t('drawings.toolFibtime') },
  { id: 'fibtimeext', title: t('drawings.toolFibtimeext') },
  { id: 'channel', title: t('drawings.toolChannel') },
  { id: 'regression', title: t('drawings.toolRegression') },
  { id: 'pitchfork', title: t('drawings.toolPitchfork') },
  { id: 'xabcd', title: t('drawings.toolXabcd') },
  { id: 'abcd', title: t('drawings.toolAbcd') },
  { id: 'elliottimpulse', title: t('drawings.toolElliottimpulse') },
  { id: 'elliottcorrection', title: t('drawings.toolElliottcorrection') },
  { id: 'rect', title: t('drawings.toolRect'), key: 'KeyR' },
  { id: 'rotrect', title: t('drawings.toolRotrect') },
  { id: 'circle', title: t('drawings.toolCircle') },
  { id: 'ellipse', title: t('drawings.toolEllipse') },
  { id: 'triangle', title: t('drawings.toolTriangle') },
  { id: 'brush', title: t('drawings.toolBrush'), key: 'KeyB' },
  { id: 'highlighter', title: t('drawings.toolHighlighter') },
  { id: 'long', title: t('drawings.toolLong'), key: 'KeyL' },
  { id: 'short', title: t('drawings.toolShort'), key: 'KeyS' },
  { id: 'pricerange', title: t('drawings.toolPricerange') },
  { id: 'daterange', title: t('drawings.toolDaterange') },
  { id: 'dprange', title: t('drawings.toolDprange') },
  { id: 'vprofile', title: t('drawings.toolVprofile') },
  { id: 'avprofile', title: t('drawings.toolAvprofile') },
  { id: 'avwap', title: t('drawings.toolAvwap'), key: 'KeyW' },
  { id: 'measure', title: t('drawings.toolMeasure'), key: 'KeyM', keyLabel: t('about.shiftClick') },
  { id: 'text', title: t('drawings.toolText'), key: 'KeyN' },
  { id: 'note', title: t('drawings.toolNote') },
  { id: 'callout', title: t('drawings.toolCallout') },
  { id: 'pricelabel', title: t('drawings.toolPricelabel') },
  { id: 'arrowup', title: t('drawings.toolArrowup'), key: 'KeyU' },
  { id: 'arrowdown', title: t('drawings.toolArrowdown'), key: 'KeyD' },
];

export function toolDef(id: ToolId): ToolDef {
  return TOOLS.find((t) => t.id === id)!;
}

/**
 * The left toolbar: one button per group, like TradingView. A group's button shows the tool
 * used last from it; the small corner arrow opens the others.
 */
export const TOOL_GROUPS: readonly (readonly ToolId[])[] = [
  ['cursor'],
  ['trend', 'ray', 'extended', 'arrow', 'path', 'hline', 'hray', 'vline', 'cross'],
  ['fib', 'fibext', 'fibchannel', 'fibtime', 'fibtimeext', 'channel', 'regression', 'pitchfork'],
  // Patterns, after the Fibonacci tools as in TradingView.
  ['xabcd', 'abcd', 'elliottimpulse', 'elliottcorrection'],
  ['rect', 'rotrect', 'circle', 'ellipse', 'triangle'],
  ['brush', 'highlighter'],
  ['long', 'short', 'pricerange', 'daterange', 'dprange', 'vprofile', 'avprofile', 'avwap', 'measure'],
  ['text', 'note', 'callout', 'pricelabel', 'arrowup', 'arrowdown'],
];

export const ALT = IS_MAC ? '⌥' : 'Alt+';
export const MOD = IS_MAC ? '⌘' : 'Ctrl+';
/** The key to hold for a temporary magnet. */
export const HOLD = IS_MAC ? '⌘' : 'Ctrl';

export function toolTitle(t: ToolDef): string {
  const keys: string[] = [];
  if (t.key) keys.push(`${ALT}${t.key.replace('Key', '')}`);
  if (t.keyLabel) keys.push(t.keyLabel);
  return keys.length ? `${t.title} (${keys.join(', ')})` : t.title;
}
