(function () {
  'use strict';

  var STORAGE_KEY = 'color-scheme';
  var VERSION_CACHE_PREFIX = 'rc-ver:';
  var VERSION_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

  var metaColorScheme = document.querySelector('meta[name="color-scheme"]');
  var toggleButton = document.getElementById('theme-toggle');
  var darkMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function getStoredScheme() {
    try {
      var value = localStorage.getItem(STORAGE_KEY);
      return value === 'light' || value === 'dark' ? value : null;
    } catch (e) {
      return null;
    }
  }

  function applyScheme(scheme) {
    if (!metaColorScheme) return;
    metaColorScheme.content = scheme === 'light' || scheme === 'dark' ? scheme : 'light dark';
  }

  function getRenderedScheme() {
    var stored = getStoredScheme();
    if (stored) return stored;
    return darkMediaQuery.matches ? 'dark' : 'light';
  }

  if (toggleButton) {
    toggleButton.addEventListener('click', function () {
      var systemScheme = darkMediaQuery.matches ? 'dark' : 'light';
      var nextScheme = getRenderedScheme() === 'dark' ? 'light' : 'dark';

      if (nextScheme === systemScheme) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch (e) {}
        applyScheme(null);
      } else {
        try {
          localStorage.setItem(STORAGE_KEY, nextScheme);
        } catch (e) {}
        applyScheme(nextScheme);
      }
    });
  }

  window.addEventListener('storage', function (event) {
    if (event.key === STORAGE_KEY) {
      applyScheme(getStoredScheme());
    }
  });

  var yearEl = document.getElementById('year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // Automatic latest version fetching with localStorage TTL cache
  function formatVersion(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var trimmed = raw.trim();
    if (!trimmed) return null;
    return 'v' + trimmed.replace(/^v/i, '');
  }

  function readCachedVersion(key) {
    try {
      var raw = localStorage.getItem(VERSION_CACHE_PREFIX + key);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && parsed.v && Date.now() - parsed.t < VERSION_CACHE_TTL_MS) {
        return parsed.v;
      }
    } catch (e) {}
    return null;
  }

  function writeCachedVersion(key, version) {
    try {
      localStorage.setItem(
        VERSION_CACHE_PREFIX + key,
        JSON.stringify({ v: version, t: Date.now() })
      );
    } catch (e) {}
  }

  function fetchJson(url) {
    return fetch(url, { headers: { Accept: 'application/json' } }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }

  function fetchLatestVersion(npmPkg, repo, branch) {
    var chain = Promise.reject(new Error('init'));

    if (npmPkg) {
      chain = chain.catch(function () {
        return fetchJson('https://registry.npmjs.org/' + encodeURIComponent(npmPkg) + '/latest').then(
          function (data) {
            var v = formatVersion(data && data.version);
            if (!v) throw new Error('no npm version');
            return v;
          }
        );
      });
    }

    if (repo) {
      chain = chain.catch(function () {
        return fetchJson('https://api.github.com/repos/' + repo + '/releases/latest').then(
          function (data) {
            var v = formatVersion(data && data.tag_name);
            if (!v) throw new Error('no release tag');
            return v;
          }
        );
      });

      if (branch) {
        chain = chain.catch(function () {
          return fetchJson(
            'https://raw.githubusercontent.com/' + repo + '/' + branch + '/package.json'
          ).then(function (data) {
            var v = formatVersion(data && data.version);
            if (!v) throw new Error('no package version');
            return v;
          });
        });
      }
    }

    return chain;
  }

  var versionBadges = document.querySelectorAll('[data-version-badge]');
  for (var i = 0; i < versionBadges.length; i++) {
    (function (badge) {
      var npmPkg = badge.getAttribute('data-npm');
      var repo = badge.getAttribute('data-repo');
      var branch = badge.getAttribute('data-branch');
      var cacheKey = npmPkg || repo;
      if (!cacheKey) return;

      var cached = readCachedVersion(cacheKey);
      if (cached) {
        badge.textContent = cached;
        badge.title = 'Latest release: ' + cached;
        return;
      }

      fetchLatestVersion(npmPkg, repo, branch)
        .then(function (version) {
          badge.textContent = version;
          badge.title = 'Latest release: ' + version;
          writeCachedVersion(cacheKey, version);
        })
        .catch(function () {
          // Keep default "Active" fallback silently
        });
    })(versionBadges[i]);
  }

  // One-click email copy with visual feedback
  var copyBtn = document.getElementById('copy-email');
  var copyStatus = document.getElementById('copy-email-status');
  var copyResetTimer = 0;

  function fallbackCopyText(text) {
    var textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
    } catch (e) {}
    document.body.removeChild(textarea);
  }

  function showCopiedFeedback() {
    if (!copyBtn) return;
    copyBtn.classList.add('is-copied');
    copyBtn.title = 'Copied';
    if (copyStatus) copyStatus.textContent = 'Email copied to clipboard';

    if (copyResetTimer) {
      window.clearTimeout(copyResetTimer);
    }
    copyResetTimer = window.setTimeout(function () {
      copyBtn.classList.remove('is-copied');
      copyBtn.title = 'Copy email';
      if (copyStatus) copyStatus.textContent = '';
      copyResetTimer = 0;
    }, 1800);
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var email = copyBtn.getAttribute('data-copy');
      if (!email) return;

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(email)
          .then(showCopiedFeedback)
          .catch(function () {
            fallbackCopyText(email);
            showCopiedFeedback();
          });
      } else {
        fallbackCopyText(email);
        showCopiedFeedback();
      }
    });
  }

  // Subtle cursor spotlight on project rows (zero per-move allocations)
  var reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var projectItems = document.querySelectorAll('.project-item');

  if (!reducedMotionQuery.matches) {
    var activeRectLeft = 0;
    var activeRectTop = 0;

    function handleProjectEnter(event) {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      var rect = event.currentTarget.getBoundingClientRect();
      activeRectLeft = rect.left;
      activeRectTop = rect.top;
    }

    function handleProjectMove(event) {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      var style = event.currentTarget.style;
      style.setProperty('--mx', event.clientX - activeRectLeft + 'px');
      style.setProperty('--my', event.clientY - activeRectTop + 'px');
    }

    for (var j = 0; j < projectItems.length; j++) {
      projectItems[j].addEventListener('pointerenter', handleProjectEnter, { passive: true });
      projectItems[j].addEventListener('pointermove', handleProjectMove, { passive: true });
    }
  }

  // Reusable random-character scramble decoder
  var SCRAMBLE_UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  var SCRAMBLE_LOWER = 'abcdefghijklmnopqrstuvwxyz';
  var SCRAMBLE_URL_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789/._-';

  function pickScrambleChar(targetChar, mode) {
    if (mode === 'url') {
      return SCRAMBLE_URL_CHARS.charAt(
        Math.floor(Math.random() * SCRAMBLE_URL_CHARS.length)
      );
    }
    if (targetChar >= 'A' && targetChar <= 'Z') {
      return SCRAMBLE_UPPER.charAt(Math.floor(Math.random() * SCRAMBLE_UPPER.length));
    }
    return SCRAMBLE_LOWER.charAt(Math.floor(Math.random() * SCRAMBLE_LOWER.length));
  }

  function createScrambler(el, options) {
    var duration = (options && options.duration) || 380;
    var mode = (options && options.mode) || 'text';
    var preserveSpaces = mode !== 'url';
    var rafId = 0;
    var active = false;

    function stop() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      active = false;
    }

    function run(target) {
      if (!el || !target) return;
      stop();

      if (reducedMotionQuery.matches) {
        el.textContent = target;
        return;
      }

      var len = target.length;
      var startTime = performance.now();
      var lastNoiseTime = 0;
      var noiseBuf = new Array(len);
      active = true;

      function step(now) {
        var elapsed = now - startTime;
        var progress = Math.min(1, elapsed / duration);
        var lockedCount = Math.floor(progress * len);

        if (progress >= 1) {
          el.textContent = target;
          rafId = 0;
          active = false;
          return;
        }

        var refreshNoise = now - lastNoiseTime >= 28;
        if (refreshNoise) lastNoiseTime = now;

        var out = '';
        for (var k = 0; k < len; k++) {
          var ch = target.charAt(k);
          if (k < lockedCount || (preserveSpaces && (ch === ' ' || ch === '.' || ch === '-'))) {
            out += ch;
          } else {
            if (refreshNoise || !noiseBuf[k]) {
              noiseBuf[k] = pickScrambleChar(ch, mode);
            }
            out += noiseBuf[k];
          }
        }

        el.textContent = out;
        rafId = window.requestAnimationFrame(step);
      }

      rafId = window.requestAnimationFrame(step);
    }

    return {
      run: run,
      stop: stop,
      isActive: function () {
        return active;
      }
    };
  }

  // Hero entrance & hover scramble animation
  var heroTitle = document.getElementById('hero-title');
  var heroLead = document.querySelector('.hero-lead');
  if (heroTitle && !reducedMotionQuery.matches) {
    var heroTitleText = heroTitle.textContent.trim();
    var titleScrambler = createScrambler(heroTitle, { duration: 460, mode: 'text' });
    titleScrambler.run(heroTitleText);

    heroTitle.addEventListener('pointerenter', function (event) {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      if (!titleScrambler.isActive()) {
        titleScrambler.run(heroTitleText);
      }
    });
  }

  if (heroLead && !reducedMotionQuery.matches) {
    var heroLeadText = heroLead.textContent.replace(/\s+/g, ' ').trim();
    var leadScrambler = createScrambler(heroLead, { duration: 680, mode: 'text' });
    window.setTimeout(function () {
      leadScrambler.run(heroLeadText);
    }, 120);
  }

  // Random-character scramble URL reveal on project hover
  function formatDisplayUrl(href) {
    if (!href) return '';
    return href.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  }

  function setupUrlScramble(item) {
    var urlEl = item.querySelector('.project-url');
    var primaryLink = item.querySelector('.project-name a');
    if (!urlEl || !primaryLink) return;

    var primaryUrl = formatDisplayUrl(primaryLink.getAttribute('href'));
    var currentTarget = '';
    var scrambler = createScrambler(urlEl, { duration: 380, mode: 'url' });

    function scrambleTo(target) {
      if (!target || target === currentTarget) return;
      currentTarget = target;
      scrambler.run(target);
    }

    item.addEventListener('pointerenter', function (event) {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      scrambleTo(primaryUrl);
    });

    item.addEventListener('pointerleave', function () {
      scrambler.stop();
      currentTarget = '';
    });

    item.addEventListener('focusin', function (event) {
      var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
      scrambleTo(formatDisplayUrl(link ? link.getAttribute('href') : primaryUrl));
    });

    item.addEventListener('focusout', function (event) {
      if (!event.relatedTarget || !item.contains(event.relatedTarget)) {
        scrambler.stop();
        currentTarget = '';
      }
    });

    var subLinks = item.querySelectorAll('.project-status[href], .project-links a[href]');
    for (var s = 0; s < subLinks.length; s++) {
      (function (link) {
        var subUrl = formatDisplayUrl(link.getAttribute('href'));
        link.addEventListener('pointerenter', function (event) {
          if (event.pointerType && event.pointerType !== 'mouse') return;
          scrambleTo(subUrl);
        });
        link.addEventListener('pointerleave', function (event) {
          if (event.pointerType && event.pointerType !== 'mouse') return;
          if (event.relatedTarget && item.contains(event.relatedTarget)) {
            scrambleTo(primaryUrl);
          }
        });
      })(subLinks[s]);
    }
  }

  for (var m = 0; m < projectItems.length; m++) {
    setupUrlScramble(projectItems[m]);
  }

  // Live deep-space background from NASA Image Library (API key-free, CORS-enabled)
  var spaceImg = document.getElementById('space-bg-img');
  var spaceCredit = document.getElementById('space-credit');
  var spaceCreditLink = document.getElementById('space-credit-link');
  var spaceRefreshBtn = document.getElementById('space-refresh');

  if (spaceImg) {
    var SPACE_QUERIES = [
      'james webb nebula',
      'hubble deep space nebula',
      'james webb galaxy',
      'hubble spiral galaxy',
      'carina nebula webb'
    ];
    var EXCLUDE_PATTERN = /briefing|conference|ceremony|administrator|team|scientist|engineer|diagram|chart|infographic|spectrum|poster|illustration|artist|press|portrait|logo|banner|meeting/i;
    var spacePool = [];
    var spaceIndex = -1;
    var spaceLoading = false;

    function isGoodSpaceItem(item) {
      if (!item || !item.data || !item.data[0] || !item.href) return false;
      var meta = item.data[0];
      var id = meta.nasa_id || '';
      var title = meta.title || '';
      if (/^NHQ/i.test(id)) return false;
      if (EXCLUDE_PATTERN.test(title)) return false;
      return true;
    }

    function pickBestAssetUrl(assets) {
      if (!Array.isArray(assets)) return null;
      var large = null;
      var medium = null;
      var orig = null;
      for (var i = 0; i < assets.length; i++) {
        var url = assets[i];
        if (typeof url !== 'string' || !/\.(jpe?g|png|webp)$/i.test(url)) continue;
        if (url.indexOf('~large.') !== -1) large = url;
        else if (url.indexOf('~medium.') !== -1) medium = url;
        else if (url.indexOf('~orig.') !== -1) orig = url;
      }
      // Prefer fast high-res (~large / ~medium) before huge multi-MB ~orig files
      var chosen = large || medium || orig;
      return chosen ? chosen.replace(/^http:\/\//i, 'https://') : null;
    }

    function applySpacePhoto(item) {
      var meta = item.data[0];

      return fetchJson(item.href.replace(/^http:\/\//i, 'https://'))
        .then(function (assets) {
          var imgUrl = pickBestAssetUrl(assets);
          if (!imgUrl) throw new Error('no suitable image');
          return imgUrl;
        })
        .then(function (imgUrl) {
          return new Promise(function (resolve, reject) {
            var settled = false;
            var preloader = new Image();
            var timer = window.setTimeout(function () {
              if (!settled) {
                settled = true;
                reject(new Error('image timeout'));
              }
            }, 7000);

            preloader.decoding = 'async';
            preloader.onload = function () {
              if (settled) return;
              settled = true;
              window.clearTimeout(timer);
              // Reject tiny thumbnails or extreme vertical strips while allowing square/landscape JWST & Hubble shots
              if (
                preloader.naturalWidth < 800 ||
                preloader.naturalWidth / Math.max(1, preloader.naturalHeight) < 0.75
              ) {
                reject(new Error('low resolution'));
                return;
              }
              resolve(imgUrl);
            };
            preloader.onerror = function () {
              if (settled) return;
              settled = true;
              window.clearTimeout(timer);
              reject(new Error('image load error'));
            };
            preloader.src = imgUrl;
          });
        })
        .then(function (imgUrl) {
          spaceImg.classList.remove('is-loaded');
          spaceImg.src = imgUrl;
          void spaceImg.offsetWidth;
          spaceImg.classList.add('is-loaded');

          if (spaceCredit && spaceCreditLink) {
            var cleanTitle = (meta.title || 'Deep Space').replace(/\s+/g, ' ').trim();
            spaceCreditLink.textContent = 'NASA · ' + cleanTitle;
            spaceCreditLink.title = cleanTitle;
            spaceCreditLink.href =
              'https://images.nasa.gov/details/' + encodeURIComponent(meta.nasa_id || '');
            spaceCredit.hidden = false;
          }
        });
    }

    function fetchSpacePool() {
      var query = SPACE_QUERIES[Math.floor(Math.random() * SPACE_QUERIES.length)];
      var endpoint =
        'https://images-api.nasa.gov/search?q=' +
        encodeURIComponent(query) +
        '&media_type=image&page_size=24';

      return fetchJson(endpoint).then(function (data) {
        var items = (data && data.collection && data.collection.items) || [];
        var filtered = [];
        for (var i = 0; i < items.length; i++) {
          if (isGoodSpaceItem(items[i])) filtered.push(items[i]);
        }
        for (var j = filtered.length - 1; j > 0; j--) {
          var r = Math.floor(Math.random() * (j + 1));
          var tmp = filtered[j];
          filtered[j] = filtered[r];
          filtered[r] = tmp;
        }
        spacePool = filtered;
        spaceIndex = -1;
      });
    }

    function tryNextCandidate(attemptsLeft) {
      if (attemptsLeft <= 0 || !spacePool.length) {
        return Promise.reject(new Error('no suitable high-res photo'));
      }
      spaceIndex = (spaceIndex + 1) % spacePool.length;
      return applySpacePhoto(spacePool[spaceIndex]).catch(function () {
        return tryNextCandidate(attemptsLeft - 1);
      });
    }

    function loadNextSpaceImage() {
      if (spaceLoading) return;
      spaceLoading = true;
      if (spaceRefreshBtn) spaceRefreshBtn.classList.add('is-loading');

      var ready =
        spacePool.length > 0 && spaceIndex + 1 < spacePool.length
          ? Promise.resolve()
          : fetchSpacePool();

      ready
        .then(function () {
          return tryNextCandidate(Math.min(12, spacePool.length));
        })
        .catch(function () {
          // Retry once with a fresh query if the current pool had no usable candidates
          return fetchSpacePool().then(function () {
            return tryNextCandidate(Math.min(10, spacePool.length));
          });
        })
        .catch(function () {
          // Fail silently and keep clean default background
        })
        .then(function () {
          spaceLoading = false;
          if (spaceRefreshBtn) spaceRefreshBtn.classList.remove('is-loading');
        });
    }

    if (spaceRefreshBtn) {
      spaceRefreshBtn.addEventListener('click', loadNextSpaceImage);
    }

    loadNextSpaceImage();
  }
})();
