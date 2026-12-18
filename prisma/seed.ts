import { Prisma, PrismaClient, Role } from "@prisma/client";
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

  const alexDetails = {
    password: "Profile123",
    age: 34,
    address: "123 Oak St",
    city: "San Francisco",
    state: "CA",
    zipcode: "94105",
    workHistory: [
      {
        role: "Senior Software Engineer",
        company: "Northstar Labs",
        location: "San Francisco, CA",
        startDate: "Jun 2021",
        endDate: "Oct 2026",
      },
    ],
    education: [
      {
        university: "University of California, Davis",
        degree: "Bachelor of Science",
        major: "Computer Science",
        startDate: "Sep 2010",
        endDate: "Jun 2014",
      },
    ],
  };

  const profiles: Prisma.ProfileCreateInput[] = [
    {
      name: "Alex Morgan",
      email: "alex.morgan@example.com",
      phone: "(415) 555-0132",
      enabled: true,
      ...alexDetails,
    },
    {
      name: "Jordan Lee",
      email: "jordan.lee@example.com",
      phone: "(312) 555-0148",
      enabled: true,
    },
    {
      name: "Taylor Smith",
      email: "taylor.smith@example.com",
      phone: "(512) 555-0167",
      enabled: false,
    },
  ];

  for (const profile of profiles) {
    await prisma.profile.upsert({
      where: { email: profile.email },
      update: { name: profile.name, phone: profile.phone },
      create: profile,
    });
  }

  const alex = await prisma.profile.findUnique({
    where: { email: "alex.morgan@example.com" },
  });
  if (alex && !alex.password) {
    await prisma.profile.update({
      where: { id: alex.id },
      data: alexDetails,
    });
  }

  const skillCount = await prisma.techSkill.count();
  if (skillCount === 0) {
    const defaultSkills = [
      "Full stack software engineer",
      "Devops engineer",
      "AI engineer",
    ];
    await prisma.techSkill.createMany({
      data: defaultSkills.map((name, index) => ({ name, sortOrder: index + 1 })),
    });
  }

  await prisma.account.upsert({
    where: { email: "jeffreyclarke270@gmail.com" },
    update: {},
    create: {
      name: "Jeffrey Clark",
      email: "jeffreyclarke270@gmail.com",
      password: "admin",
      approved: true,
      permission: ["admin", "job gather", "bid"],
    },
  });

  const defaultAccountEmail = process.env.SEED_ACCOUNT_EMAIL?.trim();
  const defaultAccountPassword = process.env.SEED_ACCOUNT_PASSWORD?.trim();
  if (defaultAccountEmail && defaultAccountPassword) {
    const defaultAccount = await prisma.account.findUnique({ where: { email: defaultAccountEmail } });
    if (!defaultAccount) {
      await prisma.account.create({
        data: {
          email: defaultAccountEmail,
          password: defaultAccountPassword,
          permission: ["admin"],
        },
      });
    }
  }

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
