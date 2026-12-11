import { contextBridge, ipcRenderer } from "electron";

// The screens reach the books only through these two calls.
contextBridge.exposeInMainWorld("books", {
  data: () => ipcRenderer.invoke("data"),
  act: (name: string, input: unknown) => ipcRenderer.invoke("act", name, input),
});
