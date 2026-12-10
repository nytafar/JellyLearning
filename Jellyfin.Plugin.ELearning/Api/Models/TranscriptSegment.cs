using System.Collections.Generic;

namespace Jellyfin.Plugin.ELearning.Api.Models;

/// <summary>
/// A spoken segment of a transcript.
/// </summary>
/// <param name="Start">Start in seconds.</param>
/// <param name="End">End in seconds.</param>
/// <param name="Text">The segment's text, trimmed.</param>
/// <param name="Words">Its words in time order; empty when the file has no word timings for it.</param>
public sealed record TranscriptSegment(double Start, double End, string Text, IReadOnlyList<TranscriptWord> Words);
