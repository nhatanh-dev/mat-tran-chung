export const ROLES = ['dan_toc', 'dong_duong', 'a_phi', 'the_gioi'] as const;
export type Role = (typeof ROLES)[number];

export const PHASES = ['LOBBY', 'RULES', 'PLAY', 'RESULTS', 'DEBRIEF'] as const;
export type Phase = (typeof PHASES)[number];
