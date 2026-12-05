
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

const COOKIE_NAME = "wholesale_session";
const SESSION_DURATION_DAYS = 7;

type SeasonalSessionContext = {
  workerId: string;
  assignmentId: string;
};

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function clearSession(
  sessionId?: string,
  cookieStore?: Awaited<ReturnType<typeof cookies>>,
) {
  if (sessionId) {
    await db.session.deleteMany({
      where: { id: sessionId },
    });
  }

  const store = cookieStore ?? (await cookies());
  store.delete(COOKIE_NAME);
}

export async function createSession(
  userId: string,
  seasonalContext?: SeasonalSessionContext,
) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      active: true,
    },
  });

  if (!user || !user.active) {
    throw new Error("Cannot create a session for an inactive account.");
  }

  if (user.role === "SEASONAL_WORKER" && !seasonalContext) {
    throw new Error("A seasonal worker session requires an assignment.");
  }

  if (seasonalContext) {
    if (user.role !== "SEASONAL_WORKER") {
      throw new Error("Only the seasonal account can use worker assignments.");
    }

    const assignment = await db.seasonalWorkerAssignment.findFirst({
      where: {
        id: seasonalContext.assignmentId,
        accountUserId: userId,
        workerId: seasonalContext.workerId,
        endedAt: null,
        worker: {
          active: true,
        },
      },
      select: {
        id: true,
      },
    });

    if (!assignment) {
      throw new Error("The seasonal worker assignment is no longer active.");
    }
  }

  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);

  const expiresAt = new Date(
    Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000,
  );

  await db.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
      seasonalWorkerId: seasonalContext?.workerId,
      seasonalAssignmentId: seasonalContext?.assignmentId,
    },
  });

  const cookieStore = await cookies();

  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (!token) return null;

  const session = await db.session.findUnique({
    where: {
      tokenHash: hashToken(token),
    },
    include: {
      user: true,
      seasonalWorker: true,
      seasonalAssignment: true,
    },
  });

  if (!session) {
    cookieStore.delete(COOKIE_NAME);
    return null;
  }

  if (session.expiresAt <= new Date() || !session.user.active) {
    await clearSession(session.id, cookieStore);
    return null;
  }

  const isSeasonalAccount = session.user.role === "SEASONAL_WORKER";

  if (isSeasonalAccount) {
    const worker = session.seasonalWorker;
    const assignment = session.seasonalAssignment;

    const validSeasonalSession =
      worker !== null &&
      assignment !== null &&
      worker.active &&
      assignment.endedAt === null &&
      assignment.accountUserId === session.userId &&
      assignment.workerId === worker.id &&
      session.seasonalWorkerId === worker.id &&
      session.seasonalAssignmentId === assignment.id;

    if (!validSeasonalSession) {
      await clearSession(session.id, cookieStore);
      return null;
    }

    return {
      id: session.user.id,
      name: worker.name,
      username: session.user.username,
      role: session.user.role,
      seasonalWorkerId: worker.id,
      seasonalAssignmentId: assignment.id,
    };
  }

  // Permanent accounts must never use a seasonal assignment.
  if (session.seasonalWorkerId || session.seasonalAssignmentId) {
    await clearSession(session.id, cookieStore);
    return null;
  }

  return {
    id: session.user.id,
    name: session.user.name,
    username: session.user.username,
    role: session.user.role,
    seasonalWorkerId: null,
    seasonalAssignmentId: null,
  };
}

export async function destroySession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (token) {
    await db.session.deleteMany({
      where: {
        tokenHash: hashToken(token),
      },
    });
  }

  cookieStore.delete(COOKIE_NAME);
}
