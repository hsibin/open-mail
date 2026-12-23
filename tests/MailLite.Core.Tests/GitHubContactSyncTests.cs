using MailLite.Core;
using Xunit;

namespace MailLite.Core.Tests;

public class GitHubContactSyncTests
{
    [Fact]
    public void MergeContacts_UsesLastWriteWins()
    {
        var t = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var local = new List<Contact>
        {
            new() { Id = "a", Name = "本地旧版", UpdatedAt = t },
            new() { Id = "b", Name = "本地新版", UpdatedAt = t.AddMinutes(10) },
            new() { Id = "c", Name = "仅本地", UpdatedAt = t }
        };
        var remote = new List<Contact>
        {
            new() { Id = "a", Name = "远端新版", UpdatedAt = t.AddMinutes(5) },
            new() { Id = "b", Name = "远端旧版", UpdatedAt = t.AddMinutes(2) },
            new() { Id = "d", Name = "仅远端", UpdatedAt = t }
        };

        var merged = GitHubContactSync.MergeContacts(local, remote, out var pushed, out var pulled, out var conflicts);

        Assert.Equal(4, merged.Count);
        Assert.Equal("远端新版", merged.Single(c => c.Id == "a").Name);
        Assert.Equal("本地新版", merged.Single(c => c.Id == "b").Name);
        Assert.Equal(2, pushed);   // b, c
        Assert.Equal(2, pulled);   // a, d
        Assert.Equal(1, conflicts); // a 被远端覆盖
    }

    [Fact]
    public void Merge_PropagatesTombstoneDeletion()
    {
        using var store = new ContactStore(":memory:");
        var contact = store.Save(new Contact { Name = "待删除", Email = "del@example.com" });
        var tombstone = new Contact
        {
            Id = contact.Id,
            Name = contact.Name,
            Email = contact.Email,
            UpdatedAt = DateTime.UtcNow.AddMinutes(1),
            Deleted = true
        };

        var report = GitHubContactSync.Merge(store, new[] { tombstone });

        Assert.Equal("pull", report.Direction);
        Assert.Empty(store.GetAll());
        Assert.True(store.GetAll(includeDeleted: true).Single().Deleted);
    }

    [Fact]
    public void Merge_ReturnsNoopWhenIdentical()
    {
        using var store = new ContactStore(":memory:");
        var c = store.Save(new Contact { Name = "同步过", Email = "x@example.com" });
        var report = GitHubContactSync.Merge(store, new[] { c });

        Assert.Equal("noop", report.Direction);
        Assert.Equal(0, report.Pushed);
        Assert.Equal(0, report.Pulled);
    }
}
