import sql from "../../utils/sql";


export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const email = searchParams.get("email");
        const authHeader = request.headers.get("Authorization");
        const bearer = authHeader && authHeader.startsWith("Bearer ") ? authHeader.replace("Bearer ", "").trim() : null;

        console.log("bearer", bearer);

        let sessions = [];

        const userProfile = await sql`
            SELECT id, email, dob, gender, followers, following
            FROM auth_users
            WHERE email = ${email}
        `;

        if (bearer) {
             sessions = await sql`
        SELECT u.id, u.email, u.dob, u.gender, u.followers, u.following
        FROM auth_sessions s
        JOIN auth_users u ON s."userId" = u.id
        WHERE s."sessionToken" = ${bearer} AND s.expires > NOW()
      `;
            if (sessions.length === 0) return Response.json({ error: "Invalid or expired token" }, { status: 401 });

        }

        const isFollowing = sessions.length > 0 && sessions[0].following.includes(userProfile[0].id);

        return Response.json({ user: userProfile[0], isFollowing });
    } catch (error) {
        console.log(error);
        return new Response(JSON.stringify({ message: error }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
        });
    }
}