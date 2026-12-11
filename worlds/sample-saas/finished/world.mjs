// Tasklet as a Furrow practice world: what a coding agent writes after `npx furrow init`, replacing the starter.
// It uses Tasklet's own rules (store.mjs), so practice behaves exactly like the product.
import { ActionError, defineWorld, rng } from "@furrow-run/sdk";
import { addProject, addTask, archiveProject, assignTask, completeTask, emptyData } from "../store.mjs";

const PEOPLE = ["maya@tasklet.example", "sam@tasklet.example", "dev@tasklet.example", "lee@tasklet.example"];
const PROJECTS = ["Website relaunch", "Office move", "Q3 planning", "Hiring: designer"];
const TITLES = ["Write copy", "Book a call", "Draft the plan", "Order supplies", "Review budget", "Send invites", "Fix the form", "Update the wiki"];

function seed(n) {
  const r = rng(n);
  const d = emptyData();
  for (const name of PROJECTS) addProject(d, { name, owner: r.pick(PEOPLE) });
  for (let i = 0; i < 12; i++) {
    const p = d.projects[i % d.projects.length];
    addTask(d, { projectId: p.id, title: `${r.pick(TITLES)} (${p.name})`, assignee: i % 4 === 1 ? "" : r.pick(PEOPLE), due: `2026-07-${String(1 + (i * 2) % 28).padStart(2, "0")}` });
  }
  // The last project's tasks are all done, so it can be archived.
  for (const t of d.tasks.filter((t) => t.projectId === "p4")) completeTask(d, t.id);
  return d;
}

// Tasklet's own errors become normal "that didn't work" answers for the agent.
const safe = (fn) => (d, i) => {
  try {
    return fn(d, i);
  } catch (e) {
    throw new ActionError(e.message);
  }
};

export const world = defineWorld({
  name: "tasklet",
  title: "Tasklet",
  description: "Projects and to-dos for small teams.",
  seeds: { default: { description: "A small team with 4 projects and 12 tasks", make: seed } },
  actions: [
    { name: "list_projects", description: "List projects.", readOnly: true, input: { type: "object", properties: {} }, run: (d) => d.projects },
    {
      name: "list_tasks",
      description: "List tasks. Filter by project, by assignee, or open/done.",
      readOnly: true,
      input: { type: "object", properties: { project_id: { type: "string" }, assignee: { type: "string" }, done: { type: "boolean" } } },
      run: (d, i) => d.tasks.filter((t) => (!i.project_id || t.projectId === i.project_id) && (i.assignee === undefined || t.assignee === i.assignee) && (i.done === undefined || t.done === i.done)),
    },
    {
      name: "add_task",
      description: "Add a task to a project.",
      input: { type: "object", properties: { project_id: { type: "string" }, title: { type: "string", minLength: 1 }, assignee: { type: "string" }, due: { type: "string" } }, required: ["project_id", "title"] },
      run: safe((d, i) => addTask(d, { projectId: i.project_id, title: i.title, assignee: i.assignee ?? "", due: i.due ?? null })),
    },
    { name: "complete_task", description: "Mark a task done.", input: { type: "object", properties: { task_id: { type: "string" } }, required: ["task_id"] }, run: safe((d, i) => completeTask(d, i.task_id)) },
    {
      name: "assign_task",
      description: "Give a task to someone (their email).",
      input: { type: "object", properties: { task_id: { type: "string" }, assignee: { type: "string" } }, required: ["task_id", "assignee"] },
      run: safe((d, i) => assignTask(d, i.task_id, i.assignee)),
    },
    { name: "archive_project", description: "Archive a project whose tasks are all done.", input: { type: "object", properties: { project_id: { type: "string" } }, required: ["project_id"] }, run: safe((d, i) => archiveProject(d, i.project_id)) },
  ],
});
