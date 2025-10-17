import sql from "../../utils/sql";

export async function POST(request) {
  try {
    const body = await request.json();
    const { pollId, userId, text } = body;

    if (!pollId || !userId || !text || String(text).trim().length === 0) {
      return Response.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Ensure table exists (idempotent)
    await sql`
      CREATE TABLE IF NOT EXISTS poll_comments (
        id SERIAL PRIMARY KEY,
        poll_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        text TEXT NOT NULL,
        created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW()
      )
    `;

    const rows = await sql`
      INSERT INTO poll_comments (poll_id, user_id, text)
      VALUES (${pollId}, ${userId}, ${text})
      RETURNING id, poll_id, user_id, text, created_at
    `;

    return Response.json({ success: true, comment: rows[0] });
  } catch (error) {
    console.error("Error creating comment:", error);
    return Response.json({ error: "Failed to create comment" }, { status: 500 });
  }
}


