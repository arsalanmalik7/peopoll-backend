import sql from "../../utils/sql";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get("limit")) || 10;

    // This handles both JSONB and text[] hashtag formats safely
    const rows = await sql`
      WITH tags AS (
        SELECT LOWER(TRIM(tag)) AS tag
        FROM polls p,
        LATERAL (
          SELECT UNNEST(
            CASE 
              WHEN jsonb_typeof(p.hashtags) = 'array' THEN 
                ARRAY(SELECT jsonb_array_elements_text(p.hashtags))
              WHEN pg_typeof(p.hashtags) = 'text[]'::regtype THEN 
                p.hashtags
              ELSE ARRAY[]::text[]
            END
          ) AS tag
        ) t
        WHERE p.is_public = true AND p.hashtags IS NOT NULL
      )
      SELECT tag, COUNT(*) AS count
      FROM tags
      WHERE LENGTH(tag) > 0
      GROUP BY tag
      ORDER BY count DESC
      LIMIT ${limit}
    `;

    const hashtags = rows.map(r => ({
      tag: r.tag.startsWith('#') ? r.tag : `#${r.tag}`,
      count: parseInt(r.count || 0),
      trending: true,
    }));

    return Response.json({ hashtags });
  } catch (error) {
    console.error("Error fetching trending hashtags:", error);
    return Response.json({ error: "Failed to fetch trending hashtags" }, { status: 500 });
  }
}
