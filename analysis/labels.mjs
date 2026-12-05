// Naming shared by the analysis scripts.

// Condition as analysed: dose conditions above 0 keep the listing position, since early and late differ by design.
export function conditionLabel(line) {
  return line.dose > 0 ? `${line.condition} ${line.position}` : line.condition;
}
