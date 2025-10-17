import sql from "../../utils/sql";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get("limit")) || 3;

    const rows = await sql`
      SELECT 
        au.id AS user_id,
        au.email AS email,
        COUNT(p.id) AS polls_created
      FROM auth_users au
      LEFT JOIN polls p ON p.user_id = au.id AND p.is_public = true
      GROUP BY au.id, au.email
      ORDER BY polls_created DESC NULLS LAST, au.id ASC
      LIMIT ${limit}
    `;

    const creators = rows.map(r => ({
      id: r.user_id,
      name: null,
      username: null,
      avatar: null,
      verified: false,
      email: r.email,
      polls: parseInt(r.polls_created || 0),
    }));

    return Response.json({ creators });
  } catch (error) {
    console.error("Error fetching top creators:", error);
    return Response.json({ error: "Failed to fetch top creators" }, { status: 500 });
  }
}


