using Jellyfin.Plugin.ELearning.Api;
using Jellyfin.Plugin.ELearning.Courses;
using Jellyfin.Plugin.ELearning.Progress;
using Microsoft.Extensions.Logging.Abstractions;

namespace Jellyfin.Plugin.ELearning.Tests;

/// <summary>Word-timing sidecars (<c>&lt;video&gt;.&lt;lang&gt;.words.json</c>): naming, parsing, index, outline and reading.</summary>
public sealed class TranscriptTests : IDisposable
{
    private readonly string _dir = Directory.CreateTempSubdirectory("elearning-transcript-tests").FullName;

    public void Dispose() => Directory.Delete(_dir, true);

    [Theory]
    [InlineData("03 Setup.en.words.json", true)]
    [InlineData("03 Setup.WORDS.JSON", true)]
    [InlineData("1 a.words.json", true)]
    [InlineData("words.json", false)]
    [InlineData("03 Setup.json", false)]
    [InlineData("03 Setup.words.txt", false)]
    [InlineData("course.json", false)]
    public void IsWordTimings_recognises_the_sidecar_suffix(string name, bool expected)
        => Assert.Equal(expected, CourseNaming.IsWordTimings(name));

    [Theory]
    [InlineData("03 Setup", "03 Setup.en.words.json", true, "en")]
    [InlineData("03 Setup", "03 Setup_en.words.json", true, "en")]
    [InlineData("03 Setup", "03 Setup.pt-BR.words.json", true, "pt-BR")]
    [InlineData("03 Setup", "03 Setup.words.json", true, null)]
    [InlineData("03 Setup", "03 setup.EN.Words.Json", true, "EN")]
    [InlineData("03 Setup", "03 Setup.en.vtt", false, null)]
    [InlineData("03 Setup", "03 Setup.en.json", false, null)]
    [InlineData("03 Setup", "03 Setup and more.en.words.json", false, null)]
    [InlineData("03 Setup", "04 Other.en.words.json", false, null)]
    public void TryMatchWordTimings_matches_sidecars(string video, string file, bool matches, string? language)
    {
        Assert.Equal(matches, CourseNaming.TryMatchWordTimings(video, file, out var actual));
        Assert.Equal(language, actual);
    }

    [Fact]
    public void Word_timings_belong_to_their_video_and_are_never_resources_or_lectures()
    {
        var course = CourseParser.Parse("C", [
            "S/01 Intro.mp4",
            "S/01 Intro.en.vtt",
            "S/01 Intro.en.words.json",
            "S/01 Intro.de.words.json",
            "S/01-Resources/Transcript.md",
            "S/02 Intro to tools.mp4",
            "S/02 Intro to tools.en.words.json",
            "S/09 Orphan.en.words.json",
            "Extras/stray.words.json",
            "01 Loose.mp4",
            "01 Loose.words.json",
        ]);

        var section = course.Sections.Single(s => s.RelativePath == "S");
        var intro = section.Lectures[0];
        Assert.Equal(["S/01 Intro.de.words.json", "S/01 Intro.en.words.json"], intro.WordTimings!.Select(w => w.RelativePath));
        Assert.Equal(["de", "en"], intro.WordTimings!.Select(w => w.Language));
        Assert.Equal("S/01 Intro.en.vtt", Assert.Single(intro.Subtitles).RelativePath);
        Assert.Equal("S/01-Resources/Transcript.md", Assert.Single(intro.Attachments).RelativePath);
        Assert.Equal("S/02 Intro to tools.en.words.json", Assert.Single(section.Lectures[1].WordTimings!).RelativePath);
        Assert.Equal(2, section.Lectures.Count);
        Assert.Empty(section.Resources);

        var loose = course.Sections.Single(s => s.RelativePath.Length == 0).Lectures.Single();
        var untagged = Assert.Single(loose.WordTimings!);
        Assert.Null(untagged.Language);

        Assert.Empty(course.Resources);
        Assert.DoesNotContain(
            course.Sections.SelectMany(s => s.Lectures).SelectMany(l => l.Attachments).Concat(course.Sections.SelectMany(s => s.Resources)),
            f => f.RelativePath.EndsWith(".json", StringComparison.Ordinal));
    }

    [Fact]
    public void Lectures_without_sidecars_have_no_word_timings()
    {
        var lecture = CourseParser.Parse("C", ["1 a.mp4", "1 a.en.vtt"]).Sections[0].Lectures[0];
        Assert.Empty(lecture.WordTimings!);
    }

    [Fact]
    public void Index_written_before_word_timings_still_loads()
    {
        var file = Path.Combine(_dir, "old-index.json");
        File.WriteAllText(file, """
            [{"Path":"/c","Course":{"FolderName":"c","Title":"c","Studio":null,"Year":null,"ArtworkPath":null,
              "Sections":[{"Number":null,"Title":"Lectures","RelativePath":"","SeasonNumber":1,"Resources":[],
                "Lectures":[{"Id":"abc","Kind":1,"Number":1,"Title":"a","RelativePath":"1 a.mp4","EpisodeNumber":1,
                  "Attachments":[],"Subtitles":[],"Description":null}]}],
              "Resources":[]}}]
            """);

        var lecture = new CourseIndex(file, NullLogger<CourseIndex>.Instance).GetFile("abc")!.Lecture!;
        Assert.Equal("a", lecture.Title);
        Assert.True(lecture.WordTimings is null || lecture.WordTimings.Count == 0);
        Assert.Empty(WordTimingsReader.Languages(lecture));
    }

    [Fact]
    public void Word_timings_survive_the_index_round_trip()
    {
        var course = Directory.CreateDirectory(Path.Combine(_dir, "library", "C")).FullName;
        File.WriteAllBytes(Path.Combine(course, "1 a.mp4"), []);
        File.WriteAllText(Path.Combine(course, "1 a.en.words.json"), "{}");
        var file = Path.Combine(_dir, "index.json");
        new CourseIndex(file, NullLogger<CourseIndex>.Instance).Replace([CourseScanner.Scan(course)]);

        var lecture = new CourseIndex(file, NullLogger<CourseIndex>.Instance).Courses.Single().Course.Sections[0].Lectures[0];
        Assert.Equal("en", Assert.Single(lecture.WordTimings!).Language);
    }

    [Fact]
    public void Sidecar_paths_from_the_index_cannot_leave_the_course()
    {
        var course = new IndexedCourse(Path.Combine(_dir, "C"), CourseParser.Parse("C", ["1 a.mp4"]));
        Assert.Equal(Path.Combine(_dir, "C", "S", "1 a.words.json"), CourseIndex.ResolveInside(course, "S/1 a.words.json"));
        Assert.Null(CourseIndex.ResolveInside(course, "../D/1 a.words.json"));
        Assert.Null(CourseIndex.ResolveInside(course, "/etc/passwd"));
    }

    [Fact]
    public void Outline_lists_word_timing_languages_of_videos()
    {
        var course = CourseParser.Parse("C", ["1 a.mp4", "1 a.en.words.json", "1 a.words.json", "2 b.mp4"]);
        var outline = OutlineBuilder.Build(Guid.NewGuid(), course, new Dictionary<string, EpisodeState>(), new Dictionary<int, Guid>(), new HashSet<string>(), (_, _) => new FileFacts(1, null));

        var lectures = outline.Sections[0].Lectures;
        Assert.Equal(["en", null], lectures[0].WordTimings.Select(w => w.Language));
        Assert.Empty(lectures[1].WordTimings);
    }

    [Theory]
    [InlineData("en", "S/1 a.en.words.json")]
    [InlineData("EN", "S/1 a.en.words.json")]
    [InlineData("de", "S/1 a.de.words.json")]
    [InlineData("fr", "S/1 a.words.json")]
    [InlineData(null, "S/1 a.words.json")]
    public void Choose_prefers_the_requested_language_then_the_untagged_file(string? language, string expected)
    {
        var lecture = CourseParser.Parse("C", ["S/1 a.mp4", "S/1 a.de.words.json", "S/1 a.en.words.json", "S/1 a.words.json"]).Sections[0].Lectures[0];
        Assert.Equal(expected, WordTimingsReader.Choose(lecture, language)!.RelativePath);
    }

    [Fact]
    public void Choose_falls_back_to_the_first_file_and_to_nothing()
    {
        var lecture = CourseParser.Parse("C", ["S/1 a.mp4", "S/1 a.en.words.json", "S/1 a.de.words.json"]).Sections[0].Lectures[0];
        Assert.Equal("S/1 a.de.words.json", WordTimingsReader.Choose(lecture, "fr")!.RelativePath);
        Assert.Null(WordTimingsReader.Choose(CourseParser.Parse("C", ["1 a.mp4"]).Sections[0].Lectures[0], "en"));
    }

    [Fact]
    public void Reads_faster_whisper_output()
    {
        var transcript = WordTimingsReader.Read("""
            {"duration": 89.216, "language": "en", "segments": [
              {"id": 0, "start": 0.0, "end": 4.14, "text": " So you can start.", "avg_logprob": -0.2,
               "words": [{"start": 0.0, "end": 0.16, "word": " So", "probability": 0.9},
                         {"start": 0.16, "end": 0.34, "word": " you"},
                         {"start": 0.34, "end": 0.5, "word": " can"},
                         {"start": 0.5, "end": 4.14, "word": " start."}]},
              {"start": 4.5, "end": 6, "text": "No words here."}
            ]}
            """)!;

        Assert.Equal(89.216, transcript.Duration);
        Assert.Equal(2, transcript.Segments.Count);
        var first = transcript.Segments[0];
        Assert.Equal("So you can start.", first.Text);
        Assert.Equal([" So", " you", " can", " start."], first.Words.Select(w => w.Text));
        Assert.Equal(0.16, first.Words[1].Start);
        Assert.Equal(0.34, first.Words[1].End);
        Assert.Empty(transcript.Segments[1].Words);
        Assert.Equal(4.5, transcript.Segments[1].Start);
    }

    [Fact]
    public void Broken_words_and_segments_are_skipped_and_segments_sorted()
    {
        var transcript = WordTimingsReader.Read("""
            {"segments": [
              {"start": 10, "end": 12, "text": "Later.", "words": [{"start": 10, "end": 12, "word": " Later."}]},
              {"start": "x", "end": 3, "text": "bad start"},
              {"start": 1, "end": 2},
              {"start": 0, "end": 2, "text": "  Early words.  ", "words": [
                {"start": 0, "end": 1, "word": " Early"}, {"start": null, "end": 1, "word": " lost"},
                {"start": 1, "end": 2}, {"start": 1, "end": 2, "word": ""}, {"start": 1.5, "end": 1, "word": " words."}]}
            ]}
            """)!;

        Assert.Null(transcript.Duration);
        Assert.Equal(["Early words.", "Later."], transcript.Segments.Select(s => s.Text));
        Assert.Equal([" Early", " words."], transcript.Segments[0].Words.Select(w => w.Text));
        Assert.Equal(1.5, transcript.Segments[0].Words[1].End);
    }

    [Theory]
    [InlineData("")]
    [InlineData("{ not json")]
    [InlineData("[]")]
    [InlineData("{\"duration\": 3}")]
    [InlineData("{\"segments\": {}}")]
    public void Files_that_are_not_word_timings_read_as_null(string json)
        => Assert.Null(WordTimingsReader.Read(json));

    [Fact]
    public void Empty_segment_list_is_an_empty_transcript()
        => Assert.Empty(WordTimingsReader.Read("{\"segments\": []}")!.Segments);
}
