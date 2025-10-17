import sql from "../../../utils/sql";

export async function POST(request) {
  try {
    const { followerId, followedId } = await request.json();

    console.log("Follower ID:", followerId);
    console.log("Followed ID:", followedId);

    if (!followerId || !followedId) {
      return Response.json(
        { error: "Both followerId and followedId are required" },
        { status: 400 }
      );
    }

    // --- Add followedId to follower's 'following' array ---
    await sql`
      UPDATE auth_users
      SET following = array_append(following, ${followedId})
      WHERE id = ${followerId}
      AND NOT (${followedId} = ANY(following));
    `;

    // --- Add followerId to followed user's 'followers' array ---
    await sql`
      UPDATE auth_users
      SET followers = array_append(followers, ${followerId})
      WHERE id = ${followedId}
      AND NOT (${followerId} = ANY(followers));
    `;

    return Response.json(
      { message: "User followed successfully" },
      { status: 200 }
    );
  } catch (error) {
    console.error("Follow user error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}
