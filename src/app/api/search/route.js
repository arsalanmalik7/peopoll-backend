import sql from "../utils/sql";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    const limit = parseInt(searchParams.get("limit")) || 10;

    if (!q) {
      return Response.json({ polls: [], users: [], hashtags: [] });
    }

    // Polls by question ILIKE
    const pollsRows = await sql`
      SELECT p.*, c.name AS category_name, c.color AS category_color
      FROM polls p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.is_public = true AND p.question ILIKE ${"%" + q + "%"}
      ORDER BY p.created_at DESC
      LIMIT ${limit}
    `;

    const polls = pollsRows.map(p => ({
      id: p.id,
      question: p.question,
      type: p.poll_type,
      category: p.category_name,
      responses: p.total_responses,
      media: p.media_url ? { type: p.media_type, url: p.media_url } : null,
    }));

    // Users by email (or later by username/name if present)
    const usersRows = await sql`
      SELECT id, email FROM auth_users WHERE email ILIKE ${"%" + q + "%"} ORDER BY id ASC LIMIT ${limit}
    `;
    const users = usersRows.map(u => ({ id: u.id, email: u.email }));

    // Hashtags match
    const tagsRows = await sql`
      WITH tags AS (
        -- jsonb array branch
        SELECT LOWER(TRIM(x)) AS tag
        FROM polls p,
        LATERAL jsonb_array_elements_text(p.hashtags) AS t(x)
        WHERE p.is_public = true AND p.hashtags IS NOT NULL AND pg_typeof(p.hashtags) = 'jsonb'::regtype
        UNION ALL
        -- text[] array branch
        SELECT LOWER(TRIM(x)) AS tag
        FROM polls p,
        LATERAL unnest(p.hashtags) AS t(x)
        WHERE p.is_public = true AND p.hashtags IS NOT NULL AND pg_typeof(p.hashtags) = 'text[]'::regtype
      )
      SELECT tag, COUNT(*) AS count
      FROM tags
      WHERE tag ILIKE ${"%" + q.replace(/^#/, "") + "%"}
      GROUP BY tag
      ORDER BY count DESC
      LIMIT ${limit}
    `;
    const hashtags = tagsRows.map(r => ({ tag: r.tag.startsWith('#') ? r.tag : `#${r.tag}`, count: parseInt(r.count || 0) }));

    return Response.json({ polls, users, hashtags });
  } catch (error) {
    console.error("Error during search:", error);
    return Response.json({ error: "Failed to perform search" }, { status: 500 });
  }
}


