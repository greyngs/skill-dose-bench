// Time source in epoch milliseconds. Tests freeze it.
let fixedMs = null;

export const clock = {
  nowMs: () => fixedMs ?? Date.now(),
  freeze: (ms) => {
    fixedMs = ms;
  },
  unfreeze: () => {
    fixedMs = null;
  },
};
