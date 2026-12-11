export type CancellationRule = {
  days_before_min: number;
  days_before_max: number | null;
  refund_percentage: number;
  description: string;
};

export function displayCancellationWindows(rules: CancellationRule[]) {
  const boundaries = [...new Set(rules.flatMap((rule) => [
    rule.days_before_min,
    ...(rule.days_before_max === null ? [] : [rule.days_before_max + 1]),
  ]))].filter((day) => Number.isInteger(day) && day >= 0).sort((a, b) => a - b);
  const windows: { rule: CancellationRule; effectiveMinimum: number; effectiveMaximum: number | null }[] = [];
  boundaries.forEach((minimum, index) => {
    const rule = [...rules]
      .filter((candidate) => candidate.days_before_min <= minimum && (candidate.days_before_max === null || minimum <= candidate.days_before_max))
      .sort((a, b) => b.days_before_min - a.days_before_min)[0];
    if (!rule) return;
    const maximum = index + 1 < boundaries.length ? boundaries[index + 1] - 1 : null;
    const previous = windows[windows.length - 1];
    if (previous && previous.effectiveMaximum === minimum - 1 && previous.rule === rule) {
      previous.effectiveMaximum = maximum;
    } else {
      windows.push({ rule, effectiveMinimum: minimum, effectiveMaximum: maximum });
    }
  });
  return windows.reverse().map(({ rule, effectiveMinimum, effectiveMaximum }) => ({ ...rule, effectiveMinimum, effectiveMaximum }));
}
