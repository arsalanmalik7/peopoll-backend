import sql from "../../../utils/sql";

export async function POST(request) {
  try {
    const { password } = await request.json();

    if (!password) {
      return Response.json({ error: "Password is required" }, { status: 400 });
    }

    const authHeader = request.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return Response.json({ error: "Missing bearer token" }, { status: 401 });
    }
    const token = authHeader.replace("Bearer ", "").trim();

    const sessionRows = await sql`
      SELECT u.id, u.email
      FROM auth_sessions s
      JOIN auth_users u ON s."userId" = u.id
      WHERE s."sessionToken" = ${token} AND s.expires > NOW()
    `;

    if (sessionRows.length === 0) {
      return Response.json({ error: "Invalid or expired token" }, { status: 401 });
    }

    const { id, email } = sessionRows[0];

    const rows = await sql`
      UPDATE auth_users
      SET password = ${password}
      WHERE id = ${id}
      RETURNING id, email
    `;

    return Response.json({ message: "User updated successfully", user: rows[0] });
  } catch (error) {
    console.error("Error creating user:", error);
    return Response.json({ error: "Failed to create user" }, { status: 500 });
  }
}


