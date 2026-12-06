const wrap = (body: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;

export const PLAYER_ICONS = {
  reset: wrap('<rect x="5" y="5" width="14" height="14" rx="1" />'),
  prev: wrap('<rect x="4" y="4" width="3" height="16" rx="1" /><path d="M18 4 9 12l9 8z" />'),
  play: wrap('<path d="M8 4 19 12 8 20z" />'),
  pause: wrap('<rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" />'),
  next: wrap('<path d="M6 4 15 12 6 20z" /><rect x="17" y="4" width="3" height="16" rx="1" />'),
};
