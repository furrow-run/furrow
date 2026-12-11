// Tasklet's data and rules. The web routes in server.mjs call these; nothing else touches the data.
export function emptyData() {
  return { projects: [], tasks: [], counters: { project: 0, task: 0 } };
}

export function sampleData() {
  const d = emptyData();
  const web = addProject(d, { name: "Website relaunch", owner: "maya@tasklet.example" });
  const ops = addProject(d, { name: "Office move", owner: "sam@tasklet.example" });
  addTask(d, { projectId: web.id, title: "Write homepage copy", assignee: "maya@tasklet.example", due: "2026-07-03" });
  addTask(d, { projectId: web.id, title: "Pick a photographer", assignee: "", due: "2026-07-10" });
  addTask(d, { projectId: web.id, title: "Set up analytics", assignee: "dev@tasklet.example", due: "2026-06-20" });
  addTask(d, { projectId: ops.id, title: "Book movers", assignee: "sam@tasklet.example", due: "2026-06-25" });
  addTask(d, { projectId: ops.id, title: "Order desks", assignee: "", due: "2026-07-15" });
  completeTask(d, d.tasks[2].id);
  return d;
}

export function addProject(d, { name, owner = "" }) {
  if (!name?.trim()) throw new Error("A project needs a name.");
  const p = { id: `p${++d.counters.project}`, name: name.trim(), owner, archived: false };
  d.projects.push(p);
  return p;
}

export function addTask(d, { projectId, title, assignee = "", due = null }) {
  if (!d.projects.some((p) => p.id === projectId)) throw new Error(`No project ${projectId}.`);
  if (!title?.trim()) throw new Error("A task needs a title.");
  const t = { id: `t${++d.counters.task}`, projectId, title: title.trim(), assignee, due, done: false };
  d.tasks.push(t);
  return t;
}

export function completeTask(d, id) {
  const t = d.tasks.find((x) => x.id === id);
  if (!t) throw new Error(`No task ${id}.`);
  t.done = true;
  return t;
}

export function assignTask(d, id, assignee) {
  const t = d.tasks.find((x) => x.id === id);
  if (!t) throw new Error(`No task ${id}.`);
  t.assignee = assignee;
  return t;
}

export function archiveProject(d, id) {
  const p = d.projects.find((x) => x.id === id);
  if (!p) throw new Error(`No project ${id}.`);
  if (d.tasks.some((t) => t.projectId === id && !t.done)) throw new Error("Finish or move its open tasks first.");
  p.archived = true;
  return p;
}
