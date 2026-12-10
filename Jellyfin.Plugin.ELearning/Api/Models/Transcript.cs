using System.Collections.Generic;

namespace Jellyfin.Plugin.ELearning.Api.Models;

/// <summary>
/// A lecture's transcript with word timings, read from its <c>.words.json</c> sidecar.
/// </summary>
/// <param name="Duration">Length of the transcribed audio in seconds, when the file says.</param>
/// <param name="Segments">Spoken segments (roughly sentences) in time order.</param>
public sealed record Transcript(double? Duration, IReadOnlyList<TranscriptSegment> Segments);
