import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import request from "supertest";
import app from "../../src/app";
import { prisma } from "../../src/lib/prisma";

describe("E2E: Full User Journey", () => {
  let authToken: string;
  let caseId: string;

  const testEmail = `test-${Date.now()}@example.com`;
  const testPassword = "password123";
  const testFirstName = "John";
  const testLastName = "Doe";

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterEach(async () => {
    await prisma.refreshToken.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.case.deleteMany();
    await prisma.staff.deleteMany();
    await prisma.user.deleteMany();
    await prisma.funeralHome.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("should complete full user journey: register → verify → login → create funeral home → create case → generate link", async () => {
    const registerRes = await request(app).post("/api/auth/register").send({
      email: testEmail,
      password: testPassword,
      firstName: testFirstName,
      lastName: testLastName,
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.success).toBe(true);

    const user = await prisma.user.findUnique({
      where: { email: testEmail },
    });
    expect(user).toBeTruthy();
    const verificationToken = user?.verificationToken;

    const verifyRes = await request(app)
      .post("/api/auth/verify-email")
      .send({ token: verificationToken });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.success).toBe(true);

    const loginRes = await request(app).post("/api/auth/login").send({
      email: testEmail,
      password: testPassword,
    });

    expect(loginRes.status).toBe(200);
    authToken = loginRes.body.data.accessToken;

    const funeralHomeRes = await request(app)
      .post("/api/funeral-homes/register")
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        name: "Test Funeral Home",
      });

    if (funeralHomeRes.status !== 201) {
      console.log("Funeral Home Registration Error:", {
        status: funeralHomeRes.status,
        body: funeralHomeRes.body,
      });
    }

    expect(funeralHomeRes.status).toBe(201);
    expect(funeralHomeRes.body.success).toBe(true);
    expect(funeralHomeRes.body.data.funeralHome.name).toBe("Test Funeral Home");

    const caseRes = await request(app)
      .post("/api/cases/at-need")
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        familyName: "Smith",
        deceasedName: "John Smith",
        totalAmount: 5000,
      });

    expect(caseRes.status).toBe(201);
    expect(caseRes.body.success).toBe(true);
    caseId = caseRes.body.data.id;

    const linkRes = await request(app)
      .post("/api/cases/generate-link")
      .set("Authorization", `Bearer ${authToken}`)
      .send({ caseId });

    expect(linkRes.status).toBe(200);
    expect(linkRes.body.success).toBe(true);
    expect(linkRes.body.data.token).toBeDefined();
    expect(linkRes.body.data.link).toBeDefined();
    expect(linkRes.body.data.link).toContain("/case/");
  });
});
