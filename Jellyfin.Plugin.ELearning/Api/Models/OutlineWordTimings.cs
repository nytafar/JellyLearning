namespace Jellyfin.Plugin.ELearning.Api.Models;

/// <summary>
/// A word-timings sidecar of a video lecture, fetched with <c>Lectures/{id}/Words?language=…</c>.
/// </summary>
/// <param name="Language">Language tag from the file name (e.g. "en"), or null when it has none.</param>
public sealed record OutlineWordTimings(string? Language);
