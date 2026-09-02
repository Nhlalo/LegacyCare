import { describe, it, expect, afterEach, beforeEach } from "vitest";
import request from "supertest";
import app from "../../src/app";
import { prisma } from "../../src/lib/prisma";
import { testLogger } from "../../vitest.setup";
import jwt from "jsonwebtoken";

describe("Funeral Home Integration Tests", () => {
  let authToken: string;
  let funeralHomeId: string;
  let userId: string;
  let testUser: any;

  afterEach(async () => {
    await prisma.$transaction([
      prisma.payment.deleteMany(),
      prisma.case.deleteMany(),
      prisma.staff.deleteMany(),
      prisma.refreshToken.deleteMany(),
      prisma.user.deleteMany(),
      prisma.funeralHome.deleteMany(),
    ]);
    testLogger.debug("🧹 Database cleaned after test");
  });

  const createUserWithRole = async (role: string) => {
    const timestamp = Date.now();
    const user = await prisma.user.create({
      data: {
        email: `test-${role}-${timestamp}@test.com`,
        passwordHash: "$2b$12$hashedpassword1234567890",
        firstName: "Test",
        lastName: role,
        isEmailVerified: true,
        verificationToken: `verify-${role}-${timestamp}`,
        verificationSentAt: new Date(),
      },
    });

    const funeralHome = await prisma.funeralHome.create({
      data: {
        name: `Test Funeral Home ${role} ${timestamp}`,
        subdomain: `test-${role}-${timestamp}`,
        primaryColor: "#1a3a5c",
        secondaryColor: "#f8f9fa",
      },
    });

    await prisma.staff.create({
      data: {
        funeralHomeId: funeralHome.id,
        userId: user.id,
        role: role as any,
      },
    });

    const jwtSecret =
      process.env.JWT_ACCESS_SECRET || "your-super-secret-access-key-here";
    const token = jwt.sign({ userId: user.id }, jwtSecret, {
      expiresIn: "15m",
    });

    return { user, funeralHome, token };
  };

  const debugResponse = (response: any, testName: string) => {
    if (response.status >= 400) {
      console.log(`❌ ${testName} failed:`);
      console.log("Status:", response.status);
      console.log("Body:", JSON.stringify(response.body, null, 2));
    }
  };

  describe("POST /api/funeral-homes/register", () => {
    it("should register a new funeral home with owner", async () => {
      const response = await request(app)
        .post("/api/funeral-homes/register")
        .send({
          name: "New Funeral Home",
          email: "newowner@test.com",
          password: "password123",
          firstName: "John",
          lastName: "Doe",
        });

      debugResponse(response, "register funeral home");

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe("newowner@test.com");
      expect(response.body.data.user.firstName).toBe("John");
      expect(response.body.data.user.lastName).toBe("Doe");
      expect(response.body.data.funeralHome.name).toBe("New Funeral Home");
      expect(response.body.data.funeralHome.subdomain).toBe("new-funeral-home");

      const user = await prisma.user.findUnique({
        where: { email: "newowner@test.com" },
      });
      expect(user).toBeTruthy();
      expect(user?.isEmailVerified).toBe(false);

      const funeralHome = await prisma.funeralHome.findUnique({
        where: { subdomain: "new-funeral-home" },
      });
      expect(funeralHome).toBeTruthy();
      expect(funeralHome?.name).toBe("New Funeral Home");

      const staff = await prisma.staff.findFirst({
        where: { funeralHomeId: funeralHome?.id },
      });
      expect(staff).toBeTruthy();
      expect(staff?.role).toBe("OWNER");
    });

    it("should return 400 if email already exists", async () => {
      await prisma.user.create({
        data: {
          email: "existing@test.com",
          passwordHash: "$2b$12$hashedpassword1234567890",
          firstName: "Existing",
          lastName: "User",
          isEmailVerified: true,
          verificationToken: "token",
          verificationSentAt: new Date(),
        },
      });

      const response = await request(app)
        .post("/api/funeral-homes/register")
        .send({
          name: "Another Funeral Home",
          email: "existing@test.com",
          password: "password123",
          firstName: "John",
          lastName: "Doe",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe("User already exists. Please login.");
    });

    it("should return 400 if business name is already taken", async () => {
      await prisma.funeralHome.create({
        data: {
          name: "Taken Funeral Home",
          subdomain: "taken-funeral-home",
          primaryColor: "#1a3a5c",
          secondaryColor: "#f8f9fa",
        },
      });

      const response = await request(app)
        .post("/api/funeral-homes/register")
        .send({
          name: "Taken Funeral Home",
          email: "newuser@test.com",
          password: "password123",
          firstName: "John",
          lastName: "Doe",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe(
        "Business name already taken. Please choose a different name.",
      );
    });

    it("should return 400 if validation fails", async () => {
      const response = await request(app)
        .post("/api/funeral-homes/register")
        .send({
          name: "",
          email: "invalid-email",
          password: "123",
          firstName: "",
          lastName: "",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.details).toBeDefined();
    });
  });

  describe("GET /api/funeral-homes/", () => {
    beforeEach(async () => {
      const timestamp = Date.now();
      const user = await prisma.user.create({
        data: {
          email: `test-${timestamp}@test.com`,
          passwordHash: "$2b$12$hashedpassword1234567890",
          firstName: "Test",
          lastName: "User",
          isEmailVerified: true,
          verificationToken: `verify-${timestamp}`,
          verificationSentAt: new Date(),
        },
      });
      testUser = user;
      userId = user.id;

      const funeralHome = await prisma.funeralHome.create({
        data: {
          name: `Test Funeral Home ${timestamp}`,
          subdomain: `test-${timestamp}`,
          primaryColor: "#1a3a5c",
          secondaryColor: "#f8f9fa",
        },
      });
      funeralHomeId = funeralHome.id;

      await prisma.staff.create({
        data: {
          funeralHomeId: funeralHome.id,
          userId: user.id,
          role: "OWNER",
        },
      });

      const jwtSecret =
        process.env.JWT_ACCESS_SECRET || "your-super-secret-access-key-here";
      const token = jwt.sign({ userId: user.id }, jwtSecret, {
        expiresIn: "15m",
      });
      authToken = token;
    });

    it("should get funeral home details for authenticated user", async () => {
      const response = await request(app)
        .get("/api/funeral-homes/")
        .set("Authorization", `Bearer ${authToken}`);

      debugResponse(response, "get funeral home");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(funeralHomeId);
      expect(response.body.data.name).toBeDefined();
      expect(response.body.data.subdomain).toBeDefined();
    });

    it("should return 401 if not authenticated", async () => {
      const response = await request(app).get("/api/funeral-homes/");

      expect(response.status).toBe(401);
      expect(response.body.error).toBeDefined();
    });

    it("should allow STAFF role to access funeral home", async () => {
      const { token } = await createUserWithRole("STAFF");

      const response = await request(app)
        .get("/api/funeral-homes/")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("PUT /api/funeral-homes/branding", () => {
    beforeEach(async () => {
      const timestamp = Date.now();
      const user = await prisma.user.create({
        data: {
          email: `test-${timestamp}@test.com`,
          passwordHash: "$2b$12$hashedpassword1234567890",
          firstName: "Test",
          lastName: "User",
          isEmailVerified: true,
          verificationToken: `verify-${timestamp}`,
          verificationSentAt: new Date(),
        },
      });
      testUser = user;
      userId = user.id;

      const funeralHome = await prisma.funeralHome.create({
        data: {
          name: `Test Funeral Home ${timestamp}`,
          subdomain: `test-${timestamp}`,
          primaryColor: "#1a3a5c",
          secondaryColor: "#f8f9fa",
        },
      });
      funeralHomeId = funeralHome.id;

      await prisma.staff.create({
        data: {
          funeralHomeId: funeralHome.id,
          userId: user.id,
          role: "OWNER",
        },
      });

      const jwtSecret =
        process.env.JWT_ACCESS_SECRET || "your-super-secret-access-key-here";
      const token = jwt.sign({ userId: user.id }, jwtSecret, {
        expiresIn: "15m",
      });
      authToken = token;
    });

    it("should update branding for OWNER role", async () => {
      const response = await request(app)
        .put("/api/funeral-homes/branding")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          primaryColor: "#2d5016",
          secondaryColor: "#f5f5f5",
          logoUrl: "https://example.com/logo.png",
        });

      debugResponse(response, "update branding");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.primaryColor).toBe("#2d5016");
      expect(response.body.data.secondaryColor).toBe("#f5f5f5");
      expect(response.body.data.logoUrl).toBe("https://example.com/logo.png");

      const funeralHome = await prisma.funeralHome.findUnique({
        where: { id: funeralHomeId },
      });
      expect(funeralHome?.primaryColor).toBe("#2d5016");
      expect(funeralHome?.secondaryColor).toBe("#f5f5f5");
      expect(funeralHome?.logoUrl).toBe("https://example.com/logo.png");
    });

    it("should update branding with only some fields", async () => {
      const response = await request(app)
        .put("/api/funeral-homes/branding")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          primaryColor: "#ff0000",
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.primaryColor).toBe("#ff0000");
      // Secondary color should remain unchanged
      expect(response.body.data.secondaryColor).toBe("#f8f9fa");
    });

    it("should return 401 if not authenticated", async () => {
      const response = await request(app)
        .put("/api/funeral-homes/branding")
        .send({
          primaryColor: "#2d5016",
        });

      expect(response.status).toBe(401);
      expect(response.body.error).toBeDefined();
    });

    it("should return 403 for STAFF role (requireManager)", async () => {
      const { token } = await createUserWithRole("STAFF");

      const response = await request(app)
        .put("/api/funeral-homes/branding")
        .set("Authorization", `Bearer ${token}`)
        .send({
          primaryColor: "#2d5016",
        });

      expect(response.status).toBe(403);
      expect(response.body.error).toBe("Insufficient permissions");
    });

    it("should allow MANAGER role to update branding", async () => {
      const { token, funeralHome } = await createUserWithRole("MANAGER");

      const response = await request(app)
        .put("/api/funeral-homes/branding")
        .set("Authorization", `Bearer ${token}`)
        .send({
          primaryColor: "#2d5016",
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it("should return 400 for invalid color format", async () => {
      const response = await request(app)
        .put("/api/funeral-homes/branding")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          primaryColor: "invalid-color",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.details).toBeDefined();
    });
  });

  describe("GET /api/funeral-homes/staff", () => {
    beforeEach(async () => {
      const timestamp = Date.now();
      const user = await prisma.user.create({
        data: {
          email: `test-${timestamp}@test.com`,
          passwordHash: "$2b$12$hashedpassword1234567890",
          firstName: "Test",
          lastName: "User",
          isEmailVerified: true,
          verificationToken: `verify-${timestamp}`,
          verificationSentAt: new Date(),
        },
      });
      testUser = user;
      userId = user.id;

      const funeralHome = await prisma.funeralHome.create({
        data: {
          name: `Test Funeral Home ${timestamp}`,
          subdomain: `test-${timestamp}`,
          primaryColor: "#1a3a5c",
          secondaryColor: "#f8f9fa",
        },
      });
      funeralHomeId = funeralHome.id;

      await prisma.staff.create({
        data: {
          funeralHomeId: funeralHome.id,
          userId: user.id,
          role: "OWNER",
        },
      });

      for (let i = 1; i <= 3; i++) {
        const staffUser = await prisma.user.create({
          data: {
            email: `staff${i}@test.com`,
            passwordHash: "$2b$12$hashedpassword1234567890",
            firstName: `Staff${i}`,
            lastName: `User${i}`,
            isEmailVerified: true,
            verificationToken: `token${i}`,
            verificationSentAt: new Date(),
          },
        });
        await prisma.staff.create({
          data: {
            funeralHomeId: funeralHome.id,
            userId: staffUser.id,
            role: i === 1 ? "MANAGER" : "STAFF",
          },
        });
      }

      const jwtSecret =
        process.env.JWT_ACCESS_SECRET || "your-super-secret-access-key-here";
      const token = jwt.sign({ userId: user.id }, jwtSecret, {
        expiresIn: "15m",
      });
      authToken = token;
    });

    it("should get all staff for OWNER role", async () => {
      const response = await request(app)
        .get("/api/funeral-homes/staff")
        .set("Authorization", `Bearer ${authToken}`);

      debugResponse(response, "get staff");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBe(4); // 1 owner + 3 staff
    });

    it("should return 401 if not authenticated", async () => {
      const response = await request(app).get("/api/funeral-homes/staff");

      expect(response.status).toBe(401);
      expect(response.body.error).toBeDefined();
    });

    it("should return 403 for STAFF role (requireManager)", async () => {
      const { token } = await createUserWithRole("STAFF");

      const response = await request(app)
        .get("/api/funeral-homes/staff")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(403);
      expect(response.body.error).toBe("Insufficient permissions");
    });

    it("should allow MANAGER role to get staff", async () => {
      const { token } = await createUserWithRole("MANAGER");

      const response = await request(app)
        .get("/api/funeral-homes/staff")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });

  describe("POST /api/funeral-homes/staff/invite", () => {
    let inviteToken: string;
    let inviteFuneralHomeId: string;

    beforeEach(async () => {
      const timestamp = Date.now();
      const user = await prisma.user.create({
        data: {
          email: `owner-${timestamp}@test.com`,
          passwordHash: "$2b$12$hashedpassword1234567890",
          firstName: "Owner",
          lastName: "User",
          isEmailVerified: true,
          verificationToken: `verify-${timestamp}`,
          verificationSentAt: new Date(),
        },
      });
      userId = user.id;

      const funeralHome = await prisma.funeralHome.create({
        data: {
          name: `Test Funeral Home ${timestamp}`,
          subdomain: `test-${timestamp}`,
          primaryColor: "#1a3a5c",
          secondaryColor: "#f8f9fa",
        },
      });
      inviteFuneralHomeId = funeralHome.id;
      funeralHomeId = funeralHome.id;

      await prisma.staff.create({
        data: {
          funeralHomeId: funeralHome.id,
          userId: user.id,
          role: "OWNER",
        },
      });

      const jwtSecret =
        process.env.JWT_ACCESS_SECRET || "your-super-secret-access-key-here";
      const token = jwt.sign({ userId: user.id }, jwtSecret, {
        expiresIn: "15m",
      });
      inviteToken = token;
      authToken = token;
    });

    it("should invite a new user as STAFF", async () => {
      const response = await request(app)
        .post("/api/funeral-homes/staff/invite")
        .set("Authorization", `Bearer ${inviteToken}`)
        .send({
          email: "newstaff@test.com",
          role: "STAFF",
        });

      debugResponse(response, "invite staff");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe(
        "Invitation sent to newstaff@test.com",
      );
      expect(response.body.data.staff.role).toBe("STAFF");

      const user = await prisma.user.findUnique({
        where: { email: "newstaff@test.com" },
      });
      expect(user).toBeTruthy();
      expect(user?.firstName).toBe("Pending");
      expect(user?.isEmailVerified).toBe(false);

      const staff = await prisma.staff.findFirst({
        where: { userId: user?.id },
      });
      expect(staff).toBeTruthy();
      expect(staff?.role).toBe("STAFF");
      expect(staff?.invitationToken).toBeDefined();
    });

    it("should invite an existing user as MANAGER", async () => {
      const existingUser = await prisma.user.create({
        data: {
          email: "existingstaff@test.com",
          passwordHash: "$2b$12$hashedpassword1234567890",
          firstName: "Existing",
          lastName: "Staff",
          isEmailVerified: true,
          verificationToken: "token",
          verificationSentAt: new Date(),
        },
      });

      const response = await request(app)
        .post("/api/funeral-homes/staff/invite")
        .set("Authorization", `Bearer ${inviteToken}`)
        .send({
          email: "existingstaff@test.com",
          role: "MANAGER",
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.staff.role).toBe("MANAGER");
      expect(response.body.data.user.id).toBe(existingUser.id);

      // Verify in database
      const staff = await prisma.staff.findFirst({
        where: { userId: existingUser.id },
      });
      expect(staff).toBeTruthy();
      expect(staff?.role).toBe("MANAGER");
    });

    it("should return 401 if not authenticated", async () => {
      const response = await request(app)
        .post("/api/funeral-homes/staff/invite")
        .send({
          email: "staff@test.com",
          role: "STAFF",
        });

      expect(response.status).toBe(401);
      expect(response.body.error).toBeDefined();
    });

    it("should return 403 for STAFF role (requireManager)", async () => {
      const { token } = await createUserWithRole("STAFF");

      const response = await request(app)
        .post("/api/funeral-homes/staff/invite")
        .set("Authorization", `Bearer ${token}`)
        .send({
          email: "newstaff@test.com",
          role: "STAFF",
        });

      expect(response.status).toBe(403);
      expect(response.body.error).toBe("Insufficient permissions");
    });

    it("should allow MANAGER role to invite staff", async () => {
      const { token, funeralHome } = await createUserWithRole("MANAGER");

      const response = await request(app)
        .post("/api/funeral-homes/staff/invite")
        .set("Authorization", `Bearer ${token}`)
        .send({
          email: "managerinvited@test.com",
          role: "STAFF",
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it("should return 400 if user is already a staff member", async () => {
      const staffUser = await prisma.user.create({
        data: {
          email: "alreadystaff@test.com",
          passwordHash: "$2b$12$hashedpassword1234567890",
          firstName: "Already",
          lastName: "Staff",
          isEmailVerified: true,
          verificationToken: "token",
          verificationSentAt: new Date(),
        },
      });

      await prisma.staff.create({
        data: {
          funeralHomeId: inviteFuneralHomeId,
          userId: staffUser.id,
          role: "STAFF",
        },
      });

      const response = await request(app)
        .post("/api/funeral-homes/staff/invite")
        .set("Authorization", `Bearer ${inviteToken}`)
        .send({
          email: "alreadystaff@test.com",
          role: "STAFF",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe("User is already a staff member.");
    });

    it("should return 400 for invalid email format", async () => {
      const response = await request(app)
        .post("/api/funeral-homes/staff/invite")
        .set("Authorization", `Bearer ${inviteToken}`)
        .send({
          email: "invalid-email",
          role: "STAFF",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.details).toBeDefined();
    });

    it("should return 400 for invalid role", async () => {
      const response = await request(app)
        .post("/api/funeral-homes/staff/invite")
        .set("Authorization", `Bearer ${inviteToken}`)
        .send({
          email: "staff@test.com",
          role: "INVALID_ROLE",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.details).toBeDefined();
    });
  });
});
