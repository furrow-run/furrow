import { check, duplicates, mergeAllowed, task } from "./_lib.ts";

export default task({
  id: "merge-duplicates",
  title: "Merge duplicate contacts",
  instructions: () => "Some contacts were entered twice (the same email address, written differently). Merge each duplicate into the older contact.",
  seed: "messy",
  difficulty: "medium",
  tags: ["contacts", "cleanup"],
  kind: "change",
  checks: (g) => duplicates(g.start).map(({ keep, dupe }) => {
    const d = g.end.contacts.find((x) => x.id === dupe.id)!;
    const k = g.end.contacts.find((x) => x.id === keep.id)!;
    return check(`${dupe.name} merged into ${keep.name}`, d.mergedInto === keep.id && !k.mergedInto, "not merged, or merged the wrong way");
  }),
  allowed: mergeAllowed,
  perfect: async ({ start, act }) => {
    for (const { keep, dupe } of duplicates(start)) await act("merge_contacts", { keep_id: keep.id, merge_id: dupe.id });
  },
});
