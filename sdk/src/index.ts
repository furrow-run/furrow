// @furrow-run/sdk: plug your app into Furrow.
//   defineWorld({ name, title, description, seeds, actions })  → your world
//   @furrow-run/sdk/next     furrowRoutes(world)    Next.js app router
//   @furrow-run/sdk/express  furrowExpress(world)   Express middleware
export { ActionError, checkInput, worldHandler, makeData, runAction, rng, makeTicket, copyToken } from "./world.ts";
export type { ActionDef, WorldDef, Schema, CopyStore, CopyRow, Setup } from "./world.ts";
export { memoryStore, fileStore, postgresStore } from "./stores.ts";
export type { RunQuery } from "./stores.ts";
export { worldClient } from "./client.ts";
import type { WorldDef } from "./world.ts";

// Just a typed identity, so editors help with the shape.
export const defineWorld = <D>(def: WorldDef<D>): WorldDef<D> => def;
