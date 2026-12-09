import fs from 'node:fs';
import path from 'node:path';

const USERNAME = process.env.GITHUB_USERNAME || 'truongvany';
const TOKEN = process.env.GITHUB_TOKEN || '';

const headers = {
  'User-Agent': 'atomic-y-telemetry-generator',
  Accept: 'application/vnd.github+json',
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

const LANG_COLORS = {
  TypeScript: '#38BDF8',
  JavaScript: '#FBBF24',
  Python: '#818CF8',
  HTML: '#F472B6',
  CSS: '#C084FC',
  Java: '#FB923C',
  Kotlin: '#A78BFA',
  'C++': '#60A5FA',
  C: '#94A3B8',
  PHP: '#A5B4FC',
  SQL: '#34D399',
  Other: '#64748B',
};

async function fetchJson(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} on ${url}`);
  }
  return res.json();
}

async function fetchGraphQLContributions(username) {
  if (!TOKEN) return null;
  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          contributionCalendar {
            totalContributions
          }
          totalCommitContributions
          restrictedContributionsCount
        }
        repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
          nodes {
            stargazerCount
            languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
              edges {
                size
                node {
                  name
                }
              }
            }
          }
        }
      }
    }
  `;

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables: { login: username } }),
  });

  if (!res.ok) return null;
  const json = await res.json();
  if (json.errors || !json.data?.user) return null;
  return json.data.user;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatNumber(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function buildSvg({ theme, stats, languages, updatedDate }) {
  const isDark = theme === 'dark';
  const palette = isDark
    ? {
        bgStart: '#0A101F',
        bgEnd: '#0F172A',
        strokeA: '#38BDF8',
        strokeB: '#818CF8',
        strokeMid: '#1E293B',
        tileBg: '#0D1528',
        tileStroke: '#1E293B',
        eyebrowCyan: '#38BDF8',
        eyebrowIndigo: '#A5B4FC',
        accentCyan: '#22D3EE',
        accentIndigo: '#818CF8',
        textPrimary: '#F8FAFC',
        textSecondary: '#94A3B8',
        textMuted: '#64748B',
        barTrack: '#131E33',
      }
    : {
        bgStart: '#FFFFFF',
        bgEnd: '#F8FAFC',
        strokeA: '#0284C7',
        strokeB: '#6366F1',
        strokeMid: '#CBD5E1',
        tileBg: '#F1F5F9',
        tileStroke: '#E2E8F0',
        eyebrowCyan: '#0369A1',
        eyebrowIndigo: '#4338CA',
        accentCyan: '#0284C7',
        accentIndigo: '#4F46E5',
        textPrimary: '#0F172A',
        textSecondary: '#475569',
        textMuted: '#64748B',
        barTrack: '#E2E8F0',
      };

  const barWidth = 444;
  let currentX = 0;
  const barSegments = languages
    .map((lang) => {
      const segW = Math.max(4, (lang.pct / 100) * barWidth);
      const rect = `<rect x="${currentX.toFixed(1)}" y="0" width="${segW.toFixed(1)}" height="12" fill="${lang.color}"/>`;
      currentX += segW;
      return rect;
    })
    .join('\n        ');

  const legendItems = languages
    .slice(0, 6)
    .map((lang, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 24 + col * 234;
      const y = 96 + row * 28;
      return `
    <g transform="translate(${x}, ${y})">
      <circle cx="5" cy="5" r="4" fill="${lang.color}"/>
      <text x="17" y="9" fill="${palette.textPrimary}" font-family="'Segoe UI',-apple-system,sans-serif" font-size="12.5" font-weight="600">${escapeXml(lang.name)}</text>
      <text x="206" y="9" text-anchor="end" fill="${palette.textSecondary}" font-family="'JetBrains Mono','Fira Code',ui-monospace,Consolas,monospace" font-size="11.5" font-weight="600">${lang.pct.toFixed(1)}%</text>
    </g>`;
    })
    .join('');

  return `<svg width="1000" height="206" viewBox="0 0 1000 206" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Live GitHub Telemetry and Language Distribution for ${escapeXml(USERNAME)}">
  <defs>
    <linearGradient id="telBg_${theme}" x1="0" y1="0" x2="492" y2="204" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${palette.bgStart}"/>
      <stop offset="100%" stop-color="${palette.bgEnd}"/>
    </linearGradient>
    <linearGradient id="telStroke_${theme}" x1="0" y1="0" x2="492" y2="204" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${palette.strokeA}" stop-opacity="0.32"/>
      <stop offset="50%" stop-color="${palette.strokeMid}" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="${palette.strokeB}" stop-opacity="0.32"/>
    </linearGradient>
    <clipPath id="langBarClip_${theme}">
      <rect x="0" y="0" width="${barWidth}" height="12" rx="6"/>
    </clipPath>
  </defs>

  <!-- LEFT BENTO: LIVE GITHUB TELEMETRY -->
  <g transform="translate(0, 1)">
    <rect width="492" height="204" rx="16" fill="url(#telBg_${theme})" stroke="url(#telStroke_${theme})" stroke-width="1.1"/>
    <circle cx="28" cy="28" r="4" fill="${palette.accentCyan}">
      <animate attributeName="opacity" values="1;0.35;1" dur="2.4s" repeatCount="indefinite"/>
    </circle>
    <text x="40" y="32" fill="${palette.eyebrowCyan}" font-family="'JetBrains Mono','Fira Code',ui-monospace,Consolas,monospace" font-size="11" font-weight="700" letter-spacing="1.6">GITHUB TELEMETRY</text>
    <text x="468" y="32" text-anchor="end" fill="${palette.textMuted}" font-family="'JetBrains Mono','Fira Code',ui-monospace,Consolas,monospace" font-size="10.2">SYNCED ${escapeXml(updatedDate)}</text>

    <!-- 2x2 Stat Tiles -->
    <g transform="translate(24, 50)">
      <!-- Tile 1 -->
      <rect x="0" y="0" width="214" height="60" rx="11" fill="${palette.tileBg}" stroke="${palette.tileStroke}"/>
      <text x="16" y="23" fill="${palette.textMuted}" font-family="'JetBrains Mono','Fira Code',ui-monospace,Consolas,monospace" font-size="10" font-weight="600" letter-spacing="1">PUBLIC REPOS</text>
      <text x="16" y="47" fill="${palette.textPrimary}" font-family="'Segoe UI',-apple-system,sans-serif" font-size="22" font-weight="800">${escapeXml(stats.publicRepos)}</text>

      <!-- Tile 2 -->
      <rect x="230" y="0" width="214" height="60" rx="11" fill="${palette.tileBg}" stroke="${palette.tileStroke}"/>
      <text x="246" y="23" fill="${palette.textMuted}" font-family="'JetBrains Mono','Fira Code',ui-monospace,Consolas,monospace" font-size="10" font-weight="600" letter-spacing="1">${escapeXml(stats.metric2Label)}</text>
      <text x="246" y="47" fill="${palette.accentCyan}" font-family="'Segoe UI',-apple-system,sans-serif" font-size="22" font-weight="800">${escapeXml(stats.metric2Value)}</text>

      <!-- Tile 3 -->
      <rect x="0" y="72" width="214" height="60" rx="11" fill="${palette.tileBg}" stroke="${palette.tileStroke}"/>
      <text x="16" y="95" fill="${palette.textMuted}" font-family="'JetBrains Mono','Fira Code',ui-monospace,Consolas,monospace" font-size="10" font-weight="600" letter-spacing="1">LANGUAGES USED</text>
      <text x="16" y="119" fill="${palette.accentIndigo}" font-family="'Segoe UI',-apple-system,sans-serif" font-size="22" font-weight="800">${escapeXml(stats.languageCount)}</text>

      <!-- Tile 4 -->
      <rect x="230" y="72" width="214" height="60" rx="11" fill="${palette.tileBg}" stroke="${palette.tileStroke}"/>
      <text x="246" y="95" fill="${palette.textMuted}" font-family="'JetBrains Mono','Fira Code',ui-monospace,Consolas,monospace" font-size="10" font-weight="600" letter-spacing="1">BUILDING SINCE</text>
      <text x="246" y="119" fill="${palette.textPrimary}" font-family="'Segoe UI',-apple-system,sans-serif" font-size="22" font-weight="800">${escapeXml(stats.sinceYear)}</text>
    </g>
  </g>

  <!-- RIGHT BENTO: LANGUAGE DISTRIBUTION -->
  <g transform="translate(508, 1)">
    <rect width="492" height="204" rx="16" fill="url(#telBg_${theme})" stroke="url(#telStroke_${theme})" stroke-width="1.1"/>
    <rect x="24" y="21" width="3" height="14" rx="1.5" fill="${palette.accentIndigo}"/>
    <text x="35" y="32" fill="${palette.eyebrowIndigo}" font-family="'JetBrains Mono','Fira Code',ui-monospace,Consolas,monospace" font-size="11" font-weight="700" letter-spacing="1.6">CODEBASE LANGUAGES</text>
    <text x="468" y="32" text-anchor="end" fill="${palette.textMuted}" font-family="'JetBrains Mono','Fira Code',ui-monospace,Consolas,monospace" font-size="10.2">@${escapeXml(USERNAME)}</text>

    <!-- Stacked Progress Bar -->
    <g transform="translate(24, 56)">
      <rect x="0" y="0" width="${barWidth}" height="12" rx="6" fill="${palette.barTrack}"/>
      <g clip-path="url(#langBarClip_${theme})">
        ${barSegments}
      </g>
    </g>

    <!-- Legend -->
    ${legendItems}
  </g>
</svg>
`;
}

async function main() {
  const user = await fetchJson(`https://api.github.com/users/${USERNAME}`);
  const gql = await fetchGraphQLContributions(USERNAME);

  const langTotals = new Map();
  let totalStars = 0;

  if (gql) {
    for (const repo of gql.repositories.nodes) {
      totalStars += repo.stargazerCount || 0;
      for (const edge of repo.languages.edges) {
        const name = edge.node.name;
        langTotals.set(name, (langTotals.get(name) || 0) + edge.size);
      }
    }
  } else {
    const repos = await fetchJson(
      `https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner&sort=updated`
    );
    const nonForks = repos.filter((r) => !r.fork);
    for (const repo of nonForks) {
      totalStars += repo.stargazers_count || 0;
      if (repo.languages_url) {
        try {
          const langs = await fetchJson(repo.languages_url);
          for (const [lang, bytes] of Object.entries(langs)) {
            langTotals.set(lang, (langTotals.get(lang) || 0) + bytes);
          }
        } catch {
          if (repo.language) {
            langTotals.set(repo.language, (langTotals.get(repo.language) || 0) + 1000);
          }
        }
      }
    }
  }

  const totalBytes = [...langTotals.values()].reduce((a, b) => a + b, 0) || 1;
  const sorted = [...langTotals.entries()].sort((a, b) => b[1] - a[1]);

  const top5 = sorted.slice(0, 5);
  const restBytes = sorted.slice(5).reduce((sum, [, b]) => sum + b, 0);

  const languages = top5.map(([name, bytes]) => ({
    name,
    pct: (bytes / totalBytes) * 100,
    color: LANG_COLORS[name] || LANG_COLORS.Other,
  }));

  if (restBytes > 0) {
    languages.push({
      name: 'Other',
      pct: (restBytes / totalBytes) * 100,
      color: LANG_COLORS.Other,
    });
  }

  const totalContributions =
    gql?.contributionsCollection?.contributionCalendar?.totalContributions ?? null;

  const stats = {
    publicRepos: formatNumber(user.public_repos ?? 0),
    metric2Label: totalContributions !== null ? 'CONTRIBUTIONS (1Y)' : 'STARS EARNED',
    metric2Value:
      totalContributions !== null ? formatNumber(totalContributions) : formatNumber(totalStars),
    languageCount: String(langTotals.size || languages.length),
    sinceYear: user.created_at ? String(new Date(user.created_at).getUTCFullYear()) : '2024',
  };

  const updatedDate = new Date().toISOString().slice(0, 10);
  const outDir = path.resolve('assets');
  fs.mkdirSync(outDir, { recursive: true });

  fs.writeFileSync(
    path.join(outDir, 'telemetry-dark.svg'),
    buildSvg({ theme: 'dark', stats, languages, updatedDate }),
    'utf8'
  );
  fs.writeFileSync(
    path.join(outDir, 'telemetry-light.svg'),
    buildSvg({ theme: 'light', stats, languages, updatedDate }),
    'utf8'
  );

  console.log('Generated telemetry SVGs:', { stats, topLanguages: languages.map((l) => `${l.name} ${l.pct.toFixed(1)}%`) });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
