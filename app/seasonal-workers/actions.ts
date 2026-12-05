"use server";

import {
  getAssignablePermissions,
  permissionCodeMap,
  type Permission,
} from "@/lib/permissions";

import { randomBytes } from "node:crypto";
import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/require-auth";

async function requireOwner() {
  const user = await requirePermission("seasonal-workers:manage");

  if (user.role !== "OWNER") {
    redirect("/");
  }

  return user;
}

function isValidPin(pin: string) {
  return /^\d{6}$/.test(pin);
}

function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

/**
 * Creates the one shared seasonal-worker account.
 * Its random password is never shown or given to workers.
 */
export async function createSeasonalWorkerAccountAction() {
  const actor = await requireOwner();

  const existingAccount = await db.user.findFirst({
    where: {
      role: "SEASONAL_WORKER",
    },
    select: {
      id: true,
    },
  });

  if (existingAccount) {
    redirect("/seasonal-workers?error=account_exists");
  }

  const unusablePassword = randomBytes(48).toString("hex");
  const passwordHash = await hash(unusablePassword, 12);

  try {
    await db.$transaction(async (tx) => {
      const account = await tx.user.create({
        data: {
          name: "Seasonal Worker Account",
          username: "seasonal-worker",
          passwordHash,
          role: "SEASONAL_WORKER",
          isTemporary: true,
          active: true,
        },
      });

      await tx.activityLog.create({
        data: {
          userId: actor.id,
          action: "SEASONAL_ACCOUNT_CREATED",
          entityType: "USER",
          entityId: account.id,
          details: {
            username: account.username,
            role: account.role,
            isTemporary: true,
            passwordProvidedToAnyone: false,
          },
        },
      });
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      redirect("/seasonal-workers?error=account_exists");
    }

    throw error;
  }

  revalidatePath("/seasonal-workers");
  redirect("/seasonal-workers?success=account_created");
}

/**
 * Registers an individual seasonal worker.
 * Registration does not assign the shared account.
 */
export async function registerSeasonalWorkerAction(
  formData: FormData,
) {
  const actor = await requireOwner();

  const name = String(formData.get("name") ?? "").trim();
  const pin = String(formData.get("pin") ?? "");

  if (!name || name.length > 100) {
    redirect("/seasonal-workers?error=name");
  }

  if (!isValidPin(pin)) {
    redirect("/seasonal-workers?error=pin");
  }

  const pinHash = await hash(pin, 12);

  await db.$transaction(async (tx) => {
    const worker = await tx.seasonalWorker.create({
      data: {
        name,
        pinHash,
        active: true,
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actor.id,
        action: "SEASONAL_WORKER_REGISTERED",
        entityType: "SEASONAL_WORKER",
        entityId: worker.id,
        details: {
          workerName: worker.name,
          active: true,
        },
      },
    });
  });

  revalidatePath("/seasonal-workers");
  redirect("/seasonal-workers?success=registered");
}

/**
 * Assigns the single shared account to one registered worker.
 * An account or worker with an active assignment cannot be assigned again.
 */
export async function assignSeasonalWorkerAction(
  formData: FormData,
) {
  const actor = await requireOwner();

  const workerId = String(formData.get("workerId") ?? "");

  if (!workerId) {
    redirect("/seasonal-workers?error=notfound");
  }

  const account = await db.user.findFirst({
    where: {
      role: "SEASONAL_WORKER",
    },
    select: {
      id: true,
      active: true,
    },
  });

  if (!account) {
    redirect("/seasonal-workers?error=no_account");
  }

  if (!account.active) {
    redirect("/seasonal-workers?error=account_inactive");
  }

  const worker = await db.seasonalWorker.findUnique({
    where: {
      id: workerId,
    },
    select: {
      id: true,
      name: true,
      active: true,
    },
  });

  if (!worker || !worker.active) {
    redirect("/seasonal-workers?error=worker_inactive");
  }

  const existingAssignment =
    await db.seasonalWorkerAssignment.findFirst({
      where: {
        endedAt: null,
        OR: [
          { accountUserId: account.id },
          { workerId: worker.id },
        ],
      },
      select: {
        id: true,
      },
    });

  if (existingAssignment) {
    redirect("/seasonal-workers?error=assignment_conflict");
  }

  let assignmentConflict = false;

  try {
    await db.$transaction(async (tx) => {
      // Recheck account and worker status inside the transaction.
      const [currentAccount, currentWorker] = await Promise.all([
        tx.user.findUnique({
          where: { id: account.id },
          select: {
            active: true,
            role: true,
          },
        }),
        tx.seasonalWorker.findUnique({
          where: { id: worker.id },
          select: {
            active: true,
          },
        }),
      ]);

      if (
        !currentAccount ||
        !currentAccount.active ||
        currentAccount.role !== "SEASONAL_WORKER"
      ) {
        throw new Error("SEASONAL_ACCOUNT_UNAVAILABLE");
      }

      if (!currentWorker || !currentWorker.active) {
        throw new Error("SEASONAL_WORKER_UNAVAILABLE");
      }

      const assignment = await tx.seasonalWorkerAssignment.create({
        data: {
          accountUserId: account.id,
          workerId: worker.id,
          assignedById: actor.id,
        },
      });

      await tx.activityLog.create({
        data: {
          userId: actor.id,
          action: "SEASONAL_WORKER_ASSIGNED",
          entityType: "SEASONAL_WORKER_ASSIGNMENT",
          entityId: assignment.id,
          seasonalWorkerId: worker.id,
          seasonalAssignmentId: assignment.id,
          details: {
            workerName: worker.name,
            accountUserId: account.id,
            assignedBy: actor.name,
          },
        },
      });
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      assignmentConflict = true;
    } else {
      throw error;
    }
  }

  if (assignmentConflict) {
    redirect("/seasonal-workers?error=assignment_conflict");
  }

  revalidatePath("/seasonal-workers");
  redirect("/seasonal-workers?success=assigned");
}

/**
 * Ends the current assignment.
 * The assignment record is preserved as history.
 * Sessions belonging to that assignment are invalidated.
 */
export async function endSeasonalWorkerAssignmentAction(
  formData: FormData,
) {
  const actor = await requireOwner();

  const assignmentId = String(
    formData.get("assignmentId") ?? "",
  );

  if (!assignmentId) {
    redirect("/seasonal-workers?error=assignment_notfound");
  }

  const assignment =
    await db.seasonalWorkerAssignment.findFirst({
      where: {
        id: assignmentId,
        endedAt: null,
        accountUser: {
          role: "SEASONAL_WORKER",
        },
      },
      include: {
        worker: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

  if (!assignment) {
    redirect("/seasonal-workers?error=assignment_notfound");
  }

  const endedAt = new Date();

  const result = await db.$transaction(async (tx) => {
    const updated = await tx.seasonalWorkerAssignment.updateMany({
      where: {
        id: assignment.id,
        endedAt: null,
      },
      data: {
        endedAt,
      },
    });

    if (updated.count !== 1) {
      return false;
    }

    await tx.session.deleteMany({
      where: {
        seasonalAssignmentId: assignment.id,
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actor.id,
        action: "SEASONAL_WORKER_ASSIGNMENT_ENDED",
        entityType: "SEASONAL_WORKER_ASSIGNMENT",
        entityId: assignment.id,
        seasonalWorkerId: assignment.worker.id,
        seasonalAssignmentId: assignment.id,
        details: {
          workerName: assignment.worker.name,
          endedBy: actor.name,
          sessionsInvalidated: true,
        },
      },
    });

    return true;
  });

  if (!result) {
    redirect("/seasonal-workers?error=assignment_notfound");
  }

  revalidatePath("/seasonal-workers");
  redirect("/seasonal-workers?success=assignment_ended");
}

/**
 * Activates or deactivates a registered worker.
 * Deactivation ends any active assignment and invalidates sessions.
 */
export async function toggleSeasonalWorkerActiveAction(
  formData: FormData,
) {
  const actor = await requireOwner();

  const workerId = String(formData.get("workerId") ?? "");

  if (!workerId) {
    redirect("/seasonal-workers?error=notfound");
  }

  const target = await db.seasonalWorker.findUnique({
    where: {
      id: workerId,
    },
    select: {
      id: true,
      name: true,
      active: true,
    },
  });

  if (!target) {
    redirect("/seasonal-workers?error=notfound");
  }

  const newActiveStatus = !target.active;

  await db.$transaction(async (tx) => {
    await tx.seasonalWorker.update({
      where: {
        id: target.id,
      },
      data: {
        active: newActiveStatus,
      },
    });

    if (!newActiveStatus) {
      const endedAssignments =
        await tx.seasonalWorkerAssignment.findMany({
          where: {
            workerId: target.id,
            endedAt: null,
          },
          select: {
            id: true,
          },
        });

      await tx.seasonalWorkerAssignment.updateMany({
        where: {
          workerId: target.id,
          endedAt: null,
        },
        data: {
          endedAt: new Date(),
        },
      });

      await tx.session.deleteMany({
        where: {
          seasonalWorkerId: target.id,
        },
      });

      // Keep the ending of each assignment visible in the audit trail.
      for (const assignment of endedAssignments) {
        await tx.activityLog.create({
          data: {
            userId: actor.id,
            action: "SEASONAL_WORKER_ASSIGNMENT_ENDED",
            entityType: "SEASONAL_WORKER_ASSIGNMENT",
            entityId: assignment.id,
            seasonalWorkerId: target.id,
            seasonalAssignmentId: assignment.id,
            details: {
              workerName: target.name,
              endedBy: actor.name,
              reason: "WORKER_DEACTIVATED",
              sessionsInvalidated: true,
            },
          },
        });
      }
    }

    await tx.activityLog.create({
      data: {
        userId: actor.id,
        action: newActiveStatus
          ? "SEASONAL_WORKER_ACTIVATED"
          : "SEASONAL_WORKER_DEACTIVATED",
        entityType: "SEASONAL_WORKER",
        entityId: target.id,
        details: {
          workerName: target.name,
          active: newActiveStatus,
          activeAssignmentEnded: !newActiveStatus,
          sessionsInvalidated: !newActiveStatus,
        },
      },
    });
  });

  revalidatePath("/seasonal-workers");

  redirect(
    `/seasonal-workers?success=${
      newActiveStatus ? "activated" : "deactivated"
    }`,
  );
}

/**
 * Resets an individual worker's PIN.
 * Existing sessions for that worker are invalidated.
 */
export async function resetSeasonalWorkerPinAction(
  formData: FormData,
) {
  const actor = await requireOwner();

  const workerId = String(formData.get("workerId") ?? "");
  const pin = String(formData.get("pin") ?? "");

  if (!workerId) {
    redirect("/seasonal-workers?error=notfound");
  }

  if (!isValidPin(pin)) {
    redirect("/seasonal-workers?error=pin");
  }

  const target = await db.seasonalWorker.findUnique({
    where: {
      id: workerId,
    },
    select: {
      id: true,
      name: true,
    },
  });

  if (!target) {
    redirect("/seasonal-workers?error=notfound");
  }

  const pinHash = await hash(pin, 12);

  await db.$transaction(async (tx) => {
    await tx.seasonalWorker.update({
      where: {
        id: target.id,
      },
      data: {
        pinHash,
      },
    });

    await tx.session.deleteMany({
      where: {
        seasonalWorkerId: target.id,
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actor.id,
        action: "SEASONAL_WORKER_PIN_RESET",
        entityType: "SEASONAL_WORKER",
        entityId: target.id,
        details: {
          workerName: target.name,
          sessionsInvalidated: true,
        },
      },
    });
  });

  revalidatePath("/seasonal-workers");
  redirect("/seasonal-workers?success=pinreset");
}

/**
 * Saves the permissions assigned to the one shared seasonal account.
 * Only the OWNER can perform this action.
 *
 * Protected permissions are never accepted, even if submitted manually.
 */
export async function saveSeasonalWorkerPermissionsAction(
  formData: FormData,
) {
  const actor = await requirePermission("permissions:manage");

  if (actor.role !== "OWNER") {
    redirect("/");
  }

  const allowedPermissions = getAssignablePermissions();
  const allowedSet = new Set<string>(allowedPermissions);

  const submittedValues = formData
    .getAll("permissions")
    .map((value) => String(value));

  // Reject invalid or protected permission values.
  if (submittedValues.some((value) => !allowedSet.has(value))) {
    redirect("/seasonal-workers?error=invalid_permissions");
  }

  const selectedPermissions = [
    ...new Set(submittedValues),
  ] as Permission[];

  const account = await db.user.findFirst({
    where: {
      role: "SEASONAL_WORKER",
    },
    select: {
      id: true,
      username: true,
    },
  });

  if (!account) {
    redirect("/seasonal-workers?error=no_account");
  }

  await db.$transaction(async (tx) => {
    const existingGrants = await tx.userPermission.findMany({
      where: {
        userId: account.id,
      },
      select: {
        permission: true,
      },
    });

    const existingPermissions = existingGrants.map(
      (grant) => grant.permission,
    );

    const selectedCodes = selectedPermissions.map(
      (permission) => permissionCodeMap[permission],
    );

    const addedPermissions = selectedPermissions.filter(
      (permission) =>
        !existingPermissions.includes(permissionCodeMap[permission]),
    );

    const removedPermissions = existingPermissions.filter(
      (code) => !selectedCodes.includes(code),
    );

    if (removedPermissions.length > 0) {
      await tx.userPermission.deleteMany({
        where: {
          userId: account.id,
          permission: {
            in: removedPermissions,
          },
        },
      });
    }

    if (addedPermissions.length > 0) {
      await tx.userPermission.createMany({
        data: addedPermissions.map((permission) => ({
          userId: account.id,
          permission: permissionCodeMap[permission],
          grantedById: actor.id,
        })),
        skipDuplicates: true,
      });
    }

    // Record the change only when something actually changed.
    if (
      addedPermissions.length > 0 ||
      removedPermissions.length > 0
    ) {
      await tx.activityLog.create({
        data: {
          userId: actor.id,
          action: "SEASONAL_WORKER_PERMISSIONS_UPDATED",
          entityType: "USER",
          entityId: account.id,
          details: {
            accountUsername: account.username,
            grantedPermissions: addedPermissions,
            revokedPermissions: removedPermissions,
            changedBy: actor.name,
          },
        },
      });
    }
  });

  revalidatePath("/seasonal-workers");
  redirect("/seasonal-workers?success=permissions_updated");
}
