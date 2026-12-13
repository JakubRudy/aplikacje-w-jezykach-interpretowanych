import { prisma } from '../config/prisma.js';

export const userRepository = {
  findByLogin(login) {
    return prisma.user.findUnique({
      where: { login },
      include: { role: { select: { name: true } } },
    });
  },

  upsertByLogin({ login, username, email, passwordHash, roleId }) {
    return prisma.user.upsert({
      where: { login },
      create: { login, username, email, passwordHash, roleId },
      update: { username, email, passwordHash, roleId },
    });
  },
};
