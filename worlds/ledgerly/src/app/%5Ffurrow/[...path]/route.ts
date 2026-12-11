// The world contract (see sdk/src/world.ts): /_furrow/... control calls from Furrow's runner.
// The folder is named %5Ffurrow because Next treats folders starting with "_" as private.
import { worldHandler } from "@furrow/world";
import { LEDGERLY } from "@/world";
import { store } from "@/lib/store";
import { loginUrl, worldSecret } from "@/lib/config";

export const dynamic = "force-dynamic";

const handle = (req: Request, ctx: { params: Promise<{ path: string[] }> }) =>
  ctx.params.then(({ path }) => worldHandler(LEDGERLY, store, { secret: worldSecret(), loginUrl })(req, path));

export { handle as GET, handle as POST, handle as DELETE };
