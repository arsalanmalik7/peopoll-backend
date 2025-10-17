import sql from "../../utils/sql";

export async function POST(request) {
  try {
    const body = await request.json();
    const { pollId, userId, answer, userLocation, userAgeGroup, userGender } = body;

    if (!pollId || !userId || !answer) {
      return Response.json(
        { error: 'Missing required fields: pollId, userId, answer' },
        { status: 400 }
      );
    }

    // Ensure table and columns exist
    await sql`
      CREATE TABLE IF NOT EXISTS poll_responses (
        id SERIAL PRIMARY KEY,
        poll_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        response_data JSONB NOT NULL,
        user_location TEXT,
        user_age_group TEXT,
        user_gender TEXT,
        created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW()
      )
    `;
    await sql`ALTER TABLE poll_responses ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW()`;
    await sql`ALTER TABLE poll_responses ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW()`;

    const existingResponse = await sql`
      SELECT id,
             COALESCE(updated_at, created_at, NOW()) AS last_activity
      FROM poll_responses 
      WHERE poll_id = ${pollId} AND user_id = ${userId}
      LIMIT 1
    `;

    let response;
    if (existingResponse.length === 0) {
      // First time responding: insert and increment total_responses
      response = await sql`
        INSERT INTO poll_responses (poll_id, user_id, response_data, user_location, user_age_group, user_gender)
        VALUES (${pollId}, ${userId}, ${JSON.stringify({ answer })}, ${userLocation}, ${userAgeGroup}, ${userGender})
        RETURNING *
      `;

      await sql`
        UPDATE polls 
        SET total_responses = total_responses + 1,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ${pollId}
      `;
    } else {
      // Already responded: allow changing answer only after 24 hours
      const row = existingResponse[0];
      const lastTime = new Date(row.last_activity || Date.now());
      const msSince = Date.now() - lastTime.getTime();
      const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
      if (msSince < TWENTY_FOUR_HOURS) {
        const hoursLeft = Math.ceil((TWENTY_FOUR_HOURS - msSince) / (60 * 60 * 1000));
        return Response.json(
          { error: `You can change your response after 24 hours. Try again in ${hoursLeft}h.` },
          { status: 429 }
        );
      }

      response = await sql`
        UPDATE poll_responses
        SET response_data = ${JSON.stringify({ answer })},
            user_location = ${userLocation},
            user_age_group = ${userAgeGroup},
            user_gender = ${userGender},
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ${row.id}
        RETURNING *
      `;
      // Do NOT increment total_responses on update
    }

  const demographics = await getPollDemographics(pollId);

    return Response.json({
      success: true,
      response: response[0],
      ...demographics
    });
  } catch (error) {
    console.error('Error submitting poll response:', error);
    return Response.json(
      { error: 'Failed to submit response' },
      { status: 500 }
    );
  }
}

async function getPollDemographics(pollId) {
  try {
    const responses = await sql`
      SELECT response_data, user_age_group, user_gender 
      FROM poll_responses 
      WHERE poll_id = ${pollId}
    `;

    const counts = {};
    const total = responses.length;
    if (total > 0) {
      responses.forEach(response => {
        const answer = response.response_data.answer;
        counts[answer] = (counts[answer] || 0) + 1;
      });
    }

    const demographics = {};
    Object.keys(counts).forEach(key => {
      demographics[key] = Math.round((counts[key] / total) * 100);
    });

    return { demographics, demographicsCounts: counts, totalResponses: total };
  } catch (error) {
    console.error('Error calculating demographics:', error);
    return { demographics: {}, demographicsCounts: {}, totalResponses: 0 };
  }
}


