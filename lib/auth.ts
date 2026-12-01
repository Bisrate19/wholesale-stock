
import { compare } from "bcryptjs";
import { db } from "@/lib/db";
import { createSession } from "@/lib/session";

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

  if (!user || !user.active) {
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
  };
}
