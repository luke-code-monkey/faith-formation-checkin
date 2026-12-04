// Cloudflare Pages Function: /api/roster
// Fetches the SharePoint Excel workbook server-side to bypass browser CORS restrictions.
const SHAREPOINT_DOWNLOAD_URL = "https://resec-my.sharepoint.com/:x:/g/personal/kkleintank_res-ec_org/IQD1Axg4WHU7TKHDLpIFXBhVAZJ23bZM4LWXYJawHRU3g-E?download=1";

export async function onRequestGet() {
  try {
    const upstream = await fetch(SHAREPOINT_DOWNLOAD_URL, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; FaithFormationCheckIn/1.0)"
      }
    });

    const contentType = (upstream.headers.get("content-type") || "").toLowerCase();

    if (!upstream.ok) {
      return new Response(
        JSON.stringify({ error: `SharePoint returned HTTP ${upstream.status}.` }),
        { status: upstream.status, headers: { "Content-Type": "application/json" } }
      );
    }

    if (contentType.includes("text/html")) {
      return new Response(
        JSON.stringify({
          error: "SharePoint returned a sign-in page instead of the Excel file. Ensure the sharing link is set to 'Anyone with the link can view'."
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }

    const data = await upstream.arrayBuffer();
    return new Response(data, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Cache-Control": "no-store"
      }
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "Failed to reach SharePoint: " + err.message }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }
}
