import sql from "../utils/sql";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get("limit")) || 50;
    const offset = parseInt(searchParams.get("offset")) || 0;
    const category = searchParams.get("category");

    let query = `
      SELECT 
        p.*,
        NULL::text as creator_name,
        NULL::text as creator_username,
        NULL::text as creator_avatar,
        false as creator_verified,
        au.email as creator_email,
        c.name as category_name,
        c.color as category_color
      FROM polls p
      LEFT JOIN auth_users au ON p.user_id = au.id
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.is_public = true
    `;
    const params = [];
    let paramCount = 0;

    if (category && category !== 'all') {
      paramCount++;
      query += ` AND c.name = $${paramCount}`;
      params.push(category);
    }

    query += ` ORDER BY p.created_at DESC`;

    paramCount++;
    query += ` LIMIT $${paramCount}`;
    params.push(limit);

    paramCount++;
    query += ` OFFSET $${paramCount}`;
    params.push(offset);

    const polls = await sql(query, params);

    const formattedPolls = polls.map((poll) => {
      let parsedHashtags = [];
      if (Array.isArray(poll.hashtags)) parsedHashtags = poll.hashtags;
      else if (typeof poll.hashtags === 'string') {
        try { parsedHashtags = JSON.parse(poll.hashtags); } catch {}
      }
      let parsedOptions = [];
      if (poll.options && typeof poll.options === 'object' && poll.options.options) {
        parsedOptions = poll.options.options;
      } else if (typeof poll.options === 'string') {
        try { const o = JSON.parse(poll.options); parsedOptions = o?.options || []; } catch {}
      }
      return {
        id: poll.id,
        question: poll.question,
        type: poll.poll_type,
        category: poll.category_name,
        backgroundColor: poll.background_color || poll.category_color || null,
        creator: {
          name: poll.creator_name,
          username: poll.creator_username,
          avatar: poll.creator_avatar,
          verified: poll.creator_verified,
          email: poll.creator_email,
        },
        media: poll.media_url ? { type: poll.media_type, url: poll.media_url } : null,
        responses: poll.total_responses,
        options: parsedOptions,
        hashtags: parsedHashtags,
        createdAt: poll.created_at,
      };
    });

    return Response.json({ polls: formattedPolls });
  } catch (error) {
    console.error('Error fetching polls (root):', error);
    return Response.json({ error: 'Failed to fetch polls' }, { status: 500 });
  }
}


