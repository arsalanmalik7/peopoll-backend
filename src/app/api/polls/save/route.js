import sql from "../../utils/sql";

export async function POST(request) {
  try {
    const body = await request.json();
    const { pollId, userId, action } = body; // action: 'save' | 'unsave'

    if (!pollId || !userId || !action) {
      return Response.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Ensure table exists (idempotent)
    await sql`
      CREATE TABLE IF NOT EXISTS poll_saves (
        poll_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW(),
        UNIQUE (poll_id, user_id)
      )
    `;

    if (action === "save") {
      await sql`
        INSERT INTO poll_saves (poll_id, user_id)
        VALUES (${pollId}, ${userId})
        ON CONFLICT (poll_id, user_id) DO NOTHING
      `;
      return Response.json({ success: true, saved: true });
    }

    if (action === "unsave") {
      await sql`
        DELETE FROM poll_saves WHERE poll_id = ${pollId} AND user_id = ${userId}
      `;
      return Response.json({ success: true, saved: false });
    }

    return Response.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Error updating save state:", error);
    return Response.json({ error: "Failed to update save state" }, { status: 500 });
  }
}


