import sql from "../../utils/sql";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get("limit")) || 2;

    // Find the top creator by total polls created
    const topCreatorRows = await sql`
      SELECT p.user_id, COUNT(*) AS total
      FROM polls p
      WHERE p.is_public = true
      GROUP BY p.user_id
      ORDER BY total DESC
      LIMIT 1
    `;

    let rows = [];
    if (topCreatorRows.length > 0) {
      const topUserId = topCreatorRows[0].user_id;
      // Get this week's top 2 polls from the top creator by engagement
      rows = await sql`
        SELECT 
          p.*,
          c.name AS category_name,
          c.color AS category_color
        FROM polls p
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.is_public = true
          AND p.user_id = ${topUserId}
          AND p.created_at >= NOW() - INTERVAL '7 days'
        ORDER BY COALESCE(p.total_responses, 0) DESC, p.created_at DESC
        LIMIT ${limit}
      `;

      // Fallback: if no polls this week, take the top creator's most recent 2 polls overall
      if (rows.length === 0) {
        rows = await sql`
          SELECT 
            p.*,
            c.name AS category_name,
            c.color AS category_color
          FROM polls p
          LEFT JOIN categories c ON p.category_id = c.id
          WHERE p.is_public = true AND p.user_id = ${topUserId}
          ORDER BY COALESCE(p.total_responses, 0) DESC, p.created_at DESC
          LIMIT ${limit}
        `;
      }
    }

    const polls = rows.map(p => {
      let parsedHashtags = [];
      if (Array.isArray(p.hashtags)) parsedHashtags = p.hashtags; 
      else if (typeof p.hashtags === 'string') {
        try { parsedHashtags = JSON.parse(p.hashtags); } catch {}
      }
      let options = [];
      if (p.options && typeof p.options === 'object' && p.options.options) {
        options = p.options.options;
      } else if (typeof p.options === 'string') {
        try { const o = JSON.parse(p.options); options = o?.options || []; } catch {}
      }
      return {
        id: p.id,
        question: p.question,
        type: p.poll_type,
        category: p.category_name,
        backgroundColor: p.background_color || p.category_color || null,
        media: p.media_url ? { type: p.media_type, url: p.media_url } : null,
        responses: p.total_responses,
        options,
        hashtags: parsedHashtags,
        createdAt: p.created_at,
      };
    });

    return Response.json({ polls });
  } catch (error) {
    console.error("Error fetching popular polls:", error);
    return Response.json({ error: "Failed to fetch popular polls" }, { status: 500 });
  }
}


