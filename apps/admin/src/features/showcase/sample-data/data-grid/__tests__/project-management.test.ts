import { describe, expect, it } from "vite-plus/test";

import { PROJECT_NAMES, projectManagementDataset } from "../scenarios/project-management";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("extra scenario E5, Project management", () => {
  it("passes every dataset check", () => {
    checkDataset(projectManagementDataset);
  });

  it("groups tasks by known projects, with progress that follows the status", () => {
    for (const task of projectManagementDataset.rows().toArray()) {
      expect(PROJECT_NAMES).toContain(task.project);
      expect(task.dueDate > task.startDate).toBe(true);
      if (task.status === "done") {
        expect(task.progress).toBe(100);
      }
      if (task.status === "todo") {
        expect(task.progress).toBe(0);
        expect(task.spent).toBe(0);
      }
    }
    expect(fingerprintOf(projectManagementDataset)).toMatchInlineSnapshot(`"2616814c"`);
  });
});
