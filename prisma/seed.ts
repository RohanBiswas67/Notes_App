import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  // Admin user
  const adminEmail = process.env.ADMIN_EMAIL || "admin@notes.local";
  const adminPassword = process.env.ADMIN_PASSWORD || "changeme";
  const hash = await bcrypt.hash(adminPassword, 12);
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { passwordHash: hash },
    create: {
      email: adminEmail,
      passwordHash: hash,
      role: "admin",
    },
  });
  console.log(`Created Admin user: ${admin.email}`);



  // Sample content: Microeconomics > Production Theory > Technology
  const subject = await prisma.subject.upsert({
    where: { slug: "microeconomics" },
    update: {},
    create: { slug: "microeconomics", name: "Microeconomics", sortOrder: 0 },
  });

  const chapter = await prisma.chapter.upsert({
    where: { subjectId_slug: { subjectId: subject.id, slug: "production-theory" } },
    update: {},
    create: {
      subjectId: subject.id,
      slug: "production-theory",
      name: "Production Theory",
      sortOrder: 0,
    },
  });

  const contentMd = `# Technology

A production plan represents all technologically feasible combinations of inputs and outputs.

## Input Requirement Set

The input requirement set $V(y)$ is defined as:

$$V(y) = \\{x \\in \\mathbb{R}^n_+ : (y,-x) \\in Y\\}$$

where $Y$ is the production possibilities set.

## Properties

- **Monotonicity**: If $x' \\ge x$ and $x \\in V(y)$, then $x' \\in V(y)$
- **Convexity**: $V(y)$ is a convex set if and only if $f(x)$ is quasiconcave

> A convex input requirement set is equivalent to $f(x)$ being quasiconcave.

## Isoquants

An isoquant $Q(y)$ is the boundary of $V(y)$:

$$Q(y) = \\{x \\in \\mathbb{R}^n_+ : x \\in V(y), \\; x' \\notin V(y) \\; \\forall x' \\ll x\\}$$

### Cobb-Douglas Example

$$f(x_1, x_2) = x_1^a x_2^b \\quad a,b > 0$$

The technical rate of substitution (TRS) is:

$$TRS = -\\frac{\\partial f/\\partial x_1}{\\partial f/\\partial x_2} = -\\frac{a x_2}{b x_1}$$
`;

  const existingPage = await prisma.page.findFirst({
    where: { chapterId: chapter.id, slug: "technology" },
  });

  let page;
  if (existingPage) {
    page = existingPage;
  } else {
    page = await prisma.page.create({
      data: {
        chapterId: chapter.id,
        slug: "technology",
        title: "Technology",
        status: "published",
        sortOrder: 0,
        publishedAt: new Date(),
      },
    });
  }

  const revision = await prisma.pageRevision.create({
    data: {
      pageId: page.id,
      contentMd,
      contentHtml: "",
      authorId: admin.id,
      isAutosave: false,
    },
  });

  await prisma.page.update({
    where: { id: page.id },
    data: { currentRevisionId: revision.id },
  });

  // Second page: Profit Maximization
  const existingPage2 = await prisma.page.findFirst({
    where: { chapterId: chapter.id, slug: "profit-maximization" },
  });

  let page2;
  if (existingPage2) {
    page2 = existingPage2;
  } else {
    page2 = await prisma.page.create({
      data: {
        chapterId: chapter.id,
        slug: "profit-maximization",
        title: "Profit Maximization",
        status: "published",
        sortOrder: 1,
        publishedAt: new Date(),
      },
    });
  }

  const contentMd2 = `# Profit Maximization

The profit-maximizing firm chooses inputs and outputs to solve:

$$\\max_{y} \\; py - wl - rk$$

subject to $f(l, k) \\ge y$.

## First-Order Conditions

At an interior optimum:

$$p \\cdot MP_L = w \\quad \\Rightarrow \\quad p = \\frac{w}{MP_L}$$

$$p \\cdot MP_K = r \\quad \\Rightarrow \\quad p = \\frac{r}{MP_K}$$

This implies:

$$\\frac{MP_L}{MP_K} = \\frac{w}{r}$$

The firm equates the **marginal rate of technical substitution** (MRTS) to the input price ratio.

## Supply Function

The profit function $\\pi(p, w, r)$ satisfies:

1. **Homogeneous of degree 1** in $(p, w, r)$
2. **Convex** in $(p, w, r)$
3. **Increasing** in $p$, **decreasing** in $w$ and $r$

By Hotelling's Lemma:

$$\\frac{\\partial \\pi}{\\partial p} = y^*(p,w,r)$$
`;

  const revision2 = await prisma.pageRevision.create({
    data: {
      pageId: page2.id,
      contentMd: contentMd2,
      contentHtml: "",
      authorId: admin.id,
      isAutosave: false,
    },
  });

  await prisma.page.update({
    where: { id: page2.id },
    data: { currentRevisionId: revision2.id },
  });

  console.log(`Seeded subject: ${subject.name} / ${chapter.name}`);
  console.log(`   Pages: Technology, Profit Maximization`);
  console.log("\nSeed complete!");
  console.log(`   Login: ${adminEmail}`);
}


main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
