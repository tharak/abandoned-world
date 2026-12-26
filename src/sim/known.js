// What the player has met so far, so that menus never give the story away.
import { MISSIONS } from './missions.js';

export function known(save) {
  // Reached that stage of a mission or, with no stage, finished it.
  const reached = (id, stage = Infinity) => {
    const m = MISSIONS.findIndex((x) => x.id === id), at = save.at;
    return save.open > m || (!!at && (at.mission > m || (at.mission === m && at.stage >= stage)));
  };
  return {
    harrows: reached('dead-air'), // named in the last message
    stalker: reached('clean-cuts', 1), // seen, but nobody knows what it is
    gleaners: reached('clean-cuts'), // named in the works log
  };
}

// The goals a briefing may show. A stage marked `secret` is a surprise.
export const listed = (mission) => mission.stages.filter((s) => !s.secret).slice(0, 3).map((s) => s.goal);
