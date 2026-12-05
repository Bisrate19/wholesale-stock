
import { compare } from "bcryptjs";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { createSession } from "@/lib/session";

const PIN_MAX_ATTEMPTS = 5;
const PIN_WINDOW_MINUTES = 15;

function isValidPin(pin: string) {
  return /^\d{6}$/.test(pin);
}

// Generate a stable PostgreSQL advisory-lock key for each worker.
function getWorkerLockKey(workerId: string) {
  const hash = createHash("sha256")
    .update(`seasonal-worker-login:${workerId}`)
    .digest();

  return hash.readBigInt64BE(0);
}

// Permanent account authentication: OWNER, ADMIN, and ENCODER.
export async function authenticateUser(
  username: string,
  password: string,
) {
  const user = await db.user.findUnique({
    where: { username },
    select: {
      id: true,
      name: true,
      username: true,
      passwordHash: true,
      role: true,
      active: true,
    },
  });

  if (!user || !user.active || user.role === "SEASONAL_WORKER") {
    return null;
  }

  const passwordMatches = await compare(password, user.passwordHash);

  if (!passwordMatches) {
    return null;
  }

  await createSession(user.id);

  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    seasonalWorkerId: null,
    seasonalAssignmentId: null,
  };
}

// Seasonal authentication: registered worker ID and individual PIN.
export async function authenticateSeasonalWorker(
  workerId: string,
  pin: string,
) {
  if (!workerId || !isValidPin(pin)) {
    return null;
  }

  const worker = await db.seasonalWorker.findUnique({
    where: { id: workerId },
    select: {
      id: true,
      name: true,
      pinHash: true,
      active: true,
    },
  });

  if (!worker || !worker.active) {
    return null;
  }

  const windowStart = new Date(
    Date.now() - PIN_WINDOW_MINUTES * 60 * 1000,
  );

  const pinMatches = await db.$transaction(async (tx) => {
    const lockKey = getWorkerLockKey(worker.id);

    // Serialize login attempts for this worker.
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(${lockKey})
    `;

    // Remove expired failures while holding the worker lock.
    await tx.seasonalWorkerLoginAttempt.deleteMany({
      where: {
        workerId: worker.id,
        attemptedAt: {
          lt: windowStart,
        },
      },
    });

    const failedAttempts =
      await tx.seasonalWorkerLoginAttempt.count({
        where: {
          workerId: worker.id,
          attemptedAt: {
            gte: windowStart,
          },
        },
      });

    if (failedAttempts >= PIN_MAX_ATTEMPTS) {
      return null;
    }

    const matches = await compare(pin, worker.pinHash);

    if (!matches) {
      await tx.seasonalWorkerLoginAttempt.create({
        data: {
          workerId: worker.id,
        },
      });

      return false;
    }

    await tx.seasonalWorkerLoginAttempt.deleteMany({
      where: {
        workerId: worker.id,
      },
    });

    return true;
  });

  if (pinMatches !== true) {
    return null;
  }

  // Only an actively assigned worker may access the shared account.
  const assignment = await db.seasonalWorkerAssignment.findFirst({
    where: {
      workerId: worker.id,
      endedAt: null,
      worker: {
        active: true,
      },
      accountUser: {
        active: true,
        role: "SEASONAL_WORKER",
      },
    },
    include: {
      accountUser: {
        select: {
          id: true,
          username: true,
          role: true,
          active: true,
        },
      },
    },
  });

  if (!assignment) {
    return null;
  }

  // Create the session with the individual worker identity.
  await createSession(assignment.accountUser.id, {
    workerId: worker.id,
    assignmentId: assignment.id,
  });

  return {
    id: assignment.accountUser.id,
    name: worker.name,
    username: assignment.accountUser.username,
    role: assignment.accountUser.role,
    seasonalWorkerId: worker.id,
    seasonalAssignmentId: assignment.id,
  };
}
