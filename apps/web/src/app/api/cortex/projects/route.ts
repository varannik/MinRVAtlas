import type { NextRequest } from "next/server";

import { isPracticeKey, loadPractice } from "@/lib/atlas/practice.server";
import { isBrowserSameOrigin } from "@/lib/auth/session";
import {
  CortexRefusal,
  createProject,
  cortexEnv,
  currentSession,
  describeFailure,
  projectDynamo,
  projectsFor,
  syncProjectScope,
} from "@/lib/cortex/intake.server";
import { canCreateProjects, canShareAcrossOrganisation, canUploadAs } from "@/lib/cortex/uploads";
import { cortexScopeOf } from "@/lib/journey/steps";
import { JourneyConflict, importJourney, importableTasks } from "@/lib/journey/storage.server";

/**
 * GET: projects the signed-in user may give documents to, from the Cortex tenancy table.
 * POST { name, practice?, id? }: create a project in the user's organisation (organisation
 *   admins), from a new project's practice journey: its answers become the project's
 *   first journey, and its registry, methodology and edition are set in Cortex. `id`
 *   is the id an Atlas project already has; otherwise it is made from the name.
 *   Returns { project, dropped } (tasks whose practice documents must be given again).
 */

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

export async function GET() {
  const session = await currentSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });

  const env = cortexEnv();
  if (!env) {
    return Response.json(
      { configured: false, tenantStatus: "unknown", projects: [], canUpload: false, canRemove: false, canShare: false, canCreate: false },
      { headers: NO_STORE },
    );
  }
  try {
    const { tenantStatus, projects } = await projectsFor(session, env);
    return Response.json(
      {
        configured: true,
        tenantStatus,
        projects,
        canUpload: canUploadAs(session.role),
        canRemove: canUploadAs(session.role) && Boolean(env.removalArn),
        // Documents for every project in the organisation (admins).
        canShare: canUploadAs(session.role) && canShareAcrossOrganisation(session.role),
        canCreate: canCreateProjects(session.role) && Boolean(env.journeyTable),
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    const failure = describeFailure(error);
    console.error("cortex projects", (error as Error)?.name);
    return Response.json({ error: failure.message }, { status: failure.status, headers: NO_STORE });
  }
}

export async function POST(request: NextRequest) {
  if (!isBrowserSameOrigin(request)) {
    return Response.json({ error: "Cross-site request refused." }, { status: 403, headers: NO_STORE });
  }
  const session = await currentSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
  const env = cortexEnv();
  if (!env?.journeyTable) {
    return Response.json({ error: "Cortex projects are not set up on this deployment." }, { status: 503, headers: NO_STORE });
  }
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name : "";
  const practice = typeof body.practice === "string" && isPracticeKey(body.practice) ? body.practice : null;
  // An Atlas project keeps its id, so the map's links open it once it is in Cortex.
  const id = typeof body.id === "string" && body.id !== "new" ? body.id : undefined;

  try {
    // Read the practice first: a project is not created from a journey that is not there.
    const from = practice ? await loadPractice(session, practice) : null;
    if (practice && !from) throw new CortexRefusal("That practice journey is not there any more. Reload the page.", 404);

    let project = await createProject(session, env, { name, id });
    let dropped: string[] = [];
    if (from) {
      const kept = importableTasks(from.journey.tasks, session.tenantId, project.id);
      dropped = kept.dropped;
      const record = { current: from.journey.current, laps: from.journey.laps, tasks: kept.tasks };
      const dynamo = await projectDynamo(session, env, project.id);
      await importJourney(dynamo, env.journeyTable, {
        tenantId: session.tenantId,
        projectId: project.id,
        by: session.sub,
        record,
        from: `practice:${practice}`,
        now: new Date().toISOString(),
      });
      try {
        project = await syncProjectScope(session, env, project, cortexScopeOf(record.tasks));
      } catch (error) {
        // The project and its journey stand; its next answer in step 2 sets these again.
        console.error("cortex project scope", (error as Error)?.name);
      }
    }
    return Response.json({ project, dropped }, { status: 201, headers: NO_STORE });
  } catch (error) {
    if (error instanceof JourneyConflict) {
      return Response.json({ error: "That project already has a journey." }, { status: 409, headers: NO_STORE });
    }
    const failure = describeFailure(error);
    if (failure.status >= 500) console.error("cortex project create", (error as Error)?.name);
    return Response.json({ error: failure.message }, { status: failure.status, headers: NO_STORE });
  }
}
