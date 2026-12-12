// A zero-row PostgREST read exercises the database without retrieving user data.
// Don't log URLs, response bodies, upstream errors or keys in public Actions logs.
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
const base = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();

function isPublicKey(value) {
  if (value?.startsWith("sb_publishable_")) return true;
  try {
    const payload = Buffer.from(value.split(".")[1], "base64url").toString();
    return JSON.parse(payload).role === "anon";
  } catch {
    return false;
  }
}

async function probe() {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(base ?? "") || !isPublicKey(key)) {
    throw new Error("Check the Supabase project URL and public key settings.");
  }

  const url = new URL("/rest/v1/households?select=id&limit=0", base);
  const started = Date.now();
  for (let attempt = 1; attempt <= 3; attempt++) {
    const result = await fetch(url, {
      headers: { apikey: key, "User-Agent": "Pantry-Database-Health/1.0" },
      signal: AbortSignal.timeout(10000),
      redirect: "error",
      cache: "no-store",
    }).catch(() => null);
    if (result?.status === 200) {
      const rows = await result.json().catch(() => null);
      if (!Array.isArray(rows) || rows.length) throw new Error("Unexpected zero-row response.");
      console.log(`Database check passed in ${Date.now() - started} ms (attempt ${attempt}).`);
      return;
    }
    const reason = result ? `HTTP ${result.status}` : "network error or timeout";
    console.warn(`Attempt ${attempt}: ${reason}`);
    if (result && result.status < 500 && ![408, 429].includes(result.status)) break;
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, attempt * 2000));
  }
  throw new Error("Database check failed. Inspect Supabase project health and Data API permissions.");
}

probe().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
