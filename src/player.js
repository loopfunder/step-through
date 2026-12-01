import { run } from './algorithms.js';

export function practice(lesson) {
  const { trace, answer, metrics } = run(lesson.algorithm, lesson.input);
  let index = -1;
  return {
    get observations() { return fieldNotes(lesson, trace, metrics, answer); },
    get frame() {
      return trace[index] ?? null;
    },
    get index() {
      return index;
    },
    get total() {
      return trace.length;
    },
    predict(choice) {
      if (!Number.isInteger(choice) || choice < 0 || choice > 3 || index >= 0) return;
      index = 0;
      return lesson.question.answers[choice] === answer;
    },
    move(direction) {
      if (index >= 0 && (direction === 1 || direction === -1)) {
        index = Math.max(0, Math.min(trace.length - 1, index + direction));
      }
    },
    reset() {
      index = -1;
    },
  };
}

function fieldNotes({ algorithm, input }, trace, metrics, answer) {
  switch (algorithm) {
    case 'binary-search':
      return {
        input: 'The row runs from ' + input.values[0] + ' to ' + input.values.at(-1) + '. Track both ends of the inclusive window when a probe falls between its bounds.',
        result: trace.length + ' probes lead to index ' + answer + ', where the value is ' + input.values[answer] + '.',
      };
    case 'insertion-sort':
      return {
        input: new Set(input.values).size + ' distinct values share this row. Watch where the last key, ' + input.values.at(-1) + ', enters the sorted prefix.',
        result: 'The last insertion accounts for ' + answer + ' of the ' + metrics.shifts + ' right shifts across the run.',
      };
    case 'bfs':
      return {
        input: input.edges.length + ' directed edges connect start ' + input.start + ' to goal ' + input.goal + '. Watch what happens when a queued vertex gets another visitor.',
        result: metrics.routes + ' shortest routes reach ' + input.goal + ' in ' + answer + ' hops.',
      };
    case 'dijkstra':
      return {
        input: 'The direct edge costs ' + input.edges.find(([a,b]) => a === input.start && b === input.goal)[2] + '. Check which of the ' + input.edges.length + ' edges change the tentative distance.',
        result: 'The best route costs ' + answer + ', saving ' + metrics.saving + ' against the direct route.',
      };
    case 'union-find':
      return {
        input: new Set(input.pairs.flat()).size + ' singletons begin apart. After each request, follow the groups containing its two endpoints.',
        result: answer + ' requests joined different groups and ' + metrics.redundant + ' found their endpoints already connected.',
      };
    case 'interval-schedule':
      return {
        input: 'Finish times range from ' + Math.min(...input.intervals.map(pair => pair[1])) + ' to ' + Math.max(...input.intervals.map(pair => pair[1])) + '. A new interval can start at the exact end of the last selection.',
        result: answer + ' selections left ' + metrics.skips + ' intervals overlapping the schedule.',
      };
  }
}
