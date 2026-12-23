using System.Text;
using System.Text.RegularExpressions;
using MailKit;
using MailKit.Net.Imap;
using MailKit.Net.Pop3;
using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace MailLite.Core;

/// <summary>
/// 邮件协议服务：POP3 / IMAP 收信，SMTP 发信。所有网络操作均为异步可取消。
/// </summary>
public sealed class MailService
{
    public async Task<string> VerifyAsync(MailAccount account, CancellationToken ct = default)
    {
        account.Validate();
        var password = CredentialProtector.Unprotect(account.Password);
        try
        {
            if (account.UsePop3)
            {
                using var pop = new Pop3Client();
                await pop.ConnectAsync(account.Pop3Host, account.Pop3Port,
                    account.Pop3UseSsl ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls, ct);
                await pop.AuthenticateAsync(account.Email, password, ct);
                await pop.DisconnectAsync(true, ct);
            }
            else
            {
                using var imap = new ImapClient();
                await imap.ConnectAsync(account.ImapHost, account.ImapPort,
                    account.ImapUseSsl ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls, ct);
                await imap.AuthenticateAsync(account.Email, password, ct);
                await imap.DisconnectAsync(true, ct);
            }

            using var smtp = new SmtpClient();
            await smtp.ConnectAsync(account.SmtpHost, account.SmtpPort,
                account.SmtpUseSsl ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls, ct);
            await smtp.AuthenticateAsync(account.Email, password, ct);
            await smtp.DisconnectAsync(true, ct);
            return "OK";
        }
        catch (AuthenticationException)
        {
            throw new InvalidOperationException("认证失败：请检查邮箱地址、密码/授权码是否正确，以及是否已在邮箱设置中开启 IMAP/POP3/SMTP 服务");
        }
        catch (SslHandshakeException)
        {
            throw new InvalidOperationException("TLS 握手失败：请核对端口与 SSL 设置（993/995/465 用 SSL，587/143/110 用 STARTTLS）");
        }
    }

    public async Task<List<string>> GetFoldersAsync(MailAccount account, CancellationToken ct = default)
    {
        account.Validate();
        if (account.UsePop3) return new List<string> { "INBOX" };

        var password = CredentialProtector.Unprotect(account.Password);
        using var imap = new ImapClient();
        await imap.ConnectAsync(account.ImapHost, account.ImapPort,
            account.ImapUseSsl ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls, ct);
        await imap.AuthenticateAsync(account.Email, password, ct);
        var folders = imap.GetFolders(imap.PersonalNamespaces[0])
            .Select(f => f.FullName)
            .Where(n => !string.Equals(n, "[Gmail]/All Mail", StringComparison.OrdinalIgnoreCase))
            .OrderBy(n => n, StringComparer.OrdinalIgnoreCase)
            .ToList();
        await imap.DisconnectAsync(true, ct);
        return folders.Count > 0 ? folders : new List<string> { "INBOX" };
    }

    public async Task<List<MailSummary>> FetchAsync(
        MailAccount account, string folderName = "INBOX", int limit = 50, CancellationToken ct = default)
    {
        account.Validate();
        limit = Math.Clamp(limit, 1, 200);
        folderName = string.IsNullOrWhiteSpace(folderName) ? "INBOX" : folderName;
        var password = CredentialProtector.Unprotect(account.Password);

        if (account.UsePop3)
        {
            using var pop = new Pop3Client();
            await pop.ConnectAsync(account.Pop3Host, account.Pop3Port,
                account.Pop3UseSsl ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls, ct);
            await pop.AuthenticateAsync(account.Email, password, ct);
            var count = pop.Count;
            var start = Math.Max(0, count - limit);
            var result = new List<MailSummary>();
            for (var i = count - 1; i >= start; i--)
            {
                var headers = await pop.GetMessageHeadersAsync(i, ct);
                var fromRaw = headers["From"] ?? string.Empty;
                var toRaw = headers["To"] ?? string.Empty;
                result.Add(new MailSummary
                {
                    Uid = await pop.GetMessageUidAsync(i, ct),
                    Subject = headers["Subject"] ?? string.Empty,
                    From = fromRaw,
                    FromAddress = ExtractFirstAddress(fromRaw),
                    To = toRaw,
                    Date = DateTimeOffset.TryParse(headers["Date"], out var dto)
                        ? dto.DateTime : DateTime.UtcNow,
                    Preview = string.Empty,
                    Folder = folderName
                });
            }
            await pop.DisconnectAsync(true, ct);
            return result;
        }

        using var imap = new ImapClient();
        await imap.ConnectAsync(account.ImapHost, account.ImapPort,
            account.ImapUseSsl ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls, ct);
        await imap.AuthenticateAsync(account.Email, password, ct);
        var folder = imap.GetFolder(folderName);
        await folder.OpenAsync(FolderAccess.ReadOnly, ct);

        var fields = MessageSummaryItems.Flags | MessageSummaryItems.Envelope |
                     MessageSummaryItems.BodyStructure | MessageSummaryItems.InternalDate;
        var summaries = await folder.FetchAsync(0, -1, new FetchRequest(fields), ct);
        var ordered = summaries
            .Where(s => s.Envelope is not null)
            .OrderByDescending(s => s.Envelope!.Date?.DateTime ?? DateTime.MinValue)
            .Take(limit)
            .ToList();

        var resultList = new List<MailSummary>(ordered.Count);
        foreach (var s in ordered)
        {
            var env = s.Envelope!;
            resultList.Add(new MailSummary
            {
                Uid = s.UniqueId.Id.ToString(),
                Subject = env.Subject ?? string.Empty,
                From = FormatAddresses(env.From),
                FromAddress = env.From.Mailboxes.FirstOrDefault()?.Address ?? string.Empty,
                To = FormatAddresses(env.To),
                Date = env.Date?.DateTime ?? DateTime.UtcNow,
                IsRead = s.Flags.HasValue && s.Flags.Value.HasFlag(MessageFlags.Seen),
                HasAttachment = s.Attachments?.Any() == true,
                Preview = string.Empty,
                Folder = folderName
            });
        }

        await folder.CloseAsync(false, ct);
        await imap.DisconnectAsync(true, ct);
        return resultList;
    }

    public async Task<MailDetail> ReadAsync(
        MailAccount account, string folderName, string uid, CancellationToken ct = default)
    {
        account.Validate();
        folderName = string.IsNullOrWhiteSpace(folderName) ? "INBOX" : folderName;
        var password = CredentialProtector.Unprotect(account.Password);
        MimeMessage message;

        if (account.UsePop3)
        {
            using var pop = new Pop3Client();
            await pop.ConnectAsync(account.Pop3Host, account.Pop3Port,
                account.Pop3UseSsl ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls, ct);
            await pop.AuthenticateAsync(account.Email, password, ct);
            var index = -1;
            for (var i = 0; i < pop.Count; i++)
                if (string.Equals(await pop.GetMessageUidAsync(i, ct), uid, StringComparison.Ordinal))
                {
                    index = i;
                    break;
                }
            if (index < 0) throw new InvalidOperationException("邮件不存在或已被服务端删除");
            message = await pop.GetMessageAsync(index, ct);
            await pop.DisconnectAsync(true, ct);
        }
        else
        {
            using var imap = new ImapClient();
            await imap.ConnectAsync(account.ImapHost, account.ImapPort,
                account.ImapUseSsl ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls, ct);
            await imap.AuthenticateAsync(account.Email, password, ct);
            var folder = imap.GetFolder(folderName);
            await folder.OpenAsync(FolderAccess.ReadWrite, ct);
            if (!UniqueId.TryParse(uid, out var uniqueId))
                throw new ArgumentException("无效的 IMAP UID");
            message = await folder.GetMessageAsync(uniqueId, ct);
            await folder.StoreAsync(uniqueId,
                new StoreFlagsRequest(StoreAction.Add, MessageFlags.Seen) { Silent = true }, ct);
            await folder.CloseAsync(false, ct);
            await imap.DisconnectAsync(true, ct);
        }

        return Extract(message, uid, folderName);
    }

    public async Task SendAsync(MailAccount account, ComposeMail compose, CancellationToken ct = default)
    {
        var message = MarkdownMailRenderer.BuildMimeMessage(account, compose);
        var password = CredentialProtector.Unprotect(account.Password);
        using var smtp = new SmtpClient();
        await smtp.ConnectAsync(account.SmtpHost, account.SmtpPort,
            account.SmtpUseSsl ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTls, ct);
        await smtp.AuthenticateAsync(account.Email, password, ct);
        await smtp.SendAsync(message, ct);
        await smtp.DisconnectAsync(true, ct);
    }

    private static MailDetail Extract(MimeMessage message, string uid, string folder)
    {
        var detail = new MailDetail
        {
            Uid = uid,
            Folder = folder,
            Subject = message.Subject ?? string.Empty,
            From = FormatAddresses(message.From),
            FromAddress = message.From.Mailboxes.FirstOrDefault()?.Address ?? string.Empty,
            To = FormatAddresses(message.To),
            Date = message.Date.DateTime
        };

        var plain = new StringBuilder();
        var html = new StringBuilder();

        foreach (var part in message.BodyParts)
        {
            if (part is TextPart text)
            {
                if (text.IsHtml) html.Append(text.Text);
                else plain.Append(text.Text);
            }
            else if (part is MimePart mime && (part.ContentDisposition?.Disposition == "attachment" ||
                                               !string.IsNullOrEmpty(mime.FileName)))
            {
                long size = 0;
                try { size = mime.Content?.Stream?.Length ?? 0; } catch { /* 非可度量流 */ }
                detail.Attachments.Add(new MailAttachmentInfo
                {
                    FileName = mime.FileName ?? "attachment",
                    ContentType = mime.ContentType.MimeType,
                    Size = size,
                    ContentId = mime.ContentId ?? string.Empty
                });
            }
        }

        detail.PlainText = plain.ToString();
        detail.Html = html.ToString();
        if (string.IsNullOrEmpty(detail.PlainText) && !string.IsNullOrEmpty(detail.Html))
            detail.PlainText = MarkdownMailRenderer.ToPlainTextFallback(detail.Html);
        detail.HasAttachment = detail.Attachments.Count > 0;
        return detail;
    }

    private static string FormatAddresses(InternetAddressList? list)
    {
        if (list is null || list.Count == 0) return string.Empty;
        return string.Join("; ", list.Mailboxes.Select(m =>
            string.IsNullOrWhiteSpace(m.Name) ? m.Address : $"{m.Name} <{m.Address}>"));
    }

    private static string ExtractFirstAddress(string raw)
    {
        try
        {
            return InternetAddressList.Parse(raw).Mailboxes.FirstOrDefault()?.Address ?? string.Empty;
        }
        catch
        {
            var match = Regex.Match(raw, @"<([^<>@]+@[^<>]+)>|([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})");
            return match.Success ? (match.Groups[1].Value.Length > 0 ? match.Groups[1].Value : match.Groups[2].Value) : string.Empty;
        }
    }
}
