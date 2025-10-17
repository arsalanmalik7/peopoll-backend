import sql from "../../utils/sql";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return Response.json({ error: "Missing userId parameter" }, { status: 400 });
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

    // Get all saved poll IDs for this user
    const savedPolls = await sql`
      SELECT poll_id FROM poll_saves WHERE user_id = ${userId}
    `;

    // Return as an object with pollId as key and true as value for easy lookup
    const savedPollsMap = {};
    savedPolls.forEach(row => {
      savedPollsMap[row.poll_id] = true;
    });

    return Response.json({ savedPolls: savedPollsMap });
  } catch (error) {
    console.error("Error fetching saved polls:", error);
    return Response.json({ error: "Failed to fetch saved polls" }, { status: 500 });
  }
}
