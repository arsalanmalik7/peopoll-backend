import sql from "../../../utils/sql";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const emailFromQuery = searchParams.get("email");
    const authHeader = request.headers.get("Authorization");
    const bearer = authHeader && authHeader.startsWith("Bearer ") ? authHeader.replace("Bearer ", "").trim() : null;

    

    if (bearer && !emailFromQuery) {
      const sessions = await sql`
        SELECT u.id, u.email, u.dob, u.gender, u.followers, u.following
        FROM auth_sessions s
        JOIN auth_users u ON s."userId" = u.id
        WHERE s."sessionToken" = ${bearer} AND s.expires > NOW()
      `;
      if (sessions.length === 0) return Response.json({ error: "Invalid or expired token" }, { status: 401 });
      return Response.json({ user: sessions[0] });
    }

    const email = emailFromQuery;
    if (!email) return Response.json({ error: "Provide ?email= or Bearer token" }, { status: 400 });

    console.log("Fetching user with email:", email);
    const rows = await sql`
      SELECT id, email, dob, gender, followers, following
      FROM auth_users
      WHERE email = ${email}
    `;

    console.log(rows, "rows");

    if (rows.length === 0) {
      return Response.json({ error: "User not found" }, { status: 404 });
    }

  
    return Response.json({ user: rows[0] });
  } catch (error) {
    console.error("Error fetching user:", error);
    return Response.json({ error: "Failed to fetch user" }, { status: 500 });
  }
}


