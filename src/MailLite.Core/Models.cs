namespace MailLite.Core;

public sealed record ProviderPreset(
    string Id,
    string Name,
    string ImapHost,
    int ImapPort,
    bool ImapUseSsl,
    string Pop3Host,
    int Pop3Port,
    bool Pop3UseSsl,
    string SmtpHost,
    int SmtpPort,
    bool SmtpUseSsl,
    string Hint);

public sealed class MailAccount
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Email { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string ProviderId { get; set; } = "custom";
    public bool UsePop3 { get; set; }
    public string ImapHost { get; set; } = string.Empty;
    public int ImapPort { get; set; } = 993;
    public bool ImapUseSsl { get; set; } = true;
    public string Pop3Host { get; set; } = string.Empty;
    public int Pop3Port { get; set; } = 995;
    public bool Pop3UseSsl { get; set; } = true;
    public string SmtpHost { get; set; } = string.Empty;
    public int SmtpPort { get; set; } = 465;
    public bool SmtpUseSsl { get; set; } = true;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public void ApplyPreset(ProviderPreset p)
    {
        ProviderId = p.Id;
        ImapHost = p.ImapHost;
        ImapPort = p.ImapPort;
        ImapUseSsl = p.ImapUseSsl;
        Pop3Host = p.Pop3Host;
        Pop3Port = p.Pop3Port;
        Pop3UseSsl = p.Pop3UseSsl;
        SmtpHost = p.SmtpHost;
        SmtpPort = p.SmtpPort;
        SmtpUseSsl = p.SmtpUseSsl;
        UpdatedAt = DateTime.UtcNow;
    }

    public MailAccount Validate()
    {
        if (string.IsNullOrWhiteSpace(Email) || !Email.Contains('@'))
            throw new ArgumentException("请输入有效的邮箱地址");
        if (string.IsNullOrWhiteSpace(Password))
            throw new ArgumentException("请输入密码或邮箱授权码");
        if (UsePop3 && string.IsNullOrWhiteSpace(Pop3Host))
            throw new ArgumentException("POP3 服务器不能为空");
        if (!UsePop3 && string.IsNullOrWhiteSpace(ImapHost))
            throw new ArgumentException("IMAP 服务器不能为空");
        if (string.IsNullOrWhiteSpace(SmtpHost))
            throw new ArgumentException("SMTP 服务器不能为空");
        return this;
    }
}

public class MailSummary
{
    public string Uid { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string From { get; set; } = string.Empty;
    public string FromAddress { get; set; } = string.Empty;
    public string To { get; set; } = string.Empty;
    public DateTime Date { get; set; }
    public bool IsRead { get; set; }
    public bool HasAttachment { get; set; }
    public string Preview { get; set; } = string.Empty;
    public string Folder { get; set; } = "INBOX";
}

public sealed class MailAttachmentInfo
{
    public string FileName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public long Size { get; set; }
    public string ContentId { get; set; } = string.Empty;
}

public sealed class MailDetail : MailSummary
{
    public string PlainText { get; set; } = string.Empty;
    public string Html { get; set; } = string.Empty;
    public List<MailAttachmentInfo> Attachments { get; set; } = new();
}

public sealed class ComposeMail
{
    public List<string> To { get; set; } = new();
    public List<string> Cc { get; set; } = new();
    public List<string> Bcc { get; set; } = new();
    public string Subject { get; set; } = string.Empty;
    public string Markdown { get; set; } = string.Empty;
    public string HtmlBody { get; set; } = string.Empty;
    public string PlainBody { get; set; } = string.Empty;
    public List<AttachmentPayload> Attachments { get; set; } = new();
}

public sealed class AttachmentPayload
{
    public string FileName { get; set; } = string.Empty;
    public string Base64 { get; set; } = string.Empty;
    public string ContentType { get; set; } = "application/octet-stream";
}

public sealed class Contact
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string Company { get; set; } = string.Empty;
    public string Note { get; set; } = string.Empty;
    public string Group { get; set; } = string.Empty;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public bool Deleted { get; set; }
}

public sealed class GitHubSyncSettings
{
    public string Token { get; set; } = string.Empty;
    public string Owner { get; set; } = string.Empty;
    public string Repository { get; set; } = string.Empty;
    public string Branch { get; set; } = "main";
    public string FilePath { get; set; } = "contacts.json";
    public string DeviceId { get; set; } = Guid.NewGuid().ToString("N");
}

public sealed class SyncReport
{
    public string Direction { get; set; } = string.Empty;
    public int Pulled { get; set; }
    public int Pushed { get; set; }
    public int ConflictsResolved { get; set; }
    public string Sha { get; set; } = string.Empty;
    public DateTime SyncedAt { get; set; } = DateTime.UtcNow;
}
