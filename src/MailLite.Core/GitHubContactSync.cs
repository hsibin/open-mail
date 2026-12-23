using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Octokit;

namespace MailLite.Core;

public sealed class ContactsSnapshot
{
    [JsonPropertyName("version")]
    public int Version { get; set; } = 1;

    [JsonPropertyName("deviceId")]
    public string DeviceId { get; set; } = string.Empty;

    [JsonPropertyName("exportedAt")]
    public DateTime ExportedAt { get; set; } = DateTime.UtcNow;

    [JsonPropertyName("contacts")]
    public List<Contact> Contacts { get; set; } = new();
}

/// <summary>
/// 通过 GitHub 私有仓库中的 contacts.json 同步联系人。
/// 冲突策略：按联系人 Id 做 Last-Write-Wins（UTC UpdatedAt 大者胜出），删除使用 tombstone。
/// </summary>
public sealed class GitHubContactSync
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.Never
    };

    private readonly GitHubSyncSettings _settings;
    private readonly ContactStore _store;
    private readonly IGitHubClient? _clientOverride;

    public GitHubContactSync(GitHubSyncSettings settings, ContactStore store, IGitHubClient? clientOverride = null)
    {
        _settings = settings ?? throw new ArgumentNullException(nameof(settings));
        _store = store ?? throw new ArgumentNullException(nameof(store));
        _clientOverride = clientOverride;
    }

    public static SyncReport Merge(ContactStore store, IReadOnlyList<Contact> remote)
    {
        var local = store.GetAll(includeDeleted: true);
        var merged = MergeContacts(local, remote, out var pushed, out var pulled, out var conflicts);
        foreach (var item in merged)
            store.UpsertRemote(item);

        return new SyncReport
        {
            Direction = pulled > 0 && pushed > 0 ? "both" : pulled > 0 ? "pull" : pushed > 0 ? "push" : "noop",
            Pulled = pulled,
            Pushed = pushed,
            ConflictsResolved = conflicts
        };
    }

    public static List<Contact> MergeContacts(
        IReadOnlyList<Contact> local,
        IReadOnlyList<Contact> remote,
        out int pushed,
        out int pulled,
        out int conflicts)
    {
        pushed = 0;
        pulled = 0;
        conflicts = 0;
        var map = new Dictionary<string, Contact>(StringComparer.OrdinalIgnoreCase);

        foreach (var c in local)
            if (!string.IsNullOrWhiteSpace(c.Id)) map[c.Id] = c;

        var remoteIds = new HashSet<string>(remote.Where(r => !string.IsNullOrWhiteSpace(r.Id))
            .Select(r => r.Id), StringComparer.OrdinalIgnoreCase);
        foreach (var c in local)
            if (!remoteIds.Contains(c.Id)) pushed++;

        foreach (var r in remote)
        {
            if (string.IsNullOrWhiteSpace(r.Id)) continue;
            if (!map.TryGetValue(r.Id, out var l))
            {
                map[r.Id] = r;
                pulled++;
                continue;
            }

            var remoteNewer = r.UpdatedAt > l.UpdatedAt;
            var localNewer = l.UpdatedAt > r.UpdatedAt;

            if (remoteNewer)
            {
                map[r.Id] = r;
                pulled++;
                conflicts++; // 远端较新，按 LWW 覆盖了本地版本
            }
            else if (localNewer)
            {
                pushed++;
            }
        }

        return map.Values.OrderBy(c => c.Id).ToList();
    }

    public async Task<SyncReport> SyncAsync(CancellationToken ct = default)
    {
        ValidateSettings();
        var client = CreateClient();
        var owner = _settings.Owner.Trim();
        var repo = _settings.Repository.Trim();
        var branch = string.IsNullOrWhiteSpace(_settings.Branch) ? "main" : _settings.Branch.Trim();
        var path = string.IsNullOrWhiteSpace(_settings.FilePath) ? "contacts.json" : _settings.FilePath.Trim();

        ContactsSnapshot remoteSnapshot;
        string? sha = null;
        try
        {
            var contents = await client.Repository.Content.GetAllContentsByRef(owner, repo, path, branch);
            var file = contents.FirstOrDefault() ?? throw new IOException("远端 contacts.json 不存在");
            sha = file.Sha;
            var json = Encoding.UTF8.GetString(Convert.FromBase64String(file.Content.Replace("\n", string.Empty)));
            remoteSnapshot = JsonSerializer.Deserialize<ContactsSnapshot>(json, JsonOptions) ?? new ContactsSnapshot();
        }
        catch (NotFoundException)
        {
            remoteSnapshot = new ContactsSnapshot { Contacts = new List<Contact>() };
        }

        var report = Merge(_store, remoteSnapshot.Contacts ?? new List<Contact>());
        report.Sha = sha ?? string.Empty;

        if (report.Pushed > 0 || sha is null)
        {
            var snapshot = new ContactsSnapshot
            {
                DeviceId = _settings.DeviceId,
                ExportedAt = DateTime.UtcNow,
                Contacts = _store.GetAll(includeDeleted: true)
            };
            var content = Convert.ToBase64String(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(snapshot, JsonOptions)));
            var commitMessage = $"Sync contacts from {_settings.DeviceId} ({snapshot.Contacts.Count} items)";

            if (sha is null)
            {
                var created = await client.Repository.Content.CreateFile(
                    owner, repo, path, new CreateFileRequest(commitMessage, content, branch));
                report.Sha = created.Content.Sha;
                report.Direction = "push";
            }
            else
            {
                var updated = await client.Repository.Content.UpdateFile(
                    owner, repo, path, new UpdateFileRequest(commitMessage, content, sha, branch));
                report.Sha = updated.Content.Sha;
            }
        }

        report.SyncedAt = DateTime.UtcNow;
        return report;
    }

    private IGitHubClient CreateClient()
    {
        if (_clientOverride is not null) return _clientOverride;
        var client = new GitHubClient(new ProductHeaderValue("MailLite"));
        client.Credentials = new Credentials(_settings.Token.Trim());
        return client;
    }

    private void ValidateSettings()
    {
        if (string.IsNullOrWhiteSpace(_settings.Token)) throw new ArgumentException("请先设置 GitHub Personal Access Token");
        if (string.IsNullOrWhiteSpace(_settings.Owner)) throw new ArgumentException("请设置 GitHub 用户名或组织名");
        if (string.IsNullOrWhiteSpace(_settings.Repository)) throw new ArgumentException("请设置 GitHub 私有仓库名");
    }
}
