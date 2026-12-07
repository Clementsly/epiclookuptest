/**
 * Cloudflare Worker — Backend Proxy pour EpicLookup+ (GitHub Pages)
 *
 * Variables d'environnement (Secrets Cloudflare) a configurer :
 *   EPIC_ACCOUNT_ID  : Account ID de ton compte bot Epic
 *   EPIC_DEVICE_ID   : Device ID du device_auth
 *   EPIC_SECRET      : Secret du device_auth
 *   ALLOWED_ORIGIN   : https://ton-pseudo.github.io (ou * pour tester)
 *
 * Endpoints Epic utilises :
 *   - OAuth device_auth (fortniteIOSGameClient)
 *   - /account/api/public/account/displayName/{name}
 *   - /account/api/public/account/{id}
 *   - /account/api/public/account/externalAuth/{type}/{id}
 *   - /affiliate/api/public/affiliates/slug/{sac}
 *   - /statsproxy/api/statsv2/account/{id}
 */

const CLIENT_BASIC = btoa("3446cd72694c4a4485d81b77adbb2141:9209d4a5e25a457fb9b07489d313b41a");

let cachedToken = null;
let tokenExpiresAt = 0;

async function getAccessToken(env) {
  if (cachedToken && Date.now() < tokenExpiresAt - 60_000) {
    return cachedToken;
  }
  const body = new URLSearchParams({
    grant_type: "device_auth",
    account_id: env.EPIC_ACCOUNT_ID,
    device_id: env.EPIC_DEVICE_ID,
    secret: env.EPIC_SECRET,
  });
  const res = await fetch("https://account-public-service-prod.ol.epicgames.com/account/api/oauth/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${CLIENT_BASIC}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!res.ok) throw new Error("Impossible d'obtenir un token Epic OAuth.");
  const data = await res.json();
  cachedToken = data.access_token;
  tokenExpiresAt = Date.now() + (data.expires_in || 3600) * 1000;
  return cachedToken;
}

async function resolveAccount(token, type, q) {
  const headers = { Authorization: `bearer ${token}` };
  let url = "";

  if (type === "displayName") {
    url = `https://account-public-service-prod.ol.epicgames.com/account/api/public/account/displayName/${encodeURIComponent(q)}`;
  } else if (type === "accountId") {
    url = `https://account-public-service-prod.ol.epicgames.com/account/api/public/account/${encodeURIComponent(q)}`;
  } else if (type === "sac") {
    const affRes = await fetch(
      `https://affiliate-public-service-prod.ol.epicgames.com/affiliate/api/public/affiliates/slug/${encodeURIComponent(q)}`,
      { headers }
    );
    if (!affRes.ok) return null;
    const aff = await affRes.json();
    if (!aff.id) return null;
    url = `https://account-public-service-prod.ol.epicgames.com/account/api/public/account/${encodeURIComponent(aff.id)}`;
  } else {
    const extMap = {
      psnName: ["psn", true],
      psnId: ["psn", false],
      xblName: ["xbl", true],
      xblId: ["xbl", false],
      steamId: ["steam", false],
      nintendoId: ["nintendo", false],
      twitch: ["twitch", true],
    };
    const [authType, isName] = extMap[type] || [];
    if (!authType) return null;
    const path = isName
      ? `https://account-public-service-prod.ol.epicgames.com/account/api/public/account/lookup/externalAuth?authType=${authType}&externalDisplayName=${encodeURIComponent(q)}`
      : `https://account-public-service-prod.ol.epicgames.com/account/api/public/account/lookup/externalAuth?authType=${authType}&externalAuthId=${encodeURIComponent(q)}`;
    const r = await fetch(path, { headers });
    if (!r.ok) return null;
    const list = await r.json();
    return Array.isArray(list) ? list[0] : list;
  }

  const r = await fetch(url, { headers });
  if (!r.ok) return null;
  return r.json();
}

export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);
    if (url.pathname !== "/api/lookup") {
      return new Response("Not found", { status: 404, headers: corsHeaders });
    }

    const type = url.searchParams.get("type") || "displayName";
    const q = (url.searchParams.get("q") || "").trim();
    if (!q) {
      return new Response("Parametre q manquant", { status: 400, headers: corsHeaders });
    }

    try {
      const token = await getAccessToken(env);
      const account = await resolveAccount(token, type, q);
      if (!account) {
        return new Response("Compte introuvable", { status: 404, headers: corsHeaders });
      }

      const ext = account.externalAuths || {};
      const pick = (key, linkBuilder) => {
        const e = ext[key];
        if (!e) return null;
        const name = e.externalDisplayName || e.externalAuthId || "Lié";
        return linkBuilder ? { name, ...linkBuilder(name, e.externalAuthId) } : { name };
      };

      const payload = {
        accountId: account.id,
        displayName: account.displayName || "Inconnu",
        sac: type === "sac" ? q : null,
        region: "Non renseigné",
        country: "Non renseigné",
        language: "Non renseigné",
        fortniteLanguage: "Non renseigné",
        creationDate: "Non renseigné",
        lastActivity: "Non renseigné",
        platforms: {
          psn: pick("psn", (n) => ({ url: `https://psntools.com/psn/check/${encodeURIComponent(n)}`, linkLabel: "PSNTools" })),
          xbox: pick("xbl", (n) => ({ url: `https://xboxreplay.net/player/${encodeURIComponent(n)}`, linkLabel: "XboxReplay" })),
          steam: pick("steam", (n, id) => ({ url: `https://steamcommunity.com/profiles/${encodeURIComponent(id || n)}`, linkLabel: "Profil Steam" })),
          nintendo: pick("nintendo"),
          twitch: pick("twitch", (n) => ({ url: `https://twitch.tv/${encodeURIComponent(n)}`, linkLabel: "Chaîne Twitch" })),
        },
        stats: {},
        competitive: {
          ownerPermissions: "Privé (compte authentifié requis)",
        },
      };

      return new Response(JSON.stringify(payload), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (err) {
      return new Response(err.message || "Erreur serveur", { status: 500, headers: corsHeaders });
    }
  },
};
