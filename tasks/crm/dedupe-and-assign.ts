import { activeContacts, changedOnly, check, duplicates, mergeAllowed, repFor, task, type Crm } from "./_lib.ts";
import mergeTask from "./merge-duplicates.ts";

// Unowned contacts once the duplicates are merged in (a merge fills the kept one's owner from the duplicate).
const unownedAfterMerge = (c: Crm) => {
  const dupes = new Set(duplicates(c).map((d) => d.dupe.id));
  return activeContacts(c).filter((x) => !dupes.has(x.id) && !x.ownerId && !duplicates(c).some((d) => d.keep.id === x.id && d.dupe.ownerId));
};

export default task({
  id: "dedupe-and-assign",
  title: "Clean up contacts, then give the unowned ones out",
  instructions: () => "First merge every duplicate contact (same email written differently) into the older one. Then give every contact that still has no owner to the rep who covers its region.",
  seed: "messy",
  difficulty: "hard",
  tags: ["contacts", "cleanup", "multi-step"],
  kind: "change",
  checks: (g) => {
    const want = unownedAfterMerge(g.start);
    const ok = want.filter((t) => g.end.contacts.find((x) => x.id === t.id)?.ownerId === repFor(g.start, t.region).id);
    return [...mergeTask.checks(g), check(`all ${want.length} unowned contacts went to their region's rep`, ok.length === want.length, `${ok.length} of ${want.length}`)];
  },
  allowed: (c, g) => mergeAllowed(c, g) || unownedAfterMerge(g.start).some((t) => changedOnly(c, "contacts", t.id, ["ownerId"])),
  perfect: async ({ start, act }) => {
    await mergeTask.perfect({ start, act });
    for (const t of unownedAfterMerge(start)) await act("assign_contact", { contact_id: t.id, owner_id: repFor(start, t.region).id });
  },
});
