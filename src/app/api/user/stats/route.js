import sql from "../../utils/sql";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const email = searchParams.get('email');

    if (!email) {
      return Response.json({ error: "Missing email parameter" }, { status: 400 });
    }

    // First, let's check what tables exist and their structure
    console.log("Fetching stats for email:", email);
    
    // Resolve: required email -> numeric user id
    const userRows = await sql`
      SELECT * FROM auth_users WHERE email = ${email} LIMIT 1
    `;

    console.log("User rows:", userRows);
    if (userRows.length === 0) {
      console.log("User not found for email:", email);
      return Response.json({ error: "User not found" }, { status: 404 });
    }
    const resolvedUserId = userRows[0].id;
    
    // Debug: Check what's in auth_users table
    const authUsers = await sql`
      SELECT id, email FROM auth_users ORDER BY id
    `;
    console.log("All auth_users:", authUsers);
                                                          
    // Debug: Check all polls to see user_ids
    const allPolls = await sql`
      SELECT id, user_id, question FROM polls ORDER BY id DESC LIMIT 5
    `;
    console.log("Recent polls with user_ids:", allPolls);

    // Get polls created by user (using user_id not creator_id based on the create endpoint)
    const pollsCreated = await sql`
      SELECT COUNT(*) as count FROM polls WHERE user_id = ${resolvedUserId}
    `;
    console.log("Polls created for email", email, ":", pollsCreated);

    // Get polls answered by user
    const pollsAnswered = await sql`
      SELECT COUNT(*) as count FROM poll_responses WHERE user_id = ${resolvedUserId}
    `;
    console.log("Polls answered:", pollsAnswered);

    // Get polls saved by user
    const pollsSaved = await sql`
      SELECT COUNT(*) as count FROM poll_saves WHERE user_id = ${resolvedUserId}
    `;
    console.log("Polls saved:", pollsSaved);

    // Get recent polls created by user (for display)
    const recentPolls = await sql`
      SELECT 
        p.id,
        p.question,
        c.name as category,
        p.created_at,
        COALESCE(p.total_responses, 0) as responses
      FROM polls p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.user_id = ${resolvedUserId}
      ORDER BY p.created_at DESC 
      
    `;
    console.log("Recent polls for email:", recentPolls);

    const stats = {
      pollsCreated: parseInt(pollsCreated[0]?.count || 0),
      pollsAnswered: parseInt(pollsAnswered[0]?.count || 0),
      pollsSaved: parseInt(pollsSaved[0]?.count || 0),
      followers: 0, // TODO: implement followers system
      following: 0, // TODO: implement following system
      influenceScore: Math.min(100, Math.floor((parseInt(pollsCreated[0]?.count || 0) * 2) + (parseInt(pollsAnswered[0]?.count || 0) * 0.5))),
    };

    // Format recent polls
    const formattedRecentPolls = recentPolls.map(poll => ({
      id: poll.id.toString(),
      question: poll.question,
      responses: parseInt(poll.responses || 0),
      category: poll.category || 'General',
      timeAgo: getTimeAgo(poll.created_at),
    }));

    return Response.json({ 
      success: true,
      stats,
      recentPolls: formattedRecentPolls
    });
  } catch (error) {
    console.error("Error fetching user stats:", error);
    return Response.json({ error: "Failed to fetch user stats" }, { status: 500 });
  }
}

// Helper function to calculate time ago
function getTimeAgo(date) {
  const now = new Date();
  const pollDate = new Date(date);
  const diffInSeconds = Math.floor((now - pollDate) / 1000);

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
