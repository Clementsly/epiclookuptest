/* ==========================================================================
   EpicLookup+ — Frontend Logic (GitHub Pages ready)
   Supports:
   1) Custom Cloudflare Worker proxy (full Epic API lookup)
   2) Direct fortnite-api.com lookup (with user's API key)
   3) Built-in Demo dataset (instant preview)
   ========================================================================== */

const STORAGE_KEYS = {
  workerUrl: "epiclookup_worker_url",
  fnApiKey: "epiclookup_fnapi_key",
};

const SEARCH_LABELS = {
  displayName: { label: "Pseudo Epic Games", placeholder: "Ex. Clemclx" },
  accountId: { label: "Epic Account ID (32 caractères)", placeholder: "Ex. e54ae56a7218427585c527ec03404b06" },
  sac: { label: "Code Support-A-Creator", placeholder: "Ex. clemclx" },
  twitch: { label: "Nom d'utilisateur Twitch", placeholder: "Ex. clemclx" },
  psnName: { label: "Pseudo PlayStation Network", placeholder: "Ex. Clemclx" },
  psnId: { label: "PlayStation Account ID", placeholder: "Ex. 7845123698521478521" },
  xblName: { label: "Xbox Gamertag", placeholder: "Ex. SLY Clement9860" },
  xblId: { label: "Xbox Account ID (XUID)", placeholder: "Ex. 2535412345678901" },
  steamId: { label: "Steam ID64 ou pseudo", placeholder: "Ex. 76561198000000000" },
  nintendoId: { label: "Nintendo Account ID", placeholder: "Ex. lp1_xxxxxxxxxxxxxxxx" },
};

// Demo profiles for immediate preview (no secrets, public-style mock/sample)
const DEMO_PROFILES = [
  {
    source: "Démo (exemple)",
    accountId: "e54ae56a7218427585c527ec03404b06",
    displayName: "Clemclx",
    sac: "clemclx",
    region: "Europe",
    country: "France (FR)",
    language: "Français",
    fortniteLanguage: "Français (France)",
    creationDate: "11 octobre 2020 ou antérieure",
    lastActivity: "Lundi 7 décembre 2026",
    platforms: {
      nintendo: null,
      xbox: { name: "SLY Clement9860", url: "https://xboxreplay.net/player/SLY%20Clement9860", linkLabel: "XboxReplay" },
      psn: { name: "Clemclx", url: "https://psntools.com/psn/check/Clemclx", linkLabel: "PSNTools" },
      steam: { name: "pubclement", url: "https://steamcommunity.com/id/pubclement", linkLabel: "Profil Steam" },
      twitch: null,
    },
    stats: {
      battlePassLevel: 142,
      overall: { wins: 284, kd: 2.38, winRate: 11.4, matches: 2491, kills: 5252, minutesPlayed: 38420 },
      solo: { wins: 74, kd: 2.15, winRate: 9.8, matches: 755, kills: 1464, minutesPlayed: 11200 },
      duo: { wins: 112, kd: 2.54, winRate: 12.6, matches: 889, kills: 1973, minutesPlayed: 14110 },
      squad: { wins: 98, kd: 2.41, winRate: 11.6, matches: 847, kills: 1815, minutesPlayed: 13110 },
    },
    competitive: {
      regionsPlayed: "EU",
      eventsCount: 38,
      bestPlacement: "Top 214 (Cash Cup EU)",
      sacVerified: "Actif (clemclx)",
      ownerPermissions: "Live Spectate + Custom Games (visible uniquement en mode propriétaire)",
    },
  },
  {
    source: "Démo (exemple)",
    accountId: "7364dfbd70eb4eccbfcebadf1d429cfd",
    displayName: "wls_1",
    sac: null,
    region: "Europe",
    country: "Non renseigné",
    language: "Français",
    fortniteLanguage: "Français (France)",
    creationDate: "14 mars 2022 ou antérieure",
    lastActivity: "Dimanche 6 décembre 2026",
    platforms: {
      nintendo: null,
      xbox: null,
      psn: null,
      steam: null,
      twitch: null,
    },
    stats: {
      battlePassLevel: 12,
      overall: { wins: 0, kd: 0.0, winRate: 0.0, matches: 3, kills: 0, minutesPlayed: 24 },
      solo: { wins: 0, kd: 0.0, winRate: 0.0, matches: 3, kills: 0, minutesPlayed: 24 },
      duo: { wins: 0, kd: 0.0, winRate: 0.0, matches: 0, kills: 0, minutesPlayed: 0 },
      squad: { wins: 0, kd: 0.0, winRate: 0.0, matches: 0, kills: 0, minutesPlayed: 0 },
    },
    competitive: {
      regionsPlayed: "EU",
      eventsCount: 0,
      bestPlacement: "Aucun classement public",
      sacVerified: "Aucun",
      ownerPermissions: "Nécessite une authentification sur ce compte",
    },
  },
];

// Persistent settings store (localStorage on GitHub Pages, with in-memory fallback)
const memStore = {};
function readSetting(key) {
  try {
    return window.localStorage.getItem(key) || memStore[key] || "";
  } catch {
    return memStore[key] || "";
  }
}

function writeSetting(key, val) {
  memStore[key] = val || "";
  try {
    if (val) window.localStorage.setItem(key, val);
    else window.localStorage.removeItem(key);
  } catch {
    // ignore if storage is unavailable
  }
}

// App State
let currentProfile = null;
let currentStatsMode = "overall";

// DOM Elements
const form = document.getElementById("lookupForm");
const searchTypeEl = document.getElementById("searchType");
const searchInputEl = document.getElementById("searchInput");
const searchInputLabel = document.getElementById("searchInputLabel");
const searchBtn = document.getElementById("searchBtn");
const statusBanner = document.getElementById("statusBanner");
const resultsSection = document.getElementById("resultsSection");
const modeBadge = document.getElementById("modeBadge");
const modeBadgeText = document.getElementById("modeBadgeText");

const settingsModal = document.getElementById("settingsModal");
const openSettingsBtn = document.getElementById("openSettingsBtn");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const resetSettingsBtn = document.getElementById("resetSettingsBtn");
const workerUrlInput = document.getElementById("workerUrlInput");
const fnApiKeyInput = document.getElementById("fnApiKeyInput");

function updateModeBadge() {
  const workerUrl = readSetting(STORAGE_KEYS.workerUrl);
  const fnApiKey = readSetting(STORAGE_KEYS.fnApiKey);

  modeBadge.classList.remove("status-live", "status-demo");
  if (workerUrl) {
    modeBadge.classList.add("status-live");
    modeBadgeText.textContent = "Proxy Epic actif";
  } else if (fnApiKey) {
    modeBadge.classList.add("status-live");
    modeBadgeText.textContent = "Fortnite-API actif";
  } else {
    modeBadge.classList.add("status-demo");
    modeBadgeText.textContent = "Mode Démo";
  }
}

function showBanner(message, type = "info") {
  statusBanner.textContent = message;
  statusBanner.className = `banner banner-${type}`;
  statusBanner.classList.remove("hidden");
}

function hideBanner() {
  statusBanner.classList.add("hidden");
}

function formatHours(minutes) {
  if (!minutes || minutes <= 0) return "0 h";
  const hrs = Math.round(minutes / 60);
  return `${hrs.toLocaleString("fr-FR")} h`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderKV(label, value, sublink = null) {
  const isMuted = !value || value === "Non trouvé" || value === "Aucun" || value === "Non renseigné";
  const linkHtml = sublink
    ? `<a class="kv-sublink" href="${escapeHtml(sublink.url)}" target="_blank" rel="noopener">${escapeHtml(sublink.label)} ↗</a>`
    : "";
  return `
    <div class="kv-row">
      <span class="kv-label">${escapeHtml(label)}</span>
      <div class="kv-value-wrap">
        <span class="kv-value ${isMuted ? "is-muted" : ""}">${escapeHtml(value || "Non trouvé")}</span>
        ${linkHtml}
      </div>
    </div>
  `;
}

function renderStats(profile, mode) {
  const stats = profile.stats || {};
  const bucket = stats[mode] || stats.overall || {};
  const kpisEl = document.getElementById("statsKpis");
  const extraEl = document.getElementById("statsExtra");

  kpisEl.innerHTML = `
    <div class="kpi-box">
      <span class="kpi-label">Victoires</span>
      <span class="kpi-val">${Number(bucket.wins || 0).toLocaleString("fr-FR")}</span>
    </div>
    <div class="kpi-box">
      <span class="kpi-label">K/D</span>
      <span class="kpi-val">${bucket.kd != null ? Number(bucket.kd).toFixed(2) : "—"}</span>
    </div>
    <div class="kpi-box">
      <span class="kpi-label">Winrate</span>
      <span class="kpi-val">${bucket.winRate != null ? Number(bucket.winRate).toFixed(1) + "%" : "—"}</span>
    </div>
    <div class="kpi-box">
      <span class="kpi-label">Matchs</span>
      <span class="kpi-val">${Number(bucket.matches || 0).toLocaleString("fr-FR")}</span>
    </div>
  `;

  extraEl.innerHTML = [
    renderKV("Éliminations", bucket.kills != null ? Number(bucket.kills).toLocaleString("fr-FR") : "—"),
    renderKV("Temps de jeu estimé", formatHours(bucket.minutesPlayed)),
    renderKV("Niveau Battle Pass", stats.battlePassLevel != null ? `Niveau ${stats.battlePassLevel}` : "Non disponible"),
  ].join("");
}

function renderProfile(profile) {
  currentProfile = profile;
  currentStatsMode = "overall";

  document.getElementById("resDisplayName").textContent = profile.displayName || "Inconnu";
  document.getElementById("resAccountId").textContent = profile.accountId || "—";
  document.getElementById("resRegionBadge").textContent = profile.region || "Région inconnue";
  document.getElementById("resSourceBadge").textContent = profile.source || "API";

  const extLinks = [];
  if (profile.accountId) {
    extLinks.push(
      `<a class="ext-link-btn" href="https://fortnitetracker.com/profile/all/${encodeURIComponent(profile.displayName || profile.accountId)}" target="_blank" rel="noopener">FortniteTracker ↗</a>`
    );
    extLinks.push(
      `<a class="ext-link-btn" href="https://www.fortnite.com/@${encodeURIComponent(profile.sac || profile.displayName || "")}" target="_blank" rel="noopener">Page Epic ↗</a>`
    );
  }
  if (profile.sac) {
    extLinks.push(
      `<a class="ext-link-btn" href="https://www.fortnite.com/@${encodeURIComponent(profile.sac)}" target="_blank" rel="noopener">Créateur : ${escapeHtml(profile.sac)} ↗</a>`
    );
  }
  document.getElementById("resExternalLinks").innerHTML = extLinks.join("");

  // Plateformes liées
  const p = profile.platforms || {};
  document.getElementById("platformsList").innerHTML = [
    renderKV("PlayStation", p.psn ? p.psn.name : "Non trouvé", p.psn ? { url: p.psn.url, label: p.psn.linkLabel || "PSNTools" } : null),
    renderKV("Xbox", p.xbox ? p.xbox.name : "Non trouvé", p.xbox ? { url: p.xbox.url, label: p.xbox.linkLabel || "XboxReplay" } : null),
    renderKV("Steam", p.steam ? p.steam.name : "Non trouvé", p.steam ? { url: p.steam.url, label: p.steam.linkLabel || "Profil Steam" } : null),
    renderKV("Nintendo", p.nintendo ? p.nintendo.name : "Non trouvé"),
    renderKV("Twitch", p.twitch ? p.twitch.name : "Non trouvé", p.twitch ? { url: p.twitch.url, label: "Chaîne Twitch" } : null),
  ].join("");

  // Activité & Origine publique
  document.getElementById("originList").innerHTML = [
    renderKV("Région serveur", profile.region || "Non renseigné"),
    renderKV("Pays (public)", profile.country || "Non renseigné"),
    renderKV("Langue", profile.language || "Non renseigné"),
    renderKV("Langue Fortnite", profile.fortniteLanguage || "Non renseigné"),
    renderKV("Date de création estimée", profile.creationDate || "Non renseigné"),
    renderKV("Dernière activité Fortnite", profile.lastActivity || "Non renseigné"),
  ].join("");

  // Stats BR
  document.querySelectorAll("#statsModeToggle .seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === "overall");
  });
  renderStats(profile, "overall");

  // Compétitif & Créateur
  const c = profile.competitive || {};
  document.getElementById("competitiveList").innerHTML = [
    renderKV("Code Support-A-Creator", profile.sac || "Aucun", profile.sac ? { url: `https://www.fortnite.com/@${encodeURIComponent(profile.sac)}`, label: "Fortnite Creator Page" } : null),
    renderKV("Régions compétitives", c.regionsPlayed || "Non renseigné"),
    renderKV("Événements joués", c.eventsCount != null ? String(c.eventsCount) : "Non renseigné"),
    renderKV("Meilleur placement", c.bestPlacement || "Non renseigné"),
    renderKV("Permissions spéciales", c.ownerPermissions || "Privé (compte authentifié requis)"),
  ].join("");

  resultsSection.classList.remove("hidden");
}

async function queryViaWorker(workerUrl, type, value) {
  const cleanUrl = workerUrl.replace(/\/+$/, "");
  const res = await fetch(`${cleanUrl}/api/lookup?type=${encodeURIComponent(type)}&q=${encodeURIComponent(value)}`);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Proxy Epic (${res.status}) : ${errText || "compte introuvable"}`);
  }
  const data = await res.json();
  data.source = "Proxy Epic (Live)";
  return data;
}

async function queryViaFortniteApi(apiKey, type, value) {
  if (type === "sac") {
    const r = await fetch(`https://fortnite-api.com/v2/creatorcode?name=${encodeURIComponent(value)}`, {
      headers: { Authorization: apiKey },
    });
    if (!r.ok) throw new Error("Code créateur introuvable sur fortnite-api.com.");
    const j = await r.json();
    const acc = j.data?.account || {};
    return {
      source: "Fortnite-API (Live)",
      accountId: acc.id || "—",
      displayName: acc.name || value,
      sac: j.data?.code || value,
      region: "Non exposé par Fortnite-API",
      country: "Non exposé",
      language: "Non exposé",
      fortniteLanguage: "Non exposé",
      creationDate: "Non exposé",
      lastActivity: "Non exposé",
      platforms: {},
      stats: {},
      competitive: {
        sacVerified: j.data?.status || "ACTIVE",
        ownerPermissions: "Privé (compte authentifié requis)",
      },
    };
  }

  if (type !== "displayName" && type !== "accountId") {
    throw new Error("Ce type de recherche nécessite ton Proxy Cloudflare Worker (fortnite-api.com ne supporte que Display Name, Account ID et Code Créateur).");
  }

  const endpoint =
    type === "accountId"
      ? `https://fortnite-api.com/v2/stats/br/v2/${encodeURIComponent(value)}`
      : `https://fortnite-api.com/v2/stats/br/v2?name=${encodeURIComponent(value)}`;

  const r = await fetch(endpoint, { headers: { Authorization: apiKey } });
  const j = await r.json();
  if (!r.ok || j.status !== 200) {
    throw new Error(j.error || "Compte introuvable ou statistiques privées sur fortnite-api.com.");
  }

  const d = j.data;
  const all = d.stats?.all || {};
  const mapBucket = (b) =>
    b
      ? {
          wins: b.wins || 0,
          kd: b.kd || 0,
          winRate: b.winRate || 0,
          matches: b.matches || 0,
          kills: b.kills || 0,
          minutesPlayed: b.minutesPlayed || 0,
        }
      : {};

  const lastMod = all.overall?.lastModified
    ? new Date(all.overall.lastModified).toLocaleDateString("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Non renseigné";

  return {
    source: "Fortnite-API (Live)",
    accountId: d.account?.id,
    displayName: d.account?.name,
    sac: null,
    region: "Proxy Epic requis",
    country: "Proxy Epic requis",
    language: "Proxy Epic requis",
    fortniteLanguage: "Proxy Epic requis",
    creationDate: "Proxy Epic requis",
    lastActivity: lastMod,
    platforms: {},
    stats: {
      battlePassLevel: d.battlePass?.level ?? null,
      overall: mapBucket(all.overall),
      solo: mapBucket(all.solo),
      duo: mapBucket(all.duo),
      squad: mapBucket(all.squad),
    },
    competitive: {
      ownerPermissions: "Privé (compte authentifié requis)",
    },
  };
}

function queryDemo(type, value) {
  const v = value.trim().toLowerCase();
  const found = DEMO_PROFILES.find((p) => {
    if (type === "displayName") return p.displayName.toLowerCase() === v;
    if (type === "accountId") return p.accountId.toLowerCase() === v;
    if (type === "sac") return (p.sac || "").toLowerCase() === v;
    if (type === "psnName") return (p.platforms.psn?.name || "").toLowerCase() === v;
    if (type === "xblName") return (p.platforms.xbox?.name || "").toLowerCase() === v;
    if (type === "steamId") return (p.platforms.steam?.name || "").toLowerCase() === v;
    return false;
  });
  if (found) return found;
  throw new Error(
    "En Mode Démo, teste avec « Clemclx », « e54ae56a7218427585c527ec03404b06 », « clemclx » (SAC) ou « wls_1 ». Pour rechercher n'importe quel compte réel, clique sur « Configurer API »."
  );
}

async function handleLookup(type, value) {
  hideBanner();
  searchBtn.disabled = true;
  searchBtn.textContent = "Recherche...";

  try {
    const workerUrl = readSetting(STORAGE_KEYS.workerUrl);
    const fnApiKey = readSetting(STORAGE_KEYS.fnApiKey);

    let profile;
    if (workerUrl) {
      profile = await queryViaWorker(workerUrl, type, value);
    } else if (fnApiKey) {
      profile = await queryViaFortniteApi(fnApiKey, type, value);
    } else {
      profile = queryDemo(type, value);
    }

    renderProfile(profile);
  } catch (err) {
    showBanner(err.message || "Erreur lors de la recherche.", "error");
  } finally {
    searchBtn.disabled = false;
    searchBtn.textContent = "Rechercher";
  }
}

// Event Listeners
searchTypeEl.addEventListener("change", () => {
  const cfg = SEARCH_LABELS[searchTypeEl.value] || SEARCH_LABELS.displayName;
  searchInputLabel.textContent = cfg.label;
  searchInputEl.placeholder = cfg.placeholder;
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const val = searchInputEl.value.trim();
  if (!val) return;
  handleLookup(searchTypeEl.value, val);
});

document.querySelectorAll(".chip-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const type = btn.dataset.type;
    const val = btn.dataset.value;
    searchTypeEl.value = type;
    searchTypeEl.dispatchEvent(new Event("change"));
    searchInputEl.value = val;
    handleLookup(type, val);
  });
});

document.getElementById("statsModeToggle").addEventListener("click", (e) => {
  const btn = e.target.closest(".seg-btn");
  if (!btn || !currentProfile) return;
  currentStatsMode = btn.dataset.mode;
  document.querySelectorAll("#statsModeToggle .seg-btn").forEach((b) => {
    b.classList.toggle("active", b === btn);
  });
  renderStats(currentProfile, currentStatsMode);
});

document.getElementById("copyIdBtn").addEventListener("click", async () => {
  if (!currentProfile?.accountId) return;
  try {
    await navigator.clipboard.writeText(currentProfile.accountId);
    const btn = document.getElementById("copyIdBtn");
    btn.textContent = "Copié";
    setTimeout(() => {
      btn.textContent = "Copier";
    }, 1500);
  } catch {
    showBanner("Copie impossible dans ce navigateur.", "info");
  }
});

// Settings Modal
openSettingsBtn.addEventListener("click", () => {
  workerUrlInput.value = readSetting(STORAGE_KEYS.workerUrl);
  fnApiKeyInput.value = readSetting(STORAGE_KEYS.fnApiKey);
  settingsModal.classList.remove("hidden");
});

closeSettingsBtn.addEventListener("click", () => {
  settingsModal.classList.add("hidden");
});

settingsModal.addEventListener("click", (e) => {
  if (e.target === settingsModal) settingsModal.classList.add("hidden");
});

saveSettingsBtn.addEventListener("click", () => {
  writeSetting(STORAGE_KEYS.workerUrl, workerUrlInput.value.trim());
  writeSetting(STORAGE_KEYS.fnApiKey, fnApiKeyInput.value.trim());
  updateModeBadge();
  settingsModal.classList.add("hidden");
  showBanner("Configuration enregistrée.", "info");
});

resetSettingsBtn.addEventListener("click", () => {
  writeSetting(STORAGE_KEYS.workerUrl, "");
  writeSetting(STORAGE_KEYS.fnApiKey, "");
  workerUrlInput.value = "";
  fnApiKeyInput.value = "";
  updateModeBadge();
  settingsModal.classList.add("hidden");
  showBanner("Retour en Mode Démo.", "info");
});

// Init: load Clemclx demo by default so the interface is immediately populated
updateModeBadge();
searchInputEl.value = "Clemclx";
renderProfile(DEMO_PROFILES[0]);
