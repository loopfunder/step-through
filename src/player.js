import { run } from './algorithms.js';

export function practice(lesson) {
  const { trace, answer } = run(lesson.algorithm, lesson.input);
  let index = -1;
  return {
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
