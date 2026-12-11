// Tasklet's web server: a JSON API and one page. Data lives in memory (it's a sample).
import express from "express";
import { addProject, addTask, archiveProject, assignTask, completeTask, sampleData } from "./store.mjs";

const data = sampleData();
const app = express();
app.use(express.json());

app.get("/api/projects", (req, res) => res.json(data.projects));
app.post("/api/projects", (req, res) => res.json(addProject(data, req.body)));
app.get("/api/tasks", (req, res) => res.json(data.tasks));
app.post("/api/tasks", (req, res) => res.json(addTask(data, req.body)));
app.post("/api/tasks/:id/complete", (req, res) => res.json(completeTask(data, req.params.id)));
app.post("/api/tasks/:id/assign", (req, res) => res.json(assignTask(data, req.params.id, req.body.assignee)));
app.post("/api/projects/:id/archive", (req, res) => res.json(archiveProject(data, req.params.id)));
app.use(express.static("public"));
app.use((err, req, res, next) => res.status(400).json({ error: err.message }));

const port = Number(process.env.PORT) || 3045;
app.listen(port, () => console.log(`Tasklet on http://localhost:${port}`));
