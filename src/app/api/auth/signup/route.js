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
    const { email, password, dob, gender } = await request.json();

    if (!email || !password || !dob || !gender) {
      return json(request, { error: 'email, password, dob, and gender are required' }, 400);
    }

    if (password.length < 6) {
      return json(request, { error: 'Password must be at least 6 characters long' }, 400);
    }

    // Check if user already exists
    const existingUsers = await sql`
      SELECT * FROM auth_users WHERE email = ${email}
    `;

    if (existingUsers.length > 0) {
      return json(request, { error: 'User already exists with this email' }, 409);
    }

    // Create user directly in auth_users table with email and password only
    const authUsers = await sql`
      INSERT INTO auth_users (email, password, dob, gender)
      VALUES (${email}, ${password}, ${dob}, ${gender})
      RETURNING id, email
    `;

    const authUser = authUsers[0];

    return json(request, {
      success: true,
      user: {
        id: authUser.id,
        email: authUser.email
      }
    });

  } catch (error) {
    console.error('Sign up error:', error);
    return json(request, { error: 'Internal server error' }, 500);
  }
}


