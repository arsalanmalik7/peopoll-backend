import sql from "../../utils/sql";

export async function POST(request) {
  try {
    // Authenticate via Bearer token (consistent with /api/auth/signin)
    const authHeader = request.headers.get("Authorization");
    const bearer = authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.replace("Bearer ", "").trim()
      : null;

    if (!bearer) {
      return Response.json({ error: "Authentication required" }, { status: 401 });
    }

    // Resolve the session to a user email
    const sessionRows = await sql`
      SELECT u.id as auth_user_id, u.email
      FROM auth_sessions s
      JOIN auth_users u ON s."userId" = u.id
      WHERE s."sessionToken" = ${bearer} AND s.expires > NOW()
    `;

    if (sessionRows.length === 0) {
      return Response.json({ error: "Invalid or expired token" }, { status: 401 });
    }

    const email = sessionRows[0].email;
    // Use auth_users directly (no separate users table required)
    const userId = sessionRows[0].auth_user_id;
    const body = await request.json();
    const { question, type, options, category, hashtags, mediaUrl, mediaType, mediaBase64, backgroundColor, isPublic = true } = body;
    // Ensure schema supports background color on polls
    await sql`ALTER TABLE polls ADD COLUMN IF NOT EXISTS background_color TEXT`;

    if (!question || !type || !category) {
      return Response.json(
        { error: "Missing required fields: question, type, category" },
        { status: 400 },
      );
    }
    const categoryResult = await sql`
      SELECT id FROM categories WHERE name = ${category}
    `;
    if (categoryResult.length === 0) {
      return Response.json({ error: "Invalid category" }, { status: 400 });
    }
    const categoryId = categoryResult[0].id;
    let optionsData = null;
    if (type === "multiple_choice" && options && options.length > 0) {
      optionsData = { options: options.filter((opt) => opt.trim().length > 0) };
    } else if (type === "yes_no") {
      optionsData = { yes: "Yes", no: "No" };
    }
    // Derive media to store as Base64 data URL string
    let storedMediaUrl = null;
    let storedMediaType = mediaType || null;

    try {
      if (mediaBase64) {
        if (typeof mediaBase64 === 'string' && mediaBase64.startsWith('data:')) {
          storedMediaUrl = mediaBase64;
          const match = /^data:([^;]+);base64,/.exec(mediaBase64);
          if (match) {
            storedMediaType = match[1];
          }
        } else if (typeof mediaBase64 === 'string' && mediaBase64.length > 0) {
          const mt = storedMediaType || 'application/octet-stream';
          storedMediaUrl = `data:${mt};base64,${mediaBase64}`;
        }
      } else if (mediaUrl) {
        if (typeof mediaUrl === 'string' && mediaUrl.startsWith('data:')) {
          storedMediaUrl = mediaUrl;
          const match = /^data:([^;]+);base64,/.exec(mediaUrl);
          if (match) {
            storedMediaType = match[1];
          }
        } else if (typeof mediaUrl === 'string' && /^https?:\/\//.test(mediaUrl)) {
          // Fetch remote media and convert to base64 data URL
          const resp = await fetch(mediaUrl);
          if (resp.ok) {
            const arrayBuf = await resp.arrayBuffer();
            const buf = Buffer.from(arrayBuf);
            const mt = storedMediaType || resp.headers.get('content-type') || 'application/octet-stream';
            storedMediaType = mt;
            storedMediaUrl = `data:${mt};base64,${buf.toString('base64')}`;
          }
        } else {
          // Unknown format; store as-is
          storedMediaUrl = mediaUrl;
        }
      }
    } catch {}

    const poll = await sql`
      INSERT INTO polls (
        user_id, 
        category_id, 
        question, 
        poll_type, 
        options, 
        media_url, 
        media_type,
        hashtags, 
        background_color,
        is_public
      )
      VALUES (
        ${userId}, 
        ${categoryId}, 
        ${question}, 
        ${type}, 
        ${optionsData ? JSON.stringify(optionsData) : null}, 
        ${storedMediaUrl}, 
        ${storedMediaType},
        ${hashtags || []},   -- pass array directly
        ${backgroundColor || null},
        ${isPublic}
      )
      RETURNING *
    `;
    const fullPoll = await sql`
      SELECT 
        p.*,
        NULL::text as creator_name,
        NULL::text as creator_username,
        NULL::text as creator_avatar,
        false as creator_verified,
        u.email as creator_email,
        c.name as category_name,
        c.color as category_color
      FROM polls p
      LEFT JOIN auth_users u ON p.user_id = u.id
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.id = ${poll[0].id}
    `;
    const formattedPoll = {
      id: fullPoll[0].id,
      question: fullPoll[0].question,
      type: fullPoll[0].poll_type,
      category: fullPoll[0].category_name,
      backgroundColor: fullPoll[0].background_color || fullPoll[0].category_color || null,
      creator: {
        name: fullPoll[0].creator_name,
        username: fullPoll[0].creator_username,
        avatar: fullPoll[0].creator_avatar,
        verified: fullPoll[0].creator_verified,
        email: fullPoll[0].creator_email,
      },
      media: fullPoll[0].media_url
        ? { type: fullPoll[0].media_type, url: fullPoll[0].media_url }
        : null,
      responses: fullPoll[0].total_responses,
      options: fullPoll[0].options?.options || [],
      hashtags: fullPoll[0].hashtags || [], // Parse hashtags back into an array
      demographics: {},
      tags: fullPoll[0].hashtags || [], // Parse tags back into an array
      createdAt: fullPoll[0].created_at,
    };
    return Response.json({ success: true, poll: formattedPoll });
  } catch (error) {
    console.error("Error creating poll:", error);
    return Response.json({ error: "Failed to create poll" }, { status: 500 });
  }
}


