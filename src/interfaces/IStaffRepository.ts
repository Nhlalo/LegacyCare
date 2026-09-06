import { Staff, FuneralHome } from "../../generated/prisma";
import { StaffWithUser, StaffWithUserAndFuneralHome } from "../types";

export interface IStaffRepository {
  findByUserId(userId: string): Promise<StaffWithUserAndFuneralHome | null>;
  findByFuneralHome(funeralHomeId: string): Promise<Staff[]>;
  findById(id: string): Promise<Staff | null>;
  findByInvitationToken(token: string): Promise<Staff | null>;
  create(data: {
    funeralHomeId: string;
    userId: string;
    role: string;
    invitationToken: string;
  }): Promise<
    Staff & {
      funeralHome: FuneralHome;
    }
  >;
  createWithoutToken(data: {
    funeralHomeId: string;
    userId: string;
    role: string;
  }): Promise<Staff>;
  update(id: string, data: Partial<Staff>): Promise<Staff>;
  softDelete(id: string): Promise<StaffWithUser>;
  reactivate(id: string): Promise<StaffWithUser>;
  findAllIncludingInactive(funeralHomeId: string): Promise<Staff[]>;
}
