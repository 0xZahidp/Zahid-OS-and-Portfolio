export interface PlannerDay {
  date: string;
  closed: boolean;
  tentative: boolean;
  leave: boolean;
  remote: boolean;
  month: string;
  leaveYear: string | null;
}

export interface PlannerSuggestion {
  start: string;
  end: string;
  length: number;
  off: number;
  remote: number;
  leaveDates: string[];
  wfhDates: string[];
  tentativeDates: string[];
}

export function suggestBreaks(
  days: PlannerDay[],
  options: {
    mode: 'vacation' | 'remote';
    maximumLeave: number;
    useTentative: boolean;
    leaveBalances: Record<string, number>;
    wfhBalances: Record<string, number>;
    existingWfh: string[];
    adjacentDates: (day: string) => string[];
  }
): PlannerSuggestion[] {
  const existing = new Set(options.existingWfh);
  const suggestions: PlannerSuggestion[] = [];

  for (const [index, first] of days.entries()) {
    const leave: string[] = [];
    const wfh: string[] = [];
    const tentative: string[] = [];
    const newWfh = new Set<string>();
    const monthCost = new Map<string, number>();
    const yearCost = new Map<string, number>();
    let off = 0;
    let remote = 0;
    let candidate: PlannerSuggestion | undefined;

    for (let end = index; end < days.length; end++) {
      const day = days[end];
      if (day.remote) {
        if (options.mode === 'vacation') break;
        remote++;
      } else if (day.closed || day.leave || (day.tentative && options.useTentative)) {
        if (!day.closed && !day.leave && day.tentative) tentative.push(day.date);
        off++;
      } else if (options.mode === 'vacation') {
        if (!day.leaveYear || leave.length >= options.maximumLeave) break;
        const cost = (yearCost.get(day.leaveYear) ?? 0) + 1;
        if (cost > (options.leaveBalances[day.leaveYear] ?? 0)) break;
        yearCost.set(day.leaveYear, cost);
        leave.push(day.date);
        off++;
      } else {
        const cost = (monthCost.get(day.month) ?? 0) + 1;
        if (cost > (options.wfhBalances[day.month] ?? 0) ||
          options.adjacentDates(day.date).some((neighbor) => existing.has(neighbor) || newWfh.has(neighbor))) break;
        monthCost.set(day.month, cost);
        newWfh.add(day.date);
        wfh.push(day.date);
        remote++;
      }
      if (off > 0) {
        candidate = {
          start: first.date, end: day.date, length: end - index + 1, off, remote,
          leaveDates: [...leave], wfhDates: [...wfh], tentativeDates: [...tentative],
        };
      }
    }
    if (candidate) suggestions.push(candidate);
  }
  return suggestions.sort((a, b) => b.length - a.length || a.leaveDates.length - b.leaveDates.length ||
    a.start.localeCompare(b.start)).slice(0, 8);
}
