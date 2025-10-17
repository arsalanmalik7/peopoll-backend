import sql from "../../utils/sql";

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const pollId = searchParams.get("pollId");

        // Fetch poll
        const pollResult = await sql`SELECT * FROM polls WHERE id = ${pollId}`;
        const poll = pollResult[0];
        if (!poll) {
            return Response.json({ error: "Poll not found" }, { status: 404 });
        }

        // Get poll responses along with user data
        const responses = await sql`
            SELECT pr.*, au.dob, au.gender
            FROM poll_responses pr
            LEFT JOIN auth_users au ON pr.user_id = au.id
            WHERE pr.poll_id = ${pollId}
        `;

        // ✅ Parse poll options safely
        let optionsData;
        try {
            optionsData =
                typeof poll.options === "string" ? JSON.parse(poll.options) : poll.options;
        } catch (e) {
            console.error("Invalid options JSON:", e);
            optionsData = {};
        }

        // ✅ Handle nested structure like { "options": ["a", "b"] } or simple array/object
        let optionsList = [];
        if (Array.isArray(optionsData)) {
            optionsList = optionsData;
        } else if (Array.isArray(optionsData.options)) {
            optionsList = optionsData.options;
        } else if (typeof optionsData === "object") {
            optionsList = Object.keys(optionsData);
        }

        // ✅ Initialize counts
        const counts = {};
        optionsList.forEach((opt) => {
            const key = typeof opt === "string" ? opt.toLowerCase() : String(opt).toLowerCase();
            counts[key] = 0;
        });

        // ✅ Initialize breakdowns
        const ageGroups = {
            "18-24": {},
            "25-34": {},
            "35-44": {},
            "45-54": {},
            "55+": {},
        };

        const genderGroups = {
            male: {},
            female: {},
            other: {},
            unknown: {},
        };

        optionsList.forEach((opt) => {
            const key = typeof opt === "string" ? opt.toLowerCase() : String(opt).toLowerCase();
            Object.keys(ageGroups).forEach((ag) => (ageGroups[ag][key] = 0));
            Object.keys(genderGroups).forEach((g) => (genderGroups[g][key] = 0));
        });

        // ✅ Helper to calculate age group
        const calculateAgeGroup = (dob) => {
            if (!dob) return "unknown";
            const birthDate = new Date(dob);
            const age = new Date().getFullYear() - birthDate.getFullYear();
            if (age < 25) return "18-24";
            if (age < 35) return "25-34";
            if (age < 45) return "35-44";
            if (age < 55) return "45-54";
            return "55+";
        };

        // ✅ Count responses
        responses.forEach((r) => {
            const answer = r.response_data?.answer?.toLowerCase();
            if (!answer || !counts.hasOwnProperty(answer)) return;

            // Overall count
            counts[answer] += 1;

            // Age group
            const ageGroup = calculateAgeGroup(r.dob);
            if (ageGroups[ageGroup]?.[answer] !== undefined) {
                ageGroups[ageGroup][answer] += 1;
            }

            // Gender
            const gender = r.gender?.toLowerCase() || "unknown";
            if (genderGroups[gender]?.[answer] !== undefined) {
                genderGroups[gender][answer] += 1;
            }
        });

        // ✅ Compute overall insights
        const totalResponses = responses.length;
        const insights = {};
        Object.keys(counts).forEach((key) => {
            insights[key] =
                totalResponses > 0
                    ? ((counts[key] / totalResponses) * 100).toFixed(1) + "%"
                    : "0%";
        });

        // ✅ Compute age group percentages
        const ageInsights = {};
        Object.keys(ageGroups).forEach((group) => {
            const groupTotal = Object.values(ageGroups[group]).reduce((a, b) => a + b, 0);
            ageInsights[group] = {};
            Object.keys(ageGroups[group]).forEach((ans) => {
                ageInsights[group][ans] =
                    groupTotal > 0
                        ? ((ageGroups[group][ans] / groupTotal) * 100).toFixed(1) + "%"
                        : "0%";
            });
        });

        // ✅ Compute gender percentages
        const genderInsights = {};
        Object.keys(genderGroups).forEach((g) => {
            const total = Object.values(genderGroups[g]).reduce((a, b) => a + b, 0);
            genderInsights[g] = {};
            Object.keys(genderGroups[g]).forEach((ans) => {
                genderInsights[g][ans] =
                    total > 0
                        ? ((genderGroups[g][ans] / total) * 100).toFixed(1) + "%"
                        : "0%";
            });
        });

        // ✅ Final response
        return Response.json({
            poll,
            totalResponses,
            insights,
            ageInsights,
            genderInsights,
        });
    } catch (error) {
        console.error(error, "error");
        return Response.json({ error: error.message }, { status: 500 });
    }
}
