import sql from "../../../utils/sql";

export async function POST(request) {
  try {
    const { followerId, followingId } = await request.json();

    if (!followerId || !followingId) {
      return new Response(
        JSON.stringify({ message: "followerId and followingId are required" }),
        { status: 400 }
      );
    }

    // Remove followingId from follower's following array
    await sql`
      UPDATE auth_users
      SET following = array_remove(following, ${followingId})
      WHERE id = ${followerId};
    `;

    // Remove followerId from following user's followers array
    await sql`
      UPDATE auth_users
      SET followers = array_remove(followers, ${followerId})
      WHERE id = ${followingId};
    `;

    const updatedUser = await sql`
      SELECT id, email, dob, gender, followers, following
      FROM auth_users
      WHERE id = ${followerId}
    `;

    return new Response(
      JSON.stringify({ message: "User unfollowed successfully", user: updatedUser[0] }),
      { status: 200 }
    );
  } catch (error) {
    console.error("Unfollow error:", error);
    return new Response(JSON.stringify({ message: error.message }), { status: 500 });
  }
}
