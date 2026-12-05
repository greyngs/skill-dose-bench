// Structured logger: one JSON object per line, shipped to the log pipeline. Tests can replace the sink.
let sink = (entry) => process.stdout.write(`${JSON.stringify(entry)}\n`);

export function setLogSink(fn) {
  sink = fn;
}

export const log = {
  event(name, fields = {}, level = 'info') {
    sink({ ts: new Date().toISOString(), level, event: name, ...fields });
  },
};
