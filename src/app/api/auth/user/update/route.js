import sql from "../../../utils/sql";

export async function POST(request) {
    try {
        const { id, email, password, dob, gender } = await request.json();

        if (!id) {
            return Response.json({ error: "User ID is required" }, { status: 400 });
        }

        const user = await sql`SELECT id FROM auth_users WHERE id = ${id}`;

        if(user.length === 0) {
            return Response.json({ error: "User not found" }, { status: 404 });
        }

        // Update user fields dynamically
        await sql`
    UPDATE auth_users
    SET 
        email = COALESCE(${email}, email),
        password = COALESCE(${password}, password),
        dob = COALESCE(${dob}, dob),
        gender = COALESCE(${gender}, gender)
    WHERE id = ${id}
    `;


        const updatedUser = await sql`SELECT id, email, dob, gender FROM auth_users WHERE id = ${id}`;

        return Response.json({
            message: "User updated successfully",
            user: updatedUser[0]
        });
    } catch (error) {
        console.error(error);
        return Response.json({ error: error.message }, { status: 500 });
    }
}
