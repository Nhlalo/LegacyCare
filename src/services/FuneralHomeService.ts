import crypto from "crypto";
import bcrypt from "bcrypt";
import { IUserRepository } from "../interfaces/IUserRepository";
import { IFuneralHomeRepository } from "../interfaces/IFuneralHomeRepository";
import { IStaffRepository } from "../interfaces/IStaffRepository";
import { IEmailService } from "../interfaces/IEmailService";
import { IInvitationLinkEmailTemplate } from "../interfaces/IEmailTemplate";
import logger from "../lib/logger";

export class FuneralHomeService {
  constructor(
    private userRepo: IUserRepository,
    private funeralHomeRepo: IFuneralHomeRepository,
    private staffRepo: IStaffRepository,
    private emailService: IEmailService,
    private emailTemplate: IInvitationLinkEmailTemplate,
  ) {}

  async register(
    name: string,
    email: string,
    password: string,
    firstName: string,
    lastName: string,
  ) {
    logger.info({ name, email }, "Funeral home registration");

    const existingUser = await this.userRepo.findByEmail(email);
    if (existingUser) {
      throw new Error("User already exists. Please login.");
    }

    const subdomain = name.toLowerCase().replace(/[^a-z0-9]/g, "-");
    const existing = await this.funeralHomeRepo.findBySubdomain(subdomain);
    if (existing) {
      throw new Error(
        "Business name already taken. Please choose a different name.",
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const verificationToken = crypto.randomBytes(32).toString("hex");
    const verificationSentAt = new Date();

    const user = await this.userRepo.create({
      email,
      passwordHash,
      firstName,
      lastName,
      verificationToken,
      verificationSentAt,
      isEmailVerified: false,
    });

    const funeralHome = await this.funeralHomeRepo.create({ name, subdomain });

    const invitationToken = crypto.randomBytes(32).toString("hex");
    await this.staffRepo.create({
      funeralHomeId: funeralHome.id,
      userId: user.id,
      role: "OWNER",
      invitationToken,
    });

    await this.emailService.sendVerificationEmail(email, verificationToken);

    logger.info(
      { userId: user.id, funeralHomeId: funeralHome.id },
      "Funeral home registered",
    );

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        isEmailVerified: user.isEmailVerified,
      },
      funeralHome: {
        id: funeralHome.id,
        name: funeralHome.name,
        subdomain: funeralHome.subdomain,
      },
    };
  }

  async updateBranding(
    funeralHomeId: string,
    data: { primaryColor?: string; secondaryColor?: string; logoUrl?: string },
  ) {
    const funeralHome = await this.funeralHomeRepo.update(funeralHomeId, data);
    logger.info({ funeralHomeId }, "Branding updated");
    return funeralHome;
  }

  async getFuneralHome(funeralHomeId: string) {
    return this.funeralHomeRepo.findById(funeralHomeId);
  }

  async getStaff(funeralHomeId: string) {
    return this.staffRepo.findByFuneralHome(funeralHomeId);
  }

  async inviteStaff(
    funeralHomeId: string,
    email: string,
    role: string,
    invitedBy: string,
  ) {
    logger.info({ funeralHomeId, email, role, invitedBy }, "Staff invitation");

    let user = await this.userRepo.findByEmail(email);

    if (!user) {
      // Create pending user with invitation
      const tempPassword = crypto.randomBytes(12).toString("hex");
      const passwordHash = await bcrypt.hash(tempPassword, 12);
      const invitationToken = crypto.randomBytes(32).toString("hex");
      const invitationTokenExpiresAt = new Date();
      invitationTokenExpiresAt.setDate(invitationTokenExpiresAt.getDate() + 7);

      const funeralHome = await this.funeralHomeRepo.findById(funeralHomeId);

      user = await this.userRepo.create({
        email,
        passwordHash,
        firstName: "Pending",
        lastName: "User",
        invitationToken,
        invitationTokenExpiresAt,
        verificationToken: crypto.randomBytes(32).toString("hex"),
        verificationSentAt: new Date(),
        isEmailVerified: false,
      });

      const funeralHomeName = funeralHome?.name as string;
      const subject = this.emailTemplate.getSubject(funeralHomeName);

      const html = this.emailTemplate.html({
        email,
        token: invitationToken,
        role,
        funeralHomeName,
      });

      await this.emailService.sendEmail({
        to: email,
        subject,
        html,
      });

      logger.info(
        { email, userId: user.id },
        "Pending user created with invitation",
      );
    }

    const existingStaff = await this.staffRepo.findByUserId(user.id);

    if (existingStaff) {
      throw new Error("User is already a staff member.");
    }

    const invitationToken = crypto.randomBytes(32).toString("hex");
    const staff = await this.staffRepo.create({
      funeralHomeId,
      userId: user.id,
      role: role as any,
      invitationToken,
    });

    if (user.isEmailVerified) {
      const funeralHomeName = staff.funeralHome.name;
      const subject = this.emailTemplate.getSubject(funeralHomeName);

      const html = this.emailTemplate.html({
        email,
        token: invitationToken,
        role,
        funeralHomeName,
      });

      await this.emailService.sendEmail({
        to: email,
        subject,
        html,
      });
    }

    logger.info({ staffId: staff.id, userId: user.id }, "Staff invited");
    return { staff, user };
  }
}
