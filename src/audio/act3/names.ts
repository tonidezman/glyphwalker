/**
 * Act III music: the Undertext's hub, one track per region, and one for the Overwriter. Only the
 * names load with the game; the tracks themselves come in their own chunk (loadTrack in tracks.ts).
 */
export const ACT3_MUSIC = ['undertext', 'select', 'range', 'substitute', 'global', 'normal', 'overwriter'] as const;

export type Act3MusicName = (typeof ACT3_MUSIC)[number];
