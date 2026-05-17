/**
 * SVG card generator.
 * Produces self-contained, responsive SVG widgets.
 */

const CARD_WIDTH_BY_LAYOUT = {
  compact: 360,
  default: 360,
  wide: 460,
};

const EMBED_TARGET_HEIGHT = 415;

const LAYOUTS = {
  compact: {
    artSize: 108,
    headerHeight: 48,
    rowGap: 14,
    rowPad: 6,
    titleMax: 26,
    artistMax: 30,
    releaseMax: 32,
  },
  default: {
    artSize: 132,
    headerHeight: 66,
    rowGap: 18,
    rowPad: 6,
    titleMax: 30,
    artistMax: 34,
    releaseMax: 36,
  },
  wide: {
    artSize: 144,
    headerHeight: 70,
    rowGap: 20,
    rowPad: 8,
    titleMax: 46,
    artistMax: 54,
    releaseMax: 56,
  },
};

const PALETTES = {
  classic: {
    dark: {
      bgStart: '#0b1118',
      bgEnd: '#18131e',
      panel: '#121926',
      border: '#2b3444',
      titleText: '#f0f5ff',
      subText: '#9caecb',
      accentA: '#f26d3d',
      accentB: '#5fd3bc',
      glow: '#f26d3d66',
      placeholderStart: '#1d2836',
      placeholderEnd: '#233348',
      placeholderIcon: '#6e86aa',
    },
    light: {
      bgStart: '#f5f8ff',
      bgEnd: '#fff6ef',
      panel: '#ffffff',
      border: '#d6dfeb',
      titleText: '#17233b',
      subText: '#5d6983',
      accentA: '#dc5d2f',
      accentB: '#109e86',
      glow: '#dc5d2f33',
      placeholderStart: '#dde8f6',
      placeholderEnd: '#f3dfd0',
      placeholderIcon: '#6c7690',
    },
  },
  neon: {
    dark: {
      bgStart: '#090b1a',
      bgEnd: '#120f2a',
      panel: '#121533',
      border: '#334070',
      titleText: '#f4fbff',
      subText: '#a4b4e7',
      accentA: '#00e5ff',
      accentB: '#ff5fcf',
      glow: '#00e5ff66',
      placeholderStart: '#182249',
      placeholderEnd: '#2a1f4c',
      placeholderIcon: '#8ea6ff',
    },
    light: {
      bgStart: '#f2f9ff',
      bgEnd: '#fdf2ff',
      panel: '#ffffff',
      border: '#cbd8ff',
      titleText: '#1a2358',
      subText: '#5867a4',
      accentA: '#007bff',
      accentB: '#d633b9',
      glow: '#007bff2e',
      placeholderStart: '#deebff',
      placeholderEnd: '#eedfff',
      placeholderIcon: '#7386c8',
    },
  },
  minimal: {
    dark: {
      bgStart: '#121212',
      bgEnd: '#1f1f1f',
      panel: '#1d1d1d',
      border: '#343434',
      titleText: '#f2f2f2',
      subText: '#ababab',
      accentA: '#f08f32',
      accentB: '#3acfb6',
      glow: '#f08f3240',
      placeholderStart: '#292929',
      placeholderEnd: '#333333',
      placeholderIcon: '#8f8f8f',
    },
    light: {
      bgStart: '#fafafa',
      bgEnd: '#f2f2f2',
      panel: '#ffffff',
      border: '#dfdfdf',
      titleText: '#1f1f1f',
      subText: '#666666',
      accentA: '#c56d12',
      accentB: '#138b79',
      glow: '#c56d1224',
      placeholderStart: '#ececec',
      placeholderEnd: '#dcdcdc',
      placeholderIcon: '#858585',
    },
  },
  glass: {
    dark: {
      bgStart: '#0e152280',
      bgEnd: '#18203070',
      panel: '#0f172a66',
      border: '#9ab0d840',
      titleText: '#edf4ff',
      subText: '#c6d2e8',
      accentA: '#62f0df',
      accentB: '#7ab4ff',
      glow: '#62f0df55',
      placeholderStart: '#22324a99',
      placeholderEnd: '#344f7099',
      placeholderIcon: '#c8d5ea',
    },
    light: {
      bgStart: '#f8fcff80',
      bgEnd: '#edf6ff70',
      panel: '#ffffff7a',
      border: '#9db7da66',
      titleText: '#112033',
      subText: '#3e5673',
      accentA: '#007cb5',
      accentB: '#4f5dff',
      glow: '#4f5dff2e',
      placeholderStart: '#d9e9fb99',
      placeholderEnd: '#ebf4ff99',
      placeholderIcon: '#5f7490',
    },
  },
};

const PLAYER_THEMES = {
  listenbrainz: {
    label: 'ListenBrainz',
    accentA: '#f26d3d',
    accentB: '#5fd3bc',
    glow: '#f26d3d55',
  },
  spotify: {
    label: 'Spotify',
    accentA: '#1ed760',
    accentB: '#08b46d',
    glow: '#1ed76055',
  },
  'apple-music': {
    label: 'Apple Music',
    accentA: '#ff4d7b',
    accentB: '#ff7d9d',
    glow: '#ff4d7b55',
  },
  'youtube-music': {
    label: 'YouTube Music',
    accentA: '#ff4e4e',
    accentB: '#ff7777',
    glow: '#ff4e4e55',
  },
  soundcloud: {
    label: 'SoundCloud',
    accentA: '#ff8f1f',
    accentB: '#ffb14a',
    glow: '#ff8f1f55',
  },
  'mood-eq': {
    label: 'Mood EQ',
    accentA: '#2ee6ff',
    accentB: '#cb62ff',
    glow: '#2ee6ff66',
  },
  starlight: {
    label: 'Starlight',
    accentA: '#3ef4ff',
    accentB: '#8c6bff',
    glow: '#3ef4ff66',
  },
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function trunc(str, maxLen) {
  const s = String(str ?? '');
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}...` : s;
}

function fitFont(baseSize, value, threshold, floor = 11) {
  const len = String(value ?? '').length;
  if (len <= threshold) return baseSize;
  const over = len - threshold;
  const scaled = baseSize - Math.ceil(over / 8);
  return Math.max(scaled, floor);
}

function timeAgo(ts) {
  if (!ts) return '';
  const diffSec = Math.floor(Date.now() / 1000) - ts;
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function playedAgoShort(ts) {
  if (!ts) return '0s ago';
  const diffSec = Math.max(0, Math.floor(Date.now() / 1000) - Number(ts));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function paletteColors(theme, palette) {
  const chosenPalette = PALETTES[palette] ?? PALETTES.classic;
  return chosenPalette[theme] ?? chosenPalette.dark;
}

function parseHexColor(hex) {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex ?? ''));
  if (!match) return null;
  return {
    r: parseInt(match[1], 16),
    g: parseInt(match[2], 16),
    b: parseInt(match[3], 16),
  };
}

function toHexByte(value) {
  return Math.min(255, Math.max(0, Math.round(value))).toString(16).padStart(2, '0');
}

function mixHex(a, b, ratio = 0.5) {
  const ca = parseHexColor(a);
  const cb = parseHexColor(b);
  if (!ca || !cb) return String(a ?? '#000000');

  const t = Math.min(1, Math.max(0, ratio));
  const r = ca.r * (1 - t) + cb.r * t;
  const g = ca.g * (1 - t) + cb.g * t;
  const bVal = ca.b * (1 - t) + cb.b * t;
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(bVal)}`;
}

function resolvePlayerStyle(playerStyle, primaryTrack) {
  const source = String(primaryTrack?.playback_source ?? '').toLowerCase();
  if (playerStyle && playerStyle !== 'auto' && PLAYER_THEMES[playerStyle]) {
    return playerStyle;
  }

  if (source.includes('spotify')) return 'spotify';
  if (source.includes('apple')) return 'apple-music';
  if (source.includes('youtube')) return 'youtube-music';
  if (source.includes('soundcloud')) return 'soundcloud';
  if (source.includes('mood')) return 'mood-eq';
  if (source.includes('starlight')) return 'starlight';
  return 'listenbrainz';
}

function playerTheme(style) {
  return PLAYER_THEMES[style] ?? PLAYER_THEMES.listenbrainz;
}

function playerLogo(x, y, style, color) {
  if (style === 'spotify') {
    return `<circle cx="${x + 9}" cy="${y + 9}" r="8" fill="${color}" />
    <path d="M ${x + 4} ${y + 8} C ${x + 8} ${y + 6}, ${x + 12} ${y + 7}, ${x + 14} ${y + 9}" stroke="#0b1118" stroke-width="1.4" fill="none" stroke-linecap="round" />
    <path d="M ${x + 4.5} ${y + 10.5} C ${x + 8} ${y + 9.2}, ${x + 11.5} ${y + 9.7}, ${x + 13.8} ${y + 11.2}" stroke="#0b1118" stroke-width="1.2" fill="none" stroke-linecap="round" />
    <path d="M ${x + 5.5} ${y + 13} C ${x + 8.7} ${y + 11.9}, ${x + 10.9} ${y + 12.1}, ${x + 12.8} ${y + 13.2}" stroke="#0b1118" stroke-width="1" fill="none" stroke-linecap="round" />`;
  }

  if (style === 'apple-music') {
    return `<rect x="${x + 1}" y="${y + 1}" width="16" height="16" rx="4" fill="${color}" />
    <path d="M ${x + 7} ${y + 5} V ${y + 12} A 2 2 0 1 1 ${x + 6.9} ${y + 11.9} M ${x + 11} ${y + 4.2} V ${y + 11} A 2 2 0 1 1 ${x + 10.9} ${y + 10.9}" stroke="#ffffff" stroke-width="1.2" fill="none" stroke-linecap="round" />`;
  }

  if (style === 'youtube-music') {
    return `<circle cx="${x + 9}" cy="${y + 9}" r="8" fill="${color}" />
    <polygon points="${x + 7},${y + 5.8} ${x + 13.2},${y + 9} ${x + 7},${y + 12.2}" fill="#ffffff" />`;
  }

  if (style === 'soundcloud') {
    return `<rect x="${x + 1}" y="${y + 6}" width="15" height="8" rx="4" fill="${color}" />
    <circle cx="${x + 7}" cy="${y + 8}" r="4.5" fill="${color}" />
    <rect x="${x + 11.5}" y="${y + 4}" width="1.6" height="10" rx="0.8" fill="#ffffff" opacity="0.7" />
    <rect x="${x + 14}" y="${y + 5.5}" width="1.6" height="8.5" rx="0.8" fill="#ffffff" opacity="0.7" />`;
  }

  if (style === 'mood-eq') {
    return `<circle cx="${x + 4}" cy="${y + 9}" r="2" fill="#33d6ff" />
    <circle cx="${x + 8}" cy="${y + 9}" r="2" fill="#44dd77" />
    <circle cx="${x + 12}" cy="${y + 9}" r="2" fill="#ffb830" />
    <circle cx="${x + 16}" cy="${y + 9}" r="2" fill="#ff4d7b" />`;
  }

  if (style === 'starlight') {
    return `<path d="M ${x + 9} ${y + 2} L ${x + 11.2} ${y + 7} L ${x + 16.8} ${y + 7.4} L ${x + 12.6} ${y + 10.8} L ${x + 14.2} ${y + 16.5} L ${x + 9} ${y + 13.1} L ${x + 3.8} ${y + 16.5} L ${x + 5.4} ${y + 10.8} L ${x + 1.2} ${y + 7.4} L ${x + 6.8} ${y + 7} Z" fill="${color}" />`;
  }

  return `<rect x="${x}" y="${y}" width="18" height="18" rx="5" fill="${color}" />
  <text x="${x + 9}" y="${y + 12.5}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#ffffff" font-family="system-ui,sans-serif">lb</text>`;
}

function eqBars(x, y, colors, layout, rowIndex, playerStyle, maxWidth, options = {}) {
  const lineScale = Number(options.lineScale ?? 1);
  const fullColor = options.fullColor === true;
  const compact = layout === 'compact';
  const baseSpacing = compact ? 3.9 : 4.3;
  const barWidth = (compact ? 2.1 : 2.5) * lineScale;
  const barsCount = Math.max(16, Math.floor(maxWidth / baseSpacing));
  const spacing = barsCount > 1
    ? Math.max(2.8, (maxWidth - barWidth) / (barsCount - 1))
    : baseSpacing;
  const totalWidth = Math.min(maxWidth, (barsCount - 1) * spacing + barWidth);
  const lineEndX = x + totalWidth;
  const activeCount = Math.max(8, Math.floor(barsCount * 0.36));

  const gradId = `eqGrad${rowIndex}`;
  const grayId = `eqGray${rowIndex}`;
  const waveId = `eqWave${rowIndex}`;

  const moodEqStops = ['#32d8ff', '#43df75', '#f8cc37', '#ff7e2f', '#ff557e', '#9f6cff'];

  const bars = Array.from({ length: barsCount }).map((_, i) => {
    const t = i / Math.max(1, barsCount - 1);
    const envelope = (Math.sin(t * Math.PI * 4.4) + 1) * 0.5;
    const ridge = 1 - Math.min(1, Math.abs(t - 0.5) * 1.15);
    const baseHeight = (layout === 'compact' ? 3 : 4) * lineScale;
    const peak = (layout === 'compact' ? 7 : 10) * lineScale;
    const height = Math.max(baseHeight, Math.round(baseHeight + (envelope * 0.34 + ridge * 0.5) * peak));
    const minH = Math.max(2, Math.round(height * 0.52));
    const bx = x + i * spacing;
    const dur = (1.05 + ((i % 7) * 0.09)).toFixed(2);
    const delay = (i * 0.014).toFixed(3);
    const fill = fullColor || i <= activeCount
      ? (playerStyle === 'mood-eq' ? moodEqStops[i % moodEqStops.length] : `url(#${gradId})`)
      : `url(#${grayId})`;

    return `<rect x="${bx.toFixed(2)}" y="${(y - height).toFixed(2)}" width="${barWidth}" height="${height}" rx="1" fill="${fill}" opacity="0.92">
      <animate attributeName="height" values="${height};${minH};${height}" dur="${dur}s" begin="${delay}s" repeatCount="indefinite" />
      <animate attributeName="y" values="${(y - height).toFixed(2)};${(y - minH).toFixed(2)};${(y - height).toFixed(2)}" dur="${dur}s" begin="${delay}s" repeatCount="indefinite" />
    </rect>`;
  }).join('');

  return `<linearGradient id="${gradId}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${colors.accentA}" />
      <stop offset="50%" stop-color="${colors.accentB}" />
      <stop offset="100%" stop-color="${colors.accentA}" />
    </linearGradient>
    <linearGradient id="${grayId}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#7f8ba6" stop-opacity="0.62" />
      <stop offset="100%" stop-color="#5f6980" stop-opacity="0.72" />
    </linearGradient>
    <linearGradient id="${waveId}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${colors.accentA}" />
      <stop offset="100%" stop-color="${colors.accentB}" />
    </linearGradient>
    <line x1="${x - 4}" y1="${y}" x2="${lineEndX}" y2="${y}" stroke="url(#${waveId})" stroke-width="1.2" stroke-linecap="round" opacity="0.74" />
    ${bars}`;
}

function lbLogo(x, y, color) {
  return `<rect x="${x}" y="${y}" width="22" height="22" rx="6" fill="${color}" />
  <text x="${x + 11}" y="${y + 15}" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff" font-family="system-ui,sans-serif">lb</text>`;
}

function applyPlayerColors(baseColors, playerCfg, coverPalette) {
  const dynamicA = coverPalette?.vibrant ?? playerCfg.accentA;
  const dynamicB = coverPalette?.dominant ?? playerCfg.accentB;
  const start = coverPalette?.bgStart ? mixHex(baseColors.bgStart, coverPalette.bgStart, 0.52) : baseColors.bgStart;
  const end = coverPalette?.bgEnd ? mixHex(baseColors.bgEnd, coverPalette.bgEnd, 0.58) : baseColors.bgEnd;

  return {
    ...baseColors,
    accentA: mixHex(dynamicA, playerCfg.accentA, 0.35),
    accentB: mixHex(dynamicB, playerCfg.accentB, 0.4),
    glow: playerCfg.glow,
    bgStart: start,
    bgEnd: end,
  };
}

function starlightAtmosphere(width, cardHeight, colors) {
  const stars = Array.from({ length: 30 }).map((_, i) => {
    const seed = (i + 1) * 97.37;
    const x = (Math.sin(seed) * 0.5 + 0.5) * width;
    const y = (Math.cos(seed * 1.31) * 0.5 + 0.5) * cardHeight;
    const r = 0.8 + ((i % 3) * 0.45);
    const dur = (2.1 + ((i % 5) * 0.45)).toFixed(2);
    const delay = (i * 0.08).toFixed(2);
    return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}" fill="#f8fcff" opacity="0.2">
      <animate attributeName="opacity" values="0.2;0.85;0.2" dur="${dur}s" begin="${delay}s" repeatCount="indefinite" />
    </circle>`;
  }).join('');

  return `<g opacity="0.72">
    <ellipse cx="${width * 0.18}" cy="${cardHeight * 0.18}" rx="${width * 0.32}" ry="${cardHeight * 0.34}" fill="#38d8ff3a" filter="url(#bgBlur)">
      <animate attributeName="cx" values="${width * 0.14};${width * 0.22};${width * 0.14}" dur="18s" repeatCount="indefinite" />
      <animate attributeName="cy" values="${cardHeight * 0.2};${cardHeight * 0.12};${cardHeight * 0.2}" dur="16s" repeatCount="indefinite" />
    </ellipse>
    <ellipse cx="${width * 0.8}" cy="${cardHeight * 0.72}" rx="${width * 0.28}" ry="${cardHeight * 0.24}" fill="#a26fff33" filter="url(#bgBlur)">
      <animate attributeName="cx" values="${width * 0.8};${width * 0.72};${width * 0.8}" dur="19s" repeatCount="indefinite" />
      <animate attributeName="cy" values="${cardHeight * 0.72};${cardHeight * 0.82};${cardHeight * 0.72}" dur="17s" repeatCount="indefinite" />
    </ellipse>
    ${stars}
  </g>`;
}

function animatedDetailLayer(width, colors) {
  return `<g opacity="0.7">
    <path d="M 0 54 C ${width * 0.18} 26, ${width * 0.36} 78, ${width * 0.56} 48 C ${width * 0.74} 20, ${width * 0.9} 72, ${width} 44" stroke="${colors.accentA}" stroke-opacity="0.34" stroke-width="2.1" fill="none">
      <animate attributeName="d" dur="5.6s" repeatCount="indefinite"
        values="M 0 54 C ${width * 0.18} 26, ${width * 0.36} 78, ${width * 0.56} 48 C ${width * 0.74} 20, ${width * 0.9} 72, ${width} 44;
                M 0 42 C ${width * 0.18} 70, ${width * 0.36} 24, ${width * 0.56} 52 C ${width * 0.74} 80, ${width * 0.9} 34, ${width} 50;
                M 0 54 C ${width * 0.18} 26, ${width * 0.36} 78, ${width * 0.56} 48 C ${width * 0.74} 20, ${width * 0.9} 72, ${width} 44" />
    </path>
    <path d="M 0 62 C ${width * 0.22} 84, ${width * 0.44} 20, ${width * 0.66} 58 C ${width * 0.86} 94, ${width * 0.94} 34, ${width} 62" stroke="${colors.accentB}" stroke-opacity="0.24" stroke-width="1.8" fill="none">
      <animate attributeName="d" dur="6.1s" repeatCount="indefinite"
        values="M 0 62 C ${width * 0.22} 84, ${width * 0.44} 20, ${width * 0.66} 58 C ${width * 0.86} 94, ${width * 0.94} 34, ${width} 62;
                M 0 66 C ${width * 0.22} 36, ${width * 0.44} 90, ${width * 0.66} 44 C ${width * 0.86} 18, ${width * 0.94} 76, ${width} 56;
                M 0 62 C ${width * 0.22} 84, ${width * 0.44} 20, ${width * 0.66} 58 C ${width * 0.86} 94, ${width * 0.94} 34, ${width} 62" />
    </path>
    <circle cx="${width * 0.16}" cy="24" r="2.1" fill="${colors.accentA}" opacity="0.75">
      <animate attributeName="cy" values="24;30;24" dur="3.4s" repeatCount="indefinite" />
      <animate attributeName="opacity" values="0.35;0.9;0.35" dur="2.8s" repeatCount="indefinite" />
    </circle>
    <circle cx="${width * 0.72}" cy="34" r="1.8" fill="${colors.accentB}" opacity="0.7">
      <animate attributeName="cy" values="34;27;34" dur="3.9s" repeatCount="indefinite" />
      <animate attributeName="opacity" values="0.3;0.85;0.3" dur="3.1s" repeatCount="indefinite" />
    </circle>
    <circle cx="${width * 0.58}" cy="18" r="1.6" fill="#ffffff" opacity="0.52">
      <animate attributeName="opacity" values="0.15;0.68;0.15" dur="2.6s" repeatCount="indefinite" />
    </circle>
  </g>`;
}

function rowSvg({
  track,
  coverDataUri,
  rowIndex,
  x,
  y,
  width,
  artSize,
  isPlaying,
  showPlaybackSource,
  showExternalLinks,
  showHoverDetails,
  colors,
  layoutCfg,
  layout,
  playerStyle,
  rowHeight,
  heroMode = false,
}) {
  const clipId = `artClip${rowIndex}`;
  const textClipId = `textClip${rowIndex}`;
  const titleClipId = `titleClip${rowIndex}`;

  if (heroMode) {
    const scale = width / 320;
    const textX = x + (16 * scale);
    const songY = y + (102 * scale);
    const artistY = y + (125 * scale);
    const albumY = y + (145 * scale);
    const detailsY = y + (162 * scale);
    const textBlockTop = y + (82 * scale);
    const textBlockHeight = 90 * scale;

    // Centered 250×250 album art anchored below the control band.
    // artTopBase=195 gives exactly 250 art-units of vertical space at scale=1.
    const artTopBase = 195;
    const artDim = 250 * scale;
    const artX = x + (width - artDim) / 2;
    const artY = y + (artTopBase * scale);
    const artWidth = artDim;
    const artHeight = artDim;
    const artCx = artX + artDim / 2;
    const artCy = artY + artDim / 2;
    const eqStripY = y + (177 * scale);

    const titleLen = String(track.track_name ?? '').length;
    const needsMarquee = titleLen > 23;
    const marqueeDistance = Math.min(Math.max((titleLen - 23) * (5.2 * scale), 16 * scale), (width - (32 * scale)) * 0.7);
    const releaseText = track.release_name ? trunc(track.release_name, 42) : 'Unknown album';

    const sourceText = showPlaybackSource && track.playback_source
      ? `Playing on ${track.playback_source}`
      : '';

    const heroEqColors = {
      ...colors,
      accentA: '#f08b36',
      accentB: '#d06a2e',
    };

    const titleText = needsMarquee
      ? `<g clip-path="url(#${titleClipId})"><g>
          <animateTransform attributeName="transform" type="translate" values="0 0;-${marqueeDistance} 0;-${marqueeDistance} 0;0 0" dur="20s" keyTimes="0;0.4;0.6;1" calcMode="spline" keySplines="0.4 0 0.6 1;0 0 1 1;0.4 0 0.6 1" repeatCount="indefinite" />
          <text x="${textX}" y="${songY}" font-size="${21 * scale}" font-weight="700" fill="${colors.titleText}" font-family="system-ui,sans-serif">${esc(track.track_name)}</text>
        </g></g>`
      : `<text x="${textX}" y="${songY}" font-size="${21 * scale}" font-weight="700" fill="${colors.titleText}" font-family="system-ui,sans-serif">${esc(trunc(track.track_name, 40))}</text>`;

    const moodDots = playerStyle === 'mood-eq'
      ? `<circle cx="${x + (10 * scale)}" cy="${eqStripY - (10 * scale)}" r="${2.2 * scale}" fill="#32d8ff" />
        <circle cx="${x + (24 * scale)}" cy="${eqStripY - (10 * scale)}" r="${2.2 * scale}" fill="#44dd77" />
        <circle cx="${x + (38 * scale)}" cy="${eqStripY - (10 * scale)}" r="${2.2 * scale}" fill="#f8cc37" />
        <circle cx="${x + (52 * scale)}" cy="${eqStripY - (10 * scale)}" r="${2.2 * scale}" fill="#ff557e" />`
      : '';

    const eqWidth = Math.max(1, width);
    const eqX = x;
    const controlBandY = y + (160 * scale);
    const controlBandH = 30 * scale;
    const indicator = isPlaying
      ? `${moodDots}
        ${eqBars(eqX, eqStripY, heroEqColors, layout, rowIndex, playerStyle, eqWidth, { lineScale: 2.1, fullColor: true })}`
      : `<text x="${eqX}" y="${eqStripY}" font-size="${10.5 * scale}" fill="${colors.subText}" font-family="system-ui,sans-serif">Played ${esc(playedAgoShort(track.listened_at))}</text>`;

    let progressBar = '';
    if (isPlaying && track.duration_ms) {
      const barY = eqStripY + (11 * scale);
      const barWidth = eqWidth;
      const totalSec = Math.round(track.duration_ms / 1000);
      const nowSec = Math.floor(Date.now() / 1000);
      const elapsedSec = track.listened_at ? Math.min(Math.max(nowSec - track.listened_at, 0), totalSec) : 0;
      const remainingSec = Math.max(totalSec - elapsedSec, 0);
      const currentWidth = Math.max(barWidth * (elapsedSec / Math.max(totalSec, 1)), 2 * scale);
      const elapsedStr = `${Math.floor(elapsedSec / 60)}:${String(elapsedSec % 60).padStart(2, '0')}`;
      const durationStr = `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, '0')}`;
      const progGradId = `progGrad${rowIndex}`;

      progressBar = `
        <linearGradient id="${progGradId}" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${colors.accentA}" /><stop offset="100%" stop-color="${colors.accentB}" /></linearGradient>
        <rect x="${eqX}" y="${barY}" width="${barWidth}" height="${4.2 * scale}" rx="${2 * scale}" fill="${colors.border}" opacity="0.5" />
        <rect x="${eqX}" y="${barY}" width="${currentWidth}" height="${4.2 * scale}" rx="${2 * scale}" fill="url(#${progGradId})">${remainingSec > 0 ? `
          <animate attributeName="width" from="${currentWidth}" to="${barWidth}" dur="${remainingSec}s" fill="freeze" />` : ''}
        </rect>
        <circle cx="${eqX + currentWidth}" cy="${barY + (2.1 * scale)}" r="${3.8 * scale}" fill="${colors.accentA}">${remainingSec > 0 ? `
          <animate attributeName="cx" from="${eqX + currentWidth}" to="${eqX + barWidth}" dur="${remainingSec}s" fill="freeze" />` : ''}
        </circle>
        <text x="${eqX}" y="${barY + (18 * scale)}" font-size="${9.6 * scale}" fill="${colors.subText}" font-family="system-ui,sans-serif">${elapsedStr}</text>
        <text x="${eqX + barWidth}" y="${barY + (18 * scale)}" text-anchor="end" font-size="${9.6 * scale}" fill="${colors.subText}" font-family="system-ui,sans-serif">${durationStr}</text>`;
    }

    const linkTag = showExternalLinks && track.origin_url
      ? `<a href="${esc(track.origin_url)}" xlink:href="${esc(track.origin_url)}" target="_blank">
          <rect x="${x + width - (28 * scale)}" y="${y + (74 * scale)}" width="${18 * scale}" height="${12 * scale}" rx="${6 * scale}" fill="${colors.panel}" stroke="${colors.border}" />
          <path d="M ${x + width - (22 * scale)} ${y + (81 * scale)} L ${x + width - (17 * scale)} ${y + (76 * scale)}" stroke="${colors.accentB}" stroke-width="${1.2 * scale}" fill="none" stroke-linecap="round" />
        </a>`
      : '';

    const rowTitle = showHoverDetails
      ? `<title>${esc([
          track.track_name,
          track.artist_name,
          track.release_name ? `Release: ${track.release_name}` : null,
          track.playback_source ? `Source: ${track.playback_source}` : null,
          track.music_service_name ? `Service: ${track.music_service_name}` : null,
          track.media_player ? `Player: ${track.media_player}` : null,
          track.origin_url ? `Link: ${track.origin_url}` : null,
        ].filter(Boolean).join('\n'))}</title>`
      : '';

    return {
      defs: `<clipPath id="${clipId}"><rect x="${artX}" y="${artY}" width="${artWidth}" height="${artHeight}" rx="${12 * scale}" /></clipPath>
      <clipPath id="${textClipId}"><rect x="${textX - (2 * scale)}" y="${textBlockTop}" width="${width - (32 * scale)}" height="${textBlockHeight}" /></clipPath>
      <clipPath id="${titleClipId}"><rect x="${textX - scale}" y="${songY - (20 * scale)}" width="${width - (32 * scale)}" height="${24 * scale}" /></clipPath>
      <filter id="nebula${rowIndex}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${22 * scale}" /></filter>`,
      body: `${rowTitle}
      ${/* Nebula: wide ellipses centered on the full card, blurred to fill the whole background */``}
      <ellipse cx="${x + width * 0.5}" cy="${y + 445 * scale * 0.42}" rx="${width * 0.72}" ry="${445 * scale * 0.28}" fill="#00e5cc38" filter="url(#nebula${rowIndex})">
        <animateTransform attributeName="transform" type="rotate" from="0 ${x + width * 0.5} ${y + 445 * scale * 0.42}" to="360 ${x + width * 0.5} ${y + 445 * scale * 0.42}" dur="18s" repeatCount="indefinite"/>
      </ellipse>
      <ellipse cx="${x + width * 0.5}" cy="${y + 445 * scale * 0.55}" rx="${width * 0.68}" ry="${445 * scale * 0.24}" fill="#6633ff28" filter="url(#nebula${rowIndex})">
        <animateTransform attributeName="transform" type="rotate" from="60 ${x + width * 0.5} ${y + 445 * scale * 0.55}" to="420 ${x + width * 0.5} ${y + 445 * scale * 0.55}" dur="24s" repeatCount="indefinite"/>
      </ellipse>
      <ellipse cx="${x + width * 0.5}" cy="${y + 445 * scale * 0.48}" rx="${width * 0.55}" ry="${445 * scale * 0.32}" fill="#ff882226" filter="url(#nebula${rowIndex})">
        <animateTransform attributeName="transform" type="rotate" from="180 ${x + width * 0.5} ${y + 445 * scale * 0.48}" to="-180 ${x + width * 0.5} ${y + 445 * scale * 0.48}" dur="20s" repeatCount="indefinite"/>
      </ellipse>
      <g clip-path="url(#${textClipId})">
      ${titleText}
      <text x="${textX}" y="${artistY}" font-size="${18.8 * scale}" fill="${colors.subText}" font-family="system-ui,sans-serif">${esc(trunc(track.artist_name, 45))}</text>
      <text x="${textX}" y="${albumY}" font-size="${14.6 * scale}" fill="${colors.subText}" opacity="0.95" font-family="system-ui,sans-serif">${esc(releaseText)}</text>
      ${sourceText ? `<text x="${textX}" y="${detailsY}" font-size="${11.2 * scale}" fill="${colors.subText}" opacity="0.92" font-family="system-ui,sans-serif">${esc(sourceText)}</text>` : ''}
      </g>
      <image href="${coverDataUri}" x="${artX}" y="${artY}" width="${artWidth}" height="${artHeight}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid meet" />
      <rect x="${eqX}" y="${controlBandY}" width="${eqWidth}" height="${controlBandH}" fill="#0a122299" />
      ${indicator}
      ${progressBar}
      ${linkTag}`,
    };
  }

  const artX = x + 6;
  const artY = y + 6;
  const textX = artX + artSize + 14;
  const textY = artY + 20;
  const maxTextWidth = x + width - textX - 8;

  const titleSize = fitFont(layout === 'compact' ? 15 : 18, track.track_name, layoutCfg.titleMax, 13);
  const artistSize = fitFont(layout === 'compact' ? 11 : 12.5, track.artist_name, layoutCfg.artistMax, 10);

  const sourceLine = showPlaybackSource && track.playback_source && layout !== 'compact'
    ? `<text x="${textX}" y="${textY + 42}" font-size="10" fill="${colors.subText}" opacity="0.95" font-family="system-ui,sans-serif">on ${esc(track.playback_source)}</text>`
    : '';

  const infoY = layout === 'compact'
    ? (textY + 34)
    : (sourceLine ? (textY + 60) : (textY + 50));
  const moodDots = playerStyle === 'mood-eq'
    ? `<circle cx="${textX + 4}" cy="${infoY - 10}" r="3" fill="#32d8ff" />
      <circle cx="${textX + 20}" cy="${infoY - 10}" r="3" fill="#44dd77" />
      <circle cx="${textX + 36}" cy="${infoY - 10}" r="3" fill="#f8cc37" />
      <circle cx="${textX + 52}" cy="${infoY - 10}" r="3" fill="#ff557e" />
      <circle cx="${textX + 68}" cy="${infoY - 10}" r="3" fill="#5da8ff" />
      <circle cx="${textX + 84}" cy="${infoY - 10}" r="3" fill="#9f6cff" />`
    : '';

  const indicator = isPlaying
    ? `${moodDots}
       ${eqBars(textX, infoY, colors, layout, rowIndex, playerStyle, maxTextWidth - 6)}`
    : `<text x="${textX}" y="${infoY}" font-size="10.5" fill="${colors.subText}" font-family="system-ui,sans-serif">Played ${esc(playedAgoShort(track.listened_at))}</text>`;

  const titleLen = String(track.track_name ?? '').length;
  const marqueeThreshold = layoutCfg.titleMax;
  const needsMarquee = titleLen > marqueeThreshold;
  const marqueeDistance = Math.min(Math.max((titleLen - marqueeThreshold) * 5.2, 14), maxTextWidth * 0.7);

  const titleText = needsMarquee
    ? `<g clip-path="url(#${titleClipId})"><g>
        <animateTransform attributeName="transform" type="translate" values="0 0;-${marqueeDistance} 0;-${marqueeDistance} 0;0 0" dur="20s" keyTimes="0;0.4;0.6;1" calcMode="spline" keySplines="0.4 0 0.6 1;0 0 1 1;0.4 0 0.6 1" repeatCount="indefinite" />
        <text x="${textX}" y="${textY}" font-size="${titleSize}" font-weight="700" fill="${colors.titleText}" font-family="system-ui,sans-serif">${esc(track.track_name)}</text>
      </g></g>`
    : `<text x="${textX}" y="${textY}" font-size="${titleSize}" font-weight="700" fill="${colors.titleText}" font-family="system-ui,sans-serif">${esc(trunc(track.track_name, layoutCfg.titleMax))}</text>`;

  let progressBar = '';
  if (isPlaying && track.duration_ms && layout !== 'compact') {
    const barY = infoY + 10;
    const barWidth = maxTextWidth - 4;
    const totalSec = Math.round(track.duration_ms / 1000);
    const totalMin = Math.floor(totalSec / 60);
    const totalRemSec = totalSec % 60;
    const durationStr = `${totalMin}:${String(totalRemSec).padStart(2, '0')}`;
    const nowSec = Math.floor(Date.now() / 1000);
    const elapsedSec = track.listened_at ? Math.min(Math.max(nowSec - track.listened_at, 0), totalSec) : 0;
    const remainingSec = Math.max(totalSec - elapsedSec, 0);
    const currentWidth = Math.max(barWidth * (elapsedSec / totalSec), 2);
    const elapsedMin = Math.floor(Math.min(elapsedSec, totalSec) / 60);
    const elapsedRemSec = Math.min(elapsedSec, totalSec) % 60;
    const elapsedStr = `${elapsedMin}:${String(elapsedRemSec).padStart(2, '0')}`;
    const progGradId = `progGrad${rowIndex}`;

    progressBar = `
      <linearGradient id="${progGradId}" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${colors.accentA}" /><stop offset="100%" stop-color="${colors.accentB}" /></linearGradient>
      <rect x="${textX}" y="${barY}" width="${barWidth}" height="3" rx="1.5" fill="${colors.border}" opacity="0.5" />
      <rect x="${textX}" y="${barY}" width="${currentWidth}" height="3" rx="1.5" fill="url(#${progGradId})">${remainingSec > 0 ? `
        <animate attributeName="width" from="${currentWidth}" to="${barWidth}" dur="${remainingSec}s" fill="freeze" />` : ''}
      </rect>
      <circle cx="${textX + currentWidth}" cy="${barY + 1.5}" r="4" fill="${colors.accentA}">${remainingSec > 0 ? `
        <animate attributeName="cx" from="${textX + currentWidth}" to="${textX + barWidth}" dur="${remainingSec}s" fill="freeze" />` : ''}
      </circle>
      <text x="${textX}" y="${barY + 14}" font-size="9" fill="${colors.subText}" font-family="system-ui,sans-serif">${elapsedStr}</text>
      <text x="${textX + barWidth}" y="${barY + 14}" text-anchor="end" font-size="9" fill="${colors.subText}" font-family="system-ui,sans-serif">${durationStr}</text>`;
  }

  const durationLabel = Number.isFinite(track.duration_ms)
    ? `${Math.floor(track.duration_ms / 60000)}:${String(Math.floor((track.duration_ms % 60000) / 1000)).padStart(2, '0')}`
    : null;
  const hoverLines = [
    track.track_name,
    track.artist_name,
    track.release_name ? `Release: ${track.release_name}` : null,
    track.playback_source ? `Source: ${track.playback_source}` : null,
    track.music_service_name ? `Service: ${track.music_service_name}` : null,
    track.media_player ? `Player: ${track.media_player}` : null,
    durationLabel ? `Duration: ${durationLabel}` : null,
    track.origin_url ? `Link: ${track.origin_url}` : null,
  ].filter(Boolean);

  const rowTitle = showHoverDetails
    ? `<title>${esc(hoverLines.join('\n'))}</title>`
    : '';

  const linkTag = showExternalLinks && track.origin_url
    ? `<a href="${esc(track.origin_url)}" xlink:href="${esc(track.origin_url)}" target="_blank">
      <rect x="${x + width - 30}" y="${y + artSize - 6}" width="22" height="14" rx="7" fill="${colors.panel}" stroke="${colors.border}" />
      <path d="M ${x + width - 23} ${y + artSize + 1} L ${x + width - 17} ${y + artSize - 5} M ${x + width - 20} ${y + artSize - 5} H ${x + width - 17} V ${y + artSize - 2}" stroke="${colors.accentB}" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round" />
    </a>`
    : '';

  return {
    defs: `<clipPath id="${clipId}"><rect x="${artX}" y="${artY}" width="${artSize}" height="${artSize}" rx="9" /></clipPath>
    <clipPath id="${textClipId}"><rect x="${textX - 2}" y="${y}" width="${maxTextWidth + 4}" height="${rowHeight - 6}" /></clipPath>
    <clipPath id="${titleClipId}"><rect x="${textX - 1}" y="${textY - 16}" width="${maxTextWidth - 6}" height="20" /></clipPath>`,
    body: `<rect x="${x}" y="${y}" width="${width}" height="${rowHeight}" rx="12" fill="${colors.panel}" stroke="${colors.border}" stroke-width="1" opacity="0.84" />
    <image href="${coverDataUri}" x="${artX}" y="${artY}" width="${artSize}" height="${artSize}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice" />
    <g clip-path="url(#${textClipId})">
    ${rowTitle}
    ${titleText}
    <text x="${textX}" y="${textY + 16}" font-size="${artistSize}" fill="${colors.subText}" font-family="system-ui,sans-serif">${esc(trunc(track.artist_name, layoutCfg.artistMax))}</text>
    ${layout !== 'compact' ? `<text x="${textX}" y="${textY + 30}" font-size="10.5" fill="${colors.subText}" opacity="0.85" font-family="system-ui,sans-serif">${esc(trunc(track.release_name ?? '', layoutCfg.releaseMax))}</text>` : ''}
    ${sourceLine}
    ${indicator}
    ${progressBar}
    </g>
    ${linkTag}`,
  };
}

function animatedBackplate(isPlaying, width, colors) {
  if (!isPlaying) return '';

  return `<path d="M 0 44 C 60 22, 130 72, 210 46 C 286 20, 336 62, ${width} 38" stroke="${colors.accentA}" stroke-opacity="0.27" stroke-width="3.6" fill="none">
    <animate attributeName="d" dur="3.8s" repeatCount="indefinite"
      values="M 0 44 C 60 22, 130 72, 210 46 C 286 20, 336 62, ${width} 38;
              M 0 37 C 56 58, 130 20, 210 48 C 286 74, 336 28, ${width} 48;
              M 0 44 C 60 22, 130 72, 210 46 C 286 20, 336 62, ${width} 38" />
  </path>
  <path d="M 0 52 C 70 72, 140 20, 230 55 C 300 80, 350 36, ${width} 60" stroke="${colors.accentB}" stroke-opacity="0.24" stroke-width="2.5" fill="none">
    <animate attributeName="d" dur="4.2s" repeatCount="indefinite"
      values="M 0 52 C 70 72, 140 20, 230 55 C 300 80, 350 36, ${width} 60;
              M 0 58 C 70 30, 140 76, 230 42 C 300 26, 350 70, ${width} 46;
              M 0 52 C 70 72, 140 20, 230 55 C 300 80, 350 36, ${width} 60" />
  </path>
  <path d="M 0 66 C 84 52, 160 92, 244 70 C 320 52, 352 78, ${width} 68" stroke="${colors.accentA}" stroke-opacity="0.16" stroke-width="1.7" fill="none">
    <animate attributeName="d" dur="5.1s" repeatCount="indefinite"
      values="M 0 66 C 84 52, 160 92, 244 70 C 320 52, 352 78, ${width} 68;
              M 0 62 C 84 86, 160 44, 244 74 C 320 92, 352 56, ${width} 62;
              M 0 66 C 84 52, 160 92, 244 70 C 320 52, 352 78, ${width} 68" />
  </path>`;
}

// Utility to get player name from track
function getPlayerName(track) {
  if (track?.media_player) return track.media_player;
  if (track?.music_service_name) return track.music_service_name;
  const submission = String(track?.submission_client ?? '').toLowerCase();
  if (submission.includes('web scrobbler')) return 'Web';
  if (submission.includes('listenbrainz android') || submission.includes('android')) return 'Android';
  if (submission.includes('strawberry')) return 'Ubuntu';
  if (track?.submission_client) return track.submission_client;
  return 'ListenBrainz';
}

export function buildSvgCard({
  username,
  isPlaying,
  entries,
  theme = 'dark',
  layout = 'default',
  palette = 'classic',
  playerStyle = 'auto',
  stale = false,
  showPlaybackSource = false,
  showExternalLinks = false,
  showHoverDetails = false,
  embeddedWidth = null, // Responsive width parameter
}) {
  const layoutName = layout === 'wide' ? 'wide' : 'default';
  const layoutCfg = LAYOUTS[layoutName];
  const isTransparent = theme === 'transparent';
  const selectedTheme = theme === 'light' ? 'light' : 'dark';

  const primaryTrack = entries?.[0]?.track ?? null;
  const coverPalette = entries?.[0]?.coverPalette ?? null;
  const effectivePlayerStyle = resolvePlayerStyle(playerStyle, primaryTrack);
  const activePlayerTheme = playerTheme(effectivePlayerStyle);

  const baseColors = paletteColors(selectedTheme, palette);
  const colors = applyPlayerColors(baseColors, activePlayerTheme, coverPalette);

  // Base responsive dimensions (320x445 aspect ratio)
  const baseWidth = 320;
  const baseHeight = 445;
  const aspectRatio = baseHeight / baseWidth;
  
  // Use embedded width if provided, otherwise use default
  const width = embeddedWidth || CARD_WIDTH_BY_LAYOUT[layoutName] || CARD_WIDTH_BY_LAYOUT.default;
  const scaleFactor = width / baseWidth;
  
  const heroMode = entries.length === 1 && layoutName === 'default';
  const cardHeight = heroMode ? (width * aspectRatio) : EMBED_TARGET_HEIGHT;
  const pad = heroMode ? 0 : (16 * scaleFactor);
  const rowHeight = heroMode ? cardHeight : (layoutCfg.artSize + 46);
  const rowGap = heroMode ? 0 : (layoutCfg.rowGap + 10);
  const contentHeight = (entries.length * (rowHeight + rowGap)) - rowGap;
  const naturalHeight = layoutCfg.headerHeight + pad + contentHeight + pad;
  const resolvedCardHeight = heroMode ? cardHeight : Math.max(EMBED_TARGET_HEIGHT, naturalHeight);
  const bodyTop = heroMode ? 0 : (layoutCfg.headerHeight + pad);
  const availableBodyHeight = resolvedCardHeight - bodyTop - pad;
  const verticalOffset = Math.max(0, (availableBodyHeight - contentHeight) / 2);

  const defs = [];
  const rows = [];

  entries.forEach((entry, i) => {
    const y = bodyTop + verticalOffset + i * (rowHeight + rowGap);
    const rendered = rowSvg({
      track: entry.track,
      coverDataUri: entry.coverDataUri,
      rowIndex: i,
      x: pad,
      y,
      width: width - pad * 2,
      artSize: layoutCfg.artSize,
      isPlaying: isPlaying && i === 0,
      showPlaybackSource,
      showExternalLinks,
      showHoverDetails,
      colors,
      layoutCfg,
      layout: layoutName,
      playerStyle: effectivePlayerStyle,
      rowHeight,
      heroMode,
    });
    defs.push(rendered.defs);
    rows.push(rendered.body);
  });

  const playerName = getPlayerName(primaryTrack) || 'ListenBrainz';
  const recentlyOn = primaryTrack?.playback_source || primaryTrack?.music_service_name || playerName;
  const headerLead = isPlaying ? 'Now playing in' : 'Recently played on';
  const headerTarget = isPlaying ? playerName : recentlyOn;
  const profileUrl = `https://listenbrainz.org/user/${encodeURIComponent(username)}/`;

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${resolvedCardHeight}" viewBox="0 0 ${width} ${resolvedCardHeight}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="ListenBrainz widget - ${esc(username)}">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${colors.bgStart}" />
      <stop offset="100%" stop-color="${colors.bgEnd}" />
    </linearGradient>
    <filter id="bgBlur" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="14" />
    </filter>
    <filter id="softGlow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="10" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    ${defs.join('\n')}
  </defs>

  ${isTransparent && entries[0]?.coverDataUri ? `<image href="${entries[0].coverDataUri}" x="0" y="0" width="${width}" height="${resolvedCardHeight}" preserveAspectRatio="xMidYMid slice" filter="url(#bgBlur)" opacity="0.48" />` : ''}
  ${effectivePlayerStyle === 'starlight' ? starlightAtmosphere(width, resolvedCardHeight, colors) : ''}
  <rect width="${width}" height="${resolvedCardHeight}" rx="14" fill="url(#bgGrad)" fill-opacity="${isTransparent ? '0.74' : '1'}" stroke="${colors.border}" stroke-width="1" />
  ${animatedDetailLayer(width, colors)}
  ${animatedBackplate(isPlaying, width, colors)}

  <circle cx="${width - (42 * scaleFactor)}" cy="${30 * scaleFactor}" r="${28 * scaleFactor}" fill="${colors.glow}" filter="url(#softGlow)">
    <animate attributeName="opacity" values="0.32;0.7;0.32" dur="3.6s" repeatCount="indefinite" />
  </circle>

  <a href="${profileUrl}" xlink:href="${profileUrl}" target="_blank">
  ${playerLogo(16 * scaleFactor, 14 * scaleFactor, effectivePlayerStyle, colors.accentA)}
  <text x="${50 * scaleFactor}" y="${29 * scaleFactor}" font-size="${15.5 * scaleFactor}" font-weight="700" fill="${colors.subText}" font-family="system-ui,sans-serif" style="cursor:pointer">${esc(headerLead)} ${esc(headerTarget)}</text>
  <text x="${50 * scaleFactor}" y="${48 * scaleFactor}" font-size="${12 * scaleFactor}" font-weight="700" fill="${colors.titleText}" font-family="system-ui,sans-serif" style="cursor:pointer">${esc(username)}</text>
  </a>

  ${stale ? `<rect x="${width - 102}" y="${40 * scaleFactor}" width="84" height="20" rx="10" fill="${colors.panel}" stroke="${colors.border}" />
  <text x="${width - 60}" y="${54 * scaleFactor}" text-anchor="middle" font-size="10" font-weight="700" fill="${colors.subText}" font-family="system-ui,sans-serif">stale data</text>` : ''}

  ${rows.join('\n')}
</svg>`;
}

export function buildErrorCard(message, theme = 'dark', palette = 'classic') {
  const selectedTheme = theme === 'light' ? 'light' : 'dark';
  const colors = paletteColors(selectedTheme, palette);
  const width = CARD_WIDTH_BY_LAYOUT.default;
  const height = 110;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="ListenBrainz widget error">
  <defs>
    <linearGradient id="errBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${colors.bgStart}" />
      <stop offset="100%" stop-color="${colors.bgEnd}" />
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" rx="14" fill="url(#errBg)" stroke="${colors.border}" />
  ${lbLogo(16, 14, colors.accentA)}
  <text x="48" y="30" font-size="12" font-weight="700" fill="${colors.subText}" font-family="system-ui,sans-serif">Widget error</text>
  <text x="${width / 2}" y="72" text-anchor="middle" font-size="13" fill="${colors.titleText}" font-family="system-ui,sans-serif">${esc(message)}</text>
</svg>`;
}
