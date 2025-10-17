import sql from "../../utils/sql";

function buildCorsHeaders(request) {
  const origin = request.headers.get('origin') || '*';
  const requestedMethod = request.headers.get('access-control-request-method');
  const requestedHeaders = request.headers.get('access-control-request-headers');
  const allowedOrigins = [
    'http://localhost:5173',
    'http://localhost:3000',
    'http://localhost:5001',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:3000',
  ];
  const isAllowed = allowedOrigins.includes(origin);
  const allowOrigin = origin;
  const headers = {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': requestedMethod ? `${requestedMethod}, OPTIONS` : 'POST, OPTIONS',
    'Access-Control-Allow-Headers': requestedHeaders || 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
  if (isAllowed) {
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return headers;
}

function json(request, body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...buildCorsHeaders(request) }
  });
}

export async function OPTIONS(request) {
  return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
}

export async function POST(request) {
  try {
    const { email, password } = await request.json();

    if (!email || !password) {
      return json(request, { error: "Email and password are required" }, 400);
    }

    // Authenticate against auth_users only
    const rows = await sql`
      SELECT id, email, password
      FROM auth_users
      WHERE email = ${email}
    `;

    if (rows.length === 0) return json(request, { error: "Invalid credentials" }, 401);

    const user = rows[0];
    if (user.password !== password) return json(request, { error: "Invalid credentials" }, 401);

    // Create a simple bearer token (store in auth_sessions)
    const sessionToken = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    await sql`
      INSERT INTO auth_sessions ("userId", expires, "sessionToken")
      VALUES (${user.id}, ${expires.toISOString()}, ${sessionToken})
    `;

    return json(request, {
      success: true,
      token: sessionToken,
      tokenType: "Bearer",
      user: { id: user.id, email: user.email }
    });
  } catch (error) {
    console.error("Sign in error:", error);
    return json(request, { error: "Internal server error" }, 500);
  }
}
