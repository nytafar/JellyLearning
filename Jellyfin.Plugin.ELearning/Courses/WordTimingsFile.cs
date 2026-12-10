namespace Jellyfin.Plugin.ELearning.Courses;

/// <summary>
/// A word-timings sidecar belonging to a video lecture: <c>&lt;video&gt;[.&lt;lang&gt;].words.json</c>,
/// faster-whisper output with per-word start and end times. Served for the player's transcript, never
/// listed as a resource.
/// </summary>
/// <param name="RelativePath">Path relative to the course folder.</param>
/// <param name="Language">Language tag taken from the file name (e.g. "en"), if any.</param>
public sealed record WordTimingsFile(string RelativePath, string? Language);
