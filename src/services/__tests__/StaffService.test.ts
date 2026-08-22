import { describe, it, expect, vi, beforeEach } from "vitest";
import { StaffService } from "../StaffService";
import { Role } from "../../../generated/prisma/client";

describe("StaffService", () => {
  let staffService: StaffService;
  let mockStaffRepo: any;
  let mockUserRepo: any;
  let mockFuneralHomeRepo: any;
  let mockEmailService: any;
  let mockEmailTemplate: any;

  beforeEach(() => {
    mockStaffRepo = {
      findByUserId: vi.fn(),
      findByFuneralHome: vi.fn(),
      findAllIncludingInactive: vi.fn(),
      findById: vi.fn(),
      findByInvitationToken: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      softDelete: vi.fn(),
      reactivate: vi.fn(),
    };

    mockUserRepo = {
      findByEmail: vi.fn(),
      findById: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    };

    mockFuneralHomeRepo = {
      findById: vi.fn(),
      findBySubdomain: vi.fn(),
      findByDomain: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    };

    mockEmailService = {
      sendEmail: vi.fn(),
      sendVerificationEmail: vi.fn(),
      sendPasswordResetEmail: vi.fn(),
    };

    mockEmailTemplate = {
      getSubject: vi.fn(),
      html: vi.fn(),
    };

    staffService = new StaffService(
      mockStaffRepo,
      mockUserRepo,
      mockFuneralHomeRepo,
      mockEmailService,
      mockEmailTemplate,
    );
  });

  describe("findByUserId", () => {
    it("should return staff by user ID", async () => {
      const mockStaff = {
        id: "staff-123",
        userId: "user-123",
        funeralHomeId: "fh-123",
        role: "OWNER",
        active: true,
      };

      mockStaffRepo.findByUserId.mockResolvedValue(mockStaff);

      const result = await staffService.findByUserId("user-123");

      expect(mockStaffRepo.findByUserId).toHaveBeenCalledWith("user-123");
      expect(result).toEqual(mockStaff);
    });

    it("should return null if staff not found", async () => {
      mockStaffRepo.findByUserId.mockResolvedValue(null);

      const result = await staffService.findByUserId("non-existent-user");

      expect(result).toBeNull();
    });
  });

  describe("getStaff", () => {
    it("should return active staff for a funeral home", async () => {
      const mockStaff = [
        { id: "staff-1", userId: "user-1", role: "OWNER", active: true },
        { id: "staff-2", userId: "user-2", role: "STAFF", active: true },
      ];

      mockStaffRepo.findByFuneralHome.mockResolvedValue(mockStaff);

      const result = await staffService.getStaff("fh-123");

      expect(mockStaffRepo.findByFuneralHome).toHaveBeenCalledWith("fh-123");
      expect(result).toEqual(mockStaff);
    });

    it("should return all staff including inactive when includeInactive is true", async () => {
      const mockStaff = [
        { id: "staff-1", userId: "user-1", role: "OWNER", active: true },
        { id: "staff-2", userId: "user-2", role: "STAFF", active: false },
      ];

      mockStaffRepo.findAllIncludingInactive.mockResolvedValue(mockStaff);

      const result = await staffService.getStaff("fh-123", true);

      expect(mockStaffRepo.findAllIncludingInactive).toHaveBeenCalledWith(
        "fh-123",
      );
      expect(result).toEqual(mockStaff);
    });
  });

  describe("getRole", () => {
    it("should return role for a user", async () => {
      const mockStaff = {
        id: "staff-123",
        userId: "user-123",
        role: "MANAGER",
      };

      mockStaffRepo.findByUserId.mockResolvedValue(mockStaff);

      const result = await staffService.getRole("user-123");

      expect(mockStaffRepo.findByUserId).toHaveBeenCalledWith("user-123");
      expect(result).toBe("MANAGER");
    });

    it("should return null if user is not staff", async () => {
      mockStaffRepo.findByUserId.mockResolvedValue(null);

      const result = await staffService.getRole("non-staff-user");

      expect(result).toBeNull();
    });
  });

  describe("isActiveStaff", () => {
    it("should return true for active staff", async () => {
      const mockStaff = {
        id: "staff-123",
        userId: "user-123",
        active: true,
      };

      mockStaffRepo.findByUserId.mockResolvedValue(mockStaff);

      const result = await staffService.isActiveStaff("user-123");

      expect(result).toBe(true);
    });

    it("should return false for inactive staff", async () => {
      const mockStaff = {
        id: "staff-123",
        userId: "user-123",
        active: false,
      };

      mockStaffRepo.findByUserId.mockResolvedValue(mockStaff);

      const result = await staffService.isActiveStaff("user-123");

      expect(result).toBe(false);
    });

    it("should return false if user is not staff", async () => {
      mockStaffRepo.findByUserId.mockResolvedValue(null);

      const result = await staffService.isActiveStaff("non-staff-user");

      expect(result).toBe(false);
    });
  });

  describe("inviteStaff", () => {
    it("should invite a new user as staff", async () => {
      const mockFuneralHome = {
        id: "fh-123",
        name: "Test Funeral Home",
        subdomain: "test",
      };

      const mockUser = {
        id: "user-123",
        email: "new@test.com",
        firstName: "Pending",
        lastName: "User",
      };

      const mockStaff = {
        id: "staff-123",
        funeralHomeId: "fh-123",
        userId: "user-123",
        role: "STAFF",
        invitationToken: "mock-token-123",
      };

      mockFuneralHomeRepo.findById.mockResolvedValue(mockFuneralHome);
      mockUserRepo.findByEmail.mockResolvedValue(null);
      mockUserRepo.create.mockResolvedValue(mockUser);
      mockStaffRepo.create.mockResolvedValue(mockStaff);
      mockEmailTemplate.getSubject.mockReturnValue(
        "Invitation to Test Funeral Home",
      );
      mockEmailTemplate.html.mockReturnValue("<html>Invitation email</html>");

      const result = await staffService.inviteStaff(
        "fh-123",
        "new@test.com",
        "STAFF",
        "inviter-123",
      );

      expect(mockFuneralHomeRepo.findById).toHaveBeenCalledWith("fh-123");
      expect(mockUserRepo.findByEmail).toHaveBeenCalledWith("new@test.com");
      expect(mockUserRepo.create).toHaveBeenCalledWith({
        email: "new@test.com",
        passwordHash: expect.any(String),
        firstName: "Pending",
        lastName: "User",
        invitationToken: expect.any(String),
        invitationTokenExpiresAt: expect.any(Date),
        isEmailVerified: false,
        verificationToken: expect.any(String),
        verificationSentAt: expect.any(Date),
      });
      expect(mockStaffRepo.create).toHaveBeenCalledWith({
        funeralHomeId: "fh-123",
        userId: "user-123",
        role: "STAFF",
        invitationToken: expect.any(String),
      });
      expect(mockEmailService.sendEmail).toHaveBeenCalledWith({
        to: "new@test.com",
        subject: expect.any(String),
        html: expect.any(String),
      });
      expect(result.staff).toEqual(mockStaff);
      expect(result.tempPassword).toBeDefined();
      expect(result.acceptLink).toContain("/accept-invite?token=");
    });

    it("should invite an existing user as staff", async () => {
      const mockFuneralHome = {
        id: "fh-123",
        name: "Test Funeral Home",
        subdomain: "test",
      };

      const mockUser = {
        id: "user-123",
        email: "existing@test.com",
        firstName: "Existing",
        lastName: "User",
      };

      const mockStaff = {
        id: "staff-123",
        funeralHomeId: "fh-123",
        userId: "user-123",
        role: "STAFF",
        invitationToken: "mock-token-123",
      };

      mockFuneralHomeRepo.findById.mockResolvedValue(mockFuneralHome);
      mockUserRepo.findByEmail.mockResolvedValue(mockUser);
      mockUserRepo.update.mockResolvedValue(mockUser);
      mockStaffRepo.create.mockResolvedValue(mockStaff);
      mockEmailTemplate.getSubject.mockReturnValue(
        "Invitation to Test Funeral Home",
      );
      mockEmailTemplate.html.mockReturnValue("<html>Invitation email</html>");

      const result = await staffService.inviteStaff(
        "fh-123",
        "existing@test.com",
        "STAFF",
        "inviter-123",
      );

      expect(mockUserRepo.findByEmail).toHaveBeenCalledWith(
        "existing@test.com",
      );
      expect(mockUserRepo.update).toHaveBeenCalledWith("user-123", {
        invitationToken: expect.any(String),
        invitationTokenExpiresAt: expect.any(Date),
      });
      expect(mockStaffRepo.create).toHaveBeenCalled();
      expect(result.staff).toEqual(mockStaff);
    });

    it("should throw error if funeral home not found", async () => {
      mockFuneralHomeRepo.findById.mockResolvedValue(null);

      await expect(
        staffService.inviteStaff(
          "invalid-fh",
          "test@test.com",
          "STAFF",
          "inviter-123",
        ),
      ).rejects.toThrow("Funeral home not found");
    });

    it("should throw error if user is already a staff member", async () => {
      const mockUser = {
        id: "user-123",
        email: "staff@test.com",
      };

      const mockExistingStaff = {
        id: "staff-123",
        userId: "user-123",
        role: "STAFF",
      };

      mockUserRepo.findByEmail.mockResolvedValue(mockUser);
      mockStaffRepo.findByUserId.mockResolvedValue(mockExistingStaff);

      await expect(
        staffService.inviteStaff(
          "fh-123",
          "staff@test.com",
          "STAFF",
          "inviter-123",
        ),
      ).rejects.toThrow("User is already a staff member");
    });
  });

  describe("acceptInvitation", () => {
    it("should accept invitation with password", async () => {
      const mockStaff = {
        id: "staff-123",
        userId: "user-123",
        invitationToken: "valid-token",
        invitationTokenExpiresAt: new Date(
          Date.now() + 7 * 24 * 60 * 60 * 1000,
        ),
      };

      const mockUser = {
        id: "user-123",
        email: "test@test.com",
      };

      const mockUpdatedStaff = {
        ...mockStaff,
        acceptedAt: new Date(),
        invitationToken: null,
        invitationTokenExpiresAt: null,
      };

      mockStaffRepo.findByInvitationToken.mockResolvedValue(mockStaff);
      mockUserRepo.findById.mockResolvedValue(mockUser);
      mockUserRepo.update.mockResolvedValue(mockUser);
      mockStaffRepo.update.mockResolvedValue(mockUpdatedStaff);

      const result = await staffService.acceptInvitation(
        "valid-token",
        "newPassword123",
      );

      expect(mockStaffRepo.findByInvitationToken).toHaveBeenCalledWith(
        "valid-token",
      );
      expect(mockUserRepo.findById).toHaveBeenCalledWith("user-123");
      expect(mockUserRepo.update).toHaveBeenCalledWith("user-123", {
        passwordHash: expect.any(String),
        isEmailVerified: true,
        invitationToken: null,
        invitationTokenExpiresAt: null,
      });
      expect(mockStaffRepo.update).toHaveBeenCalledWith("staff-123", {
        acceptedAt: expect.any(Date),
        invitationToken: null,
        invitationTokenExpiresAt: null,
      });
      expect(result).toEqual(mockUpdatedStaff);
    });

    it("should accept invitation without password", async () => {
      const mockStaff = {
        id: "staff-123",
        userId: "user-123",
        invitationToken: "valid-token",
        invitationTokenExpiresAt: new Date(
          Date.now() + 7 * 24 * 60 * 60 * 1000,
        ),
      };

      const mockUser = {
        id: "user-123",
        email: "test@test.com",
      };

      const mockUpdatedStaff = {
        ...mockStaff,
        acceptedAt: new Date(),
        invitationToken: null,
        invitationTokenExpiresAt: null,
      };

      mockStaffRepo.findByInvitationToken.mockResolvedValue(mockStaff);
      mockUserRepo.findById.mockResolvedValue(mockUser);
      mockStaffRepo.update.mockResolvedValue(mockUpdatedStaff);

      const result = await staffService.acceptInvitation("valid-token");

      expect(mockUserRepo.update).not.toHaveBeenCalled();
      expect(mockStaffRepo.update).toHaveBeenCalledWith("staff-123", {
        acceptedAt: expect.any(Date),
        invitationToken: null,
        invitationTokenExpiresAt: null,
      });
      expect(result).toEqual(mockUpdatedStaff);
    });

    it("should throw error if token is invalid", async () => {
      mockStaffRepo.findByInvitationToken.mockResolvedValue(null);

      await expect(
        staffService.acceptInvitation("invalid-token"),
      ).rejects.toThrow("Invalid or expired invitation token");
    });

    it("should throw error if token is expired", async () => {
      const mockStaff = {
        id: "staff-123",
        userId: "user-123",
        invitationToken: "expired-token",
        invitationTokenExpiresAt: new Date(
          Date.now() - 1 * 24 * 60 * 60 * 1000,
        ),
      };

      mockStaffRepo.findByInvitationToken.mockResolvedValue(mockStaff);

      await expect(
        staffService.acceptInvitation("expired-token"),
      ).rejects.toThrow("Invitation has expired");
    });
  });

  describe("updateRole", () => {
    it("should update staff role", async () => {
      const mockStaff = {
        id: "staff-123",
        funeralHomeId: "fh-123",
        role: "STAFF",
        userId: "user-123",
      };

      const mockUpdatedStaff = {
        ...mockStaff,
        role: "MANAGER",
      };

      mockStaffRepo.findById.mockResolvedValue(mockStaff);
      mockStaffRepo.update.mockResolvedValue(mockUpdatedStaff);

      const result = await staffService.updateRole(
        "staff-123",
        "MANAGER" as Role,
      );

      expect(mockStaffRepo.findById).toHaveBeenCalledWith("staff-123");
      expect(mockStaffRepo.update).toHaveBeenCalledWith("staff-123", {
        role: "MANAGER",
      });
      expect(result).toEqual(mockUpdatedStaff);
    });

    it("should throw error if staff not found", async () => {
      mockStaffRepo.findById.mockResolvedValue(null);

      await expect(
        staffService.updateRole("invalid-staff", "MANAGER" as Role),
      ).rejects.toThrow("Staff not found");
    });

    it("should prevent changing role of the last owner", async () => {
      const mockStaff = {
        id: "staff-123",
        funeralHomeId: "fh-123",
        role: "OWNER",
        userId: "user-123",
      };

      // Return only the current staff member as owner (no other owners)
      const mockOwners = [
        { id: "staff-123", role: "OWNER", funeralHomeId: "fh-123" },
      ];

      mockStaffRepo.findById.mockResolvedValue(mockStaff);
      mockStaffRepo.findByFuneralHome.mockResolvedValue(mockOwners);

      await expect(
        staffService.updateRole("staff-123", "MANAGER" as Role),
      ).rejects.toThrow(
        "Cannot change role of the last owner. Please assign another owner first.",
      );
    });

    it("should allow changing role if another owner exists", async () => {
      const mockStaff = {
        id: "staff-123",
        funeralHomeId: "fh-123",
        role: "OWNER",
        userId: "user-123",
      };

      // ✅ Return current owner + another owner
      const mockOwners = [
        { id: "staff-123", role: "OWNER", funeralHomeId: "fh-123" },
        { id: "staff-456", role: "OWNER", funeralHomeId: "fh-123" },
      ];

      const mockUpdatedStaff = {
        ...mockStaff,
        role: "MANAGER",
      };

      mockStaffRepo.findById.mockResolvedValue(mockStaff);
      mockStaffRepo.findByFuneralHome.mockResolvedValue(mockOwners);
      mockStaffRepo.update.mockResolvedValue(mockUpdatedStaff);

      const result = await staffService.updateRole(
        "staff-123",
        "MANAGER" as Role,
      );

      expect(result.role).toBe("MANAGER");
    });
  });

  describe("removeStaff", () => {
    it("should soft delete a staff member", async () => {
      const mockStaff = {
        id: "staff-123",
        funeralHomeId: "fh-123",
        role: "STAFF",
        userId: "user-456",
        user: { email: "staff@test.com" },
      };

      const mockResult = {
        ...mockStaff,
        active: false,
        deletedAt: new Date(),
      };

      mockStaffRepo.findById.mockResolvedValue(mockStaff);
      mockStaffRepo.softDelete.mockResolvedValue(mockResult);

      const result = await staffService.removeStaff("staff-123", "user-789");

      expect(mockStaffRepo.softDelete).toHaveBeenCalledWith("staff-123");
      expect(result).toEqual(mockResult);
    });

    it("should throw error if staff not found", async () => {
      mockStaffRepo.findById.mockResolvedValue(null);

      await expect(
        staffService.removeStaff("invalid-staff", "user-789"),
      ).rejects.toThrow("Staff not found");
    });

    it("should prevent removing the last owner", async () => {
      const mockStaff = {
        id: "staff-123",
        funeralHomeId: "fh-123",
        role: "OWNER",
        userId: "user-123",
      };

      // ✅ Return only the current staff member as owner (no other owners)
      const mockOwners = [
        { id: "staff-123", role: "OWNER", funeralHomeId: "fh-123" },
      ];

      mockStaffRepo.findById.mockResolvedValue(mockStaff);
      mockStaffRepo.findByFuneralHome.mockResolvedValue(mockOwners);

      await expect(
        staffService.removeStaff("staff-123", "user-789"),
      ).rejects.toThrow(
        "Cannot remove the last owner. Please assign another owner first.",
      );
    });

    it("should prevent removing yourself", async () => {
      const mockStaff = {
        id: "staff-123",
        funeralHomeId: "fh-123",
        role: "STAFF",
        userId: "user-123",
      };

      mockStaffRepo.findById.mockResolvedValue(mockStaff);

      await expect(
        staffService.removeStaff("staff-123", "user-123"),
      ).rejects.toThrow(
        "You cannot remove yourself. Please ask another owner to remove you.",
      );
    });
  });

  describe("reactivateStaff", () => {
    it("should reactivate a staff member", async () => {
      const mockStaff = {
        id: "staff-123",
        userId: "user-123",
        active: true,
        user: { email: "staff@test.com" },
      };

      mockStaffRepo.reactivate.mockResolvedValue(mockStaff);

      const result = await staffService.reactivateStaff("staff-123");

      expect(mockStaffRepo.reactivate).toHaveBeenCalledWith("staff-123");
      expect(result).toEqual(mockStaff);
    });
  });

  describe("getAllStaff", () => {
    it("should return active staff for a funeral home", async () => {
      const mockStaff = [
        { id: "staff-1", active: true },
        { id: "staff-2", active: true },
      ];

      mockStaffRepo.findByFuneralHome.mockResolvedValue(mockStaff);

      const result = await staffService.getAllStaff("fh-123");

      expect(mockStaffRepo.findByFuneralHome).toHaveBeenCalledWith("fh-123");
      expect(result).toEqual(mockStaff);
    });

    it("should return all staff including inactive when includeInactive is true", async () => {
      const mockStaff = [
        { id: "staff-1", active: true },
        { id: "staff-2", active: false },
      ];

      mockStaffRepo.findAllIncludingInactive.mockResolvedValue(mockStaff);

      const result = await staffService.getAllStaff("fh-123", true);

      expect(mockStaffRepo.findAllIncludingInactive).toHaveBeenCalledWith(
        "fh-123",
      );
      expect(result).toEqual(mockStaff);
    });
  });

  describe("isActive", () => {
    it("should return true for active staff", async () => {
      const mockStaff = { id: "staff-123", active: true };

      mockStaffRepo.findById.mockResolvedValue(mockStaff);

      const result = await staffService.isActive("staff-123");

      expect(result).toBe(true);
    });

    it("should return false for inactive staff", async () => {
      const mockStaff = { id: "staff-123", active: false };

      mockStaffRepo.findById.mockResolvedValue(mockStaff);

      const result = await staffService.isActive("staff-123");

      expect(result).toBe(false);
    });

    it("should return false if staff not found", async () => {
      mockStaffRepo.findById.mockResolvedValue(null);

      const result = await staffService.isActive("invalid-staff");

      expect(result).toBe(false);
    });
  });

  describe("getStaffById", () => {
    it("should return staff by ID", async () => {
      const mockStaff = {
        id: "staff-123",
        userId: "user-123",
        role: "OWNER",
      };

      mockStaffRepo.findById.mockResolvedValue(mockStaff);

      const result = await staffService.getStaffById("staff-123");

      expect(mockStaffRepo.findById).toHaveBeenCalledWith("staff-123");
      expect(result).toEqual(mockStaff);
    });

    it("should return null if staff not found", async () => {
      mockStaffRepo.findById.mockResolvedValue(null);

      const result = await staffService.getStaffById("invalid-staff");

      expect(result).toBeNull();
    });
  });

  describe("resendInvitation", () => {
    it("should resend invitation to pending staff", async () => {
      const mockStaff = {
        id: "staff-123",
        userId: "user-123",
        funeralHomeId: "fh-123",
        role: "STAFF",
        acceptedAt: null,
        invitationToken: "old-token",
      };

      const mockUser = {
        id: "user-123",
        email: "pending@test.com",
      };

      const mockFuneralHome = {
        id: "fh-123",
        name: "Test Funeral Home",
      };

      mockStaffRepo.findById.mockResolvedValue(mockStaff);
      mockUserRepo.findById.mockResolvedValue(mockUser);
      mockFuneralHomeRepo.findById.mockResolvedValue(mockFuneralHome);
      mockStaffRepo.update.mockResolvedValue({
        ...mockStaff,
        invitationToken: "new-token",
        invitationTokenExpiresAt: expect.any(Date),
      });
      mockEmailTemplate.getSubject.mockReturnValue(
        "Invitation to Test Funeral Home",
      );
      mockEmailTemplate.html.mockReturnValue("<html>Invitation email</html>");

      const result = await staffService.resendInvitation("staff-123");

      expect(mockStaffRepo.findById).toHaveBeenCalledWith("staff-123");
      expect(mockUserRepo.findById).toHaveBeenCalledWith("user-123");
      expect(mockFuneralHomeRepo.findById).toHaveBeenCalledWith("fh-123");
      expect(mockStaffRepo.update).toHaveBeenCalledWith("staff-123", {
        invitationToken: expect.any(String),
        invitationTokenExpiresAt: expect.any(Date),
      });
      expect(mockEmailService.sendEmail).toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    it("should throw error if staff not found", async () => {
      mockStaffRepo.findById.mockResolvedValue(null);

      await expect(
        staffService.resendInvitation("invalid-staff"),
      ).rejects.toThrow("Staff not found");
    });

    it("should throw error if staff already accepted invitation", async () => {
      const mockStaff = {
        id: "staff-123",
        userId: "user-123",
        acceptedAt: new Date(),
      };

      mockStaffRepo.findById.mockResolvedValue(mockStaff);

      await expect(staffService.resendInvitation("staff-123")).rejects.toThrow(
        "Staff member has already accepted the invitation.",
      );
    });

    it("should throw error if funeral home not found", async () => {
      const mockStaff = {
        id: "staff-123",
        userId: "user-123",
        funeralHomeId: "fh-123",
        acceptedAt: null,
      };

      mockStaffRepo.findById.mockResolvedValue(mockStaff);
      mockUserRepo.findById.mockResolvedValue({
        id: "user-123",
        email: "test@test.com",
      });
      mockFuneralHomeRepo.findById.mockResolvedValue(null);

      await expect(staffService.resendInvitation("staff-123")).rejects.toThrow(
        "Funeral home not found",
      );
    });
  });
});
