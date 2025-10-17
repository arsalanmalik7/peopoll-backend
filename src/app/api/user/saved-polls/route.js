import sql from "../../utils/sql";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return Response.json({ error: "Missing userId parameter" }, { status: 400 });
    }

    console.log("Fetching saved polls for userId:", userId);

    // Get saved polls with full poll details
    const savedPolls = await sql`
      SELECT 
        p.id,
        p.question,
        p.poll_type,
        p.options,
        p.created_at,
        p.total_responses,
        c.name as category,
        c.color as category_color,
        au.email as creator_email,
        ps.created_at as saved_at
      FROM poll_saves ps
      JOIN polls p ON ps.poll_id = p.id
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN auth_users au ON p.user_id = au.id
      WHERE ps.user_id = ${userId}
      ORDER BY ps.created_at DESC
    `;

    console.log("Found saved polls:", savedPolls);

    // Format the polls for frontend
    const formattedPolls = savedPolls.map(poll => ({
      id: poll.id.toString(),
      question: poll.question,
      responses: parseInt(poll.total_responses || 0),
      category: poll.category || 'General',
      timeAgo: getTimeAgo(poll.saved_at),
      creator: {
        email: poll.creator_email || 'Unknown'
      }
    }));

    return Response.json({ 
      success: true,
      savedPolls: formattedPolls
    });
  } catch (error) {
    console.error("Error fetching saved polls:", error);
    return Response.json({ error: "Failed to fetch saved polls" }, { status: 500 });
  }
}

// Helper function to calculate time ago
function getTimeAgo(date) {
  const now = new Date();
  const savedDate = new Date(date);
  const diffInSeconds = Math.floor((now - savedDate) / 1000);

  if (diffInSeconds < 60) {
    return 'Just now';
  } else if (diffInSeconds < 3600) {
    const minutes = Math.floor(diffInSeconds / 60);
    return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  } else if (diffInSeconds < 86400) {
    const hours = Math.floor(diffInSeconds / 3600);
    return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  } else if (diffInSeconds < 604800) {
    const days = Math.floor(diffInSeconds / 86400);
    return `${days} day${days > 1 ? 's' : ''} ago`;
  } else if (diffInSeconds < 2419200) {
    const weeks = Math.floor(diffInSeconds / 604800);
    return `${weeks} week${weeks > 1 ? 's' : ''} ago`;
  } else {
    const months = Math.floor(diffInSeconds / 2419200);
    return `${months} month${months > 1 ? 's' : ''} ago`;
  }
}
