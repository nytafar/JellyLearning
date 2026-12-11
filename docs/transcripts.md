# Transcripts in the course player

The course player has a **Transcript** tab for video lectures that have a transcript. It shows
the lecture's text in paragraphs, highlights what is being said (the word too, when word timings
exist), keeps it in view while the video plays, and jumps the video to any word or sentence you
click. Lectures without a transcript have no Transcript tab.

The text comes from one of two files next to the video, in this order:

1. a **word-timings sidecar** `<video>[.<lang>].words.json` (below): sentence and word highlights;
2. otherwise the lecture's first **text subtitle** (any sidecar or embedded subtitle Jellyfin
   lists for the video, e.g. `<video>.en.vtt` or Udemy's `<video>_en.srt`): sentence-level
   highlights, one subtitle cue at a time.

Both are matched to their video the same way as subtitles: the file name is the video's name
(without extension), optionally followed by `.`, `_`, `-` or a space and a language tag
(`en`, `pt-BR`), matched to the longest video name. Example:

```
01 Basics/
  03 Setup.mp4
  03 Setup.en.vtt              cue-level subtitles (Jellyfin plays them as captions)
  03 Setup.en.words.json       word timings for the transcript
  03-Resources/Transcript.md   a resource like any other
```

## The `.words.json` sidecar

The format is [faster-whisper](https://github.com/SYSTRAN/faster-whisper)'s output with word
timestamps, written as JSON:

```json
{
  "duration": 5796.6,
  "segments": [
    {
      "start": 0.0, "end": 4.2, "text": " First of all, ...",
      "words": [
        { "start": 0.0, "end": 0.31, "word": " First" },
        { "start": 0.31, "end": 0.52, "word": " of" }
      ]
    }
  ]
}
```

- Times are seconds (numbers). Words keep their leading space, as faster-whisper writes them.
- Other fields (`id`, `avg_logprob`, `probability`, `language`, …) are ignored.
- A segment without `words` is shown and highlighted as a whole sentence. Segments and words with
  missing or non-numeric times, or without text, are skipped; an end before the start counts as
  the start.
- A segment is highlighted from its start until the next segment starts; a word from its start
  until shortly after its end.

How it is handled:

- **Never a resource or a lecture.** The parser takes every `*.words.json` out of the listing first;
  one that matches a video becomes that lecture's word timings (in the course index), one that
  matches no video, or lies in a resources folder, is ignored.
- **Served by the plugin**, not by Jellyfin: the outline lists the languages a video has
  (`"WordTimings": [{"Language": "en"}]`, empty when it has none), and
  `GET /ELearning/Lectures/{lectureId}/Words?language=en` returns the file read into
  `{"Duration", "Segments": [{"Start", "End", "Text", "Words": [{"Start", "End", "Text"}]}]}`.
  Without `language`, or when it doesn't match, the untagged file is used, else the first one; `en`
  also matches `en-US`. The same access rules as for course files apply (404 for unknown or
  inaccessible lectures and lectures without a sidecar); a file that is not word-timings JSON, or is
  larger than 32 MB, answers 422 and the player falls back to the subtitles.
- **Picked up by a library scan**, like every other course file: after adding sidecars to a course,
  scan the library (or wait for the next scheduled scan).

## The Transcript tab

- Opens next to Overview and Resources under the video. The tab you picked last is remembered, so
  once you have opened the transcript it opens again for the next lecture that has one.
- With the transcript open, the video stays at the top of the window (it is shrunk a little on
  large screens) and the transcript scrolls in its own box below it, so the page doesn't move.
- **Auto-scroll** keeps the spoken sentence in the upper part of the box. Scrolling the transcript
  yourself (wheel, touch, scrollbar, keys) turns it off; **Resume auto-scroll** (or the Auto-scroll
  switch above the text, or clicking a word) turns it back on.
- Click a word (word timings) or a sentence (subtitles) to play from there; the time in front of
  each paragraph plays from the paragraph's start and is the keyboard way in. Selecting text to copy
  doesn't seek.
- Paragraphs start after a pause in speech (1.2 s or more after a sentence ends, or 3 s anywhere),
  or once a paragraph is about 450 characters long and a sentence ends (1000 if no sentence ends).
- The preferred language is the browser's (word timings and subtitles); otherwise the untagged file
  or the first one.
