import { HELDOUT_TASKS } from "./heldout.ts";
import { TASKS, type EvalTask } from "./tasks.ts";

/** Every brief: the 16 development tasks used to build the tool, then the 8 held-out benchmark tasks. */
export const ALL_TASKS: EvalTask[] = [...TASKS, ...HELDOUT_TASKS];

export { HELDOUT_TASKS, TASKS, type EvalTask };
