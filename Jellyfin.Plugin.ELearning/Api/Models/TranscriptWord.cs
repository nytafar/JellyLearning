namespace Jellyfin.Plugin.ELearning.Api.Models;

/// <summary>
/// A timed word of a transcript segment.
/// </summary>
/// <param name="Start">Start in seconds.</param>
/// <param name="End">End in seconds.</param>
/// <param name="Text">The word as written in the file, with its leading space.</param>
public sealed record TranscriptWord(double Start, double End, string Text);
