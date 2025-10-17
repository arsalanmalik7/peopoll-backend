import sql from "../../utils/sql";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const limit = parseInt(searchParams.get("limit")) || 10;
    const offset = parseInt(searchParams.get("offset")) || 0;
    const userId = searchParams.get("userId");
    const type = searchParams.get("type"); // e.g., foryou | following (currently unused)

    let query = `
      SELECT 
        p.*,
        NULL::text as creator_name,
        NULL::text as creator_username,
        NULL::text as creator_avatar,
        false as creator_verified,
        au.id as user_id,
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

    if (category && category !== "all") {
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

    const formattedPolls = await Promise.all(
      polls.map(async (poll) => {
        // Parse JSON fields defensively
        let parsedHashtags = [];
        if (Array.isArray(poll.hashtags)) parsedHashtags = poll.hashtags;
        else if (typeof poll.hashtags === 'string') {
          try { parsedHashtags = JSON.parse(poll.hashtags); } catch { }
        }

        let parsedOptions = [];
        if (poll.options && typeof poll.options === 'object' && poll.options.options) {
          parsedOptions = poll.options.options;
        } else if (typeof poll.options === 'string') {
          try {
            const o = JSON.parse(poll.options);
            parsedOptions = o?.options || [];
          } catch { }
        }

        const userResponse = (await getUserPollResponse(userId, poll.id));


        return {
          id: poll.id,
          question: poll.question,
          type: poll.poll_type,
          category: poll.category_name,
          backgroundColor: poll.background_color || poll.category_color || null,
          myResponse:  await getUserPollResponse(userId, poll.id) || null,
          creator: {
            id: poll.user_id,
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
          ...(await getPollDemographics(poll.id)),
          tags: parsedHashtags,
        };
      }),
    );

    return Response.json({ polls: formattedPolls });
  } catch (error) {
    console.error("Error fetching polls:", error);
    return Response.json({ error: "Failed to fetch polls" }, { status: 500 });
  }
}

async function getPollDemographics(pollId) {
  try {
    const responses = await sql`
      SELECT response_data, user_age_group, user_gender 
      FROM poll_responses 
      WHERE poll_id = ${pollId}
    `;

    const counts = {};
    const total = responses.length;
    if (total > 0) {
      responses.forEach((response) => {
        const answer = response.response_data.answer;
        counts[answer] = (counts[answer] || 0) + 1;
      });
    }

    const demographics = {};
    Object.keys(counts).forEach((key) => {
      demographics[key] = Math.round((counts[key] / total) * 100);
    });

    // Keep backward compatibility: existing field 'demographics' stays as percentages
    // Add counts and total alongside
    return {
      demographics,
      demographicsCounts: counts,
      totalResponses: total,
    };
  } catch (error) {
    console.error("Error calculating demographics:", error);
    return { demographics: {}, demographicsCounts: {}, totalResponses: 0 };
  }
}

async function getUserPollResponse(userId, pollId) {
  const response = await sql`
    SELECT * FROM poll_responses WHERE user_id = ${userId} AND poll_id = ${pollId}
  `;
  return response[0];
};


