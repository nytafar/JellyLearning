// JellyLearning course player: a Udemy-style course page (video or document on the left, course content
// on the right) served by the plugin at <server>/ELearning/Web/player.html#<seriesId>[/<lectureId>].
//
// It signs in with the session jellyfin-web stored in this browser (same origin), plays videos with
// Jellyfin's own streaming (direct play, or HLS via Jellyfin transcoding/remuxing for mkv) and
// reports playback like jellyfin-web does, so resume positions and the course completion rule apply.
(function () {
    'use strict';

    const TICKS = 1e7;
    const base = location.pathname.slice(0, location.pathname.indexOf('/ELearning/Web/'));
    const $ = function (id) { return document.getElementById(id); };

    // ---- Icons (Material Icons paths, Apache-2.0) ---------------------------------------------------

    const paths = {
        back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
        close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
        expand: 'M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z',
        video: 'M10 16.5l6-4.5-6-4.5v9zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
        article: 'M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
        quiz: 'M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4z',
        link: 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z',
        download: 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z',
        folder: 'M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z',
        open: 'M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
        next: 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z',
        previous: 'M6 6h2v12H6zm3.5 6l8.5 6V6z',
        image: 'M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z',
        check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
        sync: 'M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z'
    };

    function icon(name) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('class', 'icon');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', paths[name]);
        svg.append(path);
        return svg;
    }

    function h(tag, attrs) {
        const el = document.createElement(tag);
        for (const [key, value] of Object.entries(attrs || {})) {
            if (value === null || value === undefined || value === false) {
                continue;
            }
            if (key === 'class') {
                el.className = value;
            } else if (key === 'text') {
                el.textContent = value;
            } else if (key.startsWith('on')) {
                el.addEventListener(key.slice(2), value);
            } else {
                el.setAttribute(key, value === true ? '' : value);
            }
        }
        for (let i = 2; i < arguments.length; i++) {
            const child = arguments[i];
            if (child !== null && child !== undefined && child !== false) {
                el.append(child);
            }
        }
        return el;
    }

    // ---- Session ------------------------------------------------------------------------------------

    let token = null;
    let userId = null;
    let serverId = null;

    async function signIn() {
        const info = await fetch(base + '/System/Info/Public').then(function (r) { return r.json(); });
        serverId = info.Id;
        let credentials = null;
        try {
            credentials = JSON.parse(localStorage.getItem('jellyfin_credentials') || 'null');
        } catch (e) {
            credentials = null;
        }
        const server = ((credentials && credentials.Servers) || []).find(function (s) { return s.Id === serverId && s.AccessToken && s.UserId; });
        if (!server) {
            return false;
        }
        token = server.AccessToken;
        userId = server.UserId;
        return true;
    }

    // Only the token: Jellyfin then takes client and device from the token's own (jellyfin-web) device.
    function headers(json) {
        const result = { Authorization: 'MediaBrowser Token="' + token + '"' };
        if (json) {
            result['Content-Type'] = 'application/json';
        }
        return result;
    }

    function api(path, options) {
        const opts = Object.assign({}, options || {});
        opts.headers = headers(opts.body !== undefined);
        if (opts.body !== undefined && typeof opts.body !== 'string') {
            opts.body = JSON.stringify(opts.body);
        }
        return fetch(base + '/' + path, opts);
    }

    async function apiJson(path, options) {
        const response = await api(path, options);
        if (!response.ok) {
            throw new Error(path.split('?')[0] + ': HTTP ' + response.status);
        }
        return response.status === 204 ? null : response.json();
    }

    // Downloads and media elements can't send headers; jellyfin-web uses api_key the same way.
    function withKey(url) {
        return url + (url.indexOf('?') < 0 ? '?' : '&') + 'api_key=' + encodeURIComponent(token);
    }

    function downloadUrl(fileId) {
        return withKey(base + '/ELearning/Files/' + encodeURIComponent(fileId) + '?download=true');
    }

    function webUrl(itemId) {
        return base + '/web/#/details?id=' + encodeURIComponent(itemId) + '&serverId=' + encodeURIComponent(serverId);
    }

    // ---- Outline helpers --------------------------------------------------------------------------------

    let outline = null;
    let current = null; // { lecture, section, index }
    let viewingFile = null; // a resource shown in the stage instead of the current lecture
    const openSections = new Set(); // section indices

    function entries() {
        const list = [];
        outline.Sections.forEach(function (section, s) {
            section.Lectures.forEach(function (lecture) {
                list.push({ lecture: lecture, section: section, sectionIndex: s, index: list.length });
            });
        });
        return list;
    }

    function find(lectureId) {
        return entries().find(function (e) { return e.lecture.Id === lectureId; }) || null;
    }

    function resumeEntry() {
        const all = entries();
        return all.find(function (e) { return !e.lecture.Completed && e.lecture.PositionTicks > 0; })
            || all.find(function (e) { return !e.lecture.Completed; })
            || all[0] || null;
    }

    function isQuiz(lecture) {
        return /\bquiz\b/i.test(lecture.Title || lecture.Name || '');
    }

    // Quizzes exported as lecture resources (Udemy "N-Resources/... - Quiz.html").
    function quizzesOf(lecture) {
        return lecture.Attachments.filter(function (f) { return f.Kind === 'Html' && !f.ExternalUrl && isQuiz(f); });
    }

    function kindIcon(item) {
        if (item.ExternalUrl) {
            return 'link';
        }
        if (item.Kind === 'Video') {
            return 'video';
        }
        if (item.Kind === 'Image') {
            return 'image';
        }
        if (item.Kind === 'Html' && isQuiz(item)) {
            return 'quiz';
        }
        return item.Kind === 'Archive' || item.Kind === 'Document' || item.Kind === 'Other' ? 'folder' : 'article';
    }

    function kindLabel(lecture) {
        if (lecture.Kind === 'Video') {
            return formatMinutes(lecture.RunTimeTicks) || 'Video';
        }
        if (lecture.ExternalUrl) {
            return 'Link';
        }
        if (isQuiz(lecture)) {
            return 'Quiz';
        }
        return lecture.Kind === 'Pdf' ? 'PDF' : 'Reading';
    }

    function formatMinutes(ticks) {
        if (!ticks) {
            return '';
        }
        const minutes = Math.max(1, Math.round(ticks / TICKS / 60));
        const hours = Math.floor(minutes / 60);
        return hours ? hours + 'hr ' + (minutes % 60) + 'min' : minutes + 'min';
    }

    function formatSize(bytes) {
        if (bytes === undefined || bytes === null) {
            return 'missing';
        }
        const units = ['B', 'KB', 'MB', 'GB'];
        let size = bytes;
        let unit = 0;
        while (size >= 1024 && unit < units.length - 1) {
            size /= 1024;
            unit++;
        }
        return (unit ? size.toFixed(size < 10 ? 1 : 0) : size) + ' ' + units[unit];
    }

    function videoTicks(lectures) {
        return lectures.reduce(function (sum, l) { return sum + (l.Kind === 'Video' ? (l.RunTimeTicks || 0) : 0); }, 0);
    }

    async function reloadOutline() {
        outline = await apiJson('ELearning/Courses/' + encodeURIComponent(outline.SeriesId) + '/Outline');
        if (current) {
            current = find(current.lecture.Id) || current;
        }
        renderHeader();
        renderSidebar();
        renderLectureBar();
        renderResources();
    }

    // ---- Completion --------------------------------------------------------------------------------------

    async function setCompleted(lecture, completed) {
        if (lecture.Kind === 'Video') {
            if (!lecture.ItemId) {
                return;
            }
            await api('UserPlayedItems/' + encodeURIComponent(lecture.ItemId) + '?userId=' + encodeURIComponent(userId), { method: completed ? 'POST' : 'DELETE' });
        } else {
            await api('ELearning/Lectures/' + encodeURIComponent(lecture.Id) + '/Complete', { method: completed ? 'POST' : 'DELETE' });
        }
        lecture.Completed = completed;
        await reloadOutline();
    }

    // ---- Video playback ------------------------------------------------------------------------------

    let playback = null; // { itemId, mediaSourceId, playSessionId, playMethod, video, hls, timer, stopped }

    function deviceProfile(video) {
        const can = function (type) { return video.canPlayType(type).replace('no', '') !== ''; };
        const videoCodecs = ['h264'];
        if (can('video/mp4; codecs="hvc1.1.6.L93.B0"')) {
            videoCodecs.push('hevc');
        }
        if (can('video/mp4; codecs="av01.0.05M.08"')) {
            videoCodecs.push('av1');
        }
        const directPlay = [{ Container: 'mp4,m4v', Type: 'Video', VideoCodec: videoCodecs.join(','), AudioCodec: 'aac,mp3,opus,flac' }];
        if (can('video/webm')) {
            directPlay.push({ Container: 'webm', Type: 'Video', VideoCodec: 'vp8,vp9,av1', AudioCodec: 'vorbis,opus' });
        }
        return {
            MaxStreamingBitrate: 120000000,
            MaxStaticBitrate: 100000000,
            DirectPlayProfiles: directPlay,
            TranscodingProfiles: [{
                Container: 'ts', Type: 'Video', VideoCodec: 'h264', AudioCodec: 'aac,mp3', Context: 'Streaming',
                Protocol: 'hls', MaxAudioChannels: '2', MinSegments: 1, BreakOnNonKeyFrames: true
            }],
            ContainerProfiles: [],
            CodecProfiles: [],
            SubtitleProfiles: [{ Format: 'vtt', Method: 'External' }]
        };
    }

    function report(endpoint, extra, keepalive) {
        if (!playback) {
            return Promise.resolve();
        }
        const video = playback.video;
        const body = Object.assign({
            ItemId: playback.itemId,
            MediaSourceId: playback.mediaSourceId,
            PlaySessionId: playback.playSessionId,
            PlayMethod: playback.playMethod,
            CanSeek: true,
            IsPaused: video.paused,
            IsMuted: video.muted,
            VolumeLevel: Math.round(video.volume * 100),
            PositionTicks: Math.round((video.currentTime || 0) * TICKS)
        }, extra || {});
        return api('Sessions/Playing' + endpoint, { method: 'POST', body: body, keepalive: !!keepalive }).catch(function () { });
    }

    // Returns the stop report's promise, or null when nothing was playing.
    function stopPlayback(keepalive) {
        if (!playback || playback.stopped) {
            return null;
        }
        playback.stopped = true;
        clearInterval(playback.timer);
        const done = report('/Stopped', null, keepalive);
        if (playback.hls) {
            playback.hls.destroy();
        }
        playback.video.removeAttribute('src');
        playback.video.load();
        playback = null;
        return done;
    }

    async function playVideo(entry, stage) {
        const lecture = entry.lecture;
        if (!lecture.ItemId) {
            stage.append(message('Not in the library yet', 'This video hasn’t been added by a library scan yet.'));
            return;
        }
        const video = h('video', { controls: true, playsinline: true, preload: 'auto' });
        stage.append(video);

        const [info, userData] = await Promise.all([
            apiJson('Items/' + encodeURIComponent(lecture.ItemId) + '/PlaybackInfo', {
                method: 'POST',
                body: { UserId: userId, DeviceProfile: deviceProfile(video), AutoOpenLiveStream: false, EnableDirectPlay: true, EnableDirectStream: true, EnableTranscoding: true, AllowVideoStreamCopy: true, AllowAudioStreamCopy: true }
            }),
            apiJson('UserItems/' + encodeURIComponent(lecture.ItemId) + '/UserData?userId=' + encodeURIComponent(userId)).catch(function () { return null; })
        ]);
        if (current !== entry) {
            return;
        }
        const source = info.MediaSources && info.MediaSources[0];
        if (!source) {
            throw new Error('no playable source');
        }

        let url;
        let playMethod;
        if (source.SupportsDirectPlay) {
            url = withKey(base + '/Videos/' + encodeURIComponent(lecture.ItemId) + '/stream?static=true&mediaSourceId=' + encodeURIComponent(source.Id));
            playMethod = 'DirectPlay';
        } else if (source.TranscodingUrl) {
            url = base + source.TranscodingUrl;
            if (!/[?&](api_key|ApiKey)=/i.test(url)) {
                url = withKey(url);
            }
            playMethod = source.SupportsDirectStream ? 'DirectStream' : 'Transcode';
        } else {
            throw new Error('the browser can’t play this file and Jellyfin offered no transcode');
        }

        // Sidecar subtitles (Jellyfin converts them to WebVTT).
        (source.MediaStreams || []).filter(function (s) { return s.Type === 'Subtitle' && s.DeliveryUrl; }).forEach(function (s, i) {
            video.append(h('track', { kind: 'subtitles', src: base + s.DeliveryUrl, srclang: s.Language || 'und', label: s.DisplayTitle || s.Language || 'Subtitles ' + (i + 1) }));
        });

        loadTranscriptCues(lecture, source).then(function (loaded) {
            if (loaded && current === entry && playback && playback.video === video) {
                showTranscript(video, loaded.cues, loaded.words);
            }
        }).catch(function (err) { console.warn('[JellyLearning player] transcript', err); });

        const start = userData && !userData.Played && userData.PlaybackPositionTicks ? userData.PlaybackPositionTicks / TICKS : 0;
        playback = { itemId: lecture.ItemId, mediaSourceId: source.Id, playSessionId: info.PlaySessionId, playMethod: playMethod, video: video, hls: null, timer: null, stopped: false };
        const session = playback;

        const isHls = /\.m3u8(\?|$)/i.test(url.split('?')[0]) || /m3u8/i.test(source.TranscodingSubProtocol || '') || source.TranscodingSubProtocol === 'hls';
        if (isHls && !video.canPlayType('application/vnd.apple.mpegurl') && window.Hls && window.Hls.isSupported()) {
            session.hls = new window.Hls({ startPosition: start });
            session.hls.loadSource(url);
            session.hls.attachMedia(video);
        } else {
            video.src = url;
            if (start) {
                video.addEventListener('loadedmetadata', function () { video.currentTime = start; }, { once: true });
            }
        }

        let started = false;
        video.addEventListener('playing', function () {
            if (!started) {
                started = true;
                report('', { PositionTicks: Math.round(video.currentTime * TICKS) });
                session.timer = setInterval(function () {
                    if (!video.paused && !session.stopped) {
                        report('/Progress', { EventName: 'timeupdate' });
                    }
                }, 10000);
            } else {
                report('/Progress', { EventName: 'unpause' });
            }
        });
        video.addEventListener('pause', function () {
            if (started && !video.ended && !session.stopped) {
                report('/Progress', { EventName: 'pause' });
            }
        });
        video.addEventListener('seeked', function () {
            if (started && !session.stopped) {
                report('/Progress', { EventName: 'timeupdate' });
            }
        });
        video.addEventListener('ended', function () {
            if (session.stopped) {
                return;
            }
            stopPlayback().then(function () { setTimeout(reloadOutline, 1500); });
            showUpNext(entry);
        });

        video.play().catch(function () { /* Autoplay blocked: the controls are there. */ });
    }

    // ---- Documents ---------------------------------------------------------------------------------------

    async function showDocument(entry, stage) {
        const lecture = entry.lecture;
        if (!lecture.Completed) {
            // Opening a reading or quiz completes it, like on the course site (the checkbox undoes it).
            setCompleted(lecture, true).catch(function () { });
        }
        if (lecture.ExternalUrl) {
            stage.append(message(lecture.Title, 'This lecture is an external page.',
                h('a', { class: 'button primary', href: lecture.ExternalUrl, target: '_blank', rel: 'noopener noreferrer' }, icon('open'), 'Open ' + new URL(lecture.ExternalUrl).hostname)));
            return;
        }
        stage.classList.add('document');
        await renderFileInto(stage, { Id: lecture.Id, Name: lecture.Title, Kind: lecture.Kind });
    }

    const objectUrls = [];

    async function renderFileInto(stage, file) {
        const id = encodeURIComponent(file.Id);
        if (file.Kind === 'Html' || file.Kind === 'Markdown' || file.Kind === 'Text') {
            // Fetched with the token in a header and shown in a sandbox without same-origin access,
            // so scripts in exported quizzes can run but can't reach the Jellyfin session.
            const response = await api('ELearning/Files/' + id + '/Render');
            if (!response.ok) {
                throw new Error('HTTP ' + response.status);
            }
            let html = await response.text();
            if (!/<base\b/i.test(html)) {
                html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, '$&<base target="_blank">') : '<base target="_blank">' + html;
            }
            const sandbox = (file.Kind === 'Html' ? 'allow-scripts ' : '') + 'allow-popups allow-popups-to-escape-sandbox';
            stage.replaceChildren(h('iframe', { sandbox: sandbox, srcdoc: html, title: file.Name, referrerpolicy: 'no-referrer' }));
            return;
        }
        const response = await api('ELearning/Files/' + id);
        if (!response.ok) {
            throw new Error('HTTP ' + response.status);
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(file.Kind === 'Pdf' ? new Blob([blob], { type: 'application/pdf' }) : blob);
        objectUrls.push(url);
        stage.replaceChildren(file.Kind === 'Image'
            ? h('div', { class: 'stage-image' }, h('img', { src: url, alt: file.Name }))
            : h('iframe', { src: url, title: file.Name }));
    }

    function message(title, text, action) {
        return h('div', { class: 'stage-message' }, h('h2', { text: title }), h('p', { text: text }), action || null);
    }

    // ---- Transcript ----------------------------------------------------------------------------------------
    // The Transcript tab of a video lecture: its word timings (<video>.<lang>.words.json, served by
    // ELearning/Lectures/{id}/Words) when it has them, otherwise the cues of its first text subtitle.
    // Cues are grouped into paragraphs; the spoken cue (and word) is highlighted and kept in view until
    // the user scrolls the transcript; clicking a word, cue or paragraph time seeks the video.

    let transcript = null; // the live view, see showTranscript

    function primaryTag(language) {
        return String(language || '').toLowerCase().split(/[-_]/)[0];
    }

    // The language to prefer: the browser's, matched loosely ("eng" streams, "en-US" browsers).
    function languageScore(language) {
        const wanted = primaryTag(navigator.language || 'en');
        const tag = primaryTag(language);
        if (!tag) {
            return 1;
        }
        return tag === wanted || (tag.length === 3 && tag.slice(0, 2) === wanted) ? 2 : 0;
    }

    function best(list, score) {
        return list.reduce(function (a, b) { return score(b) > score(a) ? b : a; }, list[0]);
    }

    function parseTimestamp(value) {
        const parts = value.replace(',', '.').split(':').map(Number);
        return parts.reduce(function (sum, part) { return sum * 60 + part; }, 0);
    }

    // WebVTT (as Jellyfin delivers every text subtitle) to [{ start, end, text, words: [] }].
    function parseVtt(text) {
        const decoder = document.createElement('textarea');
        const cues = [];
        text.replace(/\r\n?/g, '\n').split(/\n{2,}/).forEach(function (block) {
            const lines = block.split('\n');
            const at = lines.findIndex(function (l) { return l.indexOf('-->') >= 0; });
            const timing = at < 0 ? null : lines[at].match(/^\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/);
            if (!timing) {
                return;
            }
            decoder.innerHTML = lines.slice(at + 1).join(' ').replace(/<[^>]*>/g, '');
            const cueText = decoder.value.replace(/\s+/g, ' ').trim();
            const previous = cues[cues.length - 1];
            if (!cueText || (previous && previous.text === cueText)) {
                return;
            }
            cues.push({ start: parseTimestamp(timing[1]), end: parseTimestamp(timing[2]), text: cueText, words: [] });
        });
        return cues.sort(function (a, b) { return a.start - b.start; });
    }

    async function loadTranscriptCues(lecture, source) {
        const sidecars = lecture.WordTimings || [];
        if (sidecars.length) {
            const language = best(sidecars, function (s) { return languageScore(s.Language); }).Language;
            try {
                const data = await apiJson('ELearning/Lectures/' + encodeURIComponent(lecture.Id) + '/Words' + (language ? '?language=' + encodeURIComponent(language) : ''));
                const cues = data.Segments.map(function (s) {
                    return { start: s.Start, end: s.End, text: s.Text, words: s.Words.map(function (w) { return { start: w.Start, end: w.End, text: w.Text.trim() }; }) };
                });
                if (cues.length) {
                    return { cues: cues, words: cues.some(function (c) { return c.words.length; }) };
                }
            } catch (err) {
                console.warn('[JellyLearning player] word timings', err);
            }
        }
        const tracks = (source.MediaStreams || []).filter(function (s) { return s.Type === 'Subtitle' && s.DeliveryUrl && s.IsTextSubtitleStream !== false; });
        if (!tracks.length) {
            return null;
        }
        const track = best(tracks, function (s) { return languageScore(s.Language) * 2 + (s.IsDefault ? 1 : 0); });
        const response = await fetch(base + track.DeliveryUrl, { headers: headers() });
        if (!response.ok) {
            throw new Error('subtitles: HTTP ' + response.status);
        }
        const cues = parseVtt(await response.text());
        return cues.length ? { cues: cues, words: false } : null;
    }

    // Paragraphs: a new one after a pause, or once a paragraph is long enough and a sentence ends.
    function paragraphsOf(cues) {
        const paragraphs = [];
        let paragraph = null;
        let length = 0;
        cues.forEach(function (cue, i) {
            const previous = cues[i - 1];
            const gap = previous ? cue.start - previous.end : 0;
            const sentenceEnded = previous && /[.!?…]["'”’)\]]*$/.test(previous.text);
            if (!paragraph || gap >= 3 || (sentenceEnded && (gap >= 1.2 || length >= 450)) || length >= 1000) {
                paragraph = [];
                paragraphs.push(paragraph);
                length = 0;
            }
            paragraph.push(cue);
            length += cue.text.length + 1;
        });
        return paragraphs;
    }

    function formatClock(seconds) {
        const s = Math.max(0, Math.floor(seconds));
        const hours = Math.floor(s / 3600);
        const mm = Math.floor(s / 60) % 60;
        const ss = String(s % 60).padStart(2, '0');
        return hours ? hours + ':' + String(mm).padStart(2, '0') + ':' + ss : mm + ':' + ss;
    }

    // Index of the last item starting at or before t (-1 when none).
    function lastStartedAt(items, t) {
        let lo = 0;
        let hi = items.length - 1;
        let found = -1;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (items[mid].start <= t + 0.05) {
                found = mid;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        return found;
    }

    function hideTranscript() {
        if (transcript) {
            transcript.dispose();
            transcript = null;
        }
        $('tab-transcript').replaceChildren();
        const tab = document.querySelector('.tab[data-tab="transcript"]');
        tab.hidden = true;
        if (tab.getAttribute('aria-selected') === 'true') {
            selectTab('overview', false);
        }
    }

    function showTranscript(video, cues, hasWords) {
        hideTranscript();
        const controller = new AbortController();
        const on = function (target, type, handler, options) {
            target.addEventListener(type, handler, Object.assign({ signal: controller.signal }, options || {}));
        };
        const smooth = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        const state = { cue: -1, word: null, follow: true, frame: 0 };

        const scroller = h('div', { class: 'transcript-scroll' + (hasWords ? ' words' : '') });
        const follow = h('input', { type: 'checkbox', checked: true });
        const resume = h('button', { type: 'button', class: 'button primary transcript-resume', hidden: true }, icon('sync'), 'Resume auto-scroll');
        const panel = $('tab-transcript');
        panel.replaceChildren(h('div', { class: 'transcript' },
            h('div', { class: 'transcript-head' },
                h('span', { class: 'muted', text: hasWords ? 'Click a word to jump to it' : 'Click a sentence to jump to it' }),
                h('label', { class: 'transcript-follow' }, follow, 'Auto-scroll')),
            scroller,
            resume));

        paragraphsOf(cues).forEach(function (paragraph) {
            const text = h('p', { class: 'transcript-text' });
            paragraph.forEach(function (cue, i) {
                cue.el = h('span', { class: 'transcript-cue' });
                if (cue.words.length) {
                    cue.words.forEach(function (word, w) {
                        word.el = h('span', { class: 'transcript-word', text: word.text });
                        cue.el.append(w ? ' ' : '', word.el);
                    });
                } else {
                    cue.el.textContent = cue.text;
                }
                text.append(i ? ' ' : '', cue.el);
            });
            const start = paragraph[0].start;
            scroller.append(h('div', { class: 'transcript-paragraph' },
                h('button', { type: 'button', class: 'transcript-time', text: formatClock(start), 'aria-label': 'Play from ' + formatClock(start), onclick: function () { seek(start); } }),
                text));
        });

        // Item lookups for the click handler.
        const byElement = new Map();
        cues.forEach(function (cue) {
            byElement.set(cue.el, cue.start);
            cue.words.forEach(function (word) { byElement.set(word.el, word.start); });
        });

        function setFollow(value) {
            state.follow = value;
            follow.checked = value;
            resume.hidden = value;
            if (value) {
                reveal(true);
            }
        }

        function seek(seconds) {
            video.currentTime = seconds;
            setFollow(true);
            update();
        }

        // Keeps the spoken cue in the upper part of the transcript box; scrolls only the box, never the page.
        function reveal(force) {
            const cue = cues[state.cue];
            if (!cue || !state.follow || scroller.clientHeight === 0) {
                return;
            }
            const top = cue.el.offsetTop; // the scroll box is the offset parent (position: relative)
            const view = scroller.clientHeight;
            const position = top - scroller.scrollTop;
            if (force || position < view * 0.1 || position + cue.el.offsetHeight > view * 0.65) {
                scroller.scrollTo({ top: Math.max(0, top - view * 0.25), behavior: smooth ? 'smooth' : 'auto' });
            }
        }

        function update() {
            const t = video.currentTime || 0;
            const index = lastStartedAt(cues, t);
            if (index !== state.cue) {
                if (cues[state.cue]) {
                    cues[state.cue].el.classList.remove('current');
                }
                state.cue = index;
                if (cues[index]) {
                    cues[index].el.classList.add('current');
                }
                reveal(false);
            }
            let word = null;
            const cue = cues[index];
            if (cue && cue.words.length) {
                const w = lastStartedAt(cue.words, t);
                const candidate = cue.words[w];
                const next = cue.words[w + 1];
                if (candidate && t <= Math.max(candidate.end + 0.25, next ? Math.min(next.start, candidate.end + 1) : candidate.end + 0.25)) {
                    word = candidate;
                }
            }
            if (word !== state.word) {
                if (state.word) {
                    state.word.el.classList.remove('current');
                }
                state.word = word;
                if (word) {
                    word.el.classList.add('current');
                }
            }
        }

        // Word highlights need more than timeupdate's ~4 updates a second.
        function tick() {
            update();
            state.frame = !video.paused && !video.ended ? requestAnimationFrame(tick) : 0;
        }

        function startTicking() {
            if (hasWords && !state.frame) {
                state.frame = requestAnimationFrame(tick);
            }
        }

        // Anything the user does to scroll the transcript stops following; the button brings it back.
        function userScrolled() {
            if (state.follow) {
                setFollow(false);
            }
        }

        on(scroller, 'wheel', userScrolled, { passive: true });
        on(scroller, 'touchmove', userScrolled, { passive: true });
        on(scroller, 'mousedown', function (e) { if (e.target === scroller) { userScrolled(); } });
        on(scroller, 'keydown', function (e) {
            if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].indexOf(e.key) >= 0 && e.target === scroller) {
                userScrolled();
            }
        });
        on(scroller, 'click', function (e) {
            if (window.getSelection && String(window.getSelection()).length) {
                return; // selecting text to copy, not seeking
            }
            const target = e.target.closest('.transcript-word, .transcript-cue');
            if (target && byElement.has(target)) {
                seek(byElement.get(target));
            }
        });
        on(follow, 'change', function () { setFollow(follow.checked); });
        on(resume, 'click', function () { setFollow(true); });
        on(video, 'timeupdate', update);
        on(video, 'seeked', update);
        on(video, 'playing', startTicking);

        transcript = {
            reveal: function () { reveal(true); },
            dispose: function () {
                controller.abort();
                cancelAnimationFrame(state.frame);
            }
        };

        const tab = document.querySelector('.tab[data-tab="transcript"]');
        tab.hidden = false;
        if (preferredTab() === 'transcript') {
            selectTab('transcript', false);
        }
        update();
        if (!video.paused) {
            startTicking();
        }
    }

    // ---- Navigation ---------------------------------------------------------------------------------------

    let upNextTimer = null;

    function showUpNext(entry) {
        const next = entries()[entry.index + 1];
        const stage = $('stage');
        const quizzes = quizzesOf(entry.lecture);
        const others = entry.lecture.Attachments.length - quizzes.length;

        // A quiz belonging to the lecture: offer it first and don't move on by ourselves.
        if (quizzes.length) {
            const overlay = h('div', { class: 'up-next' }, h('div', { class: 'up-next-card' },
                h('div', { class: 'label', text: 'Before you move on' }),
                h('div', { class: 'title', text: quizzes.length === 1 ? 'This lecture has a quiz' : 'This lecture has ' + quizzes.length + ' quizzes' }),
                h('div', { class: 'actions' },
                    ...quizzes.map(function (quiz) {
                        return h('button', { type: 'button', class: 'button primary', onclick: function () { overlay.remove(); openFileInStage(quiz); } },
                            icon('quiz'), quizzes.length === 1 ? 'Take the quiz' : quiz.Name.replace(/\.html?$/i, ''));
                    }),
                    next ? h('button', { type: 'button', class: 'button', onclick: function () { overlay.remove(); go(next); } }, 'Skip to next lecture', icon('next')) : null),
                others ? resourcesHint(others, function () { overlay.remove(); }) : null));
            stage.append(overlay);
            return;
        }

        if (!next) {
            stage.append(h('div', { class: 'up-next' }, h('div', { class: 'up-next-card' },
                h('div', { class: 'title', text: 'You\u2019ve reached the end of the course' }),
                h('div', { class: 'actions' }, h('a', { class: 'button', href: webUrl(outline.SeriesId) }, 'Back to the course page')))));
            return;
        }
        let seconds = 5;
        const label = h('div', { class: 'label', text: 'Up next in ' + seconds + 's' });
        const cancel = function () {
            clearInterval(upNextTimer);
            upNextTimer = null;
            overlay.remove();
        };
        const overlay = h('div', { class: 'up-next' }, h('div', { class: 'up-next-card' },
            label,
            h('div', { class: 'title', text: next.lecture.Title }),
            h('div', { class: 'actions' },
                h('button', { type: 'button', class: 'button', onclick: cancel }, 'Cancel'),
                h('button', { type: 'button', class: 'button primary', onclick: function () { cancel(); go(next); } }, icon('next'), 'Play now')),
            others ? resourcesHint(others, cancel) : null));
        stage.append(overlay);
        upNextTimer = setInterval(function () {
            seconds--;
            label.textContent = 'Up next in ' + seconds + 's';
            if (seconds <= 0) {
                cancel();
                go(next);
            }
        }, 1000);
    }

    // "This lecture has N resources" with a link to the Resources tab (stops the countdown).
    function resourcesHint(count, close) {
        return h('p', { class: 'up-next-hint' },
            icon('folder'), (count === 1 ? 'This lecture has 1 resource. ' : 'This lecture has ' + count + ' resources. '),
            h('button', { type: 'button', class: 'link-button', onclick: function () {
                close();
                selectTab('resources');
                $('tabs').scrollIntoView({ behavior: 'smooth' });
            } }, 'View resources'));
    }

    async function go(entry) {
        if (!entry) {
            return;
        }
        if (upNextTimer) {
            clearInterval(upNextTimer);
            upNextTimer = null;
        }
        const stopped = stopPlayback();
        objectUrls.splice(0).forEach(URL.revokeObjectURL);
        hideTranscript();

        current = entry;
        viewingFile = null;
        openSections.add(entry.sectionIndex);
        history.replaceState(null, '', '#' + outline.SeriesId + '/' + entry.lecture.Id);
        document.title = entry.lecture.Title + ' – ' + outline.Title;

        const stage = $('stage');
        stage.className = 'stage';
        stage.replaceChildren();
        renderSidebar();
        renderLectureBar();
        renderResources();
        scrollCurrentIntoView();

        try {
            if (entry.lecture.Kind === 'Video') {
                await playVideo(entry, stage);
            } else {
                await showDocument(entry, stage);
            }
        } catch (err) {
            stage.replaceChildren(message('This lecture can’t be shown here', err.message,
                h('a', { class: 'button', href: downloadUrl(entry.lecture.Id) }, icon('download'), 'Download')));
        }
        if (stopped) {
            // The completion rule is applied when Jellyfin raises the (asynchronous) stop event.
            stopped.then(function () { setTimeout(reloadOutline, 1500); });
        }
    }

    // Scrolls only the outline's own box (wide layout). Below the video (narrow layout) the page itself
    // would scroll, moving the video and the transcript out of view, so it is left alone there.
    function scrollCurrentIntoView() {
        const el = document.querySelector('.lecture.current');
        const box = $('sections');
        if (!el || box.scrollHeight <= box.clientHeight) {
            return;
        }
        const item = el.getBoundingClientRect();
        const view = box.getBoundingClientRect();
        if (item.top < view.top) {
            box.scrollTop += item.top - view.top;
        } else if (item.bottom > view.bottom) {
            box.scrollTop += item.bottom - view.bottom;
        }
    }

    // ---- Rendering ------------------------------------------------------------------------------------------

    function progressRing(percent) {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 36 36');
        svg.setAttribute('aria-hidden', 'true');
        const circle = function (color, dash) {
            const c = document.createElementNS(ns, 'circle');
            c.setAttribute('cx', '18');
            c.setAttribute('cy', '18');
            c.setAttribute('r', '15.9');
            c.setAttribute('fill', 'none');
            c.setAttribute('stroke', color);
            c.setAttribute('stroke-width', '3');
            if (dash !== undefined) {
                c.setAttribute('stroke-dasharray', dash + ' 100');
                c.setAttribute('transform', 'rotate(-90 18 18)');
            }
            return c;
        };
        svg.append(circle('#2e2e2e'), circle('#00a4dc', percent));
        return svg;
    }

    function renderHeader() {
        $('course-title').textContent = outline.Title;
        const back = $('back');
        back.href = webUrl(outline.SeriesId);
        back.replaceChildren(icon('back'));
        const progress = $('course-progress');
        progress.hidden = false;
        progress.replaceChildren(progressRing(outline.Progress.Percent),
            h('span', { text: outline.Progress.Completed + ' of ' + outline.Progress.Total + ' complete' }));
    }

    function fileRow(file) {
        const open = function () {
            if (file.ExternalUrl) {
                window.open(file.ExternalUrl, '_blank', 'noopener,noreferrer');
            } else if (['Pdf', 'Html', 'Markdown', 'Text', 'Image'].indexOf(file.Kind) >= 0) {
                openFileInStage(file);
            } else {
                location.href = downloadUrl(file.Id);
            }
        };
        return h('li', { class: 'file' },
            icon(kindIcon(file)),
            h('button', { type: 'button', class: 'file-name', onclick: open, text: file.Name, title: file.Name }),
            h('span', { class: 'file-meta', text: file.ExternalUrl ? new URL(file.ExternalUrl).hostname : formatSize(file.Size) }),
            file.ExternalUrl
                ? h('a', { class: 'icon-button', href: file.ExternalUrl, target: '_blank', rel: 'noopener noreferrer', title: 'Open link', 'aria-label': 'Open link' }, icon('open'))
                : h('a', { class: 'icon-button', href: downloadUrl(file.Id), title: 'Download', 'aria-label': 'Download ' + file.Name }, icon('download')));
    }

    // A resource opened from a lecture replaces the stage; the lecture bar offers the way back.
    async function openFileInStage(file) {
        const stopped = stopPlayback();
        hideTranscript();
        const stage = $('stage');
        stage.className = 'stage document';
        stage.replaceChildren(message('Loading…', file.Name));
        viewingFile = file;
        renderLectureBar();
        try {
            await renderFileInto(stage, file);
        } catch (err) {
            stage.replaceChildren(message('This file can’t be shown here', err.message, h('a', { class: 'button', href: downloadUrl(file.Id) }, icon('download'), 'Download')));
        }
        if (stopped) {
            stopped.then(function () { setTimeout(reloadOutline, 1500); });
        }
    }

    // What a resource belongs to, for the lecture bar ("resource of Ilab Basics 1").
    function ownerOf(file) {
        const lecture = entries().map(function (e) { return e.lecture; }).find(function (l) { return l.Attachments.some(function (a) { return a.Id === file.Id; }); });
        if (lecture) {
            return lecture.Title;
        }
        const section = outline.Sections.find(function (sec) { return sec.Resources.some(function (a) { return a.Id === file.Id; }); });
        return section ? 'section ' + section.Title : 'the course';
    }

    function renderLectureBar() {
        const file = viewingFile;
        const bar = $('lecture-bar');
        if (!current) {
            bar.hidden = true;
            return;
        }
        bar.hidden = false;
        const all = entries();
        const previous = all[current.index - 1];
        const next = all[current.index + 1];
        const lecture = current.lecture;
        bar.replaceChildren(...[
            h('button', { type: 'button', class: 'icon-button', title: 'Previous lecture', 'aria-label': 'Previous lecture', disabled: !previous, onclick: function () { go(previous); } }, icon('previous')),
            h('div', { class: 'lecture-bar-title', text: file ? file.Name + ' \u2013 resource of ' + ownerOf(file) : (current.index + 1) + '. ' + lecture.Title }),
            file ? h('button', { type: 'button', class: 'button', onclick: function () { go(current); } }, icon('back'), 'Back to lecture') : null,
            file ? h('a', { class: 'button', href: downloadUrl(file.Id) }, icon('download'), 'Download') : null,
            !file && lecture.Kind !== 'Video' ? h('a', { class: 'button', href: downloadUrl(lecture.Id) }, icon('download'), 'Download') : null,
            h('button', { type: 'button', class: 'button' + (next ? ' primary' : ''), disabled: !next, onclick: function () { go(next); } }, 'Next', icon('next'))
        ].filter(Boolean));
    }

    function renderSidebar() {
        const container = $('sections');
        const scroll = container.scrollTop;
        let number = 0;
        container.replaceChildren(...outline.Sections.map(function (section, s) {
            const lectures = section.Lectures;
            const open = openSections.has(s);
            const sectionEl = h('div', { class: 'section' + (open ? ' open' : '') });
            const head = h('button', { type: 'button', class: 'section-head', 'aria-expanded': String(open), onclick: function () {
                const isOpen = sectionEl.classList.toggle('open');
                head.setAttribute('aria-expanded', String(isOpen));
                if (isOpen) {
                    openSections.add(s);
                } else {
                    openSections.delete(s);
                }
            } },
            h('div', { class: 'section-head-text' },
                h('div', { class: 'section-title', text: 'Section ' + (s + 1) + ': ' + section.Title }),
                h('div', { class: 'section-meta', text: section.Progress.Completed + ' / ' + section.Progress.Total + (videoTicks(lectures) ? ' | ' + formatMinutes(videoTicks(lectures)) : '') })),
            icon('expand'));
            const list = h('ul', { class: 'section-lectures' }, ...lectures.map(function (lecture) {
                number++;
                return lectureItem(lecture, number);
            }));
            sectionEl.append(head, list);
            return sectionEl;
        }));
        container.scrollTop = scroll;
    }

    function lectureItem(lecture, number) {
        const isCurrent = current && current.lecture.Id === lecture.Id;
        const check = h('input', {
            type: 'checkbox', class: 'lecture-check', checked: lecture.Completed,
            title: lecture.Completed ? 'Mark as not completed' : 'Mark as completed',
            'aria-label': (lecture.Completed ? 'Mark as not completed: ' : 'Mark as completed: ') + lecture.Title,
            disabled: lecture.Kind === 'Video' && !lecture.ItemId,
            onclick: function (e) { e.stopPropagation(); },
            onchange: function () { setCompleted(lecture, check.checked).catch(function () { check.checked = !check.checked; }); }
        });

        let menu = null;
        let toggle = null;
        if (lecture.Attachments.length) {
            menu = h('ul', { class: 'resources-menu', hidden: true }, ...lecture.Attachments.map(fileRow));
            menu.addEventListener('click', function (e) { e.stopPropagation(); });
            toggle = h('button', { type: 'button', class: 'resources-toggle', 'aria-expanded': 'false', onclick: function (e) {
                e.stopPropagation();
                menu.hidden = !menu.hidden;
                toggle.setAttribute('aria-expanded', String(!menu.hidden));
            } }, icon('folder'), 'Resources', icon('expand'));
        }

        const resume = lecture.Kind === 'Video' && !lecture.Completed && lecture.PositionTicks > 0 && lecture.RunTimeTicks
            ? h('div', { class: 'lecture-resume' }, h('div', { style: 'width:' + Math.min(100, 100 * lecture.PositionTicks / lecture.RunTimeTicks).toFixed(1) + '%' }))
            : null;

        return h('li', {
            class: 'lecture' + (isCurrent ? ' current' : ''), tabindex: '0', 'aria-current': isCurrent ? 'true' : null,
            onclick: function () { const entry = find(lecture.Id); if (entry) { go(entry); } },
            onkeydown: function (e) { if (e.key === 'Enter' && e.target === this) { this.click(); } }
        },
        check,
        h('div', { class: 'lecture-body' },
            h('div', { class: 'lecture-title', text: number + '. ' + lecture.Title }),
            h('div', { class: 'lecture-meta' }, icon(kindIcon(lecture)), h('span', { text: kindLabel(lecture) }),
                quizzesOf(lecture).length ? h('span', { class: 'chip', title: 'This lecture has a quiz in its resources' }, icon('quiz'), 'Quiz') : null,
                toggle),
            resume,
            menu));
    }

    function renderOverview() {
        const all = entries();
        const videos = all.filter(function (e) { return e.lecture.Kind === 'Video'; });
        const documents = all.length - videos.length;
        const quizLectures = all.filter(function (e) { return e.lecture.Kind !== 'Video' && isQuiz(e.lecture); }).length;
        const quizzes = quizLectures + all.reduce(function (n, e) { return n + quizzesOf(e.lecture).length; }, 0);
        const panel = $('tab-overview');
        const facts = [
            ['Sections', outline.Sections.length],
            ['Lectures', all.length],
            ['Video', formatMinutes(videoTicks(videos.map(function (e) { return e.lecture; }))) || '–'],
            ['Readings', documents - quizLectures],
            ['Quizzes', quizzes],
            ['Resources', all.reduce(function (n, e) { return n + e.lecture.Attachments.length; }, 0) + outline.Resources.length + outline.Sections.reduce(function (n, s) { return n + s.Resources.length; }, 0)]
        ];
        panel.replaceChildren(
            h('h2', { text: outline.Title }),
            h('p', { class: 'muted', text: [outline.Studio, outline.Year].filter(Boolean).join(' • ') || null }),
            h('div', { class: 'facts' },
                h('div', { class: 'label', text: 'By the numbers' }),
                h('dl', null, ...facts.map(function (f) { return h('div', null, h('dt', { text: f[0] + ':' }), h('dd', { text: String(f[1]) })); }))),
            h('div', { class: 'facts' },
                h('div', { class: 'label', text: 'Your progress' }),
                h('div', { text: outline.Progress.Completed + ' of ' + outline.Progress.Total + ' lectures complete (' + outline.Progress.Percent + '%)' })),
            h('div', { class: 'facts', id: 'overview-description', hidden: true }));
        apiJson('Items/' + encodeURIComponent(outline.SeriesId) + '?userId=' + encodeURIComponent(userId)).then(function (item) {
            if (item && item.Overview) {
                const description = $('overview-description');
                description.hidden = false;
                description.replaceChildren(h('div', { class: 'label', text: 'Description' }), h('div', { class: 'overview-text', text: item.Overview }));
            }
        }).catch(function () { });
    }

    function renderResources() {
        const panel = $('tab-resources');
        const blocks = [];
        if (current && current.lecture.Attachments.length) {
            blocks.push(h('h3', { text: 'This lecture' }), h('ul', { class: 'files' }, ...current.lecture.Attachments.map(fileRow)));
        }
        if (current && current.section.Resources.length) {
            blocks.push(h('h3', { text: 'This section' }), h('ul', { class: 'files' }, ...current.section.Resources.map(fileRow)));
        }
        if (outline.Resources.length) {
            blocks.push(h('h3', { text: 'Course' }), h('ul', { class: 'files' }, ...outline.Resources.map(fileRow)));
        }
        panel.replaceChildren(...(blocks.length ? blocks : [h('p', { class: 'muted', text: 'No resources for this lecture.' })]));
    }

    const tabKey = 'jellylearning-player-tab';

    // The tab the user picked last (kept across lectures and visits, so the transcript stays open).
    function preferredTab() {
        try {
            return localStorage.getItem(tabKey) || 'overview';
        } catch (e) {
            return 'overview';
        }
    }

    function selectTab(name, remember) {
        if (remember !== false) {
            try {
                localStorage.setItem(tabKey, name);
            } catch (e) { /* private mode: just not remembered */ }
        }
        document.querySelectorAll('.tab').forEach(function (t) {
            const selected = t.dataset.tab === name;
            t.setAttribute('aria-selected', String(selected));
            $('tab-' + t.dataset.tab).hidden = !selected;
        });
        // With the transcript open the video stays in view (sticky) while the page scrolls to it.
        $('layout').classList.toggle('transcript-open', name === 'transcript');
        if (name === 'transcript' && transcript) {
            transcript.reveal();
        }
    }

    function setupChrome() {
        document.querySelectorAll('.tab').forEach(function (tab) {
            tab.addEventListener('click', function () { selectTab(tab.dataset.tab); });
        });
        if (preferredTab() === 'resources') {
            selectTab('resources', false); // the transcript tab selects itself once a lecture has one
        }
        // The transcript box fills the window below the (sticky) video: it needs the stage's height.
        if (window.ResizeObserver) {
            new ResizeObserver(function (items) {
                $('layout').style.setProperty('--stage-height', Math.round(items[0].contentRect.height) + 'px');
            }).observe($('stage'));
        }
        $('close-sidebar').append(icon('close'));
        $('close-sidebar').addEventListener('click', function () {
            $('layout').classList.add('sidebar-closed');
            $('open-sidebar').hidden = false;
        });
        $('open-sidebar').addEventListener('click', function () {
            $('layout').classList.remove('sidebar-closed');
            $('open-sidebar').hidden = true;
        });
        // Report the stop when the page goes away (tab closed, back to Jellyfin).
        window.addEventListener('pagehide', function () { stopPlayback(true); });
    }

    // ---- Start ---------------------------------------------------------------------------------------------------

    async function start() {
        setupChrome();
        const stage = $('stage');
        const [seriesId, lectureId] = location.hash.slice(1).split('/');
        if (!(await signIn())) {
            stage.append(message('Sign in to Jellyfin first', 'The course player uses your Jellyfin session from this browser.',
                h('a', { class: 'button primary', href: base + '/web/' }, 'Open Jellyfin')));
            return;
        }
        if (!seriesId) {
            stage.append(message('No course selected', 'Open a course from Jellyfin.', h('a', { class: 'button primary', href: base + '/web/' }, 'Open Jellyfin')));
            return;
        }
        try {
            outline = await apiJson('ELearning/Courses/' + encodeURIComponent(seriesId) + '/Outline');
        } catch (err) {
            stage.append(message('Course not found', 'It may have been removed, or you don’t have access to it.', h('a', { class: 'button primary', href: base + '/web/' }, 'Open Jellyfin')));
            return;
        }
        renderHeader();
        renderOverview();
        go((lectureId && find(lectureId)) || resumeEntry());
    }

    start().catch(function (err) {
        console.error('[JellyLearning player]', err);
        $('stage').replaceChildren(message('Something went wrong', err.message));
    });
})();
