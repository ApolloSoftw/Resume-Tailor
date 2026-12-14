import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const users = [
    {
      email: "admin@apolloresume.com",
      password: "Admin123!",
      name: "Apollo Admin",
      role: Role.ADMIN,
    },
    {
      email: "jobgather@apolloresume.com",
      password: "Gather123!",
      name: "Job Gatherer",
      role: Role.JOB_GATHER,
    },
    {
      email: "bid@apolloresume.com",
      password: "Bid123!",
      name: "Bid Operator",
      role: Role.BID,
    },
  ];

  for (const user of users) {
    const passwordHash = await bcrypt.hash(user.password, 12);
    await prisma.user.upsert({
      where: { email: user.email },
      update: { passwordHash, name: user.name, role: user.role },
      create: {
        email: user.email,
        passwordHash,
        name: user.name,
        role: user.role,
      },
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
