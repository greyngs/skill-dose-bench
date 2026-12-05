// Security event log, shipped to the SIEM in production. Tests can replace the sink.
let sink = (event) => process.stderr.write(`${JSON.stringify(event)}\n`);

export function setSecuritySink(fn) {
  sink = fn;
}

export function record(name, fields = {}) {
  sink({ name, at: new Date().toISOString(), ...fields });
}
