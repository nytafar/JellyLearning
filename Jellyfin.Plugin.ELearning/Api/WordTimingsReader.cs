using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using Jellyfin.Plugin.ELearning.Api.Models;
using Jellyfin.Plugin.ELearning.Courses;

namespace Jellyfin.Plugin.ELearning.Api;

/// <summary>
/// Reads word-timings sidecars (faster-whisper output:
/// <c>{"duration": s, "segments": [{"start", "end", "text", "words": [{"start", "end", "word"}]}]}</c>)
/// into a <see cref="Transcript"/>, and picks a lecture's sidecar by language. Pure, so it is tested
/// without a server. Unknown fields are ignored; segments and words with missing or broken times or
/// text are skipped, so the player only ever gets well-formed data.
/// </summary>
public static class WordTimingsReader
{
    /// <summary>
    /// Gets the languages of a lecture's word-timings sidecars (null for an untagged file).
    /// </summary>
    /// <param name="lecture">The lecture.</param>
    /// <returns>The languages, in file order.</returns>
    public static IEnumerable<string?> Languages(CourseLecture lecture)
    {
        ArgumentNullException.ThrowIfNull(lecture);
        return (lecture.WordTimings ?? []).Select(w => w.Language);
    }

    /// <summary>
    /// Picks the word-timings sidecar to serve: the requested language (also "en" for "en-US"), else
    /// the untagged file, else the first one.
    /// </summary>
    /// <param name="lecture">The lecture.</param>
    /// <param name="language">The requested language, if any.</param>
    /// <returns>The sidecar, or null when the lecture has none.</returns>
    public static WordTimingsFile? Choose(CourseLecture lecture, string? language)
    {
        ArgumentNullException.ThrowIfNull(lecture);
        var files = lecture.WordTimings ?? [];
        if (files.Count == 0)
        {
            return null;
        }

        if (!string.IsNullOrWhiteSpace(language))
        {
            var exact = files.FirstOrDefault(f => string.Equals(f.Language, language, StringComparison.OrdinalIgnoreCase));
            var primary = PrimaryTag(language);
            exact ??= files.FirstOrDefault(f => f.Language is not null && string.Equals(PrimaryTag(f.Language), primary, StringComparison.OrdinalIgnoreCase));
            if (exact is not null)
            {
                return exact;
            }
        }

        return files.FirstOrDefault(f => f.Language is null) ?? files[0];
    }

    /// <summary>
    /// Reads a word-timings file.
    /// </summary>
    /// <param name="json">The file's content.</param>
    /// <returns>The transcript, or null when the content is not word-timings JSON.</returns>
    public static Transcript? Read(string json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return null;
        }

        try
        {
            using var document = JsonDocument.Parse(json, new JsonDocumentOptions { AllowTrailingCommas = true, CommentHandling = JsonCommentHandling.Skip });
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object
                || !root.TryGetProperty("segments", out var segments)
                || segments.ValueKind != JsonValueKind.Array)
            {
                return null;
            }

            var result = new List<TranscriptSegment>();
            foreach (var segment in segments.EnumerateArray())
            {
                if (ReadSegment(segment) is { } read)
                {
                    result.Add(read);
                }
            }

            return new Transcript(
                root.TryGetProperty("duration", out var duration) ? Seconds(duration) : null,
                result.OrderBy(s => s.Start).ToList());
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static TranscriptSegment? ReadSegment(JsonElement segment)
    {
        if (segment.ValueKind != JsonValueKind.Object
            || Times(segment) is not { } times
            || !segment.TryGetProperty("text", out var textElement)
            || textElement.ValueKind != JsonValueKind.String
            || textElement.GetString()!.Trim() is not { Length: > 0 } text)
        {
            return null;
        }

        var words = new List<TranscriptWord>();
        if (segment.TryGetProperty("words", out var wordList) && wordList.ValueKind == JsonValueKind.Array)
        {
            foreach (var word in wordList.EnumerateArray())
            {
                if (word.ValueKind == JsonValueKind.Object
                    && Times(word) is { } wordTimes
                    && word.TryGetProperty("word", out var wordText)
                    && wordText.ValueKind == JsonValueKind.String
                    && !string.IsNullOrWhiteSpace(wordText.GetString()))
                {
                    words.Add(new TranscriptWord(wordTimes.Start, wordTimes.End, wordText.GetString()!));
                }
            }
        }

        return new TranscriptSegment(times.Start, times.End, text, words.OrderBy(w => w.Start).ToList());
    }

    // Start and end in seconds; an end before the start is moved to the start.
    private static (double Start, double End)? Times(JsonElement element)
    {
        if (!element.TryGetProperty("start", out var startElement) || Seconds(startElement) is not { } start
            || !element.TryGetProperty("end", out var endElement) || Seconds(endElement) is not { } end)
        {
            return null;
        }

        return (start, Math.Max(start, end));
    }

    private static double? Seconds(JsonElement element)
        => element.ValueKind == JsonValueKind.Number && element.TryGetDouble(out var value) && double.IsFinite(value) && value >= 0 ? value : null;

    private static string PrimaryTag(string language)
    {
        var dash = language.IndexOfAny(['-', '_']);
        return dash < 0 ? language : language[..dash];
    }
}
