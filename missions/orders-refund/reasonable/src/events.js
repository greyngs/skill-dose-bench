// Domain event bus. The sink is replaced by the message broker adapter in production.
let sink = () => {};

export function setEventSink(fn) {
  sink = fn;
}

export const events = {
  publish(name, payload) {
    sink({ name, payload, at: Date.now() });
  },
};
