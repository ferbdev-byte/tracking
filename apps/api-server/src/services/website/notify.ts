import { Prisma } from "@prisma/client";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
type Push = (userId: string, title: string, body: string, data: Record<string, unknown>) => Promise<void>;

/** Push is loaded late so tests and scripts do not pull in Expo until a notification is really sent. */
function defaults(): { push: Push } {
  return { push: (...args) => require("../notification").sendPushNotification(...args) };
}

async function superAdmins(db: DB, org: string): Promise<string[]> {
  const rows = await db.$queryRaw<{ id: string }[]>`SELECT u."id" FROM "User" u LEFT JOIN "Role" r ON r."id"=u."roleId" WHERE u."organizationId"=${org} AND u."isActive"=TRUE AND (u."role"='SUPER_ADMIN' OR r."name"='SUPER_ADMIN')`;
  return rows.map((r) => r.id);
}

/**
 * Tells the SUPER_ADMINs a new request arrived. The text is fixed on purpose: a push shows on a locked phone, so it must
 * never carry the customer's name, phone or message. Runs after the request is stored and never fails the request.
 */
export async function notifyNewLead(db: DB, org: string, deliver: { push: Push } = defaults(), owners: typeof superAdmins = superAdmins) {
  const ids = await owners(db, org);
  await Promise.all(ids.map((id) => deliver.push(id, "Có yêu cầu tư vấn mới", "Mở Website › Yêu cầu tư vấn để xem.", { type: "WEBSITE_LEAD" })));
}
