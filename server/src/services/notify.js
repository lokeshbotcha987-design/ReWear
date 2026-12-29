import { query } from '../db.js';

export async function createNotification(dbClient, { userId, title, message, linkPath = null }) {
  const runner = dbClient || { query };
  await runner.query(
    `INSERT INTO notifications (user_id, title, message, link_path)
     VALUES ($1, $2, $3, $4)`,
    [userId, title, message, linkPath]
  );
}

export async function notifyOrganizationMembers(dbClient, organizationId, { title, message, linkPath = null }) {
  const runner = dbClient || { query };
  const members = await runner.query(
    `SELECT user_id FROM organization_members WHERE organization_id = $1`,
    [organizationId]
  );
  for (const row of members.rows) {
    await createNotification(runner, {
      userId: row.user_id,
      title,
      message,
      linkPath,
    });
  }
}

export async function notifyAdmins(dbClient, { title, message, linkPath = null }) {
  const runner = dbClient || { query };
  const admins = await runner.query(`SELECT id FROM users WHERE role = 'admin'`);
  for (const row of admins.rows) {
    await createNotification(runner, {
      userId: row.id,
      title,
      message,
      linkPath,
    });
  }
}
